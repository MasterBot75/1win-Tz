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
  cardKey,
  createStandardDeck,
  evaluatePokerHand,
  POKER_MAX_HANDS,
  type PokerCard,
  type PokerHandRankId,
} from "@/lib/casino/poker-engine";

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 100,
  KES: 10,
  UGX: 200,
};

const MAX_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 5_000_000,
  KES: 250_000,
  UGX: 10_000_000,
};

const betSchema = z.object({
  action: z.literal("bet"),
  stake: z.number().positive(),
  hands: z.number().int().min(1).max(POKER_MAX_HANDS).default(1),
});

const drawSchema = z.object({
  action: z.literal("draw"),
  roundToken: z.string().min(16),
  held: z.array(z.boolean()).length(5),
});

const requestSchema = z.discriminatedUnion("action", [betSchema, drawSchema]);

interface SignedPokerPayload {
  roundId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  hands: number;
  initialHand: PokerCard[];
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    "1win-tz-poker-signing-fallback"
  );
}

function signRoundPayload(payload: SignedPokerPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verifyRoundPayload(token: string): SignedPokerPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(body)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SignedPokerPayload;
    if (!parsed || typeof parsed.roundId !== "string" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function shuffleDeckCrypto(deck: PokerCard[]): PokerCard[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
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
        eq(walletTransactions.referenceType, "poker")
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
  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Poker request parameters." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();

  // =========================================================================
  // PHASE 1: BET & DEAL INITIAL 5 CARDS
  // =========================================================================
  if (parsed.data.action === "bet") {
    const currency = normalizeCurrency(user.wallet.currency);
    const stake = roundMoney(parsed.data.stake);
    const hands = parsed.data.hands;
    const totalBet = roundMoney(stake * hands);

    if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
      return NextResponse.json(
        {
          error: `Stake per hand must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const deck = shuffleDeckCrypto(createStandardDeck());
    const initialHand = deck.slice(0, 5);
    const roundId = `pkr_${user.id}_${crypto.randomBytes(6).toString("hex")}`;

    try {
      const txRes = await db.transaction(async (tx) => {
        const dbTx = tx as unknown as AppDatabase;
        const locked = await dbTx.execute(
          sql`SELECT id, balance FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
        );
        const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
        if (!wRow) throw new Error("Active wallet not found.");

        const before = roundMoney(parseFloat(wRow.balance));
        if (before < totalBet) {
          throw new Error(
            `Insufficient balance. Available: ${currency} ${before.toLocaleString()}.`
          );
        }

        const afterStake = roundMoney(before - totalBet);
        await dbTx
          .update(wallets)
          .set({ balance: afterStake.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, wRow.id));

        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_stake",
          amount: (-totalBet).toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: afterStake.toFixed(2),
          referenceType: "poker",
          referenceId: roundId,
          idempotencyKey: `poker_bet_${roundId}`,
          description: `Poker · ${hands} ${hands === 1 ? "hand" : "hands"} (${currency} ${stake})`,
          metadata: {
            game: "poker",
            roundId,
            stake,
            hands,
            totalBet,
            currency,
          },
        });

        return { balance: afterStake };
      });

      const roundToken = signRoundPayload({
        roundId,
        userId: user.id,
        walletId: user.wallet.id,
        currency,
        stake,
        hands,
        initialHand,
        exp: Date.now() + 1000 * 60 * 30, // 30 minutes
      });

      return NextResponse.json({
        ok: true,
        roundId,
        roundToken,
        initialHand,
        hands,
        stake,
        totalBet,
        balance: txRes.balance,
        currency,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Could not deal Poker hand.",
        },
        { status: 400 }
      );
    }
  }

  // =========================================================================
  // PHASE 2: HOLD & DRAW REPLACEMENT CARDS ACROSS ALL HANDS
  // =========================================================================
  const payload = verifyRoundPayload(parsed.data.roundToken);
  if (!payload || payload.userId !== user.id) {
    return NextResponse.json(
      { error: "Poker round expired or invalid." },
      { status: 400 }
    );
  }

  const held = parsed.data.held;
  const initialKeys = new Set(payload.initialHand.map(cardKey));
  const remaining47 = createStandardDeck().filter((c) => !initialKeys.has(cardKey(c)));

  const resolvedHands: Array<{
    cards: PokerCard[];
    rankId: PokerHandRankId;
    multiplier: number;
    payout: number;
  }> = [];

  const rankCounts: Partial<Record<PokerHandRankId, number>> = {};
  let totalPayout = 0;

  for (let h = 0; h < payload.hands; h++) {
    const shuffledRem = shuffleDeckCrypto(remaining47);
    let drawCursor = 0;
    const finalCards = payload.initialHand.map((card, idx) =>
      held[idx] ? card : shuffledRem[drawCursor++]
    );
    const evalRes = evaluatePokerHand(finalCards);
    const handPayout =
      evalRes.multiplier > 0 ? roundMoney(payload.stake * evalRes.multiplier) : 0;
    totalPayout = roundMoney(totalPayout + handPayout);
    if (evalRes.rankId !== "high_card") {
      rankCounts[evalRes.rankId] = (rankCounts[evalRes.rankId] ?? 0) + 1;
    }
    resolvedHands.push({
      cards: finalCards,
      rankId: evalRes.rankId,
      multiplier: evalRes.multiplier,
      payout: handPayout,
    });
  }

  try {
    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;

      // Prevent duplicate draws on the same roundId
      const existingDraw = await dbTx
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "casino.poker.draw"),
            eq(auditLogs.entityId, payload.roundId)
          )
        )
        .limit(1);

      if (existingDraw.length > 0) {
        throw new Error("This Poker round has already been settled.");
      }

      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${payload.walletId} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      if (!wRow) throw new Error("Active wallet not found.");

      const before = roundMoney(parseFloat(wRow.balance));
      const finalBal = roundMoney(before + totalPayout);

      if (totalPayout > 0) {
        await dbTx
          .update(wallets)
          .set({ balance: finalBal.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, wRow.id));

        await dbTx.insert(walletTransactions).values({
          walletId: wRow.id,
          userId: user.id,
          txType: "bet_payout",
          amount: totalPayout.toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: finalBal.toFixed(2),
          referenceType: "poker",
          referenceId: payload.roundId,
          idempotencyKey: `poker_win_${payload.roundId}`,
          description: `Poker · Win across ${payload.hands} ${payload.hands === 1 ? "hand" : "hands"}`,
          metadata: {
            game: "poker",
            roundId: payload.roundId,
            hands: payload.hands,
            rankCounts,
            totalPayout,
            currency: payload.currency,
          },
        });
      }

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.poker.draw",
        entityType: "casino_round",
        entityId: payload.roundId,
        details: {
          stake: payload.stake,
          hands: payload.hands,
          held,
          rankCounts,
          totalPayout,
          currency: payload.currency,
        },
      });

      return { balance: finalBal };
    });

    return NextResponse.json({
      ok: true,
      roundId: payload.roundId,
      resolvedHands,
      rankCounts,
      totalPayout,
      totalBet: roundMoney(payload.stake * payload.hands),
      balance: txRes.balance,
      currency: payload.currency,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not settle Poker draw.",
      },
      { status: 400 }
    );
  }
}
