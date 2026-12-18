import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { verifyAndReconcileSnippeIntent } from "@/lib/payments/snippe";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const intentId = Number(searchParams.get("intentId"));
  if (!Number.isFinite(intentId) || intentId <= 0) {
    return NextResponse.json({ error: "Valid intentId is required" }, { status: 400 });
  }

  try {
    const res = await verifyAndReconcileSnippeIntent(intentId, user.id);
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not verify payment status.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
