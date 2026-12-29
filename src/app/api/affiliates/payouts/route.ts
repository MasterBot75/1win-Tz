import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { AFFILIATE_MIN_PAYOUT_TZS, requestAffiliatePayout } from "@/lib/affiliates/service";

const payoutSchema = z.object({
  amount: z.number().positive(),
  payoutMethod: z
    .enum([
      "gaming_account",
      "mpesa",
      "airtel_money",
      "mixx_by_yas",
      "halopesa",
      "mpesa_ke",
      "mtn_momo_ug",
      "bank",
    ])
    .default("gaming_account"),
  payoutAccount: z.string().trim().min(3).max(120).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = payoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid withdrawal amount." },
      { status: 400 }
    );
  }

  const method = parsed.data.payoutMethod;
  const account =
    method === "gaming_account"
      ? (parsed.data.payoutAccount?.trim() || user.email).toLowerCase()
      : parsed.data.payoutAccount?.trim() || "";

  if (method !== "gaming_account" && parsed.data.amount < AFFILIATE_MIN_PAYOUT_TZS) {
    return NextResponse.json(
      {
        error: `Minimum payout for external rails is TZS ${AFFILIATE_MIN_PAYOUT_TZS.toLocaleString()}.`,
      },
      { status: 400 }
    );
  }
  if (method === "gaming_account" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account)) {
    return NextResponse.json(
      { error: "Enter a valid 1win player account email address." },
      { status: 400 }
    );
  }
  if (account.length < 5) {
    return NextResponse.json(
      { error: "A valid payout account is required." },
      { status: 400 }
    );
  }

  try {
    const payout = await requestAffiliatePayout({
      userId: user.id,
      amount: parsed.data.amount,
      payoutMethod: method,
      payoutAccount: account,
    });
    return NextResponse.json({ ok: true, payout });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not process withdrawal.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
