import crypto from "node:crypto";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import {
  affiliateCommissions,
  affiliateLinks,
  affiliatePayouts,
  affiliateReferrals,
  affiliates,
  auditLogs,
  users,
} from "@/db/schema";
import { roundMoney } from "@/lib/utils";

export type AffiliateCommissionModel = "revshare" | "cpa" | "hybrid";

export const AFFILIATE_DEFAULTS: Record<
  AffiliateCommissionModel,
  { revshareRate: number; cpaAmountTzs: number; cpaMinDepositTzs: number; label: string }
> = {
  revshare: {
    revshareRate: 50,
    cpaAmountTzs: 0,
    cpaMinDepositTzs: 10_000,
    label: "RevShare (50% NGR)",
  },
  cpa: {
    revshareRate: 0,
    cpaAmountTzs: 25_000,
    cpaMinDepositTzs: 10_000,
    label: "CPA (TZS 25,000 / FTD)",
  },
  hybrid: {
    revshareRate: 30,
    cpaAmountTzs: 15_000,
    cpaMinDepositTzs: 10_000,
    label: "Hybrid (30% RevShare + TZS 15,000 CPA)",
  },
};

export const AFFILIATE_MIN_PAYOUT_TZS = 50_000;

function cleanCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
}

function cleanSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function createAffiliateAccount(params: {
  userId: number;
  companyName: string;
  websiteUrl?: string;
  countryCode: "TZ" | "KE" | "UG";
  trafficSource: string;
  commissionModel: AffiliateCommissionModel;
  payoutMethod: string;
  payoutAccount: string;
  preferredCode?: string;
}) {
  const db = await ensureDatabaseReady();

  const [existing] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, params.userId))
    .limit(1);
  if (existing) {
    return existing;
  }

  const defaults = AFFILIATE_DEFAULTS[params.commissionModel];
  const baseCode = params.preferredCode
    ? cleanCode(params.preferredCode)
    : `1W${params.countryCode}${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const affiliateCode = baseCode.length >= 4 ? baseCode : `1WTZ${Date.now().toString().slice(-5)}`;

  const [codeTaken] = await db
    .select({ id: affiliates.id })
    .from(affiliates)
    .where(eq(affiliates.affiliateCode, affiliateCode))
    .limit(1);
  const finalCode = codeTaken
    ? `${affiliateCode.slice(0, 18)}${Math.floor(100 + Math.random() * 900)}`
    : affiliateCode;

  return await db.transaction(async (tx) => {
    const [aff] = await tx
      .insert(affiliates)
      .values({
        userId: params.userId,
        affiliateCode: finalCode,
        companyName: params.companyName.trim().slice(0, 80),
        websiteUrl: params.websiteUrl?.trim().slice(0, 200) || null,
        countryCode: params.countryCode,
        trafficSource: params.trafficSource.trim().slice(0, 50),
        commissionModel: params.commissionModel,
        revshareRate: defaults.revshareRate.toFixed(2),
        cpaAmountTzs: defaults.cpaAmountTzs.toFixed(2),
        cpaMinDepositTzs: defaults.cpaMinDepositTzs.toFixed(2),
        status: "active",
        payoutMethod: params.payoutMethod,
        payoutAccount: params.payoutAccount.trim().slice(0, 80),
      })
      .returning();

    // Auto-create the partner's default tracking link & promo code
    await tx.insert(affiliateLinks).values({
      affiliateId: aff.id,
      slug: cleanSlug(finalCode) || `partner-${aff.id}`,
      campaignName: "Default Main Campaign",
      targetPath: "/",
      promoCode: finalCode,
    });

    await tx.insert(auditLogs).values({
      userId: params.userId,
      action: "affiliate.enrolled",
      entityType: "affiliate",
      entityId: String(aff.id),
      details: {
        affiliateCode: finalCode,
        commissionModel: params.commissionModel,
        countryCode: params.countryCode,
      },
    });

    return aff;
  });
}

export async function createAffiliateTrackingLink(params: {
  affiliateId: number;
  campaignName: string;
  targetPath?: string;
  promoCode?: string;
  customSlug?: string;
}) {
  const db = await ensureDatabaseReady();

  const rawSlug = params.customSlug
    ? cleanSlug(params.customSlug)
    : `${cleanSlug(params.campaignName).slice(0, 24)}-${crypto.randomBytes(2).toString("hex")}`;
  const slug = rawSlug.length >= 3 ? rawSlug : `camp-${crypto.randomBytes(3).toString("hex")}`;

  const [existingSlug] = await db
    .select({ id: affiliateLinks.id })
    .from(affiliateLinks)
    .where(eq(affiliateLinks.slug, slug))
    .limit(1);
  if (existingSlug) {
    throw new Error("That tracking link slug is already taken. Choose another one.");
  }

  let promoCode: string | null = null;
  if (params.promoCode?.trim()) {
    promoCode = cleanCode(params.promoCode);
    if (promoCode.length < 3) {
      throw new Error("Promo code must be at least 3 alphanumeric characters.");
    }
    const [takenPromo] = await db
      .select({ id: affiliateLinks.id })
      .from(affiliateLinks)
      .where(eq(affiliateLinks.promoCode, promoCode))
      .limit(1);
    if (takenPromo) {
      throw new Error("That promo code is already in use.");
    }
  }

  const allowedPaths = new Set(["/", "/football", "/live", "/casino", "/promotions"]);
  const targetPath =
    params.targetPath && allowedPaths.has(params.targetPath) ? params.targetPath : "/";

  const [link] = await db
    .insert(affiliateLinks)
    .values({
      affiliateId: params.affiliateId,
      slug,
      campaignName: params.campaignName.trim().slice(0, 80),
      targetPath,
      promoCode,
    })
    .returning();

  return link;
}

export async function trackAffiliateLinkClick(slugOrCode: string) {
  const db = await ensureDatabaseReady();
  const normalizedSlug = cleanSlug(slugOrCode);
  const normalizedCode = cleanCode(slugOrCode);

  const [link] = await db
    .select()
    .from(affiliateLinks)
    .where(
      or(eq(affiliateLinks.slug, normalizedSlug), eq(affiliateLinks.promoCode, normalizedCode))
    )
    .limit(1);

  if (!link) return null;

  await db
    .update(affiliateLinks)
    .set({ clicksCount: sql`${affiliateLinks.clicksCount} + 1` })
    .where(eq(affiliateLinks.id, link.id));

  return link;
}

/**
 * Attributes a newly registered player to an affiliate via promoCode or referral cookie slug.
 * Never allows self-referral and is strictly idempotent per referred user.
 */
export async function attributeReferralOnRegistration(params: {
  referredUserId: number;
  countryCode: string;
  promoCode?: string | null;
  refSlug?: string | null;
}) {
  const db = await ensureDatabaseReady();
  const promoNorm = params.promoCode ? cleanCode(params.promoCode) : "";
  const slugNorm = params.refSlug ? cleanSlug(params.refSlug) : "";
  if (!promoNorm && !slugNorm) return null;

  let affiliateId: number | null = null;
  let linkId: number | null = null;
  let usedPromo: string | null = promoNorm || null;

  if (promoNorm) {
    const [link] = await db
      .select()
      .from(affiliateLinks)
      .where(eq(affiliateLinks.promoCode, promoNorm))
      .limit(1);
    if (link) {
      affiliateId = link.affiliateId;
      linkId = link.id;
    } else {
      const [aff] = await db
        .select()
        .from(affiliates)
        .where(eq(affiliates.affiliateCode, promoNorm))
        .limit(1);
      if (aff) affiliateId = aff.id;
    }
  }

  if (!affiliateId && slugNorm) {
    const [link] = await db
      .select()
      .from(affiliateLinks)
      .where(eq(affiliateLinks.slug, slugNorm))
      .limit(1);
    if (link) {
      affiliateId = link.affiliateId;
      linkId = link.id;
      usedPromo = usedPromo || link.promoCode;
    }
  }

  if (!affiliateId) return null;

  const [aff] = await db
    .select()
    .from(affiliates)
    .where(and(eq(affiliates.id, affiliateId), eq(affiliates.status, "active")))
    .limit(1);

  if (!aff || aff.userId === params.referredUserId) return null;

  const [existing] = await db
    .select()
    .from(affiliateReferrals)
    .where(eq(affiliateReferrals.referredUserId, params.referredUserId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(affiliateReferrals)
    .values({
      affiliateId: aff.id,
      linkId,
      referredUserId: params.referredUserId,
      countryCode: params.countryCode || "TZ",
      promoCodeUsed: usedPromo,
    })
    .returning();

  return created;
}

/**
 * Records a referred player's deposit and idempotently awards a one-time CPA commission
 * if the affiliate is on CPA or Hybrid and the deposit meets `cpaMinDepositTzs`.
 */
export async function recordAffiliateDepositAndCpa(params: {
  userId: number;
  amountTzs: number;
  depositRef: string;
}) {
  const db = await ensureDatabaseReady();
  const amount = roundMoney(params.amountTzs);
  if (amount <= 0) return null;

  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const [ref] = await dbTx
      .select()
      .from(affiliateReferrals)
      .where(eq(affiliateReferrals.referredUserId, params.userId))
      .limit(1);
    if (!ref) return null;

    await dbTx.execute(sql`SELECT id FROM affiliate_referrals WHERE id = ${ref.id} FOR UPDATE`);

    const [freshRef] = await dbTx
      .select()
      .from(affiliateReferrals)
      .where(eq(affiliateReferrals.id, ref.id))
      .limit(1);
    if (!freshRef) return null;

    const [aff] = await dbTx
      .select()
      .from(affiliates)
      .where(eq(affiliates.id, freshRef.affiliateId))
      .limit(1);
    if (!aff || aff.status !== "active") return null;

    const prevTotalDep = parseFloat(freshRef.totalDeposits);
    const nextTotalDep = roundMoney(prevTotalDep + amount);
    const isFirstDeposit = !freshRef.firstDepositAt;

    const minCpaDep = parseFloat(aff.cpaMinDepositTzs);
    const cpaPayout = roundMoney(parseFloat(aff.cpaAmountTzs));
    const supportsCpa = aff.commissionModel === "cpa" || aff.commissionModel === "hybrid";
    const qualifiesNow = supportsCpa && !freshRef.cpaPaid && nextTotalDep >= minCpaDep && cpaPayout > 0;

    let cpaAwarded = 0;
    if (qualifiesNow) {
      const idemKey = `cpa:${aff.id}:${params.userId}`;
      const [existingComm] = await dbTx
        .select({ id: affiliateCommissions.id })
        .from(affiliateCommissions)
        .where(eq(affiliateCommissions.idempotencyKey, idemKey))
        .limit(1);

      if (!existingComm) {
        await dbTx.insert(affiliateCommissions).values({
          affiliateId: aff.id,
          referralId: freshRef.id,
          commissionType: "cpa",
          sourceType: "deposit",
          sourceId: params.depositRef,
          baseAmount: amount.toFixed(2),
          rateApplied: cpaPayout.toFixed(2),
          commissionAmount: cpaPayout.toFixed(2),
          status: "approved",
          idempotencyKey: idemKey,
        });
        cpaAwarded = cpaPayout;
      }
    }

    await dbTx
      .update(affiliateReferrals)
      .set({
        firstDepositAt: isFirstDeposit ? new Date() : freshRef.firstDepositAt,
        firstDepositAmount: isFirstDeposit ? amount.toFixed(2) : freshRef.firstDepositAmount,
        totalDeposits: nextTotalDep.toFixed(2),
        cpaQualified: freshRef.cpaQualified || nextTotalDep >= minCpaDep,
        cpaPaid: freshRef.cpaPaid || qualifiesNow,
      })
      .where(eq(affiliateReferrals.id, freshRef.id));

    return { referralId: freshRef.id, cpaAwarded };
  });
}

/**
 * Records Net Gaming Revenue (Stake - Payout) for a settled bet and idempotently awards
 * RevShare commission (`revshare_rate%` of NGR) for RevShare & Hybrid affiliates.
 */
export async function recordAffiliateRevShareForBet(params: {
  userId: number;
  betId: number;
  stake: number;
  payout: number;
  outcome: "won" | "lost" | "void";
}) {
  if (params.outcome === "void") return null;
  const db = await ensureDatabaseReady();

  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const [ref] = await dbTx
      .select()
      .from(affiliateReferrals)
      .where(eq(affiliateReferrals.referredUserId, params.userId))
      .limit(1);
    if (!ref) return null;

    const idemKey = `revshare:bet:${params.betId}`;
    const [existingComm] = await dbTx
      .select({ id: affiliateCommissions.id })
      .from(affiliateCommissions)
      .where(eq(affiliateCommissions.idempotencyKey, idemKey))
      .limit(1);
    if (existingComm) return { duplicate: true, commissionAmount: 0 };

    const [aff] = await dbTx
      .select()
      .from(affiliates)
      .where(eq(affiliates.id, ref.affiliateId))
      .limit(1);
    if (!aff || aff.status !== "active") return null;

    const betNgr = roundMoney(params.stake - params.payout);
    const nextStakes = roundMoney(parseFloat(ref.totalStakes) + params.stake);
    const nextPayouts = roundMoney(parseFloat(ref.totalPayouts) + params.payout);
    const nextNgr = roundMoney(parseFloat(ref.ngrTzs) + betNgr);

    await dbTx
      .update(affiliateReferrals)
      .set({
        totalStakes: nextStakes.toFixed(2),
        totalPayouts: nextPayouts.toFixed(2),
        ngrTzs: nextNgr.toFixed(2),
      })
      .where(eq(affiliateReferrals.id, ref.id));

    const supportsRevShare = aff.commissionModel === "revshare" || aff.commissionModel === "hybrid";
    const rate = parseFloat(aff.revshareRate);
    if (!supportsRevShare || rate <= 0) {
      return { commissionAmount: 0, ngr: betNgr };
    }

    const commissionAmount = roundMoney((betNgr * rate) / 100);
    await dbTx.insert(affiliateCommissions).values({
      affiliateId: aff.id,
      referralId: ref.id,
      commissionType: "revshare",
      sourceType: "settlement",
      sourceId: String(params.betId),
      baseAmount: betNgr.toFixed(2),
      rateApplied: rate.toFixed(2),
      commissionAmount: commissionAmount.toFixed(2),
      status: "approved",
      idempotencyKey: idemKey,
    });

    return { commissionAmount, ngr: betNgr };
  });
}

export async function getAffiliateDashboardData(userId: number) {
  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, userId))
    .limit(1);
  if (!aff) return null;

  const [links, referrals, commissions, payouts] = await Promise.all([
    db
      .select()
      .from(affiliateLinks)
      .where(eq(affiliateLinks.affiliateId, aff.id))
      .orderBy(desc(affiliateLinks.createdAt)),
    db
      .select({
        id: affiliateReferrals.id,
        referredUserId: affiliateReferrals.referredUserId,
        username: users.username,
        countryCode: affiliateReferrals.countryCode,
        promoCodeUsed: affiliateReferrals.promoCodeUsed,
        registeredAt: affiliateReferrals.registeredAt,
        firstDepositAt: affiliateReferrals.firstDepositAt,
        firstDepositAmount: affiliateReferrals.firstDepositAmount,
        cpaQualified: affiliateReferrals.cpaQualified,
        cpaPaid: affiliateReferrals.cpaPaid,
        totalDeposits: affiliateReferrals.totalDeposits,
        totalStakes: affiliateReferrals.totalStakes,
        totalPayouts: affiliateReferrals.totalPayouts,
        ngrTzs: affiliateReferrals.ngrTzs,
      })
      .from(affiliateReferrals)
      .innerJoin(users, eq(affiliateReferrals.referredUserId, users.id))
      .where(eq(affiliateReferrals.affiliateId, aff.id))
      .orderBy(desc(affiliateReferrals.registeredAt))
      .limit(50),
    db
      .select()
      .from(affiliateCommissions)
      .where(eq(affiliateCommissions.affiliateId, aff.id))
      .orderBy(desc(affiliateCommissions.createdAt))
      .limit(60),
    db
      .select()
      .from(affiliatePayouts)
      .where(eq(affiliatePayouts.affiliateId, aff.id))
      .orderBy(desc(affiliatePayouts.requestedAt))
      .limit(30),
  ]);

  const totalClicks = links.reduce((sum, l) => sum + l.clicksCount, 0);
  const totalRegistrations = referrals.length;
  const totalFtds = referrals.filter((r) => Boolean(r.firstDepositAt)).length;
  const qualifiedCpas = referrals.filter((r) => r.cpaPaid).length;
  const totalNgr = roundMoney(referrals.reduce((sum, r) => sum + parseFloat(r.ngrTzs), 0));
  const totalDepositAmount = roundMoney(
    referrals.reduce((sum, r) => sum + parseFloat(r.totalDeposits), 0)
  );
  const depositCommCount = commissions.filter((c) => c.sourceType === "deposit").length;
  const numberOfDeposits = Math.max(totalFtds, depositCommCount);

  const revshareEarned = roundMoney(
    commissions
      .filter((c) => c.commissionType === "revshare" && c.status !== "reversed")
      .reduce((sum, c) => sum + parseFloat(c.commissionAmount), 0)
  );
  const cpaEarned = roundMoney(
    commissions
      .filter((c) => c.commissionType === "cpa" && c.status !== "reversed")
      .reduce((sum, c) => sum + parseFloat(c.commissionAmount), 0)
  );
  const totalEarned = roundMoney(Math.max(0, revshareEarned + cpaEarned));

  const committedPayouts = roundMoney(
    payouts
      .filter((p) => ["requested", "approved", "paid"].includes(p.status))
      .reduce((sum, p) => sum + parseFloat(p.amount), 0)
  );
  const paidOut = roundMoney(
    payouts
      .filter((p) => p.status === "paid")
      .reduce((sum, p) => sum + parseFloat(p.amount), 0)
  );
  const availableBalance = roundMoney(Math.max(0, totalEarned - committedPayouts));

  const avgIncomePerPlayer =
    totalRegistrations > 0 ? roundMoney(totalEarned / totalRegistrations) : 0;
  const click2RegPct =
    totalClicks > 0 ? Math.min(100, Math.round((totalRegistrations / totalClicks) * 1000) / 10) : 0;
  const reg2DepPct =
    totalRegistrations > 0 ? Math.min(100, Math.round((totalFtds / totalRegistrations) * 1000) / 10) : 0;

  // Build 31-day daily analytics series from real referrals, commissions & links
  const today = new Date();
  const buckets = new Map<
    string,
    {
      dateKey: string;
      label: string;
      clicks: number;
      registrations: number;
      firstDeposits: number;
      incomeTzs: number;
      depositAmountTzs: number;
    }
  >();
  for (let offset = 30; offset >= 0; offset -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.set(key, {
      dateKey: key,
      label,
      clicks: 0,
      registrations: 0,
      firstDeposits: 0,
      incomeTzs: 0,
      depositAmountTzs: 0,
    });
  }

  for (const r of referrals) {
    const rk = r.registeredAt.toISOString().slice(0, 10);
    const rb = buckets.get(rk);
    if (rb) rb.registrations += 1;

    if (r.firstDepositAt) {
      const fk = r.firstDepositAt.toISOString().slice(0, 10);
      const fb = buckets.get(fk);
      if (fb) {
        fb.firstDeposits += 1;
        fb.depositAmountTzs = roundMoney(fb.depositAmountTzs + parseFloat(r.totalDeposits));
      }
    }
  }

  for (const c of commissions) {
    if (c.status === "reversed") continue;
    const ck = c.createdAt.toISOString().slice(0, 10);
    const cb = buckets.get(ck);
    if (cb) {
      cb.incomeTzs = roundMoney(cb.incomeTzs + parseFloat(c.commissionAmount));
    }
  }

  // Attribute recorded link clicks to each link's created date bucket (or today if older)
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  for (const l of links) {
    if (l.clicksCount <= 0) continue;
    const lk = l.createdAt.toISOString().slice(0, 10);
    const lb = buckets.get(lk) ?? buckets.get(todayKey);
    if (lb) lb.clicks += l.clicksCount;
  }

  const analyticsSeries = Array.from(buckets.values());

  return {
    usdRateTzs: 2500,
    affiliate: {
      id: aff.id,
      affiliateCode: aff.affiliateCode,
      companyName: aff.companyName,
      websiteUrl: aff.websiteUrl,
      countryCode: aff.countryCode,
      trafficSource: aff.trafficSource,
      commissionModel: aff.commissionModel as AffiliateCommissionModel,
      revshareRate: parseFloat(aff.revshareRate),
      cpaAmountTzs: parseFloat(aff.cpaAmountTzs),
      cpaMinDepositTzs: parseFloat(aff.cpaMinDepositTzs),
      status: aff.status,
      payoutMethod: aff.payoutMethod,
      payoutAccount: aff.payoutAccount,
      createdAt: aff.createdAt.toISOString(),
    },
    stats: {
      totalClicks,
      totalRegistrations,
      totalFtds,
      qualifiedCpas,
      totalNgr,
      totalDepositAmount,
      numberOfDeposits,
      avgIncomePerPlayer,
      click2RegPct,
      reg2DepPct,
      revshareEarned,
      cpaEarned,
      totalEarned,
      paidOut,
      availableBalance,
    },
    analyticsSeries,
    links: links.map((l) => ({
      id: l.id,
      slug: l.slug,
      campaignName: l.campaignName,
      targetPath: l.targetPath,
      promoCode: l.promoCode,
      clicksCount: l.clicksCount,
      createdAt: l.createdAt.toISOString(),
    })),
    referrals: referrals.map((r) => ({
      id: r.id,
      username: r.username,
      countryCode: r.countryCode,
      promoCodeUsed: r.promoCodeUsed,
      registeredAt: r.registeredAt.toISOString(),
      firstDepositAt: r.firstDepositAt ? r.firstDepositAt.toISOString() : null,
      firstDepositAmount: parseFloat(r.firstDepositAmount),
      cpaQualified: r.cpaQualified,
      cpaPaid: r.cpaPaid,
      totalDeposits: parseFloat(r.totalDeposits),
      totalStakes: parseFloat(r.totalStakes),
      totalPayouts: parseFloat(r.totalPayouts),
      ngrTzs: parseFloat(r.ngrTzs),
    })),
    commissions: commissions.map((c) => ({
      id: c.id,
      commissionType: c.commissionType,
      sourceType: c.sourceType,
      sourceId: c.sourceId,
      baseAmount: parseFloat(c.baseAmount),
      rateApplied: parseFloat(c.rateApplied),
      commissionAmount: parseFloat(c.commissionAmount),
      status: c.status,
      createdAt: c.createdAt.toISOString(),
    })),
    payouts: payouts.map((p) => ({
      id: p.id,
      amount: parseFloat(p.amount),
      currency: p.currency,
      payoutMethod: p.payoutMethod,
      payoutAccount: p.payoutAccount,
      status: p.status,
      adminNotes: p.adminNotes,
      requestedAt: p.requestedAt.toISOString(),
      processedAt: p.processedAt ? p.processedAt.toISOString() : null,
    })),
  };
}

export async function requestAffiliatePayout(params: {
  userId: number;
  amount: number;
  payoutMethod: string;
  payoutAccount: string;
}) {
  const amount = roundMoney(params.amount);
  if (!Number.isFinite(amount) || amount < AFFILIATE_MIN_PAYOUT_TZS) {
    throw new Error(`Minimum partner payout is TZS ${AFFILIATE_MIN_PAYOUT_TZS.toLocaleString()}.`);
  }

  const db = await ensureDatabaseReady();

  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const [aff] = await dbTx
      .select()
      .from(affiliates)
      .where(eq(affiliates.userId, params.userId))
      .limit(1);
    if (!aff || aff.status !== "active") {
      throw new Error("Active affiliate account required.");
    }

    await dbTx.execute(sql`SELECT id FROM affiliates WHERE id = ${aff.id} FOR UPDATE`);

    const comms = await dbTx
      .select({ amount: affiliateCommissions.commissionAmount, status: affiliateCommissions.status })
      .from(affiliateCommissions)
      .where(eq(affiliateCommissions.affiliateId, aff.id));
    const totalEarned = roundMoney(
      Math.max(
        0,
        comms
          .filter((c) => c.status !== "reversed")
          .reduce((s, c) => s + parseFloat(c.amount), 0)
      )
    );

    const existingPayouts = await dbTx
      .select({ amount: affiliatePayouts.amount, status: affiliatePayouts.status })
      .from(affiliatePayouts)
      .where(
        and(
          eq(affiliatePayouts.affiliateId, aff.id),
          inArray(affiliatePayouts.status, ["requested", "approved", "paid"])
        )
      );
    const committed = roundMoney(
      existingPayouts.reduce((s, p) => s + parseFloat(p.amount), 0)
    );

    const available = roundMoney(Math.max(0, totalEarned - committed));
    if (amount > available) {
      throw new Error(
        `Insufficient partner commission balance. Available: TZS ${available.toLocaleString()}.`
      );
    }

    const [payout] = await dbTx
      .insert(affiliatePayouts)
      .values({
        affiliateId: aff.id,
        amount: amount.toFixed(2),
        currency: "TZS",
        payoutMethod: params.payoutMethod,
        payoutAccount: params.payoutAccount.trim(),
        status: "requested",
      })
      .returning();

    await dbTx.insert(auditLogs).values({
      userId: params.userId,
      action: "affiliate.payout_requested",
      entityType: "affiliate_payout",
      entityId: String(payout.id),
      details: { amount, payoutMethod: params.payoutMethod },
    });

    return payout;
  });
}
