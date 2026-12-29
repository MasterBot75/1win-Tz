import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateReferrals,
  affiliates,
  users,
  withdrawals,
} from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  createManagerNotification,
  logManagerAction,
  requireManager,
} from "@/lib/manager/guard";
import {
  approveAndDispatchSnippeWithdrawal,
  rejectAndRefundSnippeWithdrawal,
} from "@/lib/payments/snippe";
import { roundMoney } from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await requireManager("manager.finance.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const statusFilter = (url.searchParams.get("status") || "all").toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  const db = await ensureDatabaseReady();
  const rows = await db
    .select({
      id: withdrawals.id,
      userId: withdrawals.userId,
      publicId: users.publicId,
      username: users.username,
      email: users.email,
      countryCode: withdrawals.countryCode,
      channel: withdrawals.channel,
      recipientName: withdrawals.recipientName,
      phoneNumber: withdrawals.phoneNumber,
      amount: withdrawals.amount,
      currency: withdrawals.currency,
      amountTzs: withdrawals.amountTzs,
      status: withdrawals.status,
      providerReference: withdrawals.providerReference,
      failureReason: withdrawals.failureReason,
      managerNotes: withdrawals.managerNotes,
      approvedAt: withdrawals.approvedAt,
      rejectedAt: withdrawals.rejectedAt,
      completedAt: withdrawals.completedAt,
      createdAt: withdrawals.createdAt,
    })
    .from(withdrawals)
    .innerJoin(users, eq(withdrawals.userId, users.id))
    .orderBy(desc(withdrawals.createdAt))
    .limit(200);

  const userIds = Array.from(new Set(rows.map((r) => r.userId)));
  const refMap = new Map<number, { affiliateId: number; companyName: string; affiliateCode: string }>();
  if (userIds.length > 0) {
    const refs = await db
      .select({
        referredUserId: affiliateReferrals.referredUserId,
        affiliateId: affiliates.id,
        companyName: affiliates.companyName,
        affiliateCode: affiliates.affiliateCode,
      })
      .from(affiliateReferrals)
      .innerJoin(affiliates, eq(affiliateReferrals.affiliateId, affiliates.id))
      .where(inArray(affiliateReferrals.referredUserId, userIds));
    for (const r of refs) {
      refMap.set(r.referredUserId, {
        affiliateId: r.affiliateId,
        companyName: r.companyName,
        affiliateCode: r.affiliateCode,
      });
    }
  }

  const enriched = rows
    .map((r) => {
      const ref = refMap.get(r.userId) ?? null;
      return {
        ...r,
        amount: roundMoney(parseFloat(r.amount)),
        amountTzs: roundMoney(parseFloat(r.amountTzs)),
        partner: ref,
      };
    })
    .filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q) {
        const hay = [
          String(r.id),
          r.publicId,
          r.username,
          r.email,
          r.phoneNumber,
          r.recipientName,
          r.channel,
          r.partner?.companyName || "",
          r.partner?.affiliateCode || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const awaitingRows = rows.filter((r) => r.status === "awaiting_approval");
  const completedRows = rows.filter((r) => r.status === "completed");
  const rejectedRows = rows.filter((r) => r.status === "rejected" || r.status === "failed");

  return NextResponse.json({
    withdrawals: enriched,
    counts: {
      total: rows.length,
      awaiting_approval: awaitingRows.length,
      processing: rows.filter((r) => r.status === "processing" || r.status === "pending").length,
      completed: completedRows.length,
      rejected: rows.filter((r) => r.status === "rejected").length,
      failed: rows.filter((r) => r.status === "failed" || r.status === "reversed").length,
    },
    totals: {
      pendingTzs: roundMoney(awaitingRows.reduce((s, r) => s + parseFloat(r.amountTzs), 0)),
      completedTzs: roundMoney(completedRows.reduce((s, r) => s + parseFloat(r.amountTzs), 0)),
      rejectedTzs: roundMoney(rejectedRows.reduce((s, r) => s + parseFloat(r.amountTzs), 0)),
    },
  });
}

const decisionSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("approve"),
    withdrawalId: z.number().int().positive(),
    notes: z.string().trim().max(240).optional(),
  }),
  z.object({
    decision: z.literal("reject"),
    withdrawalId: z.number().int().positive(),
    reason: z.string().trim().min(3, "Provide a rejection reason.").max(240),
  }),
]);

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.finance.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid withdrawal decision." },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.decision === "approve") {
      const res = await approveAndDispatchSnippeWithdrawal({
        withdrawalId: parsed.data.withdrawalId,
        managerUserId: guard.user.id,
        notes: parsed.data.notes,
      });

      await logManagerAction({
        managerUserId: guard.user.id,
        action: "manager.withdrawal.approved",
        targetType: "withdrawal",
        targetId: String(parsed.data.withdrawalId),
        summary: `Approved & dispatched player withdrawal #${parsed.data.withdrawalId} (${res.status})`,
        afterState: res,
        req,
      });

      await createManagerNotification({
        notificationType: "withdrawal_approved",
        severity: "success",
        title: `Withdrawal #${parsed.data.withdrawalId} approved`,
        message: `${guard.user.username} approved payout #${parsed.data.withdrawalId} (${res.status}).`,
        entityType: "withdrawal",
        entityId: String(parsed.data.withdrawalId),
      });

      return NextResponse.json({ ok: true, result: res });
    } else {
      const res = await rejectAndRefundSnippeWithdrawal({
        withdrawalId: parsed.data.withdrawalId,
        managerUserId: guard.user.id,
        reason: parsed.data.reason,
      });

      await logManagerAction({
        managerUserId: guard.user.id,
        action: "manager.withdrawal.rejected",
        targetType: "withdrawal",
        targetId: String(parsed.data.withdrawalId),
        summary: `Rejected & refunded player withdrawal #${parsed.data.withdrawalId}: ${parsed.data.reason}`,
        afterState: res,
        req,
      });

      return NextResponse.json({ ok: true, result: res });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not process withdrawal decision." },
      { status: 400 }
    );
  }
}
