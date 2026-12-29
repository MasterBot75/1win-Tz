import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

const RTP_PERCENT = 94; // Exact match to Over 50 -> 50% -> x1.88 & Under 50 -> 49% -> x1.91

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 100,
  KES: 10,
  UGX: 200,
};

const MAX_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 25_000_000,
  KES: 1_000_000,
  UGX: 35_000_000,
};

const playSchema = z.object({
  stake: z.number().positive(),
  target: z.number().int().min(7).max(99),
  direction: z.enum(["over", "under"]).default("over"),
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
        eq(walletTransactions.referenceType, "dice")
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
      { error: "Invalid Dice bet parameters." },
      { status: 400 }
    );
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const stake = roundMoney(parsed.data.stake);
  const { target, direction } = parsed.data;

  if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const winChance = direction === "over" ? 100 - target : target - 1;
  if (winChance < 1 || winChance > 98) {
    return NextResponse.json({ error: "Invalid target range." }, { status: 400 });
  }

  const multiplier = Math.max(
    1.01,
    Math.floor((RTP_PERCENT / winChance) * 100) / 100
  );

  // Cryptographically fair integer roll in [1, 100]
  const roll = crypto.randomInt(1, 101);
  const won = direction === "over" ? roll > target : roll < target;
  const payout = won ? roundMoney(stake * multiplier) : 0;
  const roundId = `dic_${user.id}_${crypto.randomBytes(6).toString("hex")}`;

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
        referenceType: "dice",
        referenceId: roundId,
        idempotencyKey: `dice_bet_${roundId}`,
        description: `Dice · ${direction === "over" ? "Over" : "Under"} ${target}`,
        metadata: {
          game: "dice",
          roundId,
          stake,
          target,
          direction,
          roll,
          won,
          multiplier,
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
          referenceType: "dice",
          referenceId: roundId,
          idempotencyKey: `dice_win_${roundId}`,
          description: `Dice · Win @ x${multiplier.toFixed(2)} (Roll ${roll})`,
          metadata: {
            game: "dice",
            roundId,
            roll,
            multiplier,
            payout,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.dice.play",
        entityType: "casino_round",
        entityId: roundId,
        details: { stake, target, direction, roll, won, multiplier, payout, currency },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      roll,
      won,
      target,
      direction,
      winChance,
      multiplier,
      stake,
      payout,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not complete Dice roll.",
      },
      { status: 400 }
    );
  }
}
