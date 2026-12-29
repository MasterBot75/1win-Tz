import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { isDemoEmail } from "@/lib/auth/demo";
import { demoDepositCredits, WalletError } from "@/lib/wallet/service";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";

const depositSchema = z.object({
  amount: z.number().min(1000).max(5_000_000),
  idempotencyKey: z.string().min(6).max(120).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (user.isPartnerDemo) {
    return NextResponse.json(
      {
        error: "Deposits are temporarily unavailable for this account. Please contact 24/7 support.",
        code: "DEPOSIT_UNAVAILABLE",
      },
      { status: 403 }
    );
  }
  if (!isDemoEmail(user.email)) {
    return NextResponse.json(
      { error: "Demo top-up is only available for demo email accounts. Please use Deposit." },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`demo_topup:${user.id}`, 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demo top-up limit reached. Try again shortly." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = depositSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Demo top-up must be between TZS 1,000 and TZS 5,000,000." },
      { status: 400 }
    );
  }

  try {
    const key = parsed.data.idempotencyKey || `demo_dep_${user.id}_${crypto.randomUUID()}`;
    const res = await demoDepositCredits(user.id, parsed.data.amount, key);
    return NextResponse.json({
      ok: true,
      balance: res.balanceAfter,
      notice: "DEMO CREDITS — NO REAL MONEY",
    });
  } catch (err) {
    if (err instanceof WalletError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Demo top-up failed" }, { status: 500 });
  }
}
