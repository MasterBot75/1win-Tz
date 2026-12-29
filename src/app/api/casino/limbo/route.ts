import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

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

/** Cryptographically fair 96% RTP Limbo multiplier generator (matches 48% win chance @ x2.00) */
function generateFairLimboMultiplier(): number {
  const bytes = crypto.randomBytes(4);
  const randInt = bytes.readUInt32BE(0);
  const r = randInt / 0x100000000; // [0, 1)
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(1_000_000, Math.max(1.0, Math.floor(raw * 100) / 100));
}

const playSchema = z.object({
  stake: z.number().positive(),
  targets: z.array(z.number().min(1.01).max(1_000_000)).min(1).max(3),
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
        eq(walletTransactions.referenceType, "limbo")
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
    return NextResponse.json({ error: "Invalid Limbo bet parameters." }, { status: 400 });
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const stake = roundMoney(parsed.data.stake);
  const targets = parsed.data.targets.map((t) => Math.max(1.01, Math.min(1_000_000, Math.round(t * 100) / 100)));
  const totalStake = roundMoney(stake * targets.length);

  if (stake < MIN_STAKE[currency] || totalStake > MAX_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Stake per bet must be at least ${currency} ${MIN_STAKE[currency].toLocaleString()} and total stake under ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const roundId = `lmb_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
  const resultMultiplier = generateFairLimboMultiplier();

  const betResults = targets.map((target, index) => {
    const won = resultMultiplier >= target;
    const payout = won ? roundMoney(stake * target) : 0;
    return { index: index + 1, target, won, payout };
  });
  const totalPayout = roundMoney(betResults.reduce((acc, r) => acc + r.payout, 0));

  const db = await ensureDatabaseReady();

  try {
    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance, currency FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string; currency: string }>)[0];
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
        referenceType: "limbo",
        referenceId: roundId,
        idempotencyKey: `limbo_bet_${roundId}`,
        description: `Limbo · ${targets.length}× Stake`,
        metadata: { game: "limbo", roundId, stake, targets, resultMultiplier, currency },
      });

      if (totalPayout > 0) {
        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_payout",
          amount: totalPayout.toFixed(2),
          balanceBefore: afterStake.toFixed(2),
          balanceAfter: finalBal.toFixed(2),
          referenceType: "limbo",
          referenceId: roundId,
          idempotencyKey: `limbo_win_${roundId}`,
          description: `Limbo · Win @ x${resultMultiplier.toFixed(2)}`,
          metadata: {
            game: "limbo",
            roundId,
            resultMultiplier,
            betResults,
            totalPayout,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.limbo.play",
        entityType: "casino_round",
        entityId: roundId,
        details: { stake, targets, resultMultiplier, totalPayout, currency },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      resultMultiplier,
      betResults,
      totalStake,
      totalPayout,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not complete Limbo round." },
      { status: 400 }
    );
  }
}
