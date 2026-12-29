import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";
import {
  canSplitHand,
  drawBjCardServer,
  evaluate21Plus3,
  evaluateBjHand,
  evaluatePerfectPairs,
  playDealerToStand,
  settleHandAgainstDealer,
  signBlackjackState,
  verifyBlackjackState,
  type BjPlayerHandState,
  type BjSideBetResult,
  type SignedBlackjackState,
} from "@/lib/casino/blackjack-engine";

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
        eq(walletTransactions.referenceType, "blackjack")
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
        referenceType: "blackjack",
        referenceId,
        idempotencyKey,
        description,
        metadata: { game: "blackjack", ...metadata },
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
      referenceType: "blackjack",
      referenceId,
      idempotencyKey,
      description,
      metadata: { game: "blackjack", ...metadata },
    });

    return after;
  });
}

async function finalizeRoundIfNeeded(
  state: SignedBlackjackState,
  walletId: number,
  currency: string
): Promise<{ state: SignedBlackjackState; totalPayout: number; balance: number }> {
  const db = await ensureDatabaseReady();
  const allDone = state.hands.every(
    (h) => h.stood || evaluateBjHand(h.cards, state.isSplit).isBust
  );
  if (!allDone) {
    const [w] = await db
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.id, walletId))
      .limit(1);
    return {
      state,
      totalPayout: 0,
      balance: w ? roundMoney(parseFloat(w.balance)) : 0,
    };
  }

  const anyLiveHand = state.hands.some(
    (h) => !evaluateBjHand(h.cards, state.isSplit).isBust
  );
  const finalDealerCards = anyLiveHand
    ? playDealerToStand(state.dealerCards, drawBjCardServer)
    : state.dealerCards;

  const settledHands = state.hands.map((h) =>
    settleHandAgainstDealer(h, finalDealerCards, state.isSplit)
  );
  const handsPayout = roundMoney(
    settledHands.reduce((acc, h) => acc + h.payout, 0)
  );

  const finalState: SignedBlackjackState = {
    ...state,
    dealerCards: finalDealerCards,
    hands: settledHands,
    settled: true,
  };

  const balance = await creditWalletAtomic(
    walletId,
    state.userId,
    handsPayout,
    `Blackjack · Payout (${settledHands.map((h) => h.outcome).join(", ")})`,
    state.roundId,
    `bj_win_${state.roundId}`,
    {
      roundId: state.roundId,
      outcomes: settledHands.map((h) => h.outcome),
      payout: handsPayout,
      currency,
    }
  );

  await db.insert(auditLogs).values({
    userId: state.userId,
    action: "casino.blackjack.settled",
    entityType: "casino_round",
    entityId: state.roundId,
    details: {
      hands: settledHands.map((h) => ({
        stake: h.stake,
        outcome: h.outcome,
        payout: h.payout,
      })),
      totalPayout: handsPayout,
      currency,
    },
  });

  return { state: finalState, totalPayout: handsPayout, balance };
}

function buildPublicPayload(
  state: SignedBlackjackState,
  balance: number,
  sideBets?: BjSideBetResult,
  extra?: Record<string, unknown>
) {
  return {
    ok: true,
    roundId: state.roundId,
    settled: state.settled,
    dealerCards: state.settled ? state.dealerCards : [state.dealerCards[0]],
    dealerHidden: !state.settled,
    hands: state.hands,
    activeHandIndex: state.activeHandIndex,
    isSplit: state.isSplit,
    roundToken: state.settled ? null : signBlackjackState(state),
    balance,
    ...(sideBets ? { sideBets } : {}),
    ...(extra ?? {}),
  };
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

  if (action === "deal") {
    const stake = roundMoney(Number(body?.stake ?? 0));
    const perfectPairsStake = roundMoney(
      Math.max(0, Number(body?.perfectPairsStake ?? 0))
    );
    const twentyOnePlusThreeStake = roundMoney(
      Math.max(0, Number(body?.twentyOnePlusThreeStake ?? 0))
    );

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

    const totalWager = roundMoney(
      stake + perfectPairsStake + twentyOnePlusThreeStake
    );
    const roundId = `bj_${user.id}_${crypto.randomBytes(6).toString("hex")}`;

    const debit = await debitWalletAtomic(
      walletId,
      user.id,
      totalWager,
      `Blackjack · Deal (${currency} ${stake.toLocaleString()})`,
      roundId,
      `bj_deal_${roundId}`,
      {
        roundId,
        stake,
        perfectPairsStake,
        twentyOnePlusThreeStake,
        currency,
      }
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error }, { status: 400 });
    }

    const p1 = drawBjCardServer();
    const d1 = drawBjCardServer();
    const p2 = drawBjCardServer();
    const d2 = drawBjCardServer();

    const pp = evaluatePerfectPairs(p1, p2, perfectPairsStake);
    const t21 = evaluate21Plus3(p1, p2, d1, twentyOnePlusThreeStake);
    const sideBetPayout = roundMoney(pp.payout + t21.payout);

    let balance = debit.balance;
    if (sideBetPayout > 0) {
      balance = await creditWalletAtomic(
        walletId,
        user.id,
        sideBetPayout,
        `Blackjack · Side Bet Win (${[pp.label, t21.label].filter(Boolean).join(", ")})`,
        roundId,
        `bj_side_${roundId}`,
        { roundId, sideBetPayout, currency }
      );
    }

    const sideBets: BjSideBetResult = {
      perfectPairsStake,
      perfectPairsMultiplier: pp.multiplier,
      perfectPairsPayout: pp.payout,
      perfectPairsLabel: pp.label,
      twentyOnePlusThreeStake,
      twentyOnePlusThreeMultiplier: t21.multiplier,
      twentyOnePlusThreePayout: t21.payout,
      twentyOnePlusThreeLabel: t21.label,
    };

    const initialHand: BjPlayerHandState = {
      cards: [p1, p2],
      stake,
      doubled: false,
      stood: false,
      outcome: "playing",
      payout: 0,
    };

    let state: SignedBlackjackState = {
      roundId,
      userId: user.id,
      dealerCards: [d1, d2],
      hands: [initialHand],
      activeHandIndex: 0,
      isSplit: false,
      settled: false,
      sideBetPayout,
      iat: Date.now(),
    };

    const pEval = evaluateBjHand(initialHand.cards);
    const dEval = evaluateBjHand([d1, d2]);
    if (pEval.isBlackjack || dEval.isBlackjack) {
      state.hands[0].stood = true;
      const fin = await finalizeRoundIfNeeded(state, walletId, currency);
      state = fin.state;
      balance = fin.balance;
    }

    return NextResponse.json(
      buildPublicPayload(state, balance, sideBets, { sideBetPayout })
    );
  }

  // Subsequent actions require valid signed roundToken
  const token = String(body?.roundToken ?? "");
  const state = verifyBlackjackState(token);
  if (!state || state.userId !== user.id || state.settled) {
    return NextResponse.json(
      { error: "Invalid or expired Blackjack round." },
      { status: 400 }
    );
  }

  const activeIdx = state.activeHandIndex;
  const activeHand = state.hands[activeIdx];
  if (!activeHand || activeHand.stood) {
    return NextResponse.json(
      { error: "Hand is already complete." },
      { status: 400 }
    );
  }

  if (action === "hit") {
    const nextCards = [...activeHand.cards, drawBjCardServer()];
    const ev = evaluateBjHand(nextCards, state.isSplit);
    const updatedHand: BjPlayerHandState = {
      ...activeHand,
      cards: nextCards,
      stood: ev.isBust || ev.total === 21,
      outcome: ev.isBust ? "bust" : "playing",
    };

    const nextHands = state.hands.map((h, i) =>
      i === activeIdx ? updatedHand : h
    );
    let nextActiveIdx = activeIdx;
    if (updatedHand.stood && activeIdx + 1 < nextHands.length) {
      nextActiveIdx = activeIdx + 1;
    }

    const nextState: SignedBlackjackState = {
      ...state,
      hands: nextHands,
      activeHandIndex: nextActiveIdx,
    };

    const fin = await finalizeRoundIfNeeded(nextState, walletId, currency);
    return NextResponse.json(buildPublicPayload(fin.state, fin.balance));
  }

  if (action === "stand") {
    const nextHands = state.hands.map((h, i) =>
      i === activeIdx ? { ...h, stood: true } : h
    );
    const nextActiveIdx =
      activeIdx + 1 < nextHands.length ? activeIdx + 1 : activeIdx;
    const nextState: SignedBlackjackState = {
      ...state,
      hands: nextHands,
      activeHandIndex: nextActiveIdx,
    };

    const fin = await finalizeRoundIfNeeded(nextState, walletId, currency);
    return NextResponse.json(buildPublicPayload(fin.state, fin.balance));
  }

  if (action === "double") {
    if (activeHand.cards.length !== 2) {
      return NextResponse.json(
        { error: "Double is only allowed on a 2-card hand." },
        { status: 400 }
      );
    }
    const debit = await debitWalletAtomic(
      walletId,
      user.id,
      activeHand.stake,
      `Blackjack · Double Down (${currency} ${activeHand.stake.toLocaleString()})`,
      state.roundId,
      `bj_dbl_${state.roundId}_${activeIdx}`,
      { roundId: state.roundId, stake: activeHand.stake, currency }
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error }, { status: 400 });
    }

    const nextCards = [...activeHand.cards, drawBjCardServer()];
    const ev = evaluateBjHand(nextCards, state.isSplit);
    const updatedHand: BjPlayerHandState = {
      ...activeHand,
      cards: nextCards,
      stake: roundMoney(activeHand.stake * 2),
      doubled: true,
      stood: true,
      outcome: ev.isBust ? "bust" : "playing",
    };

    const nextHands = state.hands.map((h, i) =>
      i === activeIdx ? updatedHand : h
    );
    const nextActiveIdx =
      activeIdx + 1 < nextHands.length ? activeIdx + 1 : activeIdx;

    const nextState: SignedBlackjackState = {
      ...state,
      hands: nextHands,
      activeHandIndex: nextActiveIdx,
    };

    const fin = await finalizeRoundIfNeeded(nextState, walletId, currency);
    return NextResponse.json(buildPublicPayload(fin.state, fin.balance));
  }

  if (action === "split") {
    if (state.isSplit || !canSplitHand(activeHand.cards)) {
      return NextResponse.json(
        { error: "Split is only available on an initial equal-value pair." },
        { status: 400 }
      );
    }

    const debit = await debitWalletAtomic(
      walletId,
      user.id,
      activeHand.stake,
      `Blackjack · Split (${currency} ${activeHand.stake.toLocaleString()})`,
      state.roundId,
      `bj_split_${state.roundId}`,
      { roundId: state.roundId, stake: activeHand.stake, currency }
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error }, { status: 400 });
    }

    const h1: BjPlayerHandState = {
      cards: [activeHand.cards[0], drawBjCardServer()],
      stake: activeHand.stake,
      doubled: false,
      stood: false,
      outcome: "playing",
      payout: 0,
    };
    const h2: BjPlayerHandState = {
      cards: [activeHand.cards[1], drawBjCardServer()],
      stake: activeHand.stake,
      doubled: false,
      stood: false,
      outcome: "playing",
      payout: 0,
    };

    const nextState: SignedBlackjackState = {
      ...state,
      hands: [h1, h2],
      activeHandIndex: 0,
      isSplit: true,
    };

    return NextResponse.json(buildPublicPayload(nextState, debit.balance));
  }

  return NextResponse.json(
    { error: "Unknown Blackjack action." },
    { status: 400 }
  );
}
