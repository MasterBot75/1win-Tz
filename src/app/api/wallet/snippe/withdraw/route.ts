import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  getSnippeRuntimeStatus,
  getUserWithdrawals,
  initiateSnippeMobileWithdrawal,
  verifyAndReconcileSnippeWithdrawal,
  type EastAfricaCountryCode,
} from "@/lib/payments/snippe";
import { RegulatoryPaymentLockError } from "@/lib/payments/tanzania-stub";

const withdrawSchema = z.object({
  phoneNumber: z.string().min(9).max(20),
  recipientName: z.string().min(2).max(120),
  amount: z.number().positive(),
  network: z
    .enum([
      "mpesa",
      "airtel_money",
      "mixx_by_yas",
      "halopesa",
      "mpesa_ke",
      "airtel_money_ke",
      "mtn_momo_ug",
      "airtel_money_ug",
    ])
    .optional(),
  idempotencyKey: z.string().min(6).max(30).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const status = getSnippeRuntimeStatus();
  let rows = await getUserWithdrawals(user.id, 15);
  let updatedCount = 0;

  if (status.liveReady && rows.length > 0) {
    const activeRows = rows
      .filter((r) => r.status === "pending" || r.status === "processing")
      .slice(0, 3);
    for (const row of activeRows) {
      try {
        const res = await verifyAndReconcileSnippeWithdrawal(row.id, user.id);
        if (res.changed) updatedCount += 1;
      } catch {
        // Non-blocking auto-reconcile
      }
    }
    if (updatedCount > 0) {
      rows = await getUserWithdrawals(user.id, 15);
    }
  }

  return NextResponse.json({
    updatedCount,
    withdrawals: rows.map((r) => ({
      id: r.id,
      countryCode: r.countryCode,
      channel: r.channel,
      recipientName: r.recipientName,
      phoneNumber: r.phoneNumber,
      amount: parseFloat(r.amount),
      currency: r.currency,
      status: r.status,
      providerReference: r.providerReference,
      failureReason: r.failureReason,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const rl = checkRateLimit(`snippe_wd:${user.id}`, 6, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many withdrawal attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const registeredCountry: EastAfricaCountryCode =
    user.profile.countryCode === "KE"
      ? "KE"
      : user.profile.countryCode === "UG"
      ? "UG"
      : "TZ";
  const countryName =
    registeredCountry === "KE"
      ? "Kenya"
      : registeredCountry === "UG"
      ? "Uganda"
      : "Tanzania";

  const body = await req.json().catch(() => ({}));
  const parsed = withdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: `Enter a valid recipient name, ${countryName} mobile number, and withdrawal amount.`,
      },
      { status: 400 }
    );
  }

  try {
    const result = await initiateSnippeMobileWithdrawal({
      userId: user.id,
      country: registeredCountry,
      phoneNumber: parsed.data.phoneNumber,
      recipientName: parsed.data.recipientName,
      amountLocal: parsed.data.amount,
      preferredNetwork: parsed.data.network,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return NextResponse.json({ ok: true, withdrawal: result });
  } catch (err) {
    if (err instanceof RegulatoryPaymentLockError) {
      return NextResponse.json(
        { error: err.message, code: "PAYMENTS_DISABLED" },
        { status: err.statusCode }
      );
    }
    const msg = err instanceof Error ? err.message : "Could not process withdrawal.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
