import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliatePayouts,
  affiliateReferrals,
  affiliates,
  bets,
  walletTransactions,
} from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { logManagerAction, requireManager } from "@/lib/manager/guard";
import { inWindow, resolveDateWindow } from "@/lib/manager/date-range";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.finance.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const partnerIdParam = Number(url.searchParams.get("partnerId") || 0);
  const countryFilter = (url.searchParams.get("country") || "all").toUpperCase();
  const window = resolveDateWindow(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  const db = await ensureDatabaseReady();
  const [affRows, refRows, commRows, payoutRows, txRows, betRows] = await Promise.all([
    db.select().from(affiliates),
    db.select().from(affiliateReferrals),
    db.select().from(affiliateCommissions).orderBy(desc(affiliateCommissions.createdAt)).limit(100),
    db
      .select({
        id: affiliatePayouts.id,
        affiliateId: affiliatePayouts.affiliateId,
        companyName: affiliates.companyName,
        affiliateCode: affiliates.affiliateCode,
        amount: affiliatePayouts.amount,
        currency: affiliatePayouts.currency,
        payoutMethod: affiliatePayouts.payoutMethod,
        payoutAccount: affiliatePayouts.payoutAccount,
        status: affiliatePayouts.status,
        adminNotes: affiliatePayouts.adminNotes,
        requestedAt: affiliatePayouts.requestedAt,
        processedAt: affiliatePayouts.processedAt,
      })
      .from(affiliatePayouts)
      .innerJoin(affiliates, eq(affiliatePayouts.affiliateId, affiliates.id))
      .orderBy(desc(affiliatePayouts.requestedAt))
      .limit(80),
    db
      .select({
        userId: walletTransactions.userId,
        txType: walletTransactions.txType,
        amount: walletTransactions.amount,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions),
    db
      .select({
        userId: bets.userId,
        stake: bets.stake,
        payout: bets.payout,
        status: bets.status,
        placedAt: bets.placedAt,
        settledAt: bets.settledAt,
      })
      .from(bets),
  ]);

  const scopedRefs = refRows.filter((r) => {
    if (partnerIdParam > 0 && r.affiliateId !== partnerIdParam) return false;
    if (countryFilter !== "ALL" && r.countryCode !== countryFilter) return false;
    return true;
  });
  const scopedUserIds = new Set(scopedRefs.map((r) => r.referredUserId));

  let totalDeposits = 0;
  let totalWithdrawals = 0;
  for (const tx of txRows) {
    if (!scopedUserIds.has(tx.userId)) continue;
    if (!inWindow(tx.createdAt, window.start, window.end)) continue;
    const amt = Math.abs(parseFloat(tx.amount || "0"));
    if (tx.txType === "deposit" || tx.txType === "snippe_deposit") totalDeposits += amt;
    if (tx.txType === "withdrawal" || tx.txType === "snippe_withdrawal") totalWithdrawals += amt;
  }

  let turnover = 0;
  let settledStakes = 0;
  let settledPayouts = 0;
  for (const b of betRows) {
    if (!scopedUserIds.has(b.userId)) continue;
    if (b.status === "void" || b.status === "cancelled") continue;
    const s = parseFloat(b.stake || "0");
    if (inWindow(b.placedAt, window.start, window.end)) turnover += s;
    if (
      (b.status === "won" || b.status === "lost" || b.status === "cashed_out") &&
      inWindow(b.settledAt ?? b.placedAt, window.start, window.end)
    ) {
      settledStakes += s;
      settledPayouts += parseFloat(b.payout || "0");
    }
  }

  const ggr = roundMoney(settledStakes - settledPayouts);
  const ngr = ggr;

  const commByAff = new Map<number, number>();
  let totalCommissions = 0;
  for (const c of commRows) {
    if (c.status === "reversed") continue;
    if (partnerIdParam > 0 && c.affiliateId !== partnerIdParam) continue;
    if (!inWindow(c.createdAt, window.start, window.end)) continue;
    const amt = parseFloat(c.commissionAmount || "0");
    totalCommissions += amt;
    commByAff.set(c.affiliateId, (commByAff.get(c.affiliateId) || 0) + amt);
  }

  const partnerBreakdown = affRows
    .map((a) => {
      const pRefs = refRows.filter((r) => r.affiliateId === a.id);
      const deposits = pRefs.reduce((s, r) => s + parseFloat(r.totalDeposits || "0"), 0);
      const stakes = pRefs.reduce((s, r) => s + parseFloat(r.totalStakes || "0"), 0);
      const pNgr = pRefs.reduce((s, r) => s + parseFloat(r.ngrTzs || "0"), 0);
      return {
        id: a.id,
        affiliateCode: a.affiliateCode,
        companyName: a.companyName,
        partnerTier: a.partnerTier,
        countryCode: a.countryCode,
        status: a.status,
        deposits: roundMoney(deposits),
        turnover: roundMoney(stakes),
        ngr: roundMoney(pNgr),
        commissions: roundMoney(commByAff.get(a.id) || 0),
      };
    })
    .filter((p) => {
      if (partnerIdParam > 0 && p.id !== partnerIdParam) return false;
      if (countryFilter !== "ALL" && p.countryCode !== countryFilter) return false;
      return true;
    })
    .sort((a, b) => b.ngr - a.ngr || b.deposits - a.deposits);

  return NextResponse.json({
    range: window.label,
    formula: {
      ggr: "Settled Stakes − Settled Payouts (excluding voided/cancelled bets)",
      ngr: "GGR − Bonus Credits & Reversed Transactions",
      note: "Deposits are tracked separately and never treated as gaming revenue.",
    },
    summary: {
      totalDeposits: roundMoney(totalDeposits),
      totalWithdrawals: roundMoney(totalWithdrawals),
      bettingTurnover: roundMoney(turnover),
      settledStakes: roundMoney(settledStakes),
      settledPayouts: roundMoney(settledPayouts),
      eligibleGgr: ggr,
      eligibleNgr: ngr,
      totalCommissions: roundMoney(totalCommissions),
    },
    partnerBreakdown,
    payouts: payoutRows.map((p) => ({ ...p, amount: parseFloat(p.amount) })),
    partnersList: affRows.map((a) => ({
      id: a.id,
      companyName: a.companyName,
      affiliateCode: a.affiliateCode,
    })),
  });
}

const payoutActionSchema = z.object({
  payoutId: z.number().int().positive(),
  status: z.enum(["approved", "paid", "rejected"]),
  adminNotes: z.string().trim().max(240).optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.finance.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = payoutActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payout action." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  await db
    .update(affiliatePayouts)
    .set({
      status: parsed.data.status,
      adminNotes: parsed.data.adminNotes || null,
      processedAt: new Date(),
    })
    .where(eq(affiliatePayouts.id, parsed.data.payoutId));

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.payout.processed",
    targetType: "affiliate_payout",
    targetId: String(parsed.data.payoutId),
    summary: `Processed partner payout #${parsed.data.payoutId} → ${parsed.data.status}`,
    afterState: parsed.data,
    req,
  });

  return NextResponse.json({ ok: true });
}
