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
  getKenoMultipliers,
  KENO_DRAW_COUNT,
  KENO_MAX_PICKS,
  KENO_TOTAL_CELLS,
} from "@/lib/casino/keno-config";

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
  risk: z.enum(["low", "medium", "high"]).default("low"),
  selected: z
    .array(z.number().int().min(1).max(KENO_TOTAL_CELLS))
    .min(1)
    .max(KENO_MAX_PICKS),
});

function drawUniqueKenoNumbers(): number[] {
  const pool = Array.from({ length: KENO_TOTAL_CELLS }, (_, idx) => idx + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, KENO_DRAW_COUNT).sort((a, b) => a - b);
}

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
        eq(walletTransactions.referenceType, "keno")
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
      { error: "Invalid Keno bet parameters." },
      { status: 400 }
    );
  }

  const uniqueSelected = Array.from(new Set(parsed.data.selected));
  if (uniqueSelected.length !== parsed.data.selected.length) {
    return NextResponse.json(
      { error: "Selected Keno numbers must be unique." },
      { status: 400 }
    );
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const stake = roundMoney(parsed.data.stake);
  const risk = parsed.data.risk;

  if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const drawn = drawUniqueKenoNumbers();
  const selectedSet = new Set(uniqueSelected);
  const hitNumbers = drawn.filter((n) => selectedSet.has(n));
  const hits = hitNumbers.length;

  const multipliers = getKenoMultipliers(risk, uniqueSelected.length);
  const multiplier = multipliers[hits] ?? 0;
  const payout = multiplier > 0 ? roundMoney(stake * multiplier) : 0;
  const won = payout > 0;
  const roundId = `kno_${user.id}_${crypto.randomBytes(6).toString("hex")}`;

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
        referenceType: "keno",
        referenceId: roundId,
        idempotencyKey: `keno_bet_${roundId}`,
        description: `Keno · ${uniqueSelected.length} picks (${risk})`,
        metadata: {
          game: "keno",
          roundId,
          stake,
          risk,
          selected: uniqueSelected,
          drawn,
          hits,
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
          referenceType: "keno",
          referenceId: roundId,
          idempotencyKey: `keno_win_${roundId}`,
          description: `Keno · Win ${hits}/${uniqueSelected.length} @ x${multiplier.toFixed(2)}`,
          metadata: {
            game: "keno",
            roundId,
            hits,
            multiplier,
            payout,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.keno.play",
        entityType: "casino_round",
        entityId: roundId,
        details: {
          stake,
          risk,
          picks: uniqueSelected.length,
          hits,
          multiplier,
          payout,
          currency,
        },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      drawn,
      hitNumbers,
      hits,
      multiplier,
      won,
      stake,
      payout,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not complete Keno draw.",
      },
      { status: 400 }
    );
  }
}
