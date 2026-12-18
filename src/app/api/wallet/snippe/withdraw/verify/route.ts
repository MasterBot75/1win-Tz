import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { verifyAndReconcileSnippeWithdrawal } from "@/lib/payments/snippe";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const withdrawalId = Number(searchParams.get("withdrawalId"));
  if (!Number.isFinite(withdrawalId) || withdrawalId <= 0) {
    return NextResponse.json({ error: "Valid withdrawalId is required" }, { status: 400 });
  }

  try {
    const res = await verifyAndReconcileSnippeWithdrawal(withdrawalId, user.id);
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not verify withdrawal status.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
