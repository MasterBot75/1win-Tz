import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateLinks,
  affiliateReferrals,
  affiliates,
  bets,
  userProfiles,
  users,
  walletTransactions,
} from "@/db/schema";
import { requireManager } from "@/lib/manager/guard";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.players.investigate");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const rawQuery = (url.searchParams.get("q") || "").trim();
  if (!rawQuery) {
    return NextResponse.json({ found: false, message: "Enter Player Account ID" });
  }

  // Strip optional "ID" prefix / spaces (e.g. "ID 317900005" -> "317900005")
  const normalizedQuery = rawQuery.replace(/^id[\s:#-]*/i, "").trim();
  const compactDigits = normalizedQuery.replace(/[\s-]/g, "");

  const db = await ensureDatabaseReady();
  const maybeNumeric = /^\d+$/.test(compactDigits) ? Number(compactDigits) : -1;
  // Decode 1win display account IDs formatted as `31790${String(user.id).padStart(4, "0")}`
  const displayIdMatch = /^31790(\d{4,})$/.exec(compactDigits);
  const decodedDisplayUserId = displayIdMatch ? Number(displayIdMatch[1]) : -1;

  const conditions = [
    eq(users.publicId, normalizedQuery),
    eq(users.username, normalizedQuery),
    eq(users.email, normalizedQuery.toLowerCase()),
  ];
  if (maybeNumeric > 0 && maybeNumeric <= 2147483647) {
    conditions.push(eq(users.id, maybeNumeric));
  }
  if (
    decodedDisplayUserId > 0 &&
    decodedDisplayUserId <= 2147483647 &&
    decodedDisplayUserId !== maybeNumeric
  ) {
    conditions.push(eq(users.id, decodedDisplayUserId));
  }

  const [player] = await db
    .select({
      id: users.id,
      publicId: users.publicId,
      username: users.username,
      email: users.email,
      status: users.status,
      kycStatus: users.kycStatus,
      isPartnerDemo: users.isPartnerDemo,
      demoLabel: users.demoLabel,
      emailVerifiedAt: users.emailVerifiedAt,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(or(...conditions))
    .limit(1);

  if (!player) {
    return NextResponse.json({
      found: false,
      notFound: true,
      message: "Player account not found.",
    });
  }

  const [profileRows, refRows, txRows, betRows] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.userId, player.id)).limit(1),
    db
      .select()
      .from(affiliateReferrals)
      .where(eq(affiliateReferrals.referredUserId, player.id))
      .limit(1),
    db
      .select({
        txType: walletTransactions.txType,
        amount: walletTransactions.amount,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, player.id)),
    db
      .select({
        stake: bets.stake,
        payout: bets.payout,
        status: bets.status,
        placedAt: bets.placedAt,
      })
      .from(bets)
      .where(eq(bets.userId, player.id)),
  ]);

  let totalDeposits = 0;
  let depositCount = 0;
  let totalWithdrawals = 0;
  let withdrawalCount = 0;

  for (const tx of txRows) {
    const amt = Math.abs(parseFloat(tx.amount || "0"));
    if (tx.txType === "deposit" || tx.txType === "snippe_deposit") {
      totalDeposits += amt;
      depositCount += 1;
    } else if (tx.txType === "withdrawal" || tx.txType === "snippe_withdrawal") {
      totalWithdrawals += amt;
      withdrawalCount += 1;
    }
  }

  let totalStakes = 0;
  let totalPayouts = 0;
  let settledCount = 0;
  for (const b of betRows) {
    if (b.status === "void" || b.status === "cancelled") continue;
    totalStakes += parseFloat(b.stake || "0");
    if (b.status === "won" || b.status === "lost" || b.status === "cashed_out") {
      totalPayouts += parseFloat(b.payout || "0");
      settledCount += 1;
    }
  }

  const ref = refRows[0] || null;
  let attribution: {
    status: "attributed" | "organic";
    label: string;
    partnerId: number | null;
    partnerCode: string | null;
    partnerName: string | null;
    partnerEmail: string | null;
    partnerStatus: string | null;
    referralLinkUsed: string | null;
    campaignCode: string | null;
    campaignName: string | null;
    promoCodeUsed: string | null;
    parentPartner: { id: number; companyName: string; affiliateCode: string } | null;
    firstDepositAt: string | null;
    firstDepositAmount: number;
  };

  if (!ref) {
    attribution = {
      status: "organic",
      label: "Organic / No Affiliate Attribution",
      partnerId: null,
      partnerCode: null,
      partnerName: null,
      partnerEmail: null,
      partnerStatus: null,
      referralLinkUsed: null,
      campaignCode: null,
      campaignName: null,
      promoCodeUsed: null,
      parentPartner: null,
      firstDepositAt: null,
      firstDepositAmount: 0,
    };
  } else {
    const [affRows, linkRows] = await Promise.all([
      db
        .select({
          id: affiliates.id,
          affiliateCode: affiliates.affiliateCode,
          companyName: affiliates.companyName,
          status: affiliates.status,
          parentAffiliateId: affiliates.parentAffiliateId,
          email: users.email,
        })
        .from(affiliates)
        .innerJoin(users, eq(affiliates.userId, users.id))
        .where(eq(affiliates.id, ref.affiliateId))
        .limit(1),
      ref.linkId
        ? db.select().from(affiliateLinks).where(eq(affiliateLinks.id, ref.linkId)).limit(1)
        : Promise.resolve([]),
    ]);
    const aff = affRows[0];
    const link = linkRows[0];
    const parentRows =
      aff?.parentAffiliateId
        ? await db
            .select({
              id: affiliates.id,
              companyName: affiliates.companyName,
              affiliateCode: affiliates.affiliateCode,
            })
            .from(affiliates)
            .where(eq(affiliates.id, aff.parentAffiliateId))
            .limit(1)
        : [];

    attribution = {
      status: "attributed",
      label: "Verified Affiliate Attribution",
      partnerId: aff?.id ?? ref.affiliateId,
      partnerCode: aff?.affiliateCode ?? null,
      partnerName: aff?.companyName ?? null,
      partnerEmail: aff?.email ?? null,
      partnerStatus: aff?.status ?? null,
      referralLinkUsed: link ? `/go/${link.slug}` : ref.promoCodeUsed ? `Promo: ${ref.promoCodeUsed}` : null,
      campaignCode: link?.campaignCode ?? null,
      campaignName: link?.campaignName ?? null,
      promoCodeUsed: ref.promoCodeUsed,
      parentPartner: parentRows[0] ?? null,
      firstDepositAt: ref.firstDepositAt ? new Date(ref.firstDepositAt).toISOString() : null,
      firstDepositAmount: parseFloat(ref.firstDepositAmount || "0"),
    };
  }

  return NextResponse.json({
    found: true,
    player: {
      id: player.id,
      displayId: `31790${String(player.id).padStart(4, "0")}`,
      publicId: player.publicId,
      username: player.username,
      email: player.email,
      fullName: profileRows[0]?.fullName ?? null,
      countryCode: profileRows[0]?.countryCode ?? "TZ",
      currency: profileRows[0]?.currency ?? "TZS",
      status: player.status,
      kycStatus: player.kycStatus,
      isPartnerDemo: Boolean(player.isPartnerDemo),
      demoLabel: player.demoLabel ?? null,
      emailVerified: Boolean(player.emailVerifiedAt),
      registeredAt: player.createdAt,
      lastLoginAt: player.lastLoginAt,
    },
    attribution,
    activity: {
      totalDeposits: roundMoney(totalDeposits),
      depositCount,
      totalWithdrawals: roundMoney(totalWithdrawals),
      withdrawalCount,
      totalBetsPlaced: betRows.length,
      settledBets: settledCount,
      bettingTurnover: roundMoney(totalStakes),
      totalPayouts: roundMoney(totalPayouts),
      ggr: roundMoney(totalStakes - totalPayouts),
    },
  });
}
