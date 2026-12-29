import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { affiliateLinks, affiliateReferrals, affiliates } from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { logManagerAction, requireManager } from "@/lib/manager/guard";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.campaigns.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  const db = await ensureDatabaseReady();
  const [links, refs] = await Promise.all([
    db
      .select({
        id: affiliateLinks.id,
        affiliateId: affiliateLinks.affiliateId,
        slug: affiliateLinks.slug,
        campaignName: affiliateLinks.campaignName,
        campaignCode: affiliateLinks.campaignCode,
        targetPath: affiliateLinks.targetPath,
        promoCode: affiliateLinks.promoCode,
        status: affiliateLinks.status,
        disabledReason: affiliateLinks.disabledReason,
        clicksCount: affiliateLinks.clicksCount,
        createdAt: affiliateLinks.createdAt,
        companyName: affiliates.companyName,
        affiliateCode: affiliates.affiliateCode,
        partnerStatus: affiliates.status,
      })
      .from(affiliateLinks)
      .innerJoin(affiliates, eq(affiliateLinks.affiliateId, affiliates.id))
      .orderBy(desc(affiliateLinks.clicksCount)),
    db.select().from(affiliateReferrals),
  ]);

  const refAgg = new Map<number, { regs: number; ftds: number; deposits: number; ngr: number }>();
  for (const r of refs) {
    if (!r.linkId) continue;
    const m = refAgg.get(r.linkId) || { regs: 0, ftds: 0, deposits: 0, ngr: 0 };
    m.regs += 1;
    if (r.firstDepositAt) m.ftds += 1;
    m.deposits += parseFloat(r.totalDeposits || "0");
    m.ngr += parseFloat(r.ngrTzs || "0");
    refAgg.set(r.linkId, m);
  }

  const campaigns = links
    .map((l) => {
      const m = refAgg.get(l.id) || { regs: 0, ftds: 0, deposits: 0, ngr: 0 };
      const clicks = l.clicksCount || 0;
      return {
        ...l,
        campaignCode: l.campaignCode || `CMP-${String(l.id).padStart(4, "0")}`,
        registrations: m.regs,
        ftds: m.ftds,
        deposits: roundMoney(m.deposits),
        ngr: roundMoney(m.ngr),
        conversionPct: clicks > 0 ? Number(((m.regs / clicks) * 100).toFixed(1)) : 0,
      };
    })
    .filter((c) => {
      if (!q) return true;
      return [c.campaignName, c.campaignCode, c.slug, c.promoCode || "", c.companyName, c.affiliateCode]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

  return NextResponse.json({ campaigns });
}

const patchCampaignSchema = z.object({
  linkId: z.number().int().positive(),
  status: z.enum(["active", "disabled"]),
  disabledReason: z.string().trim().max(240).optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.campaigns.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = patchCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid campaign update." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const [link] = await db
    .select()
    .from(affiliateLinks)
    .where(eq(affiliateLinks.id, parsed.data.linkId))
    .limit(1);

  if (!link) {
    return NextResponse.json({ error: "Campaign link not found." }, { status: 404 });
  }

  await db
    .update(affiliateLinks)
    .set({
      status: parsed.data.status,
      disabledReason:
        parsed.data.status === "disabled"
          ? parsed.data.disabledReason || "Disabled by manager"
          : null,
    })
    .where(eq(affiliateLinks.id, link.id));

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.campaign.status",
    targetType: "affiliate_link",
    targetId: String(link.id),
    summary: `Set campaign link /go/${link.slug} to ${parsed.data.status}`,
    beforeState: { status: link.status },
    afterState: { status: parsed.data.status, reason: parsed.data.disabledReason },
    req,
  });

  return NextResponse.json({ ok: true, status: parsed.data.status });
}
