import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliateLinks,
  affiliateReferrals,
  affiliates,
  users,
} from "@/db/schema";
import { requireManager } from "@/lib/manager/guard";
import { calcPctChange } from "@/lib/manager/date-range";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.partners.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const statusFilter = (url.searchParams.get("status") || "all").toLowerCase();
  const tierFilter = (url.searchParams.get("tier") || "all").toLowerCase();
  const countryFilter = (url.searchParams.get("country") || "all").toUpperCase();

  const db = await ensureDatabaseReady();
  const [affRows, refRows, commRows, linkRows] = await Promise.all([
    db
      .select({
        id: affiliates.id,
        userId: affiliates.userId,
        applicationId: affiliates.applicationId,
        affiliateCode: affiliates.affiliateCode,
        companyName: affiliates.companyName,
        contactName: affiliates.contactName,
        contactPhone: affiliates.contactPhone,
        email: users.email,
        username: users.username,
        countryCode: affiliates.countryCode,
        trafficSource: affiliates.trafficSource,
        commissionModel: affiliates.commissionModel,
        revshareRate: affiliates.revshareRate,
        cpaAmountTzs: affiliates.cpaAmountTzs,
        partnerTier: affiliates.partnerTier,
        parentAffiliateId: affiliates.parentAffiliateId,
        status: affiliates.status,
        payoutMethod: affiliates.payoutMethod,
        createdAt: affiliates.createdAt,
        activatedAt: affiliates.activatedAt,
      })
      .from(affiliates)
      .innerJoin(users, eq(affiliates.userId, users.id))
      .orderBy(desc(affiliates.createdAt)),
    db.select().from(affiliateReferrals),
    db.select().from(affiliateCommissions),
    db.select().from(affiliateLinks),
  ]);

  const byId = new Map(affRows.map((a) => [a.id, a]));
  const subCount = new Map<number, number>();
  for (const a of affRows) {
    if (a.parentAffiliateId) {
      subCount.set(a.parentAffiliateId, (subCount.get(a.parentAffiliateId) || 0) + 1);
    }
  }

  const now = Date.now();
  const curr30Start = now - 30 * 86400_000;
  const prev30Start = now - 60 * 86400_000;

  const refAgg = new Map<
    number,
    { total: number; ftds: number; deposits: number; stakes: number; ngr: number; currRegs: number; prevRegs: number }
  >();
  for (const r of refRows) {
    const a = refAgg.get(r.affiliateId) || {
      total: 0,
      ftds: 0,
      deposits: 0,
      stakes: 0,
      ngr: 0,
      currRegs: 0,
      prevRegs: 0,
    };
    a.total += 1;
    if (r.firstDepositAt) a.ftds += 1;
    a.deposits += parseFloat(r.totalDeposits || "0");
    a.stakes += parseFloat(r.totalStakes || "0");
    a.ngr += parseFloat(r.ngrTzs || "0");
    const regTs = new Date(r.registeredAt).getTime();
    if (regTs >= curr30Start) a.currRegs += 1;
    else if (regTs >= prev30Start && regTs < curr30Start) a.prevRegs += 1;
    refAgg.set(r.affiliateId, a);
  }

  const commAgg = new Map<number, number>();
  for (const c of commRows) {
    if (c.status === "reversed") continue;
    commAgg.set(c.affiliateId, (commAgg.get(c.affiliateId) || 0) + parseFloat(c.commissionAmount || "0"));
  }

  const clicksAgg = new Map<number, number>();
  for (const l of linkRows) {
    clicksAgg.set(l.affiliateId, (clicksAgg.get(l.affiliateId) || 0) + (l.clicksCount || 0));
  }

  const partners = affRows
    .map((a) => {
      const m = refAgg.get(a.id) || {
        total: 0,
        ftds: 0,
        deposits: 0,
        stakes: 0,
        ngr: 0,
        currRegs: 0,
        prevRegs: 0,
      };
      const parent = a.parentAffiliateId ? byId.get(a.parentAffiliateId) : null;
      return {
        id: a.id,
        applicationId: a.applicationId || `APP-${String(a.id).padStart(5, "0")}`,
        affiliateCode: a.affiliateCode,
        companyName: a.companyName,
        contactName: a.contactName || a.companyName,
        contactPhone: a.contactPhone,
        email: a.email,
        countryCode: a.countryCode,
        trafficSource: a.trafficSource,
        commissionModel: a.commissionModel,
        revshareRate: parseFloat(a.revshareRate),
        cpaAmountTzs: parseFloat(a.cpaAmountTzs),
        partnerTier: a.partnerTier,
        parentAffiliateId: a.parentAffiliateId,
        parentCompanyName: parent?.companyName || null,
        status: a.status,
        createdAt: a.createdAt,
        activatedAt: a.activatedAt,
        subPartnersCount: subCount.get(a.id) || 0,
        clicks: clicksAgg.get(a.id) || 0,
        totalPlayers: m.total,
        registrations: m.total,
        ftds: m.ftds,
        totalDeposits: roundMoney(m.deposits),
        bettingTurnover: roundMoney(m.stakes),
        eligibleRevenue: roundMoney(m.ngr),
        commissions: roundMoney(commAgg.get(a.id) || 0),
        trendPct: calcPctChange(m.currRegs, m.prevRegs),
      };
    })
    .filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (tierFilter !== "all" && p.partnerTier !== tierFilter) return false;
      if (countryFilter !== "ALL" && p.countryCode !== countryFilter) return false;
      if (q) {
        const hay = [
          p.affiliateCode,
          p.applicationId,
          p.companyName,
          p.contactName,
          p.email,
          p.contactPhone || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return NextResponse.json({ partners });
}
