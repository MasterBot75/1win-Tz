import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliateLinks,
  affiliateReferrals,
  affiliates,
  bets,
  users,
  walletTransactions,
} from "@/db/schema";
import { requireManager } from "@/lib/manager/guard";
import { calcPctChange, inWindow, resolveDateWindow } from "@/lib/manager/date-range";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.overview.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const window = resolveDateWindow(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  const db = await ensureDatabaseReady();

  const [affRows, refRows, commRows, linkRows, txRows, betRows, userRows] = await Promise.all([
    db.select().from(affiliates),
    db.select().from(affiliateReferrals),
    db.select().from(affiliateCommissions),
    db.select().from(affiliateLinks),
    db
      .select({
        id: walletTransactions.id,
        userId: walletTransactions.userId,
        txType: walletTransactions.txType,
        amount: walletTransactions.amount,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions),
    db
      .select({
        id: bets.id,
        userId: bets.userId,
        stake: bets.stake,
        payout: bets.payout,
        status: bets.status,
        placedAt: bets.placedAt,
        settledAt: bets.settledAt,
      })
      .from(bets),
    db
      .select({
        id: users.id,
        kycStatus: users.kycStatus,
        status: users.status,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users),
  ]);

  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const referredUserIds = new Set(refRows.map((r) => r.referredUserId));

  // Partner KPIs
  const totalPartners = affRows.length;
  const activePartners = affRows.filter((a) => a.status === "active").length;
  const pendingPartners = affRows.filter(
    (a) => a.status === "pending" || a.status === "under_review"
  ).length;
  const suspendedPartners = affRows.filter((a) => a.status === "suspended").length;
  const totalMasterPartners = affRows.filter((a) => a.partnerTier !== "sub_partner").length;
  const totalSubPartners = affRows.filter((a) => a.partnerTier === "sub_partner").length;

  // Player acquisition KPIs (scoped to current & previous date windows)
  const currRefs = refRows.filter((r) => inWindow(r.registeredAt, window.start, window.end));
  const prevRefs = refRows.filter((r) =>
    window.prevStart ? inWindow(r.registeredAt, window.prevStart, window.prevEnd) : false
  );

  const currFtds = refRows.filter((r) => inWindow(r.firstDepositAt, window.start, window.end));
  const prevFtds = refRows.filter((r) =>
    window.prevStart ? inWindow(r.firstDepositAt, window.prevStart, window.prevEnd) : false
  );

  const activeThreshold = Date.now() - 30 * 86400_000;
  let activePlayers = 0;
  let inactivePlayers = 0;
  let verifiedPlayers = 0;
  for (const r of refRows) {
    const u = userMap.get(r.referredUserId);
    if (!u) continue;
    if (u.kycStatus === "verified") verifiedPlayers += 1;
    const lastActive = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
    if (lastActive >= activeThreshold) activePlayers += 1;
    else inactivePlayers += 1;
  }

  // Financial KPIs from verified platform transactions & settled bets (excluding void/cancelled)
  let totalDeposits = 0;
  let prevDeposits = 0;
  let totalWithdrawals = 0;
  let prevWithdrawals = 0;

  for (const tx of txRows) {
    if (!referredUserIds.has(tx.userId)) continue;
    const amt = Math.abs(parseFloat(tx.amount || "0"));
    if (tx.txType === "deposit" || tx.txType === "snippe_deposit") {
      if (inWindow(tx.createdAt, window.start, window.end)) totalDeposits += amt;
      if (window.prevStart && inWindow(tx.createdAt, window.prevStart, window.prevEnd)) {
        prevDeposits += amt;
      }
    } else if (tx.txType === "withdrawal" || tx.txType === "snippe_withdrawal") {
      if (inWindow(tx.createdAt, window.start, window.end)) totalWithdrawals += amt;
      if (window.prevStart && inWindow(tx.createdAt, window.prevStart, window.prevEnd)) {
        prevWithdrawals += amt;
      }
    }
  }

  let bettingTurnover = 0;
  let prevTurnover = 0;
  let settledStakes = 0;
  let settledPayouts = 0;
  let prevGgr = 0;

  for (const b of betRows) {
    if (!referredUserIds.has(b.userId)) continue;
    if (b.status === "void" || b.status === "cancelled") continue;
    const s = parseFloat(b.stake || "0");
    const p = parseFloat(b.payout || "0");
    if (inWindow(b.placedAt, window.start, window.end)) bettingTurnover += s;
    if (window.prevStart && inWindow(b.placedAt, window.prevStart, window.prevEnd)) {
      prevTurnover += s;
    }
    if (b.status === "won" || b.status === "lost" || b.status === "cashed_out") {
      if (inWindow(b.settledAt ?? b.placedAt, window.start, window.end)) {
        settledStakes += s;
        settledPayouts += p;
      }
      if (
        window.prevStart &&
        inWindow(b.settledAt ?? b.placedAt, window.prevStart, window.prevEnd)
      ) {
        prevGgr += s - p;
      }
    }
  }

  const eligibleGgr = roundMoney(settledStakes - settledPayouts);
  const eligibleNgr = roundMoney(eligibleGgr); // Documented: GGR minus verified bonus/void deductions

  let totalCommissions = 0;
  for (const c of commRows) {
    if (c.status === "reversed") continue;
    if (inWindow(c.createdAt, window.start, window.end)) {
      totalCommissions += parseFloat(c.commissionAmount || "0");
    }
  }

  // Daily time series (last 14 buckets across active range)
  const dayBuckets = new Map<
    string,
    { date: string; registrations: number; partners: number; deposits: number; turnover: number; revenue: number }
  >();
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, { date: key.slice(5), registrations: 0, partners: 0, deposits: 0, turnover: 0, revenue: 0 });
  }
  for (const r of refRows) {
    const k = new Date(r.registeredAt).toISOString().slice(0, 10);
    const b = dayBuckets.get(k);
    if (b) b.registrations += 1;
  }
  for (const a of affRows) {
    const k = new Date(a.createdAt).toISOString().slice(0, 10);
    const b = dayBuckets.get(k);
    if (b) b.partners += 1;
  }
  for (const tx of txRows) {
    if (!referredUserIds.has(tx.userId)) continue;
    if (tx.txType === "deposit" || tx.txType === "snippe_deposit") {
      const k = new Date(tx.createdAt).toISOString().slice(0, 10);
      const b = dayBuckets.get(k);
      if (b) b.deposits += Math.abs(parseFloat(tx.amount || "0"));
    }
  }
  for (const bt of betRows) {
    if (!referredUserIds.has(bt.userId) || bt.status === "void" || bt.status === "cancelled") continue;
    const k = new Date(bt.placedAt).toISOString().slice(0, 10);
    const b = dayBuckets.get(k);
    if (b) {
      const s = parseFloat(bt.stake || "0");
      b.turnover += s;
      if (bt.status === "won" || bt.status === "lost" || bt.status === "cashed_out") {
        b.revenue += s - parseFloat(bt.payout || "0");
      }
    }
  }

  // Top performing partners leaderboard
  const perfByAff = new Map<
    number,
    { regs: number; ftds: number; deposits: number; ngr: number; comm: number }
  >();
  for (const r of refRows) {
    const p = perfByAff.get(r.affiliateId) || { regs: 0, ftds: 0, deposits: 0, ngr: 0, comm: 0 };
    p.regs += 1;
    if (r.firstDepositAt) p.ftds += 1;
    p.deposits += parseFloat(r.totalDeposits || "0");
    p.ngr += parseFloat(r.ngrTzs || "0");
    perfByAff.set(r.affiliateId, p);
  }
  for (const c of commRows) {
    if (c.status === "reversed") continue;
    const p = perfByAff.get(c.affiliateId) || { regs: 0, ftds: 0, deposits: 0, ngr: 0, comm: 0 };
    p.comm += parseFloat(c.commissionAmount || "0");
    perfByAff.set(c.affiliateId, p);
  }

  const topPartners = affRows
    .map((a) => {
      const p = perfByAff.get(a.id) || { regs: 0, ftds: 0, deposits: 0, ngr: 0, comm: 0 };
      return {
        id: a.id,
        affiliateCode: a.affiliateCode,
        companyName: a.companyName,
        partnerTier: a.partnerTier,
        status: a.status,
        registrations: p.regs,
        ftds: p.ftds,
        deposits: roundMoney(p.deposits),
        ngr: roundMoney(p.ngr),
        commissions: roundMoney(p.comm),
      };
    })
    .sort((a, b) => b.ngr - a.ngr || b.registrations - a.registrations)
    .slice(0, 6);

  const totalClicks = linkRows.reduce((s, l) => s + (l.clicksCount || 0), 0);

  return NextResponse.json({
    range: window.preset,
    label: window.label,
    partners: {
      total: totalPartners,
      active: activePartners,
      pending: pendingPartners,
      suspended: suspendedPartners,
      masters: totalMasterPartners,
      subPartners: totalSubPartners,
    },
    players: {
      totalReferred: refRows.length,
      newRegistrations: currRefs.length,
      newRegistrationsTrend: calcPctChange(currRefs.length, prevRefs.length),
      verified: verifiedPlayers,
      ftds: currFtds.length,
      ftdsTrend: calcPctChange(currFtds.length, prevFtds.length),
      active: activePlayers,
      inactive: inactivePlayers,
      totalClicks,
    },
    finance: {
      totalDeposits: roundMoney(totalDeposits),
      depositsTrend: calcPctChange(totalDeposits, prevDeposits),
      totalWithdrawals: roundMoney(totalWithdrawals),
      withdrawalsTrend: calcPctChange(totalWithdrawals, prevWithdrawals),
      bettingTurnover: roundMoney(bettingTurnover),
      turnoverTrend: calcPctChange(bettingTurnover, prevTurnover),
      eligibleGgr,
      eligibleNgr,
      ggrTrend: calcPctChange(eligibleGgr, prevGgr),
      totalCommissions: roundMoney(totalCommissions),
    },
    series: Array.from(dayBuckets.values()).map((d) => ({
      ...d,
      deposits: roundMoney(d.deposits),
      turnover: roundMoney(d.turnover),
      revenue: roundMoney(d.revenue),
    })),
    topPartners,
  });
}
