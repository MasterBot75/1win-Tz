import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";
import {
  generateTowersBoard,
  getTowersMultiplier,
  signTowersState,
  TOWERS_DIFFICULTIES,
  TOWERS_FLOORS,
  verifyTowersState,
  type SignedTowersState,
  type TowersDifficulty,
} from "@/lib/casino/towers-engine";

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

function isValidDifficulty(val: unknown): val is TowersDifficulty {
  return (
    val === "easy" ||
    val === "medium" ||
    val === "hard" ||
    val === "expert" ||
    val === "master"
  );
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
        eq(walletTransactions.referenceType, "towers")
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

async function debitWalletAtomic(
  walletId: number,
  userId: number,
  amount: number,
  description: string,
  referenceId: string,
  idempotencyKey: string,
  metadata: Record<string, unknown>
): Promise<{ ok: true; balance: number } | { ok: false; error: string }> {
  const db = await ensureDatabaseReady();
  try {
    const res = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${walletId} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      if (!wRow) throw new Error("Active wallet not found.");

      const before = roundMoney(parseFloat(wRow.balance));
      if (before < amount) {
        throw new Error(`Insufficient balance. Available: ${before.toLocaleString()}.`);
      }

      const after = roundMoney(before - amount);
      await dbTx
        .update(wallets)
        .set({ balance: after.toFixed(2), updatedAt: new Date() })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId,
        txType: "bet_stake",
        amount: (-amount).toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "towers",
        referenceId,
        idempotencyKey,
        description,
        metadata: { game: "towers", ...metadata },
      });

      return { balance: after };
    });
    return { ok: true, balance: res.balance };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not debit wallet.",
    };
  }
}

async function creditWalletAtomic(
  walletId: number,
  userId: number,
  amount: number,
  description: string,
  referenceId: string,
  idempotencyKey: string,
  metadata: Record<string, unknown>
): Promise<number> {
  const db = await ensureDatabaseReady();
  if (amount <= 0) {
    const [w] = await db
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.id, walletId))
      .limit(1);
    return w ? roundMoney(parseFloat(w.balance)) : 0;
  }

  return db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const locked = await dbTx.execute(
      sql`SELECT id, balance FROM wallets WHERE id = ${walletId} FOR UPDATE`
    );
    const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
    if (!wRow) return 0;

    const before = roundMoney(parseFloat(wRow.balance));
    const after = roundMoney(before + amount);

    await dbTx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wRow.id));

    await dbTx.insert(walletTransactions).values({
      walletId: wRow.id,
      userId,
      txType: "bet_payout",
      amount: amount.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "towers",
      referenceId,
      idempotencyKey,
      description,
      metadata: { game: "towers", ...metadata },
    });

    return after;
  });
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please log in to play with your balance." },
      { status: 401 }
    );
  }

  const currency = normalizeCurrency(user.wallet.currency);
  const walletId = user.wallet.id;
  const body = await request.json().catch(() => null);
  const action = String(body?.action ?? "");

  if (action === "start") {
    const stake = roundMoney(Number(body?.stake ?? 0));
    const difficulty: TowersDifficulty = isValidDifficulty(body?.difficulty)
      ? body.difficulty
      : "easy";

    if (
      !Number.isFinite(stake) ||
      stake < MIN_STAKE[currency] ||
      stake > MAX_STAKE[currency]
    ) {
      return NextResponse.json(
        {
          error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const roundId = `twr_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const debit = await debitWalletAtomic(
      walletId,
      user.id,
      stake,
      `Towers · ${TOWERS_DIFFICULTIES[difficulty].label} (${currency} ${stake.toLocaleString()})`,
      roundId,
      `twr_bet_${roundId}`,
      { roundId, stake, difficulty, currency }
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error }, { status: 400 });
    }

    const state: SignedTowersState = {
      roundId,
      userId: user.id,
      stake,
      difficulty,
      board: generateTowersBoard(difficulty, true),
      picks: [],
      clearedFloors: 0,
      settled: false,
      iat: Date.now(),
    };

    return NextResponse.json({
      ok: true,
      roundId,
      difficulty,
      clearedFloors: 0,
      multiplier: 1.0,
      picks: [],
      roundToken: signTowersState(state),
      balance: debit.balance,
    });
  }

  if (action === "auto") {
    const stake = roundMoney(Number(body?.stake ?? 0));
    const difficulty: TowersDifficulty = isValidDifficulty(body?.difficulty)
      ? body.difficulty
      : "easy";
    const picksInput: unknown = body?.picks;
    const spec = TOWERS_DIFFICULTIES[difficulty];

    if (!Array.isArray(picksInput) || picksInput.length === 0 || picksInput.length > TOWERS_FLOORS) {
      return NextResponse.json({ error: "Select 1 to 9 cells for Autobet." }, { status: 400 });
    }
    const picks = picksInput.map((v) => Math.floor(Number(v)));
    if (picks.some((c) => !Number.isFinite(c) || c < 0 || c >= spec.cols)) {
      return NextResponse.json({ error: "Invalid auto selection." }, { status: 400 });
    }

    if (
      !Number.isFinite(stake) ||
      stake < MIN_STAKE[currency] ||
      stake > MAX_STAKE[currency]
    ) {
      return NextResponse.json(
        {
          error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const roundId = `twra_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const debit = await debitWalletAtomic(
      walletId,
      user.id,
      stake,
      `Towers Auto · ${spec.label} (${picks.length} floors)`,
      roundId,
      `twr_bet_${roundId}`,
      { roundId, stake, difficulty, picks, currency }
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error }, { status: 400 });
    }

    const board = generateTowersBoard(difficulty, true);
    let burned = false;
    let cleared = 0;
    const actualPicks: number[] = [];

    for (let f = 0; f < picks.length; f++) {
      const col = picks[f];
      actualPicks.push(col);
      if (board[f][col] === "flame") {
        burned = true;
        break;
      }
      cleared += 1;
    }

    const multiplier = burned ? 0 : getTowersMultiplier(difficulty, cleared);
    const payout = burned ? 0 : roundMoney(stake * multiplier);
    let balance = debit.balance;
    if (payout > 0) {
      balance = await creditWalletAtomic(
        walletId,
        user.id,
        payout,
        `Towers Auto · Win @ x${multiplier.toFixed(2)}`,
        roundId,
        `twr_win_${roundId}`,
        { roundId, cleared, multiplier, payout, currency }
      );
    }

    const db = await ensureDatabaseReady();
    await db.insert(auditLogs).values({
      userId: user.id,
      action: "casino.towers.auto",
      entityType: "casino_round",
      entityId: roundId,
      details: { stake, difficulty, cleared, burned, multiplier, payout, currency },
    });

    return NextResponse.json({
      ok: true,
      roundId,
      burned,
      clearedFloors: cleared,
      multiplier,
      payout,
      picks: actualPicks,
      board,
      balance,
    });
  }

  // pick & cashout require signed roundToken
  const token = String(body?.roundToken ?? "");
  const state = verifyTowersState(token);
  if (!state || state.userId !== user.id || state.settled) {
    return NextResponse.json(
      { error: "Invalid or expired Towers round." },
      { status: 400 }
    );
  }

  const spec = TOWERS_DIFFICULTIES[state.difficulty];
  const db = await ensureDatabaseReady();

  if (action === "pick") {
    const col = Math.floor(Number(body?.col ?? -1));
    if (!Number.isFinite(col) || col < 0 || col >= spec.cols) {
      return NextResponse.json({ error: "Invalid cell selection." }, { status: 400 });
    }

    const floorIdx = state.clearedFloors;
    if (floorIdx >= TOWERS_FLOORS) {
      return NextResponse.json({ error: "Tower is already completed." }, { status: 400 });
    }

    const cell = state.board[floorIdx][col];
    const nextPicks = [...state.picks, col];

    if (cell === "flame") {
      await db.insert(auditLogs).values({
        userId: user.id,
        action: "casino.towers.burn",
        entityType: "casino_round",
        entityId: state.roundId,
        details: {
          stake: state.stake,
          difficulty: state.difficulty,
          floor: floorIdx + 1,
          col,
          currency,
        },
      });
      const [w] = await db
        .select({ balance: wallets.balance })
        .from(wallets)
        .where(eq(wallets.id, walletId))
        .limit(1);

      return NextResponse.json({
        ok: true,
        burned: true,
        settled: true,
        clearedFloors: state.clearedFloors,
        multiplier: 0,
        payout: 0,
        picks: nextPicks,
        board: state.board,
        roundToken: null,
        balance: w ? roundMoney(parseFloat(w.balance)) : 0,
      });
    }

    const nextCleared = state.clearedFloors + 1;
    const multiplier = getTowersMultiplier(state.difficulty, nextCleared);

    // Auto cashout if player cleared the top 9th floor!
    if (nextCleared >= TOWERS_FLOORS) {
      const payout = roundMoney(state.stake * multiplier);
      const balance = await creditWalletAtomic(
        walletId,
        user.id,
        payout,
        `Towers · Max Floor Win @ x${multiplier.toFixed(2)}`,
        state.roundId,
        `twr_win_${state.roundId}`,
        { roundId: state.roundId, clearedFloors: nextCleared, multiplier, payout, currency }
      );
      await db.insert(auditLogs).values({
        userId: user.id,
        action: "casino.towers.win",
        entityType: "casino_round",
        entityId: state.roundId,
        details: { stake: state.stake, difficulty: state.difficulty, multiplier, payout, currency },
      });

      return NextResponse.json({
        ok: true,
        burned: false,
        settled: true,
        autoCashedOut: true,
        clearedFloors: nextCleared,
        multiplier,
        payout,
        picks: nextPicks,
        board: state.board,
        roundToken: null,
        balance,
      });
    }

    const nextState: SignedTowersState = {
      ...state,
      picks: nextPicks,
      clearedFloors: nextCleared,
    };

    const [w] = await db
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.id, walletId))
      .limit(1);

    return NextResponse.json({
      ok: true,
      burned: false,
      settled: false,
      clearedFloors: nextCleared,
      multiplier,
      payout: roundMoney(state.stake * multiplier),
      picks: nextPicks,
      roundToken: signTowersState(nextState),
      balance: w ? roundMoney(parseFloat(w.balance)) : 0,
    });
  }

  if (action === "cashout") {
    if (state.clearedFloors <= 0) {
      return NextResponse.json(
        { error: "Clear at least 1 floor before cashing out." },
        { status: 400 }
      );
    }

    const multiplier = getTowersMultiplier(state.difficulty, state.clearedFloors);
    const payout = roundMoney(state.stake * multiplier);
    const balance = await creditWalletAtomic(
      walletId,
      user.id,
      payout,
      `Towers · Cashout @ x${multiplier.toFixed(2)}`,
      state.roundId,
      `twr_win_${state.roundId}`,
      {
        roundId: state.roundId,
        clearedFloors: state.clearedFloors,
        multiplier,
        payout,
        currency,
      }
    );

    await db.insert(auditLogs).values({
      userId: user.id,
      action: "casino.towers.cashout",
      entityType: "casino_round",
      entityId: state.roundId,
      details: {
        stake: state.stake,
        difficulty: state.difficulty,
        clearedFloors: state.clearedFloors,
        multiplier,
        payout,
        currency,
      },
    });

    return NextResponse.json({
      ok: true,
      settled: true,
      clearedFloors: state.clearedFloors,
      multiplier,
      payout,
      picks: state.picks,
      board: state.board,
      roundToken: null,
      balance,
    });
  }

  return NextResponse.json({ error: "Unknown Towers action." }, { status: 400 });
}
