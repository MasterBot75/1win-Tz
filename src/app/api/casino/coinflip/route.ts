import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

type CoinSide = "heads" | "tails";

const MAX_SERIES_STEPS = 10;

function getStepMultiplier(step: number): number {
  return Number((1.88 * Math.pow(2, step - 1)).toFixed(2));
}

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 260,
  KES: 15,
  UGX: 370,
};

const MAX_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 25_000_000,
  KES: 1_000_000,
  UGX: 35_000_000,
};

interface ServerCoinFlipRound {
  roundId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  series: boolean;
  step: number; // 0..10 consecutive wins
  history: CoinSide[];
  status: "active" | "lost" | "cashed_out" | "won";
  createdAtMs: number;
}

const globalCF = globalThis as unknown as {
  __coinFlipRounds?: Map<string, ServerCoinFlipRound>;
};

function getRoundStore(): Map<string, ServerCoinFlipRound> {
  if (!globalCF.__coinFlipRounds) {
    globalCF.__coinFlipRounds = new Map();
  }
  const cutoff = Date.now() - 20 * 60_000;
  for (const [k, v] of globalCF.__coinFlipRounds.entries()) {
    if (v.createdAtMs < cutoff) globalCF.__coinFlipRounds.delete(k);
  }
  return globalCF.__coinFlipRounds;
}

function flipFairCoin(): CoinSide {
  return crypto.randomInt(0, 2) === 0 ? "heads" : "tails";
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    series: z.boolean().default(true),
    pick: z.enum(["heads", "tails"]),
  }),
  z.object({
    action: z.literal("flip"),
    roundId: z.string().min(4),
    pick: z.enum(["heads", "tails"]),
  }),
  z.object({
    action: z.literal("withdraw"),
    roundId: z.string().min(4),
  }),
]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ history: [] });

  const db = await ensureDatabaseReady();
  const rows = await db
    .select({
      id: walletTransactions.id,
      txType: walletTransactions.txType,
      amount: walletTransactions.amount,
      description: walletTransactions.description,
      metadata: walletTransactions.metadata,
      createdAt: walletTransactions.createdAt,
    })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, user.id),
        eq(walletTransactions.referenceType, "coinflip")
      )
    )
    .orderBy(desc(walletTransactions.createdAt))
    .limit(20);

  return NextResponse.json({
    history: rows.map((r) => ({
      id: r.id,
      txType: r.txType,
      amount: parseFloat(r.amount),
      description: r.description,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

async function creditCoinFlipPayout(
  db: AppDatabase,
  round: ServerCoinFlipRound,
  multiplier: number,
  payout: number,
  reason: "won" | "cashed_out"
): Promise<number> {
  return db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const locked = await dbTx.execute(
      sql`SELECT id, balance FROM wallets WHERE id = ${round.walletId} FOR UPDATE`
    );
    const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
    if (!wRow) throw new Error("Active wallet not found.");

    const before = roundMoney(parseFloat(wRow.balance));
    const after = roundMoney(before + payout);

    await dbTx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wRow.id));

    await dbTx.insert(walletTransactions).values({
      walletId: wRow.id,
      userId: round.userId,
      txType: "bet_payout",
      amount: payout.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "coinflip",
      referenceId: round.roundId,
      idempotencyKey: `coinflip_win_${round.roundId}`,
      description: `CoinFlip · Win @ x${multiplier.toFixed(2)}`,
      metadata: {
        game: "coinflip",
        roundId: round.roundId,
        step: round.step,
        multiplier,
        payout,
        reason,
        history: round.history,
        currency: round.currency,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: round.userId,
      action: "casino.coinflip.payout",
      entityType: "casino_round",
      entityId: round.roundId,
      details: {
        stake: round.stake,
        step: round.step,
        multiplier,
        payout,
        reason,
        currency: round.currency,
      },
    });

    return after;
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please log in to play with your balance." },
      { status: 401 }
    );
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid CoinFlip request parameters." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const store = getRoundStore();
  const payload = parsed.data;

  // -------------------------------------------------------------------------
  // ACTION 1: START (deduct stake & flip first coin immediately)
  // -------------------------------------------------------------------------
  if (payload.action === "start") {
    const currency = normalizeCurrency(user.wallet.currency);
    const stake = roundMoney(payload.stake);
    if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
      return NextResponse.json(
        {
          error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const roundId = `cf_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    let balanceAfterStake = 0;

    try {
      balanceAfterStake = await db.transaction(async (tx) => {
        const dbTx = tx as unknown as AppDatabase;
        const locked = await dbTx.execute(
          sql`SELECT id, balance FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
        );
        const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
        if (!wRow) throw new Error("Active wallet not found.");

        const before = roundMoney(parseFloat(wRow.balance));
        if (before < stake) {
          throw new Error(
            `Insufficient balance. Available: ${currency} ${before.toLocaleString()}.`
          );
        }

        const after = roundMoney(before - stake);
        await dbTx
          .update(wallets)
          .set({ balance: after.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, wRow.id));

        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_stake",
          amount: (-stake).toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: after.toFixed(2),
          referenceType: "coinflip",
          referenceId: roundId,
          idempotencyKey: `coinflip_bet_${roundId}`,
          description: `CoinFlip · ${payload.series ? "Series" : "Single"} Stake`,
          metadata: {
            game: "coinflip",
            roundId,
            stake,
            series: payload.series,
            pick: payload.pick,
            currency,
          },
        });

        return after;
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not place bet." },
        { status: 400 }
      );
    }

    const resultSide = flipFairCoin();
    const won = resultSide === payload.pick;

    const round: ServerCoinFlipRound = {
      roundId,
      userId: user.id,
      walletId: user.wallet.id,
      currency,
      stake,
      series: payload.series,
      step: won ? 1 : 0,
      history: won ? [resultSide] : [],
      status: won ? "active" : "lost",
      createdAtMs: Date.now(),
    };
    store.set(roundId, round);

    if (!won) {
      return NextResponse.json({
        ok: true,
        roundId,
        pick: payload.pick,
        resultSide,
        won: false,
        step: 0,
        multiplier: 0,
        payout: 0,
        status: "lost",
        balance: balanceAfterStake,
      });
    }

    const mult = getStepMultiplier(1);
    const potentialPayout = roundMoney(stake * mult);

    if (!round.series) {
      round.status = "won";
      const finalBal = await creditCoinFlipPayout(db, round, mult, potentialPayout, "won");
      return NextResponse.json({
        ok: true,
        roundId,
        pick: payload.pick,
        resultSide,
        won: true,
        step: 1,
        multiplier: mult,
        payout: potentialPayout,
        status: "won",
        balance: finalBal,
      });
    }

    return NextResponse.json({
      ok: true,
      roundId,
      pick: payload.pick,
      resultSide,
      won: true,
      step: 1,
      multiplier: mult,
      potentialPayout,
      payout: 0,
      status: "active",
      balance: balanceAfterStake,
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 2: FLIP (next flip in active Series round)
  // -------------------------------------------------------------------------
  if (payload.action === "flip") {
    const round = store.get(payload.roundId);
    if (!round || round.userId !== user.id || round.status !== "active") {
      return NextResponse.json(
        { error: "No active CoinFlip round found." },
        { status: 400 }
      );
    }

    const resultSide = flipFairCoin();
    const won = resultSide === payload.pick;

    if (!won) {
      round.status = "lost";
      return NextResponse.json({
        ok: true,
        roundId: round.roundId,
        pick: payload.pick,
        resultSide,
        won: false,
        step: round.step,
        multiplier: 0,
        payout: 0,
        status: "lost",
      });
    }

    round.step += 1;
    round.history.push(resultSide);
    const mult = getStepMultiplier(round.step);
    const potentialPayout = roundMoney(round.stake * mult);

    if (round.step >= MAX_SERIES_STEPS) {
      round.status = "won";
      const finalBal = await creditCoinFlipPayout(db, round, mult, potentialPayout, "won");
      return NextResponse.json({
        ok: true,
        roundId: round.roundId,
        pick: payload.pick,
        resultSide,
        won: true,
        step: round.step,
        multiplier: mult,
        payout: potentialPayout,
        status: "won",
        balance: finalBal,
      });
    }

    return NextResponse.json({
      ok: true,
      roundId: round.roundId,
      pick: payload.pick,
      resultSide,
      won: true,
      step: round.step,
      multiplier: mult,
      potentialPayout,
      payout: 0,
      status: "active",
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 3: WITHDRAW (cash out active Series round)
  // -------------------------------------------------------------------------
  const round = store.get(payload.roundId);
  if (!round || round.userId !== user.id || round.status !== "active" || round.step < 1) {
    return NextResponse.json(
      { error: "Nothing available to withdraw for this round." },
      { status: 400 }
    );
  }

  const mult = getStepMultiplier(round.step);
  const payout = roundMoney(round.stake * mult);
  round.status = "cashed_out";

  const finalBal = await creditCoinFlipPayout(db, round, mult, payout, "cashed_out");
  return NextResponse.json({
    ok: true,
    roundId: round.roundId,
    step: round.step,
    multiplier: mult,
    payout,
    status: "cashed_out",
    balance: finalBal,
  });
}
