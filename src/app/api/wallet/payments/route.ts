import { NextResponse } from "next/server";
import {
  assertRealMoneyAllowed,
  RegulatoryPaymentLockError,
  TANZANIA_PAYMENT_RAILS_METADATA,
} from "@/lib/payments/tanzania-stub";
import { getSnippeRuntimeStatus } from "@/lib/payments/snippe";

export async function GET() {
  const snippe = getSnippeRuntimeStatus();
  return NextResponse.json({
    platformMode: snippe.platformMode,
    realMoneyEnabled: snippe.liveReady,
    currency: "TZS",
    snippe,
    rails: TANZANIA_PAYMENT_RAILS_METADATA,
    regulatoryNote: snippe.liveReady
      ? "East Africa Mobile Money deposits (Tanzania, Kenya, Uganda) and HMAC-SHA256 webhook reconciliation are active."
      : "Real-money deposits are currently disabled in server configuration.",
  });
}

export async function POST() {
  try {
    assertRealMoneyAllowed();
  } catch (err) {
    if (err instanceof RegulatoryPaymentLockError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Real-money payments are disabled." }, { status: 403 });
  }
}
