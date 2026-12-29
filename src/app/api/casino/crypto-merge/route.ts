import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

type MergeRisk = "low" | "medium" | "high";

interface MergeCell {
  level: number; // 1..11 crypto level, 0 = empty, -1 = burn/crash flame
  boost?: number; // multiplier boost gained on this cell
}

interface ServerCryptoMergeRound {
  roundId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  risk: MergeRisk;
  step: number;
  multiplier: number;
  board: MergeCell[]; // length 9
  stepHistory: Array<{ step: number; multiplier: number }>;
  status: "active" | "crashed" | "cashed_out";
  createdAtMs: number;
}

const RISK_PARAMS: Record<
  MergeRisk,
  { crashProb: number; stepFactor: number; mergeBonusBase: number }
> = {
  // Expected multiplier factor per step ~= 0.97 / (1 - crashProb) -> ~96-97% RTP
  low: { crashProb: 0.085, stepFactor: 1.06, mergeBonusBase: 0.03 },
  medium: { crashProb: 0.165, stepFactor: 1.155, mergeBonusBase: 0.06 },
  high: { crashProb: 0.27, stepFactor: 1.32, mergeBonusBase: 0.12 },
};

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

const globalMerge = globalThis as unknown as {
  __cryptoMergeRounds?: Map<string, ServerCryptoMergeRound>;
};

function getRoundStore(): Map<string, ServerCryptoMergeRound> {
  if (!globalMerge.__cryptoMergeRounds) {
    globalMerge.__cryptoMergeRounds = new Map();
  }
  const cutoff = Date.now() - 20 * 60_000;
  for (const [k, v] of globalMerge.__cryptoMergeRounds.entries()) {
    if (v.createdAtMs < cutoff) globalMerge.__cryptoMergeRounds.delete(k);
  }
  return globalMerge.__cryptoMergeRounds;
}

function emptyBoard(): MergeCell[] {
  return Array.from({ length: 9 }, () => ({ level: 0 }));
}

function pickSpawnLevel(step: number): number {
  const r = crypto.randomInt(0, 100);
  if (step <= 2) {
    if (r < 34) return 1;
    if (r < 64) return 2;
    if (r < 86) return 3;
    return 4;
  }
  if (r < 26) return 1;
  if (r < 50) return 2;
  if (r < 72) return 3;
  if (r < 88) return 4;
  if (r < 96) return 5;
  return 6;
}

/**
 * Spawns 2-3 new crypto coins onto empty slots and executes 3-of-a-kind chain merges.
 * Returns { board, mergedCount, maxLevel }
 */
function advanceBoardSafely(
  prevBoard: MergeCell[],
  step: number
): { board: MergeCell[]; mergedCount: number; maxLevel: number } {
  const board: MergeCell[] = prevBoard.map((c) => ({ level: c.level > 0 ? c.level : 0 }));
  const empties: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i].level === 0) empties.push(i);
  }

  // Spawn 2..3 coins (or fewer if board is nearly full)
  const spawnCount = Math.min(empties.length, step === 1 ? 3 : 2 + crypto.randomInt(0, 2));
  // Prefer creating occasional pairs/triples so merges feel lively and frequent!
  const existingLevels = board.filter((c) => c.level > 0).map((c) => c.level);

  for (let s = 0; s < spawnCount; s++) {
    const pickIdx = crypto.randomInt(0, empties.length);
    const cellIdx = empties.splice(pickIdx, 1)[0];
    let lvl = pickSpawnLevel(step);
    if (existingLevels.length > 0 && crypto.randomInt(0, 100) < 42) {
      lvl = existingLevels[crypto.randomInt(0, existingLevels.length)];
    }
    board[cellIdx] = { level: Math.min(11, lvl) };
    existingLevels.push(lvl);
  }

  // Chain-resolve 3-of-a-kind merges (3 coins of level L -> 1 coin of level L+1)
  let mergedCount = 0;
  let mergedThisPass = true;
  while (mergedThisPass) {
    mergedThisPass = false;
    for (let lvl = 1; lvl <= 10; lvl++) {
      const indices: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (board[i].level === lvl) indices.push(i);
      }
      if (indices.length >= 3) {
        const target = indices[0];
        board[target] = { level: Math.min(11, lvl + 1), boost: Number((0.02 * lvl).toFixed(2)) };
        board[indices[1]] = { level: 0 };
        board[indices[2]] = { level: 0 };
        mergedCount += 1;
        mergedThisPass = true;
        break;
      }
    }
  }

  // Ensure at least 2 empty cells remain so a safe step never artificially deadlocks
  const remainingEmpties = board.filter((c) => c.level === 0).length;
  if (remainingEmpties < 2) {
    // Merge lowest two coins into +1 to keep play flowing cleanly
    const occupied = board
      .map((c, idx) => ({ idx, lvl: c.level }))
      .filter((x) => x.lvl > 0)
      .sort((a, b) => a.lvl - b.lvl);
    if (occupied.length >= 2) {
      board[occupied[0].idx] = { level: Math.min(11, occupied[0].lvl + 1), boost: 0.03 };
      board[occupied[1].idx] = { level: 0 };
      mergedCount += 1;
    }
  }

  const maxLevel = board.reduce((m, c) => Math.max(m, c.level), 1);
  return { board, mergedCount, maxLevel };
}

function buildCrashedBoard(prevBoard: MergeCell[]): MergeCell[] {
  const board: MergeCell[] = prevBoard.map((c) => ({ level: c.level > 0 ? c.level : 0 }));
  const empties = board
    .map((c, i) => (c.level === 0 ? i : -1))
    .filter((i) => i >= 0);
  const flameIdx =
    empties.length > 0
      ? empties[crypto.randomInt(0, empties.length)]
      : crypto.randomInt(0, 9);
  board[flameIdx] = { level: -1 };
  return board;
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    risk: z.enum(["low", "medium", "high"]).default("low"),
  }),
  z.object({
    action: z.literal("next_step"),
    roundId: z.string().min(4),
  }),
  z.object({
    action: z.literal("cashout"),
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
        eq(walletTransactions.referenceType, "crypto_merge")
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
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Crypto Merge request parameters." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const store = getRoundStore();
  const payload = parsed.data;

  // -------------------------------------------------------------------------
  // ACTION 1: START (deduct stake & resolve Step 1)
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

    const roundId = `cmg_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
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
          referenceType: "crypto_merge",
          referenceId: roundId,
          idempotencyKey: `crypto_merge_bet_${roundId}`,
          description: `Crypto Merge · ${payload.risk.toUpperCase()}`,
          metadata: {
            game: "crypto_merge",
            roundId,
            stake,
            risk: payload.risk,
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

    const riskCfg = RISK_PARAMS[payload.risk];
    const r = crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
    const crashed = r < riskCfg.crashProb;

    if (crashed) {
      const crashedBoard = buildCrashedBoard(emptyBoard());
      const round: ServerCryptoMergeRound = {
        roundId,
        userId: user.id,
        walletId: user.wallet.id,
        currency,
        stake,
        risk: payload.risk,
        step: 1,
        multiplier: 0,
        board: crashedBoard,
        stepHistory: [],
        status: "crashed",
        createdAtMs: Date.now(),
      };
      store.set(roundId, round);
      return NextResponse.json({
        ok: true,
        roundId,
        status: "crashed",
        step: 1,
        multiplier: 0,
        potentialPayout: 0,
        board: crashedBoard,
        mergedCount: 0,
        balance: balanceAfterStake,
      });
    }

    const { board, mergedCount } = advanceBoardSafely(emptyBoard(), 1);
    const mult = Number(
      (
        riskCfg.stepFactor +
        mergedCount * riskCfg.mergeBonusBase * 0.5
      ).toFixed(2)
    );
    const potentialPayout = roundMoney(stake * mult);

    const round: ServerCryptoMergeRound = {
      roundId,
      userId: user.id,
      walletId: user.wallet.id,
      currency,
      stake,
      risk: payload.risk,
      step: 1,
      multiplier: mult,
      board,
      stepHistory: [{ step: 1, multiplier: mult }],
      status: "active",
      createdAtMs: Date.now(),
    };
    store.set(roundId, round);

    return NextResponse.json({
      ok: true,
      roundId,
      status: "active",
      step: 1,
      multiplier: mult,
      potentialPayout,
      board,
      mergedCount,
      stepHistory: round.stepHistory,
      balance: balanceAfterStake,
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 2: NEXT_STEP
  // -------------------------------------------------------------------------
  if (payload.action === "next_step") {
    const round = store.get(payload.roundId);
    if (!round || round.userId !== user.id || round.status !== "active") {
      return NextResponse.json(
        { error: "No active Crypto Merge round found." },
        { status: 400 }
      );
    }

    const riskCfg = RISK_PARAMS[round.risk];
    const r = crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
    const crashed = r < riskCfg.crashProb;
    round.step += 1;

    if (crashed) {
      round.status = "crashed";
      round.multiplier = 0;
      round.board = buildCrashedBoard(round.board);
      return NextResponse.json({
        ok: true,
        roundId: round.roundId,
        status: "crashed",
        step: round.step,
        multiplier: 0,
        potentialPayout: 0,
        board: round.board,
        mergedCount: 0,
        stepHistory: round.stepHistory,
      });
    }

    const { board, mergedCount } = advanceBoardSafely(round.board, round.step);
    const nextMult = Number(
      (
        round.multiplier * riskCfg.stepFactor +
        mergedCount * riskCfg.mergeBonusBase
      ).toFixed(2)
    );
    round.board = board;
    round.multiplier = Math.min(500, nextMult);
    round.stepHistory.push({ step: round.step, multiplier: round.multiplier });

    return NextResponse.json({
      ok: true,
      roundId: round.roundId,
      status: "active",
      step: round.step,
      multiplier: round.multiplier,
      potentialPayout: roundMoney(round.stake * round.multiplier),
      board: round.board,
      mergedCount,
      stepHistory: round.stepHistory,
    });
  }

  // -------------------------------------------------------------------------
  // ACTION 3: CASHOUT
  // -------------------------------------------------------------------------
  const round = store.get(payload.roundId);
  if (!round || round.userId !== user.id || round.status !== "active" || round.step < 1) {
    return NextResponse.json(
      { error: "Nothing available to cash out for this round." },
      { status: 400 }
    );
  }

  const payout = roundMoney(round.stake * round.multiplier);
  round.status = "cashed_out";

  const finalBal = await db.transaction(async (tx) => {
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
      referenceType: "crypto_merge",
      referenceId: round.roundId,
      idempotencyKey: `crypto_merge_win_${round.roundId}`,
      description: `Crypto Merge · Cashout @ x${round.multiplier.toFixed(2)}`,
      metadata: {
        game: "crypto_merge",
        roundId: round.roundId,
        step: round.step,
        risk: round.risk,
        multiplier: round.multiplier,
        payout,
        currency: round.currency,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: round.userId,
      action: "casino.crypto_merge.cashout",
      entityType: "casino_round",
      entityId: round.roundId,
      details: {
        stake: round.stake,
        step: round.step,
        risk: round.risk,
        multiplier: round.multiplier,
        payout,
        currency: round.currency,
      },
    });

    return after;
  });

  return NextResponse.json({
    ok: true,
    roundId: round.roundId,
    status: "cashed_out",
    step: round.step,
    multiplier: round.multiplier,
    payout,
    balance: finalBal,
  });
}
