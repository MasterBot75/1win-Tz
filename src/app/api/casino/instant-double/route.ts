import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

type DoubleColor = "red" | "blue" | "green";

/** Standard 15-slot Double wheel: 1 Blue (x14), 7 Red (x2), 7 Green (x2) */
const DOUBLE_WHEEL_SLOTS: DoubleColor[] = [
  "blue",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
];

const COLOR_MULT: Record<DoubleColor, number> = {
  red: 2,
  green: 2,
  blue: 14,
};

const MIN_TOTAL_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 250,
  KES: 15,
  UGX: 350,
};

const MAX_TOTAL_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 25_000_000,
  KES: 1_000_000,
  UGX: 35_000_000,
};

const spinSchema = z.object({
  bets: z.object({
    red: z.number().min(0).default(0),
    blue: z.number().min(0).default(0),
    green: z.number().min(0).default(0),
  }),
});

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
  const parsed = spinSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Instant Double bet." }, { status: 400 });
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const red = roundMoney(parsed.data.bets.red);
  const blue = roundMoney(parsed.data.bets.blue);
  const green = roundMoney(parsed.data.bets.green);
  const totalStake = roundMoney(red + blue + green);

  if (totalStake < MIN_TOTAL_STAKE[currency] || totalStake > MAX_TOTAL_STAKE[currency]) {
    return NextResponse.json(
      {
        error: `Total bet must be between ${currency} ${MIN_TOTAL_STAKE[currency].toLocaleString()} and ${currency} ${MAX_TOTAL_STAKE[currency].toLocaleString()}.`,
      },
      { status: 400 }
    );
  }

  const roundId = `dbl_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
  const slotIndex = crypto.randomInt(0, DOUBLE_WHEEL_SLOTS.length);
  const winningColor = DOUBLE_WHEEL_SLOTS[slotIndex];
  const winningMultiplier = COLOR_MULT[winningColor];
  const winningStake = winningColor === "red" ? red : winningColor === "blue" ? blue : green;
  const payout = roundMoney(winningStake * winningMultiplier);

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
      const finalBal = roundMoney(afterStake + payout);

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
        referenceType: "instant_double",
        referenceId: roundId,
        idempotencyKey: `dbl_bet_${roundId}`,
        description: `Instant Double · Stake`,
        metadata: { game: "instant_double", roundId, bets: { red, blue, green }, currency },
      });

      if (payout > 0) {
        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_payout",
          amount: payout.toFixed(2),
          balanceBefore: afterStake.toFixed(2),
          balanceAfter: finalBal.toFixed(2),
          referenceType: "instant_double",
          referenceId: roundId,
          idempotencyKey: `dbl_win_${roundId}`,
          description: `Instant Double · Win (${winningColor.toUpperCase()} x${winningMultiplier})`,
          metadata: {
            game: "instant_double",
            roundId,
            winningColor,
            winningMultiplier,
            payout,
            currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.instant_double.spin",
        entityType: "casino_round",
        entityId: roundId,
        details: { bets: { red, blue, green }, winningColor, winningMultiplier, payout, currency },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId,
      slotIndex,
      winningColor,
      winningMultiplier,
      totalStake,
      payout,
      balance: txRes.balance,
      currency,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not complete spin." },
      { status: 400 }
    );
  }
}
