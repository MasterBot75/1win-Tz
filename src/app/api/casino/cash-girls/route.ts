import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

type CashGirlsDifficulty = "easy" | "medium" | "hard";

interface WheelOutcome {
  kind: "exp" | "multiplier";
  multiplier: number;
  expGain: number;
  label: string;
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

/**
 * Weighted outcome tables per difficulty (~96% RTP).
 * Landing on `20exp` awards +20 EXP toward unlocking the next VIP look.
 * Landing on a multiplier credits `stake * multiplier` immediately.
 */
const DIFFICULTY_TABLES: Record<
  CashGirlsDifficulty,
  Array<{ weight: number; kind: "exp" | "multiplier"; mult: number }>
> = {
  easy: [
    { weight: 520, kind: "exp", mult: 0 },
    { weight: 120, kind: "multiplier", mult: 1.06 },
    { weight: 105, kind: "multiplier", mult: 1.15 },
    { weight: 85, kind: "multiplier", mult: 1.46 },
    { weight: 65, kind: "multiplier", mult: 1.94 },
    { weight: 45, kind: "multiplier", mult: 2.38 },
    { weight: 28, kind: "multiplier", mult: 3.15 },
    { weight: 18, kind: "multiplier", mult: 5.36 },
    { weight: 9, kind: "multiplier", mult: 6.23 },
    { weight: 4, kind: "multiplier", mult: 12.5 },
    { weight: 1, kind: "multiplier", mult: 25.0 },
  ],
  medium: [
    { weight: 680, kind: "exp", mult: 0 },
    { weight: 95, kind: "multiplier", mult: 1.40 },
    { weight: 75, kind: "multiplier", mult: 1.92 },
    { weight: 55, kind: "multiplier", mult: 2.66 },
    { weight: 40, kind: "multiplier", mult: 3.80 },
    { weight: 28, kind: "multiplier", mult: 5.81 },
    { weight: 16, kind: "multiplier", mult: 8.03 },
    { weight: 7, kind: "multiplier", mult: 16.0 },
    { weight: 3, kind: "multiplier", mult: 35.0 },
    { weight: 1, kind: "multiplier", mult: 71.1 },
  ],
  hard: [
    { weight: 800, kind: "exp", mult: 0 },
    { weight: 65, kind: "multiplier", mult: 2.45 },
    { weight: 48, kind: "multiplier", mult: 3.60 },
    { weight: 35, kind: "multiplier", mult: 5.95 },
    { weight: 24, kind: "multiplier", mult: 9.40 },
    { weight: 15, kind: "multiplier", mult: 16.85 },
    { weight: 8, kind: "multiplier", mult: 32.5 },
    { weight: 4, kind: "multiplier", mult: 65.85 },
    { weight: 1, kind: "multiplier", mult: 120.0 },
  ],
};

function drawFairCashGirlsOutcome(difficulty: CashGirlsDifficulty): WheelOutcome {
  const table = DIFFICULTY_TABLES[difficulty];
  const totalWeight = table.reduce((acc, row) => acc + row.weight, 0);
  const rand = crypto.randomInt(0, totalWeight);
  let cursor = 0;
  for (const row of table) {
    cursor += row.weight;
    if (rand < cursor) {
      if (row.kind === "exp") {
        return { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
      }
      return {
        kind: "multiplier",
        multiplier: row.mult,
        expGain: 0,
        label: `x${row.mult.toFixed(2)}`,
      };
    }
  }
  return { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
}

const playSchema = z.object({
  stake: z.number().positive(),
  difficulty: z.enum(["easy", "medium", "hard"]).default("easy"),
});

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
        eq(walletTransactions.referenceType, "cash_girls")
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
  const parsed = playSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Cash Girls bet parameters." },
      { status: 400 }
    );
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const stake = roundMoney(parsed.data.stake);
  const difficulty = parsed.data.difficulty;

  if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const roundId = `cgl_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
  const outcome = drawFairCashGirlsOutcome(difficulty);
  const payout =
    outcome.kind === "multiplier" ? roundMoney(stake * outcome.multiplier) : 0;

  const db = await ensureDatabaseReady();

  try {
    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance, currency FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
      );
      const wRow = (
        locked.rows as Array<{ id: number; balance: string; currency: string }>
      )[0];
      if (!wRow) throw new Error("Active wallet not found.");

      const before = roundMoney(parseFloat(wRow.balance));
      if (before < stake) {
        throw new Error(
          `Insufficient balance. Available: ${currency} ${before.toLocaleString()}.`
        );
      }

      const afterStake = roundMoney(before - stake);
      const finalBal = roundMoney(afterStake + payout);

      await dbTx
        .update(wallets)
        .set({ balance: finalBal.toFixed(2), updatedAt: new Date() })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId: user.id,
        txType: "bet_stake",
        amount: (-stake).toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: afterStake.toFixed(2),
        referenceType: "cash_girls",
        referenceId: roundId,
        idempotencyKey: `cash_girls_bet_${roundId}`,
        description: `Cash Girls · ${difficulty.toUpperCase()}`,
        metadata: {
          game: "cash_girls",
          roundId,
          stake,
          difficulty,
          outcome,
          currency,
        },
      });

      if (payout > 0) {
        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_payout",
          amount: payout.toFixed(2),
          balanceBefore: afterStake.toFixed(2),
          balanceAfter: finalBal.toFixed(2),
          referenceType: "cash_girls",
          referenceId: roundId,
          idempotencyKey: `cash_girls_win_${roundId}`,
          description: `Cash Girls · Win @ ${outcome.label}`,
          metadata: {
            game: "cash_girls",
            roundId,
            difficulty,
            multiplier: outcome.multiplier,
            payout,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.cash_girls.play",
        entityType: "casino_round",
        entityId: roundId,
        details: { stake, difficulty, outcome, payout, currency },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      difficulty,
      outcome,
      stake,
      payout,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not complete Cash Girls round.",
      },
      { status: 400 }
    );
  }
}
