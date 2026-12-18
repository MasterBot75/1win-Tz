import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliatePayouts,
  affiliateReferrals,
  affiliates,
  users,
} from "@/db/schema";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET() {
  const guard = await requireAdmin("users.read");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [affRows, refRows, commRows, payoutRows] = await Promise.all([
    db
      .select({
        id: affiliates.id,
        userId: affiliates.userId,
        username: users.username,
        email: users.email,
        affiliateCode: affiliates.affiliateCode,
        companyName: affiliates.companyName,
        countryCode: affiliates.countryCode,
        trafficSource: affiliates.trafficSource,
        commissionModel: affiliates.commissionModel,
        revshareRate: affiliates.revshareRate,
        cpaAmountTzs: affiliates.cpaAmountTzs,
        cpaMinDepositTzs: affiliates.cpaMinDepositTzs,
        status: affiliates.status,
        payoutMethod: affiliates.payoutMethod,
        payoutAccount: affiliates.payoutAccount,
        createdAt: affiliates.createdAt,
      })
      .from(affiliates)
      .innerJoin(users, eq(affiliates.userId, users.id))
      .orderBy(desc(affiliates.createdAt)),
    db.select().from(affiliateReferrals),
    db.select().from(affiliateCommissions),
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
      .limit(50),
  ]);

  const refCountByAff = new Map<number, number>();
  for (const r of refRows) {
    refCountByAff.set(r.affiliateId, (refCountByAff.get(r.affiliateId) || 0) + 1);
  }

  const earnedByAff = new Map<number, number>();
  for (const c of commRows) {
    if (c.status === "reversed") continue;
    earnedByAff.set(
      c.affiliateId,
      (earnedByAff.get(c.affiliateId) || 0) + parseFloat(c.commissionAmount)
    );
  }

  return NextResponse.json({
    affiliates: affRows.map((a) => ({
      ...a,
      revshareRate: parseFloat(a.revshareRate),
      cpaAmountTzs: parseFloat(a.cpaAmountTzs),
      cpaMinDepositTzs: parseFloat(a.cpaMinDepositTzs),
      referralsCount: refCountByAff.get(a.id) || 0,
      totalEarned: Math.max(0, earnedByAff.get(a.id) || 0),
    })),
    payouts: payoutRows.map((p) => ({
      ...p,
      amount: parseFloat(p.amount),
    })),
  });
}

const patchAffiliateSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_partner"),
    affiliateId: z.number().int().positive(),
    status: z.enum(["active", "pending", "suspended"]).optional(),
    commissionModel: z.enum(["revshare", "cpa", "hybrid"]).optional(),
    revshareRate: z.number().min(0).max(70).optional(),
    cpaAmountTzs: z.number().min(0).max(200000).optional(),
    cpaMinDepositTzs: z.number().min(1000).max(500000).optional(),
  }),
  z.object({
    action: z.literal("process_payout"),
    payoutId: z.number().int().positive(),
    status: z.enum(["approved", "paid", "rejected"]),
    adminNotes: z.string().max(240).optional(),
  }),
]);

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireAdmin("users.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = patchAffiliateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid admin partner action" }, { status: 400 });
  }

  const db = await ensureDatabaseReady();

  if (parsed.data.action === "update_partner") {
    const { affiliateId, status, commissionModel, revshareRate, cpaAmountTzs, cpaMinDepositTzs } =
      parsed.data;

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (status) updates.status = status;
    if (commissionModel) updates.commissionModel = commissionModel;
    if (revshareRate !== undefined) updates.revshareRate = revshareRate.toFixed(2);
    if (cpaAmountTzs !== undefined) updates.cpaAmountTzs = cpaAmountTzs.toFixed(2);
    if (cpaMinDepositTzs !== undefined) updates.cpaMinDepositTzs = cpaMinDepositTzs.toFixed(2);

    await db.update(affiliates).set(updates).where(eq(affiliates.id, affiliateId));
    await logAdminAction({
      adminUserId: guard.user.id,
      action: "admin.affiliate_updated",
      targetType: "affiliate",
      targetId: String(affiliateId),
      summary: `Updated affiliate #${affiliateId} settings`,
      afterState: updates,
      req,
    });
    return NextResponse.json({ ok: true });
  }

  const { payoutId, status, adminNotes } = parsed.data;
  await db
    .update(affiliatePayouts)
    .set({
      status,
      adminNotes: adminNotes || null,
      processedAt: new Date(),
    })
    .where(eq(affiliatePayouts.id, payoutId));

  await logAdminAction({
    adminUserId: guard.user.id,
    action: "admin.affiliate_payout_processed",
    targetType: "affiliate_payout",
    targetId: String(payoutId),
    summary: `Marked affiliate payout #${payoutId} as ${status}`,
    afterState: { status, adminNotes },
    req,
  });

  return NextResponse.json({ ok: true });
}
