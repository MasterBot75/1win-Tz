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
  managerNotifications,
  userProfiles,
  users,
  wallets,
  walletTransactions,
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
  initialStatus?: "pending" | "active";
  parentAffiliateCode?: string;
  contactName?: string;
  contactPhone?: string;
  platformInfo?: string;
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

  // Resolve optional parent partner for sub-partner registration (only active masters allowed!)
  let parentAffiliateId: number | null = null;
  let partnerTier: "master" | "sub_partner" = "master";
  if (params.parentAffiliateCode?.trim()) {
    const parentCodeNorm = cleanCode(params.parentAffiliateCode);
    const [parent] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.affiliateCode, parentCodeNorm))
      .limit(1);
    if (parent) {
      if (parent.status !== "active") {
        throw new Error("The recruiting parent partner account is not active.");
      }
      if (parent.userId === params.userId) {
        throw new Error("You cannot recruit yourself as a sub-partner.");
      }
      parentAffiliateId = parent.id;
      partnerTier = "sub_partner";
    }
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

  const targetStatus = params.initialStatus ?? "active";
  const applicationId = `APP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  return await db.transaction(async (tx) => {
    const [aff] = await tx
      .insert(affiliates)
      .values({
        userId: params.userId,
        parentAffiliateId,
        partnerTier,
        applicationId,
        contactName: params.contactName?.trim().slice(0, 100) || params.companyName.trim().slice(0, 80),
        contactPhone: params.contactPhone?.trim().slice(0, 40) || null,
        platformInfo: params.platformInfo?.trim().slice(0, 200) || params.trafficSource.trim().slice(0, 50),
        affiliateCode: finalCode,
        companyName: params.companyName.trim().slice(0, 80),
        websiteUrl: params.websiteUrl?.trim().slice(0, 200) || null,
        countryCode: params.countryCode,
        trafficSource: params.trafficSource.trim().slice(0, 50),
        commissionModel: params.commissionModel,
        revshareRate: defaults.revshareRate.toFixed(2),
        cpaAmountTzs: defaults.cpaAmountTzs.toFixed(2),
        cpaMinDepositTzs: defaults.cpaMinDepositTzs.toFixed(2),
        status: targetStatus,
        activatedAt: targetStatus === "active" ? new Date() : null,
        payoutMethod: params.payoutMethod,
        payoutAccount: params.payoutAccount.trim().slice(0, 80),
      })
      .returning();

    // Auto-create the partner's default tracking link & promo code
    await tx.insert(affiliateLinks).values({
      affiliateId: aff.id,
      slug: cleanSlug(finalCode) || `partner-${aff.id}`,
      campaignName: "Default Main Campaign",
      campaignCode: `CMP-${String(aff.id).padStart(4, "0")}`,
      targetPath: "/",
      promoCode: finalCode,
      status: targetStatus === "active" ? "active" : "disabled",
    });

    await tx.insert(auditLogs).values({
      userId: params.userId,
      action: targetStatus === "pending" ? "affiliate.application_submitted" : "affiliate.enrolled",
      entityType: "affiliate",
      entityId: String(aff.id),
      details: {
        applicationId,
        affiliateCode: finalCode,
        partnerTier,
        parentAffiliateId,
        commissionModel: params.commissionModel,
        countryCode: params.countryCode,
        status: targetStatus,
      },
    });

    // Notify managers of new partner / sub-partner application
    await tx.insert(managerNotifications).values({
      notificationType: partnerTier === "sub_partner" ? "sub_partner_registered" : "partner_registered",
      severity: "info",
      title:
        partnerTier === "sub_partner"
          ? `New sub-partner application: ${aff.companyName}`
          : `New partner application: ${aff.companyName}`,
      message: `${applicationId} submitted from ${params.countryCode} (${params.trafficSource}). Status: ${targetStatus.toUpperCase()}.`,
      entityType: "affiliate",
      entityId: String(aff.id),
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

  const allowedPaths = new Set([
    "/",
    "/auth/register",
    "/football",
    "/live",
    "/casino",
    "/promotions",
  ]);
  const targetPath =
    params.targetPath && allowedPaths.has(params.targetPath)
      ? params.targetPath
      : "/";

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
  if (link.status && link.status !== "active") return null;

  const [aff] = await db
    .select({ status: affiliates.status })
    .from(affiliates)
    .where(eq(affiliates.id, link.affiliateId))
    .limit(1);
  if (!aff || aff.status !== "active") return null;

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
  const [acct] = await db
    .select({ isPartnerDemo: users.isPartnerDemo })
    .from(users)
    .where(eq(users.id, params.userId))
    .limit(1);
  if (acct?.isPartnerDemo) return null;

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
  currency?: string | null;
}) {
  if (params.outcome === "void") return null;
  const db = await ensureDatabaseReady();
  const [acct] = await db
    .select({ isPartnerDemo: users.isPartnerDemo })
    .from(users)
    .where(eq(users.id, params.userId))
    .limit(1);
  if (acct?.isPartnerDemo) return null;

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

    const stakeTzs = convertLocalToTzs(params.stake, params.currency);
    const payoutTzs = convertLocalToTzs(params.payout, params.currency);
    const betNgr = roundMoney(stakeTzs - payoutTzs);
    const nextStakes = roundMoney(parseFloat(ref.totalStakes) + stakeTzs);
    const nextPayouts = roundMoney(parseFloat(ref.totalPayouts) + payoutTzs);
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

function convertLocalToTzs(amount: number, currency?: string | null): number {
  const c = (currency || "TZS").toUpperCase();
  if (c === "KES") return roundMoney(amount / 0.05);
  if (c === "UGX") return roundMoney(amount / 1.42);
  return roundMoney(amount);
}

/**
 * Idempotently syncs all real-wallet casino game rounds (`wallet_transactions`)
 * for an affiliate's referred players into `affiliate_commissions` (50% / configured RevShare).
 * - Includes EVERY casino game (all non-sportsbook `bet_stake`, `bet_payout`, `bet_void_refund` rows).
 * - Strictly excludes demo wallets (`wallet_type = 'demo'`) and partner demo accounts.
 * - Uses `ON CONFLICT (idempotency_key) DO NOTHING` so concurrent calls can never double-count.
 */
export async function syncCasinoRevShareForAffiliate(affiliateId: number): Promise<number> {
  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select({
      id: affiliates.id,
      status: affiliates.status,
      commissionModel: affiliates.commissionModel,
      revshareRate: affiliates.revshareRate,
    })
    .from(affiliates)
    .where(eq(affiliates.id, affiliateId))
    .limit(1);

  if (!aff || aff.status !== "active") return 0;
  const supportsRevShare = aff.commissionModel === "revshare" || aff.commissionModel === "hybrid";
  const rate = parseFloat(aff.revshareRate);
  if (!supportsRevShare || !Number.isFinite(rate) || rate <= 0) return 0;

  let totalSynced = 0;
  // Sync up to 5 batches of 500 (= 2,500 tx) so high-volume players catch up cleanly
  for (let batch = 0; batch < 5; batch += 1) {
    const unsynced = await db.execute(
      sql`SELECT wt.id AS tx_id,
                 wt.tx_type,
                 wt.amount,
                 wt.reference_type,
                 wt.created_at,
                 w.currency,
                 ar.id AS referral_id
          FROM wallet_transactions wt
          INNER JOIN wallets w ON w.id = wt.wallet_id
          INNER JOIN users u ON u.id = wt.user_id
          INNER JOIN affiliate_referrals ar ON ar.referred_user_id = wt.user_id
          WHERE ar.affiliate_id = ${affiliateId}
            AND w.wallet_type = 'real'
            AND u.is_partner_demo = FALSE
            AND wt.tx_type IN ('bet_stake', 'bet_payout', 'bet_void_refund')
            AND COALESCE(wt.reference_type, '') NOT IN ('bet', 'settlement', 'cashout', 'affiliate_payout', 'deposit', 'withdrawal')
            AND NOT EXISTS (
              SELECT 1
              FROM affiliate_commissions ac
              WHERE ac.idempotency_key = ('revshare:casino_tx:' || wt.id::text)
            )
          ORDER BY wt.id ASC
          LIMIT 500`
    );

    const rows = unsynced.rows as Array<{
      tx_id: number | string;
      tx_type: string;
      amount: string;
      reference_type: string | null;
      created_at: string | Date;
      currency: string;
      referral_id: number | string;
    }>;

    if (rows.length === 0) break;

    let syncedCount = 0;
    await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const refDeltas = new Map<number, { stakes: number; payouts: number; ngr: number }>();

      for (const r of rows) {
        const txId = Number(r.tx_id);
        const refId = Number(r.referral_id);
        const absLocal = Math.abs(parseFloat(r.amount || "0"));
        if (!Number.isFinite(absLocal) || absLocal <= 0) continue;

        const absTzs = convertLocalToTzs(absLocal, r.currency);
        const isStake = r.tx_type === "bet_stake";
        const isVoidRefund = r.tx_type === "bet_void_refund";
        // Stake increases house NGR (+stake); payout decreases NGR (-payout); void refund reverses stake (-refund)
        const ngrDelta = isStake ? absTzs : -absTzs;
        const commAmount = roundMoney((ngrDelta * rate) / 100);
        const idemKey = `revshare:casino_tx:${txId}`;
        const createdIso = new Date(r.created_at).toISOString();

        const inserted = await dbTx.execute(
          sql`INSERT INTO affiliate_commissions
                (affiliate_id, referral_id, commission_type, source_type, source_id, base_amount, rate_applied, commission_amount, status, idempotency_key, created_at)
              VALUES
                (${affiliateId}, ${refId}, 'revshare', 'casino', ${String(txId)}, ${ngrDelta.toFixed(2)}, ${rate.toFixed(2)}, ${commAmount.toFixed(2)}, 'approved', ${idemKey}, ${createdIso}::timestamptz)
              ON CONFLICT (idempotency_key) DO NOTHING
              RETURNING id`
        );

        if (inserted.rows.length > 0) {
          syncedCount += 1;
          const cur = refDeltas.get(refId) || { stakes: 0, payouts: 0, ngr: 0 };
          if (isStake) cur.stakes = roundMoney(cur.stakes + absTzs);
          else if (isVoidRefund) cur.stakes = roundMoney(cur.stakes - absTzs);
          else cur.payouts = roundMoney(cur.payouts + absTzs);
          cur.ngr = roundMoney(cur.ngr + ngrDelta);
          refDeltas.set(refId, cur);
        }
      }

      for (const [refId, delta] of refDeltas.entries()) {
        await dbTx.execute(
          sql`UPDATE affiliate_referrals
              SET total_stakes = total_stakes + ${delta.stakes.toFixed(2)}::numeric,
                  total_payouts = total_payouts + ${delta.payouts.toFixed(2)}::numeric,
                  ngr_tzs = ngr_tzs + ${delta.ngr.toFixed(2)}::numeric
              WHERE id = ${refId}`
        );
      }
    });

    totalSynced += syncedCount;
    if (rows.length < 500 || syncedCount === 0) break;
  }

  return totalSynced;
}

export async function getAffiliateDashboardData(userId: number) {
  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, userId))
    .limit(1);
  if (!aff) return null;

  await syncCasinoRevShareForAffiliate(aff.id).catch((err) => {
    console.error("[affiliates/syncCasinoRevShare]", err);
  });

  const [
    links,
    referrals,
    commissions,
    payouts,
    refAggRes,
    commAggRes,
    payoutAggRes,
    depAggRes,
    dailyRefRes,
    dailyDepRes,
    dailyCommRes,
    betCountRes,
  ] = await Promise.all([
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
    // Exact full-table SQL aggregates (never truncated by table preview limits!)
    db.execute(
      sql`SELECT
            COUNT(*)::int AS total_registrations,
            COUNT(*) FILTER (WHERE first_deposit_at IS NOT NULL)::int AS total_ftds,
            COUNT(*) FILTER (WHERE cpa_paid = TRUE)::int AS qualified_cpas,
            COALESCE(SUM(total_deposits), 0) AS total_deposits,
            COALESCE(SUM(total_stakes), 0) AS total_stakes,
            COALESCE(SUM(total_payouts), 0) AS total_payouts,
            COALESCE(SUM(ngr_tzs), 0) AS total_ngr
          FROM affiliate_referrals
          WHERE affiliate_id = ${aff.id}`
    ),
    db.execute(
      sql`SELECT
            COALESCE(SUM(commission_amount) FILTER (WHERE commission_type = 'revshare' AND status <> 'reversed'), 0) AS revshare_earned,
            COALESCE(SUM(commission_amount) FILTER (WHERE commission_type = 'cpa' AND status <> 'reversed'), 0) AS cpa_earned
          FROM affiliate_commissions
          WHERE affiliate_id = ${aff.id}`
    ),
    db.execute(
      sql`SELECT
            COALESCE(SUM(amount) FILTER (WHERE status IN ('requested', 'approved', 'paid')), 0) AS committed_payouts,
            COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid_out
          FROM affiliate_payouts
          WHERE affiliate_id = ${aff.id}`
    ),
    db.execute(
      sql`SELECT
            COUNT(*)::int AS dep_count,
            COALESCE(SUM(
              CASE w.currency
                WHEN 'KES' THEN wt.amount / 0.05
                WHEN 'UGX' THEN wt.amount / 1.42
                ELSE wt.amount
              END
            ), 0) AS dep_sum_tzs
          FROM wallet_transactions wt
          INNER JOIN wallets w ON w.id = wt.wallet_id
          INNER JOIN users u ON u.id = wt.user_id
          INNER JOIN affiliate_referrals ar ON ar.referred_user_id = wt.user_id
          WHERE ar.affiliate_id = ${aff.id}
            AND w.wallet_type = 'real'
            AND u.is_partner_demo = FALSE
            AND wt.tx_type IN ('snippe_deposit', 'deposit')
            AND wt.amount > 0`
    ),
    db.execute(
      sql`SELECT
            TO_CHAR(registered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
            COUNT(*)::int AS regs,
            COUNT(*) FILTER (WHERE first_deposit_at IS NOT NULL)::int AS regs_with_ftd
          FROM affiliate_referrals
          WHERE affiliate_id = ${aff.id}
            AND registered_at >= NOW() - INTERVAL '32 days'
          GROUP BY 1`
    ),
    db.execute(
      sql`SELECT
            TO_CHAR(wt.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
            COUNT(*)::int AS dep_count,
            COALESCE(SUM(
              CASE w.currency
                WHEN 'KES' THEN wt.amount / 0.05
                WHEN 'UGX' THEN wt.amount / 1.42
                ELSE wt.amount
              END
            ), 0) AS dep_sum_tzs
          FROM wallet_transactions wt
          INNER JOIN wallets w ON w.id = wt.wallet_id
          INNER JOIN users u ON u.id = wt.user_id
          INNER JOIN affiliate_referrals ar ON ar.referred_user_id = wt.user_id
          WHERE ar.affiliate_id = ${aff.id}
            AND w.wallet_type = 'real'
            AND u.is_partner_demo = FALSE
            AND wt.tx_type IN ('snippe_deposit', 'deposit')
            AND wt.amount > 0
            AND wt.created_at >= NOW() - INTERVAL '32 days'
          GROUP BY 1`
    ),
    db.execute(
      sql`SELECT
            TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
            COALESCE(SUM(commission_amount), 0) AS income_tzs,
            COALESCE(SUM(base_amount) FILTER (WHERE commission_type = 'revshare'), 0) AS ngr_tzs,
            COUNT(*) FILTER (WHERE commission_type = 'revshare' AND (source_type = 'settlement' OR (source_type = 'casino' AND base_amount > 0)))::int AS bet_count
          FROM affiliate_commissions
          WHERE affiliate_id = ${aff.id}
            AND status <> 'reversed'
            AND created_at >= NOW() - INTERVAL '32 days'
          GROUP BY 1`
    ),
    db.execute(
      sql`SELECT COUNT(*)::int AS total_bets
          FROM affiliate_commissions
          WHERE affiliate_id = ${aff.id}
            AND status <> 'reversed'
            AND commission_type = 'revshare'
            AND (source_type = 'settlement' OR (source_type = 'casino' AND base_amount > 0))`
    ),
  ]);

  const refAgg = (refAggRes.rows[0] || {}) as Record<string, string | number | undefined>;
  const commAgg = (commAggRes.rows[0] || {}) as Record<string, string | number | undefined>;
  const payoutAgg = (payoutAggRes.rows[0] || {}) as Record<string, string | number | undefined>;
  const depAgg = (depAggRes.rows[0] || {}) as Record<string, string | number | undefined>;
  const betAgg = (betCountRes.rows[0] || {}) as { total_bets?: number };

  const totalClicks = links.reduce((sum, l) => sum + l.clicksCount, 0);
  const totalRegistrations = Number(refAgg.total_registrations || 0);
  const totalFtds = Number(refAgg.total_ftds || 0);
  const qualifiedCpas = Number(refAgg.qualified_cpas || 0);
  const totalStakes = roundMoney(parseFloat(String(refAgg.total_stakes || "0")));
  const totalPayouts = roundMoney(parseFloat(String(refAgg.total_payouts || "0")));
  const totalNgr = roundMoney(parseFloat(String(refAgg.total_ngr || "0")));
  const refDepositTotal = roundMoney(parseFloat(String(refAgg.total_deposits || "0")));
  const ledgerDepCount = Number(depAgg.dep_count || 0);
  const ledgerDepSum = roundMoney(parseFloat(String(depAgg.dep_sum_tzs || "0")));
  const totalDepositAmount = Math.max(refDepositTotal, ledgerDepSum);
  const numberOfDeposits = Math.max(totalFtds, ledgerDepCount);
  const repeatedDeposits = Math.max(0, numberOfDeposits - totalFtds);
  const numberOfBets = Number(betAgg.total_bets || 0);

  const revshareEarned = roundMoney(parseFloat(String(commAgg.revshare_earned || "0")));
  const cpaEarned = roundMoney(parseFloat(String(commAgg.cpa_earned || "0")));
  const totalEarned = roundMoney(revshareEarned + cpaEarned);

  const committedPayouts = roundMoney(parseFloat(String(payoutAgg.committed_payouts || "0")));
  const paidOut = roundMoney(parseFloat(String(payoutAgg.paid_out || "0")));
  const availableBalance = roundMoney(totalEarned - committedPayouts);

  const avgIncomePerPlayer =
    totalRegistrations > 0 ? roundMoney(totalEarned / totalRegistrations) : 0;
  const click2RegPct =
    totalClicks > 0 ? Math.min(100, Math.round((totalRegistrations / totalClicks) * 1000) / 10) : 0;
  const reg2DepPct =
    totalRegistrations > 0 ? Math.min(100, Math.round((totalFtds / totalRegistrations) * 1000) / 10) : 0;

  // Build 31-day daily analytics series from real full SQL aggregates
  const today = new Date();
  const buckets = new Map<
    string,
    {
      dateKey: string;
      label: string;
      clicks: number;
      registrations: number;
      firstDeposits: number;
      numberOfDeposits: number;
      repeatedDeposits: number;
      numberOfBets: number;
      ngrTzs: number;
      incomeTzs: number;
      depositAmountTzs: number;
    }
  >();
  for (let offset = 30; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    const label = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.set(key, {
      dateKey: key,
      label,
      clicks: 0,
      registrations: 0,
      firstDeposits: 0,
      numberOfDeposits: 0,
      repeatedDeposits: 0,
      numberOfBets: 0,
      ngrTzs: 0,
      incomeTzs: 0,
      depositAmountTzs: 0,
    });
  }

  for (const r of dailyRefRes.rows as Array<{ day_key: string; regs: number }>) {
    const rb = buckets.get(r.day_key);
    if (rb) rb.registrations += Number(r.regs || 0);
  }

  // Bucket FTDs accurately on first_deposit_at date (full query across last 32 days)
  const dailyFtdRes = await db.execute(
    sql`SELECT
          TO_CHAR(first_deposit_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day_key,
          COUNT(*)::int AS ftds
        FROM affiliate_referrals
        WHERE affiliate_id = ${aff.id}
          AND first_deposit_at IS NOT NULL
          AND first_deposit_at >= NOW() - INTERVAL '32 days'
        GROUP BY 1`
  );
  for (const f of dailyFtdRes.rows as Array<{ day_key: string; ftds: number }>) {
    const fb = buckets.get(f.day_key);
    if (fb) fb.firstDeposits += Number(f.ftds || 0);
  }

  for (const dep of dailyDepRes.rows as Array<{ day_key: string; dep_count: number; dep_sum_tzs: string }>) {
    const dbk = buckets.get(dep.day_key);
    if (dbk) {
      const cnt = Number(dep.dep_count || 0);
      dbk.numberOfDeposits = cnt;
      dbk.depositAmountTzs = roundMoney(parseFloat(String(dep.dep_sum_tzs || "0")));
      dbk.repeatedDeposits = Math.max(0, cnt - dbk.firstDeposits);
    }
  }

  for (const c of dailyCommRes.rows as Array<{ day_key: string; income_tzs: string; ngr_tzs: string; bet_count: number }>) {
    const cb = buckets.get(c.day_key);
    if (cb) {
      cb.incomeTzs = roundMoney(parseFloat(String(c.income_tzs || "0")));
      cb.ngrTzs = roundMoney(parseFloat(String(c.ngr_tzs || "0")));
      cb.numberOfBets = Number(c.bet_count || 0);
    }
  }

  // Attribute recorded link clicks to each link's created date bucket (or today if older)
  const todayKey = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;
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
      totalStakes,
      totalPayouts,
      totalNgr,
      totalDepositAmount,
      numberOfDeposits,
      repeatedDeposits,
      numberOfBets,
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
  const isGamingAccount = params.payoutMethod === "gaming_account";
  const amount = roundMoney(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Enter a valid positive withdrawal amount.");
  }
  if (!isGamingAccount && amount < AFFILIATE_MIN_PAYOUT_TZS) {
    throw new Error(`Minimum partner payout is TZS ${AFFILIATE_MIN_PAYOUT_TZS.toLocaleString()}.`);
  }

  const db = await ensureDatabaseReady();

  // Sync latest real-wallet casino wins & losses BEFORE checking withdrawable balance
  const [preAff] = await db
    .select({ id: affiliates.id })
    .from(affiliates)
    .where(eq(affiliates.userId, params.userId))
    .limit(1);
  if (preAff) {
    await syncCasinoRevShareForAffiliate(preAff.id).catch(() => {});
  }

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
      comms
        .filter((c) => c.status !== "reversed")
        .reduce((s, c) => s + parseFloat(c.amount), 0)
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

    const available = roundMoney(totalEarned - committed);
    if (available < 0) {
      throw new Error(
        `Negative partner commission balance (-TZS ${Math.abs(available).toLocaleString()}). Withdrawals are unavailable until balance returns above TZS 0.`
      );
    }
    if (amount > available) {
      throw new Error(
        `Insufficient partner commission balance. Available: TZS ${available.toLocaleString()}.`
      );
    }

    const now = new Date();
    let targetPlayerUser:
      | { id: number; email: string; status: string; isPartnerDemo: boolean }
      | undefined;
    let normalizedPayoutAccount = params.payoutAccount.trim();

    if (isGamingAccount) {
      const targetEmail = params.payoutAccount.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        throw new Error("Enter a valid 1win player account email address.");
      }

      const [senderUser] = await dbTx
        .select({ id: users.id, email: users.email, isPartnerDemo: users.isPartnerDemo })
        .from(users)
        .where(eq(users.id, params.userId))
        .limit(1);

      const [foundTarget] = await dbTx
        .select({
          id: users.id,
          email: users.email,
          status: users.status,
          isPartnerDemo: users.isPartnerDemo,
        })
        .from(users)
        .where(eq(users.email, targetEmail))
        .limit(1);

      if (!foundTarget) {
        throw new Error("No 1win player account found for that email address.");
      }
      if (foundTarget.status === "suspended") {
        throw new Error("That player account is suspended and cannot receive transfers.");
      }
      if (senderUser?.isPartnerDemo && foundTarget.id !== senderUser.id) {
        throw new Error("Partner demo accounts cannot transfer funds to another player account.");
      }
      if (!senderUser?.isPartnerDemo && foundTarget.isPartnerDemo) {
        throw new Error("Cannot transfer partner commission to a demo account.");
      }

      targetPlayerUser = foundTarget;
      normalizedPayoutAccount = foundTarget.email;
    }

    const [payout] = await dbTx
      .insert(affiliatePayouts)
      .values({
        affiliateId: aff.id,
        amount: amount.toFixed(2),
        currency: "TZS",
        payoutMethod: params.payoutMethod,
        payoutAccount: normalizedPayoutAccount,
        status: isGamingAccount ? "paid" : "requested",
        processedAt: isGamingAccount ? now : null,
      })
      .returning();

    // Instant atomic transfer into the specified 1win gaming (player) account wallet
    if (isGamingAccount && targetPlayerUser) {
      const walletType = targetPlayerUser.isPartnerDemo ? "demo" : "real";

      const [prof] = await dbTx
        .select({ currency: userProfiles.currency })
        .from(userProfiles)
        .where(eq(userProfiles.userId, targetPlayerUser.id))
        .limit(1);
      const targetCurr = "TZS"; // Partner ledger is stored in TZS
      let [wallet] = await dbTx
        .select()
        .from(wallets)
        .where(
          and(
            eq(wallets.userId, targetPlayerUser.id),
            eq(wallets.walletType, walletType),
            eq(wallets.currency, targetCurr)
          )
        )
        .limit(1);

      if (!wallet) {
        const [createdW] = await dbTx
          .insert(wallets)
          .values({
            userId: targetPlayerUser.id,
            walletType,
            currency: targetCurr,
            balance: "0.00",
          })
          .returning();
        wallet = createdW;
      }

      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${wallet.id} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      const before = roundMoney(parseFloat(wRow.balance));
      const after = roundMoney(before + amount);

      await dbTx
        .update(wallets)
        .set({ balance: after.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId: targetPlayerUser.id,
        txType: "affiliate_payout",
        amount: amount.toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "affiliate_payout",
        referenceId: String(payout.id),
        idempotencyKey: `aff_payout_gaming_${payout.id}`,
        description: `Partner commission transferred to gaming account (${targetPlayerUser.email})`,
        metadata: {
          affiliateId: aff.id,
          payoutId: payout.id,
          sourcePartnerUserId: params.userId,
          targetEmail: targetPlayerUser.email,
          preferredProfileCurrency: prof?.currency || "TZS",
        },
      });
    }

    await dbTx.insert(auditLogs).values({
      userId: params.userId,
      action: isGamingAccount ? "affiliate.payout_to_gaming_account" : "affiliate.payout_requested",
      entityType: "affiliate_payout",
      entityId: String(payout.id),
      details: { amount, payoutMethod: params.payoutMethod, payoutAccount: params.payoutAccount },
    });

    return payout;
  });
}
