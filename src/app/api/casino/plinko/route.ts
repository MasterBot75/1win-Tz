import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";
import {
  getPlinkoBucketWeights,
  getPlinkoMultipliers,
  type PlinkoRisk,
  type PlinkoRows,
} from "@/lib/casino/plinko-config";

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 100,
  KES: 10,
  UGX: 200,
};

const MAX_TOTAL_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 25_000_000,
  KES: 1_000_000,
  UGX: 35_000_000,
};

function drawFairBucket(weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  const rand = crypto.randomInt(0, total);
  let cursor = 0;
  for (let i = 0; i < weights.length; i++) {
    cursor += weights[i];
    if (rand < cursor) return i;
  }
  return Math.floor(weights.length / 2);
}

function buildPathForBucket(rows: number, bucket: number): number[] {
  const path: number[] = [];
  for (let i = 0; i < rows; i++) {
    path.push(i < bucket ? 1 : 0);
  }
  for (let i = path.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = path[i];
    path[i] = path[j];
    path[j] = tmp;
  }
  return path;
}

const playSchema = z.object({
  stake: z.number().positive(),
  balls: z.union([
    z.literal(1),
    z.literal(10),
    z.literal(20),
    z.literal(50),
    z.literal(100),
  ]),
  risk: z.enum(["low", "medium", "high", "extreme"]).default("extreme"),
  rows: z.number().int().min(8).max(16).default(16),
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
        eq(walletTransactions.referenceType, "plinko")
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
      { error: "Invalid Plinko bet parameters." },
      { status: 400 }
    );
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const stake = roundMoney(parsed.data.stake);
  const balls = parsed.data.balls;
  const risk = parsed.data.risk as PlinkoRisk;
  const rows = parsed.data.rows as PlinkoRows;
  const totalStake = roundMoney(stake * balls);

  if (stake < MIN_STAKE[currency] || totalStake > MAX_TOTAL_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Stake per ball must be at least ${currency} ${MIN_STAKE[currency].toLocaleString()} and total bet under ${currency} ${MAX_TOTAL_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const multipliers = getPlinkoMultipliers(risk, rows);
  const weights = getPlinkoBucketWeights(risk, rows);

  const roundId = `plk_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
  const drops = Array.from({ length: balls }, () => {
    const bucket = drawFairBucket(weights);
    const multiplier = multipliers[bucket];
    const payout = roundMoney(stake * multiplier);
    const path = buildPathForBucket(rows, bucket);
    return { bucket, multiplier, payout, path };
  });

  const totalPayout = roundMoney(drops.reduce((acc, d) => acc + d.payout, 0));
  const avgMultiplier =
    totalStake > 0 ? Number((totalPayout / totalStake).toFixed(2)) : 0;

  const db = await ensureDatabaseReady();

  try {
    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      if (!wRow) throw new Error("Active wallet not found.");

      const before = roundMoney(parseFloat(wRow.balance));
      if (before < totalStake) {
        throw new Error(
          `Insufficient balance. Available: ${currency} ${before.toLocaleString()}.`
        );
      }

      const afterStake = roundMoney(before - totalStake);
      const finalBal = roundMoney(afterStake + totalPayout);

      await dbTx
        .update(wallets)
        .set({ balance: finalBal.toFixed(2), updatedAt: new Date() })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId: user.id,
        txType: "bet_stake",
        amount: (-totalStake).toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: afterStake.toFixed(2),
        referenceType: "plinko",
        referenceId: roundId,
        idempotencyKey: `plinko_bet_${roundId}`,
        description: `Plinko · ${balls} ${balls === 1 ? "Ball" : "Balls"} (${risk}, ${rows} rows)`,
        metadata: {
          game: "plinko",
          roundId,
          stake,
          balls,
          risk,
          rows,
          totalStake,
          currency,
        },
      });

      if (totalPayout > 0) {
        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_payout",
          amount: totalPayout.toFixed(2),
          balanceBefore: afterStake.toFixed(2),
          balanceAfter: finalBal.toFixed(2),
          referenceType: "plinko",
          referenceId: roundId,
          idempotencyKey: `plinko_win_${roundId}`,
          description: `Plinko · Payout (${avgMultiplier.toFixed(2)}x avg)`,
          metadata: {
            game: "plinko",
            roundId,
            balls,
            risk,
            rows,
            totalPayout,
            avgMultiplier,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.plinko.play",
        entityType: "casino_round",
        entityId: roundId,
        details: {
          stake,
          balls,
          risk,
          rows,
          totalStake,
          totalPayout,
          avgMultiplier,
          currency,
        },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      stake,
      balls,
      risk,
      rows,
      drops,
      totalStake,
      totalPayout,
      avgMultiplier,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not complete Plinko drop.",
      },
      { status: 400 }
    );
  }
}
