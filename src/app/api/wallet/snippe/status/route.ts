import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getSnippeRuntimeStatus,
  getUserSnippeDepositHistory,
  verifyAndReconcileSnippeIntent,
} from "@/lib/payments/snippe";

export async function GET() {
  const status = getSnippeRuntimeStatus();
  const user = await getCurrentUser();

  let creditedCount = 0;
  let history = user ? await getUserSnippeDepositHistory(user.id, 10) : [];

  // Auto-reconcile up to 3 recent pending intents when live Snippe is enabled
  if (user && status.liveReady && history.length > 0) {
    const pendingIntents = history.filter((row) => row.status === "pending").slice(0, 3);
    for (const intent of pendingIntents) {
      try {
        const res = await verifyAndReconcileSnippeIntent(intent.id, user.id);
        if ("creditedNow" in res && res.creditedNow) {
          creditedCount += 1;
        }
      } catch {
        // Non-blocking auto-reconcile
      }
    }
    if (creditedCount > 0) {
      history = await getUserSnippeDepositHistory(user.id, 10);
    }
  }

  return NextResponse.json({
    snippe: status,
    creditedCount,
    deposits: history.map((row) => ({
      id: row.id,
      channel: row.channel,
      phoneNumber: row.phoneNumber,
      amount: parseFloat(row.amount),
      currency: row.currency,
      status: row.status,
      providerReference: row.providerReference,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    })),
  });
}
