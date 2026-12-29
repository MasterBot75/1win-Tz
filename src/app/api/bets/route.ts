import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  BetValidationError,
  getUserBetsHistory,
  placeDemoBets,
  WalletError,
} from "@/lib/betting/engine";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "all";

  const bets = await getUserBetsHistory(user.id, status);
  return NextResponse.json({ bets });
}

const placeBetSchema = z.object({
  betType: z.enum(["single", "accumulator"]),
  stake: z.number().positive(),
  acceptOddsChanges: z.boolean().default(false),
  idempotencyKey: z.string().min(6).max(120).optional(),
  selections: z
    .array(
      z.object({
        selectionId: z.number().int().positive(),
        expectedOdds: z.number().positive(),
      })
    )
    .min(1)
    .max(20),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in to place demo bets." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`bet:${user.id}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Slow down bet placement." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = placeBetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bet payload" },
      { status: 400 }
    );
  }

  try {
    const result = await placeDemoBets({
      userId: user.id,
      walletId: user.wallet.id > 0 ? user.wallet.id : undefined,
      currency: user.wallet.currency,
      betType: parsed.data.betType,
      stake: parsed.data.stake,
      acceptOddsChanges: parsed.data.acceptOddsChanges,
      idempotencyKey: parsed.data.idempotencyKey,
      selections: parsed.data.selections,
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        ok: true,
        ...result,
        message: `Bet placed (${result.betCodes.join(", ")})`,
      },
      { status: 201 }
    );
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
    console.error("[api/bets POST]", err);
    return NextResponse.json({ error: "Failed to place demo bet" }, { status: 500 });
  }
}
