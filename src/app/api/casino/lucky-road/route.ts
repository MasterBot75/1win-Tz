import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";
import {
  getLuckyRoadStepMultiplier,
  LUCKY_ROAD_DIFFICULTIES,
  LUCKY_ROAD_STAKE_CONFIG,
  LUCKY_ROAD_STEPS,
  type LuckyRoadDifficulty,
  type SupportedCurrency,
} from "@/lib/casino/lucky-road";

interface ServerLuckyRoadRound {
  gameId: string;
  userId: number;
  walletId: number;
  currency: SupportedCurrency;
  stake: number;
  difficulty: LuckyRoadDifficulty;
  /** Pre-rolled step on which the diamond shatters (1..20, or 21 = all 20 steps safe) */
  bustStep: number;
  currentStep: number;
  status: "active" | "cashed_out" | "lost";
  createdAtMs: number;
}

const globalLR = globalThis as unknown as {
  __luckyRoadRounds?: Map<string, ServerLuckyRoadRound>;
};

function getRoundStore(): Map<string, ServerLuckyRoadRound> {
  if (!globalLR.__luckyRoadRounds) {
    globalLR.__luckyRoadRounds = new Map();
  }
  const cutoff = Date.now() - 30 * 60_000;
  for (const [k, v] of globalLR.__luckyRoadRounds.entries()) {
    if (v.createdAtMs < cutoff) globalLR.__luckyRoadRounds.delete(k);
  }
  return globalLR.__luckyRoadRounds;
}

function rollBustStep(difficulty: LuckyRoadDifficulty): number {
  const cfg = LUCKY_ROAD_DIFFICULTIES[difficulty];
  // Step 1 on Easy has ~95% survival so the opening move feels crisp, then uses stepSurvivalProb
  for (let step = 1; step <= LUCKY_ROAD_STEPS; step++) {
    const prob = step === 1 && difficulty === "easy" ? 0.94 : cfg.stepSurvivalProb;
    const roll = crypto.randomInt(0, 10_000) / 10_000;
    if (roll >= prob) {
      return step;
    }
  }
  return LUCKY_ROAD_STEPS + 1;
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    difficulty: z.enum(["easy", "medium", "hard", "hardcore"]).default("easy"),
  }),
  z.object({
    action: z.literal("step"),
    gameId: z.string().min(4),
  }),
  z.object({
    action: z.literal("cashout"),
    gameId: z.string().min(4),
  }),
]);

async function creditPayoutTx(
  db: AppDatabase,
  round: ServerLuckyRoadRound,
  multiplier: number,
  payout: number
): Promise<number> {
  return db.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.id, round.walletId))
      .limit(1);

    if (!wallet) throw new Error("Wallet not found");

    const before = parseFloat(wallet.balance);
    const after = roundMoney(before + payout);

    await tx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wallet.id));

    await tx.insert(walletTransactions).values({
      walletId: wallet.id,
      userId: round.userId,
      txType: "bet_payout",
      amount: payout.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "casino_lucky_road",
      referenceId: round.gameId,
      idempotencyKey: `lr_payout_${round.gameId}`,
      description: `Lucky Road cashout x${multiplier.toFixed(2)} (Step ${round.currentStep})`,
    });

    await tx.insert(auditLogs).values({
      userId: round.userId,
      action: "casino.lucky_road.cashout",
      entityType: "casino_round",
      entityId: round.gameId,
      details: {
        difficulty: round.difficulty,
        step: round.currentStep,
        stake: round.stake,
        multiplier,
        payout,
        currency: round.currency,
      },
    });

    return after;
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in to play with real funds." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Lucky Road action." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const store = getRoundStore();
  const payload = parsed.data;

  if (payload.action === "start") {
    const currency = normalizeCurrency(user.wallet.currency) as SupportedCurrency;
    const limits = LUCKY_ROAD_STAKE_CONFIG[currency];
    const stake = roundMoney(payload.stake);

    if (stake < limits.min || stake > limits.max) {
      return NextResponse.json(
        { error: `Stake must be between ${currency} ${limits.min.toLocaleString()} and ${currency} ${limits.max.toLocaleString()}.` },
        { status: 400 }
      );
    }

    const gameId = `lr_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
    const bustStep = rollBustStep(payload.difficulty);

    try {
      const balanceAfter = await db.transaction(async (tx) => {
        const [wallet] = await tx
          .select()
          .from(wallets)
          .where(
            and(
              eq(wallets.userId, user.id),
              eq(wallets.currency, currency),
              eq(wallets.walletType, user.wallet.walletType)
            )
          )
          .limit(1);

        if (!wallet) throw new Error("WALLET_MISSING");
        const before = parseFloat(wallet.balance);
        if (before < stake) throw new Error("INSUFFICIENT_FUNDS");

        const after = roundMoney(before - stake);
        const updated = await tx
          .update(wallets)
          .set({ balance: after.toFixed(2), updatedAt: new Date() })
          .where(and(eq(wallets.id, wallet.id), sql`${wallets.balance}::numeric >= ${stake}`))
          .returning();

        if (updated.length === 0) throw new Error("INSUFFICIENT_FUNDS");

        await tx.insert(walletTransactions).values({
          walletId: wallet.id,
          userId: user.id,
          txType: "bet_stake",
          amount: (-stake).toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: after.toFixed(2),
          referenceType: "casino_lucky_road",
          referenceId: gameId,
          idempotencyKey: `lr_bet_${gameId}`,
          description: `Lucky Road bet (${payload.difficulty})`,
        });

        // Step 1 happens immediately on Bet (matching 00:18 -> 00:19 in the video!)
        const hitOnFirst = bustStep === 1;
        store.set(gameId, {
          gameId,
          userId: user.id,
          walletId: wallet.id,
          currency,
          stake,
          difficulty: payload.difficulty,
          bustStep,
          currentStep: 1,
          status: hitOnFirst ? "lost" : "active",
          createdAtMs: Date.now(),
        });

        return after;
      });

      const round = store.get(gameId)!;
      const mult = getLuckyRoadStepMultiplier(round.difficulty, 1);

      return NextResponse.json({
        ok: true,
        gameId,
        balance: balanceAfter,
        step: 1,
        busted: round.status === "lost",
        multiplier: mult,
        payout: round.status === "lost" ? 0 : roundMoney(stake * mult),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "INSUFFICIENT_FUNDS") {
        return NextResponse.json({ error: "Insufficient balance. Deposit or switch to Demo mode." }, { status: 400 });
      }
      console.error("[api/casino/lucky-road start]", err);
      return NextResponse.json({ error: "Could not start Lucky Road round." }, { status: 500 });
    }
  }

  if (payload.action === "step") {
    const round = store.get(payload.gameId);
    if (!round || round.userId !== user.id || round.status !== "active") {
      return NextResponse.json({ error: "Active round not found." }, { status: 400 });
    }

    const nextStep = round.currentStep + 1;
    round.currentStep = nextStep;

    if (nextStep >= round.bustStep) {
      round.status = "lost";
      return NextResponse.json({
        ok: true,
        step: nextStep,
        busted: true,
        multiplier: getLuckyRoadStepMultiplier(round.difficulty, nextStep),
        payout: 0,
      });
    }

    const mult = getLuckyRoadStepMultiplier(round.difficulty, nextStep);
    const payout = roundMoney(round.stake * mult);

    if (nextStep >= LUCKY_ROAD_STEPS) {
      round.status = "cashed_out";
      const balanceAfter = await creditPayoutTx(db, round, mult, payout);
      return NextResponse.json({
        ok: true,
        step: nextStep,
        busted: false,
        autoCashedOut: true,
        multiplier: mult,
        payout,
        balance: balanceAfter,
      });
    }

    return NextResponse.json({
      ok: true,
      step: nextStep,
      busted: false,
      multiplier: mult,
      payout,
    });
  }

  // Cashout
  const round = store.get(payload.gameId);
  if (!round || round.userId !== user.id || round.status !== "active" || round.currentStep < 1) {
    return NextResponse.json({ error: "No active round to cash out." }, { status: 400 });
  }

  const mult = getLuckyRoadStepMultiplier(round.difficulty, round.currentStep);
  const payout = roundMoney(round.stake * mult);
  round.status = "cashed_out";

  const balanceAfter = await creditPayoutTx(db, round, mult, payout);
  return NextResponse.json({
    ok: true,
    step: round.currentStep,
    multiplier: mult,
    payout,
    balance: balanceAfter,
  });
}
