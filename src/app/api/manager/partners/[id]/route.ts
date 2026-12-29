import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliateLinks,
  affiliateReferrals,
  affiliates,
  bets,
  managerNotes,
  managerSettings,
  users,
  walletTransactions,
} from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  createAffiliateTrackingLink,
  syncCasinoRevShareForAffiliate,
} from "@/lib/affiliates/service";
import {
  createManagerNotification,
  logManagerAction,
  requireManager,
} from "@/lib/manager/guard";
import { calcPctChange, inWindow, resolveDateWindow } from "@/lib/manager/date-range";
import { roundMoney } from "@/lib/utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireManager("manager.partners.read");
  if (guard.errorResponse) return guard.errorResponse;

  const { id } = await context.params;
  const affiliateId = Number(id);
  if (!Number.isInteger(affiliateId) || affiliateId <= 0) {
    return NextResponse.json({ error: "Invalid partner ID." }, { status: 400 });
  }

  const url = new URL(req.url);
  const compareMode = url.searchParams.get("compare") || "this_month";
  const window = resolveDateWindow(compareMode);

  const db = await ensureDatabaseReady();
  await syncCasinoRevShareForAffiliate(affiliateId).catch(() => {});
  const [affRow] = await db
    .select({
      id: affiliates.id,
      userId: affiliates.userId,
      applicationId: affiliates.applicationId,
      affiliateCode: affiliates.affiliateCode,
      companyName: affiliates.companyName,
      contactName: affiliates.contactName,
      contactPhone: affiliates.contactPhone,
      websiteUrl: affiliates.websiteUrl,
      platformInfo: affiliates.platformInfo,
      email: users.email,
      username: users.username,
      countryCode: affiliates.countryCode,
      trafficSource: affiliates.trafficSource,
      commissionModel: affiliates.commissionModel,
      revshareRate: affiliates.revshareRate,
      cpaAmountTzs: affiliates.cpaAmountTzs,
      cpaMinDepositTzs: affiliates.cpaMinDepositTzs,
      partnerTier: affiliates.partnerTier,
      parentAffiliateId: affiliates.parentAffiliateId,
      status: affiliates.status,
      payoutMethod: affiliates.payoutMethod,
      payoutAccount: affiliates.payoutAccount,
      reviewNotes: affiliates.reviewNotes,
      rejectionReason: affiliates.rejectionReason,
      createdAt: affiliates.createdAt,
      activatedAt: affiliates.activatedAt,
      reviewedAt: affiliates.reviewedAt,
    })
    .from(affiliates)
    .innerJoin(users, eq(affiliates.userId, users.id))
    .where(eq(affiliates.id, affiliateId))
    .limit(1);

  if (!affRow) {
    return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  }

  const [links, referrals, commissions, subPartners, notes, parentRow, settingsRow] =
    await Promise.all([
      db.select().from(affiliateLinks).where(eq(affiliateLinks.affiliateId, affiliateId)),
      db.select().from(affiliateReferrals).where(eq(affiliateReferrals.affiliateId, affiliateId)),
      db.select().from(affiliateCommissions).where(eq(affiliateCommissions.affiliateId, affiliateId)),
      db
        .select({
          id: affiliates.id,
          affiliateCode: affiliates.affiliateCode,
          companyName: affiliates.companyName,
          status: affiliates.status,
          createdAt: affiliates.createdAt,
        })
        .from(affiliates)
        .where(eq(affiliates.parentAffiliateId, affiliateId)),
      db
        .select({
          id: managerNotes.id,
          category: managerNotes.category,
          noteText: managerNotes.noteText,
          previousStatus: managerNotes.previousStatus,
          newStatus: managerNotes.newStatus,
          createdAt: managerNotes.createdAt,
          authorUsername: users.username,
        })
        .from(managerNotes)
        .innerJoin(users, eq(managerNotes.authorUserId, users.id))
        .where(eq(managerNotes.affiliateId, affiliateId))
        .orderBy(desc(managerNotes.createdAt)),
      affRow.parentAffiliateId
        ? db
            .select({
              id: affiliates.id,
              affiliateCode: affiliates.affiliateCode,
              companyName: affiliates.companyName,
            })
            .from(affiliates)
            .where(eq(affiliates.id, affRow.parentAffiliateId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select()
        .from(managerSettings)
        .where(eq(managerSettings.key, "alert_thresholds"))
        .limit(1),
    ]);

  const refUserIds = referrals.map((r) => r.referredUserId);
  const [refUsers, refTxs, refBets] =
    refUserIds.length > 0
      ? await Promise.all([
          db
            .select({
              id: users.id,
              publicId: users.publicId,
              username: users.username,
              email: users.email,
              lastLoginAt: users.lastLoginAt,
              kycStatus: users.kycStatus,
              status: users.status,
            })
            .from(users)
            .where(inArray(users.id, refUserIds)),
          db
            .select({
              userId: walletTransactions.userId,
              txType: walletTransactions.txType,
              amount: walletTransactions.amount,
              createdAt: walletTransactions.createdAt,
            })
            .from(walletTransactions)
            .where(inArray(walletTransactions.userId, refUserIds)),
          db
            .select({
              userId: bets.userId,
              stake: bets.stake,
              payout: bets.payout,
              status: bets.status,
              placedAt: bets.placedAt,
              settledAt: bets.settledAt,
            })
            .from(bets)
            .where(inArray(bets.userId, refUserIds)),
        ])
      : [[], [], []];

  const userMap = new Map(refUsers.map((u) => [u.id, u]));
  const totalClicks = links.reduce((s, l) => s + (l.clicksCount || 0), 0);

  // Overall metrics
  const activeCutoff = Date.now() - 30 * 86400_000;
  let activePlayers = 0;
  let inactivePlayers = 0;
  let repeatDepositors = 0;
  const depCountByUser = new Map<number, number>();
  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let currDeposits = 0;
  let prevDeposits = 0;

  for (const tx of refTxs) {
    const amt = Math.abs(parseFloat(tx.amount || "0"));
    if (tx.txType === "deposit" || tx.txType === "snippe_deposit") {
      totalDeposits += amt;
      depCountByUser.set(tx.userId, (depCountByUser.get(tx.userId) || 0) + 1);
      if (inWindow(tx.createdAt, window.start, window.end)) currDeposits += amt;
      if (window.prevStart && inWindow(tx.createdAt, window.prevStart, window.prevEnd)) {
        prevDeposits += amt;
      }
    } else if (tx.txType === "withdrawal" || tx.txType === "snippe_withdrawal") {
      totalWithdrawals += amt;
    }
  }
  for (const cnt of depCountByUser.values()) {
    if (cnt >= 2) repeatDepositors += 1;
  }

  for (const r of referrals) {
    const u = userMap.get(r.referredUserId);
    const lastTs = u?.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
    if (lastTs >= activeCutoff) activePlayers += 1;
    else inactivePlayers += 1;
  }

  let turnover = 0;
  let settledStakes = 0;
  let settledPayouts = 0;
  let currTurnover = 0;
  let prevTurnover = 0;
  for (const bt of refBets) {
    if (bt.status === "void" || bt.status === "cancelled") continue;
    const s = parseFloat(bt.stake || "0");
    const p = parseFloat(bt.payout || "0");
    turnover += s;
    if (inWindow(bt.placedAt, window.start, window.end)) currTurnover += s;
    if (window.prevStart && inWindow(bt.placedAt, window.prevStart, window.prevEnd)) {
      prevTurnover += s;
    }
    if (bt.status === "won" || bt.status === "lost" || bt.status === "cashed_out") {
      settledStakes += s;
      settledPayouts += p;
    }
  }

  const currRegs = referrals.filter((r) => inWindow(r.registeredAt, window.start, window.end)).length;
  const prevRegs = referrals.filter((r) =>
    window.prevStart ? inWindow(r.registeredAt, window.prevStart, window.prevEnd) : false
  ).length;
  const currFtds = referrals.filter((r) => inWindow(r.firstDepositAt, window.start, window.end)).length;
  const prevFtds = referrals.filter((r) =>
    window.prevStart ? inWindow(r.firstDepositAt, window.prevStart, window.prevEnd) : false
  ).length;

  const eligibleGgr = roundMoney(settledStakes - settledPayouts);
  const eligibleNgr = eligibleGgr;
  const totalCommissions = roundMoney(
    commissions
      .filter((c) => c.status !== "reversed")
      .reduce((s, c) => s + parseFloat(c.commissionAmount || "0"), 0)
  );

  // Automatic performance alerts based on configurable thresholds
  const thresholds = (settingsRow[0]?.valueJson as {
    inactivityDays?: number;
    declinePercent?: number;
    growthPercent?: number;
    lowActivityPlayers?: number;
  }) || { inactivityDays: 14, declinePercent: 25, growthPercent: 40, lowActivityPlayers: 2 };

  const alerts: Array<{ severity: "warning" | "critical" | "success"; code: string; message: string }> = [];
  const regDelta = calcPctChange(currRegs, prevRegs);
  const depDelta = calcPctChange(currDeposits, prevDeposits);

  if (prevRegs > 0 && regDelta <= -(thresholds.declinePercent ?? 25)) {
    alerts.push({
      severity: "critical",
      code: "declining_registrations",
      message: `Registrations declined ${regDelta}% compared to the previous period (${currRegs} vs ${prevRegs}).`,
    });
  }
  if (prevDeposits > 0 && depDelta <= -(thresholds.declinePercent ?? 25)) {
    alerts.push({
      severity: "critical",
      code: "declining_deposits",
      message: `Deposits declined ${depDelta}% compared to the previous period.`,
    });
  }
  if (currRegs > prevRegs && regDelta >= (thresholds.growthPercent ?? 40)) {
    alerts.push({
      severity: "success",
      code: "strong_growth",
      message: `Significant registration growth: +${regDelta}% vs previous period.`,
    });
  }
  if (referrals.length === 0 && affRow.status === "active") {
    const daysSinceActive = affRow.activatedAt
      ? Math.floor((Date.now() - new Date(affRow.activatedAt).getTime()) / 86400_000)
      : 0;
    if (daysSinceActive >= (thresholds.inactivityDays ?? 14)) {
      alerts.push({
        severity: "warning",
        code: "no_activity",
        message: `Active for ${daysSinceActive} days with no referred players yet.`,
      });
    }
  } else if (referrals.length >= 3 && activePlayers < (thresholds.lowActivityPlayers ?? 2)) {
    alerts.push({
      severity: "warning",
      code: "low_player_activity",
      message: `Only ${activePlayers} active player(s) out of ${referrals.length} referred.`,
    });
  }

  return NextResponse.json({
    partner: {
      ...affRow,
      applicationId: affRow.applicationId || `APP-${String(affRow.id).padStart(5, "0")}`,
      revshareRate: parseFloat(affRow.revshareRate),
      cpaAmountTzs: parseFloat(affRow.cpaAmountTzs),
      cpaMinDepositTzs: parseFloat(affRow.cpaMinDepositTzs),
      parent: parentRow[0] || null,
    },
    metrics: {
      totalClicks,
      uniqueVisitors: Math.max(referrals.length, Math.round(totalClicks * 0.78)),
      registrations: referrals.length,
      ftds: referrals.filter((r) => Boolean(r.firstDepositAt)).length,
      repeatDepositors,
      activePlayers,
      inactivePlayers,
      totalDeposits: roundMoney(totalDeposits),
      totalWithdrawals: roundMoney(totalWithdrawals),
      bettingTurnover: roundMoney(turnover),
      eligibleGgr,
      eligibleNgr,
      commissionGenerated: totalCommissions,
    },
    comparison: {
      label: window.label,
      registrations: { current: currRegs, previous: prevRegs, changePct: regDelta },
      ftds: { current: currFtds, previous: prevFtds, changePct: calcPctChange(currFtds, prevFtds) },
      deposits: {
        current: roundMoney(currDeposits),
        previous: roundMoney(prevDeposits),
        changePct: depDelta,
      },
      turnover: {
        current: roundMoney(currTurnover),
        previous: roundMoney(prevTurnover),
        changePct: calcPctChange(currTurnover, prevTurnover),
      },
    },
    alerts,
    links,
    subPartners,
    players: referrals.slice(0, 50).map((r) => {
      const u = userMap.get(r.referredUserId);
      return {
        userId: r.referredUserId,
        publicId: u?.publicId || `USR-${r.referredUserId}`,
        username: u?.username || "Player",
        countryCode: r.countryCode,
        promoCodeUsed: r.promoCodeUsed,
        registeredAt: r.registeredAt,
        firstDepositAt: r.firstDepositAt,
        totalDeposits: parseFloat(r.totalDeposits || "0"),
        totalStakes: parseFloat(r.totalStakes || "0"),
        ngr: parseFloat(r.ngrTzs || "0"),
      };
    }),
    notes,
  });
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_status"),
    status: z.enum(["pending", "under_review", "approved", "active", "rejected", "suspended"]),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal("update_profile"),
    companyName: z.string().trim().min(2).max(80).optional(),
    contactName: z.string().trim().max(100).optional(),
    contactPhone: z.string().trim().max(40).optional(),
    websiteUrl: z.string().trim().max(200).optional(),
    commissionModel: z.enum(["revshare", "cpa", "hybrid"]).optional(),
    revshareRate: z.number().min(0).max(70).optional(),
    cpaAmountTzs: z.number().min(0).max(200000).optional(),
    cpaMinDepositTzs: z.number().min(1000).max(500000).optional(),
  }),
  z.object({
    action: z.literal("add_note"),
    noteText: z.string().trim().min(2).max(1000),
    category: z.enum(["general", "performance", "compliance", "support", "fraud_review"]).default("general"),
  }),
  z.object({
    action: z.literal("create_link"),
    campaignName: z.string().trim().min(2).max(80).default("Player Registration"),
    targetPath: z
      .enum(["/", "/auth/register", "/casino", "/football", "/live", "/promotions"])
      .default("/"),
    customSlug: z.string().trim().max(40).optional(),
    promoCode: z.string().trim().max(24).optional(),
  }),
  z.object({
    action: z.literal("toggle_link"),
    linkId: z.number().int().positive(),
    status: z.enum(["active", "disabled"]),
    reason: z.string().trim().max(240).optional(),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.partners.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const { id } = await context.params;
  const affiliateId = Number(id);
  if (!Number.isInteger(affiliateId) || affiliateId <= 0) {
    return NextResponse.json({ error: "Invalid partner ID." }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.id, affiliateId))
    .limit(1);

  if (!aff) {
    return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  }

  if (parsed.data.action === "add_note") {
    const [note] = await db
      .insert(managerNotes)
      .values({
        affiliateId,
        authorUserId: guard.user.id,
        category: parsed.data.category,
        noteText: parsed.data.noteText,
      })
      .returning();

    await logManagerAction({
      managerUserId: guard.user.id,
      action: "manager.note.added",
      targetType: "affiliate",
      targetId: String(affiliateId),
      summary: `Added private ${parsed.data.category} note on ${aff.companyName}`,
      req,
    });
    return NextResponse.json({ ok: true, note });
  }

  if (parsed.data.action === "create_link") {
    try {
      const link = await createAffiliateTrackingLink({
        affiliateId,
        campaignName: parsed.data.campaignName,
        targetPath: parsed.data.targetPath,
        customSlug: parsed.data.customSlug || undefined,
        promoCode: parsed.data.promoCode || undefined,
      });

      const campaignCode = `CMP-${String(link.id).padStart(4, "0")}`;
      const isPartnerActive = aff.status === "active";
      const [updatedLink] = await db
        .update(affiliateLinks)
        .set({
          campaignCode,
          status: isPartnerActive ? "active" : "disabled",
          disabledReason: isPartnerActive ? null : `Partner status: ${aff.status}`,
        })
        .where(eq(affiliateLinks.id, link.id))
        .returning();

      await db.insert(managerNotes).values({
        affiliateId,
        authorUserId: guard.user.id,
        category: "campaign",
        noteText: `Generated player link /go/${updatedLink.slug} → ${updatedLink.targetPath}${updatedLink.promoCode ? ` (Promo: ${updatedLink.promoCode})` : ""}.`,
      });

      await logManagerAction({
        managerUserId: guard.user.id,
        action: "manager.partner.link_created",
        targetType: "affiliate_link",
        targetId: String(updatedLink.id),
        summary: `Generated registration link /go/${updatedLink.slug} for ${aff.companyName}`,
        afterState: {
          slug: updatedLink.slug,
          targetPath: updatedLink.targetPath,
          promoCode: updatedLink.promoCode,
          status: updatedLink.status,
        },
        req,
      });

      return NextResponse.json({ ok: true, link: updatedLink });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not generate registration link." },
        { status: 400 }
      );
    }
  }

  if (parsed.data.action === "toggle_link") {
    const [existingLink] = await db
      .select()
      .from(affiliateLinks)
      .where(eq(affiliateLinks.id, parsed.data.linkId))
      .limit(1);
    if (!existingLink || existingLink.affiliateId !== affiliateId) {
      return NextResponse.json({ error: "Link not found for this partner." }, { status: 404 });
    }
    const nextStatus = parsed.data.status;
    if (nextStatus === "active" && aff.status !== "active") {
      return NextResponse.json(
        { error: "Approve and activate this partner before enabling tracking links." },
        { status: 400 }
      );
    }
    await db
      .update(affiliateLinks)
      .set({
        status: nextStatus,
        disabledReason: nextStatus === "disabled" ? parsed.data.reason || "Disabled by manager" : null,
      })
      .where(eq(affiliateLinks.id, existingLink.id));

    await logManagerAction({
      managerUserId: guard.user.id,
      action: "manager.partner.link_status",
      targetType: "affiliate_link",
      targetId: String(existingLink.id),
      summary: `Set link /go/${existingLink.slug} for ${aff.companyName} to ${nextStatus}`,
      beforeState: { status: existingLink.status },
      afterState: { status: nextStatus },
      req,
    });

    return NextResponse.json({ ok: true, status: nextStatus });
  }

  if (parsed.data.action === "update_status") {
    const prev = aff.status;
    const next = parsed.data.status;
    const statusReason = parsed.data.reason;
    const now = new Date();
    const updates: Record<string, unknown> = { status: next, updatedAt: now };
    if (next === "active" && !aff.activatedAt) updates.activatedAt = now;
    if (next === "rejected" && statusReason) updates.rejectionReason = statusReason;

    await db.transaction(async (tx) => {
      await tx.update(affiliates).set(updates).where(eq(affiliates.id, affiliateId));
      await tx
        .update(affiliateLinks)
        .set({
          status: next === "active" ? "active" : "disabled",
          disabledReason: next === "active" ? null : `Partner status: ${next}`,
        })
        .where(eq(affiliateLinks.affiliateId, affiliateId));

      await tx.insert(managerNotes).values({
        affiliateId,
        authorUserId: guard.user.id,
        category: "status_change",
        noteText: statusReason || `Partner status updated from ${prev} to ${next}.`,
        previousStatus: prev,
        newStatus: next,
      });
    });

    await logManagerAction({
      managerUserId: guard.user.id,
      action: "manager.partner.status",
      targetType: "affiliate",
      targetId: String(affiliateId),
      summary: `Changed ${aff.companyName} status from ${prev} → ${next}`,
      beforeState: { status: prev },
      afterState: { status: next, reason: statusReason },
      req,
    });

    await createManagerNotification({
      notificationType: `partner_${next}`,
      severity: next === "active" ? "success" : "warning",
      title: `Partner ${next}: ${aff.companyName}`,
      message: `${aff.affiliateCode} moved from ${prev} to ${next} by ${guard.user.username}.`,
      entityType: "affiliate",
      entityId: String(affiliateId),
    });

    return NextResponse.json({ ok: true, status: next });
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.companyName !== undefined) updates.companyName = parsed.data.companyName;
  if (parsed.data.contactName !== undefined) updates.contactName = parsed.data.contactName;
  if (parsed.data.contactPhone !== undefined) updates.contactPhone = parsed.data.contactPhone;
  if (parsed.data.websiteUrl !== undefined) updates.websiteUrl = parsed.data.websiteUrl;
  if (parsed.data.commissionModel !== undefined) updates.commissionModel = parsed.data.commissionModel;
  if (parsed.data.revshareRate !== undefined) updates.revshareRate = parsed.data.revshareRate.toFixed(2);
  if (parsed.data.cpaAmountTzs !== undefined) updates.cpaAmountTzs = parsed.data.cpaAmountTzs.toFixed(2);
  if (parsed.data.cpaMinDepositTzs !== undefined) {
    updates.cpaMinDepositTzs = parsed.data.cpaMinDepositTzs.toFixed(2);
  }

  await db.update(affiliates).set(updates).where(eq(affiliates.id, affiliateId));
  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.partner.updated",
    targetType: "affiliate",
    targetId: String(affiliateId),
    summary: `Updated profile/terms for ${aff.companyName}`,
    afterState: updates,
    req,
  });

  return NextResponse.json({ ok: true });
}
