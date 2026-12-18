import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { AFFILIATE_MIN_PAYOUT_TZS, requestAffiliatePayout } from "@/lib/affiliates/service";

const payoutSchema = z.object({
  amount: z.number().min(AFFILIATE_MIN_PAYOUT_TZS),
  payoutMethod: z.enum([
    "mpesa",
    "airtel_money",
    "mixx_by_yas",
    "halopesa",
    "mpesa_ke",
    "mtn_momo_ug",
    "bank",
  ]),
  payoutAccount: z.string().trim().min(6).max(80),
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
      {
        error: `Enter a valid payout method, account, and amount of at least TZS ${AFFILIATE_MIN_PAYOUT_TZS.toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  try {
    const payout = await requestAffiliatePayout({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, payout });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not submit payout request.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
