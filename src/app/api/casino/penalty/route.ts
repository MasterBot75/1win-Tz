import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

const PENALTY_MULTIPLIERS = [1.76, 3.3, 7.08, 15.17] as const;

// Conditional goal probability per step to maintain ~96% RTP across all 4 steps
const STEP_WIN_PROBABILITY = [
  0.96 / 1.76, // ~54.55% for step 1 (1.76x)
  1.76 / 3.3, // ~53.33% for step 2 (3.30x)
  3.3 / 7.08, // ~46.61% for step 3 (7.08x)
  7.08 / 15.17, // ~46.67% for step 4 (15.17x)
] as const;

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

interface ServerPenaltyRound {
  roundId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  series: boolean;
  step: number; // 0..4 goals scored
  status: "active" | "saved" | "cashed_out" | "won";
  createdAtMs: number;
}

const globalPenalty = globalThis as unknown as {
  __penaltyRounds?: Map<string, ServerPenaltyRound>;
};

function getRoundStore(): Map<string, ServerPenaltyRound> {
  if (!globalPenalty.__penaltyRounds) {
    globalPenalty.__penaltyRounds = new Map();
  }
  const cutoff = Date.now() - 20 * 60_000;
  for (const [k, v] of globalPenalty.__penaltyRounds.entries()) {
    if (v.createdAtMs < cutoff) globalPenalty.__penaltyRounds.delete(k);
  }
  return globalPenalty.__penaltyRounds;
}

function resolveFairShot(stepIndex: number, targetZone: number): {
  scored: boolean;
  keeperZone: number;
} {
  const prob = STEP_WIN_PROBABILITY[Math.min(stepIndex, STEP_WIN_PROBABILITY.length - 1)];
  const r = crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
  const scored = r < prob;
  if (!scored) {
    return { scored: false, keeperZone: targetZone };
  }
  const otherZones = [0, 1, 2, 3, 4].filter((z) => z !== targetZone);
  const keeperZone = otherZones[crypto.randomInt(0, otherZones.length)];
  return { scored: true, keeperZone };
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    series: z.boolean().default(true),
    targetZone: z.number().int().min(0).max(4).optional(),
  }),
  z.object({
    action: z.literal("shoot"),
    roundId: z.string().min(4),
    targetZone: z.number().int().min(0).max(4),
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
        eq(walletTransactions.referenceType, "penalty")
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

async function creditPenaltyPayout(
  db: AppDatabase,
  round: ServerPenaltyRound,
  multiplier: number,
  payout: number,
  reason: "won" | "cashed_out"
): Promise<number> {
  const txRes = await db.transaction(async (tx) => {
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
      referenceType: "penalty",
      referenceId: round.roundId,
      idempotencyKey: `penalty_win_${round.roundId}`,
      description: `Penalty · Win @ ${multiplier.toFixed(2)}x`,
      metadata: {
        game: "penalty",
        roundId: round.roundId,
        step: round.step,
        multiplier,
        payout,
        reason,
        currency: round.currency,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: round.userId,
      action: "casino.penalty.payout",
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

  return txRes;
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
      { error: "Invalid Penalty request parameters." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const store = getRoundStore();
  const payload = parsed.data;

  // -------------------------------------------------------------------------
  // ACTION 1: START (deduct stake & optionally shoot first kick immediately)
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

    const roundId = `pen_${user.id}_${crypto.randomBytes(6).toString("hex")}`;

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
          referenceType: "penalty",
          referenceId: roundId,
          idempotencyKey: `penalty_bet_${roundId}`,
          description: `Penalty · ${payload.series ? "Series" : "Single"} Stake`,
          metadata: {
            game: "penalty",
            roundId,
            stake,
            series: payload.series,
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

    const round: ServerPenaltyRound = {
      roundId,
      userId: user.id,
      walletId: user.wallet.id,
      currency,
      stake,
      series: payload.series,
      step: 0,
      status: "active",
      createdAtMs: Date.now(),
    };
    store.set(roundId, round);

    // Immediately resolve the first shot if targetZone was provided
    if (payload.targetZone !== undefined) {
      const { scored, keeperZone } = resolveFairShot(0, payload.targetZone);
      if (!scored) {
        round.status = "saved";
        return NextResponse.json({
          ok: true,
          roundId,
          scored: false,
          targetZone: payload.targetZone,
          keeperZone,
          step: 0,
          multiplier: 0,
          payout: 0,
          status: "saved",
          balance: balanceAfterStake,
        });
      }

      round.step = 1;
      const mult = PENALTY_MULTIPLIERS[0];
      const potentialPayout = roundMoney(stake * mult);

      if (!round.series) {
        round.status = "won";
        const finalBal = await creditPenaltyPayout(db, round, mult, potentialPayout, "won");
        return NextResponse.json({
          ok: true,
          roundId,
          scored: true,
          targetZone: payload.targetZone,
          keeperZone,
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
        scored: true,
        targetZone: payload.targetZone,
        keeperZone,
        step: 1,
        multiplier: mult,
        potentialPayout,
        payout: 0,
        status: "active",
        balance: balanceAfterStake,
      });
    }

    return NextResponse.json({
      ok: true,
      roundId,
      step: 0,
      status: "active",
      balance: balanceAfterStake,
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 2: SHOOT (next kick in an active Series round)
  // -------------------------------------------------------------------------
  if (payload.action === "shoot") {
    const round = store.get(payload.roundId);
    if (!round || round.userId !== user.id || round.status !== "active") {
      return NextResponse.json(
        { error: "No active Penalty round found." },
        { status: 400 }
      );
    }

    const { scored, keeperZone } = resolveFairShot(round.step, payload.targetZone);
    if (!scored) {
      round.status = "saved";
      return NextResponse.json({
        ok: true,
        roundId: round.roundId,
        scored: false,
        targetZone: payload.targetZone,
        keeperZone,
        step: round.step,
        multiplier: 0,
        payout: 0,
        status: "saved",
      });
    }

    round.step += 1;
    const mult = PENALTY_MULTIPLIERS[round.step - 1];
    const potentialPayout = roundMoney(round.stake * mult);

    // Completed all 4 steps (or single mode) -> auto settle win
    if (!round.series || round.step >= PENALTY_MULTIPLIERS.length) {
      round.status = "won";
      const finalBal = await creditPenaltyPayout(db, round, mult, potentialPayout, "won");
      return NextResponse.json({
        ok: true,
        roundId: round.roundId,
        scored: true,
        targetZone: payload.targetZone,
        keeperZone,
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
      scored: true,
      targetZone: payload.targetZone,
      keeperZone,
      step: round.step,
      multiplier: mult,
      potentialPayout,
      payout: 0,
      status: "active",
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 3: WITHDRAW (cash out active Series round with 1+ goals scored)
  // -------------------------------------------------------------------------
  const round = store.get(payload.roundId);
  if (!round || round.userId !== user.id || round.status !== "active" || round.step < 1) {
    return NextResponse.json(
      { error: "Nothing available to withdraw for this round." },
      { status: 400 }
    );
  }

  const mult = PENALTY_MULTIPLIERS[round.step - 1];
  const payout = roundMoney(round.stake * mult);
  round.status = "cashed_out";

  const finalBal = await creditPenaltyPayout(db, round, mult, payout, "cashed_out");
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
