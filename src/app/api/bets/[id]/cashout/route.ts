import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import { BetValidationError, executeBetCashOut, WalletError } from "@/lib/betting/engine";

const cashOutSchema = z.object({
  expectedAmount: z.number().positive().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const rl = checkRateLimit(`cashout:${user.id}`, 15, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many cash out attempts. Please wait a moment." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const betId = Number(id);
  if (!Number.isInteger(betId) || betId <= 0) {
    return NextResponse.json({ error: "Invalid bet ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = cashOutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cash out request" }, { status: 400 });
  }

  try {
    const result = await executeBetCashOut({
      userId: user.id,
      betId,
      expectedAmount: parsed.data.expectedAmount,
      ipAddress: getClientIp(req),
    });
    return NextResponse.json({
      ok: true,
      ...result,
      message: `Cashed out ${result.currency} ${result.cashOutAmount.toLocaleString()} (${result.betCode})`,
    });
  } catch (err) {
    if (err instanceof BetValidationError) {
      return NextResponse.json(
        { error: err.message, ...(err.extra || {}) },
        { status: err.statusCode }
      );
    }
    if (err instanceof WalletError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[api/bets/[id]/cashout POST]", err);
    return NextResponse.json({ error: "Could not complete cash out." }, { status: 500 });
  }
}
