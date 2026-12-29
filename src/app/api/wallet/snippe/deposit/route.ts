import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  initiateSnippeMobileDeposit,
  SNIPPE_MAX_DEPOSIT_TZS,
  SNIPPE_MIN_DEPOSIT_TZS,
} from "@/lib/payments/snippe";
import { RegulatoryPaymentLockError } from "@/lib/payments/tanzania-stub";

const snippeDepositSchema = z.object({
  country: z.enum(["TZ", "KE", "UG"]).default("TZ"),
  phoneNumber: z.string().min(9).max(20),
  amount: z.number().min(SNIPPE_MIN_DEPOSIT_TZS).max(SNIPPE_MAX_DEPOSIT_TZS),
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

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.isPartnerDemo) {
    return NextResponse.json(
      {
        error: "Deposits are temporarily unavailable for this account. Please contact 24/7 support.",
        code: "DEPOSIT_UNAVAILABLE",
      },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`snippe_dep:${user.id}`, 8, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many deposit attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const activeCurrency = (user.wallet.currency || "TZS").toUpperCase();
  const registeredCountry =
    activeCurrency === "KES"
      ? "KE"
      : activeCurrency === "UGX"
      ? "UG"
      : "TZ";
  const countryName =
    registeredCountry === "KE"
      ? "Kenya"
      : registeredCountry === "UG"
      ? "Uganda"
      : "Tanzania";

  const body = await req.json().catch(() => ({}));
  const parsed = snippeDepositSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: `Enter a valid ${countryName} mobile number and deposit amount.`,
      },
      { status: 400 }
    );
  }

  try {
    const result = await initiateSnippeMobileDeposit({
      userId: user.id,
      country: registeredCountry,
      phoneNumber: parsed.data.phoneNumber,
      amountTzs: parsed.data.amount,
      preferredNetwork: parsed.data.network,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return NextResponse.json({ ok: true, deposit: result });
  } catch (err) {
    if (err instanceof RegulatoryPaymentLockError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "PAYMENTS_DISABLED",
        },
        { status: err.statusCode }
      );
    }
    const msg = err instanceof Error ? err.message : "Could not initiate Snippe deposit.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
