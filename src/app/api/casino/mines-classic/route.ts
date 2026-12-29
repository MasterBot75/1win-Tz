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
  getMinesMultiplier,
  MINES_GRID_SIZE,
  MINES_STAKE_CONFIG,
  type SupportedCurrency,
} from "@/lib/casino/mines-classic";

interface ServerMinesRound {
  gameId: string;
  userId: number;
  walletId: number;
  currency: SupportedCurrency;
  stake: number;
  traps: number;
  minePositions: number[];
  revealed: number[];
  status: "active" | "cashed_out" | "lost";
  createdAtMs: number;
  payout?: number;
  multiplier?: number;
}

const globalMC = globalThis as unknown as {
  __minesClassicRounds?: Map<string, ServerMinesRound>;
};

function getRoundStore(): Map<string, ServerMinesRound> {
  if (!globalMC.__minesClassicRounds) {
    globalMC.__minesClassicRounds = new Map();
  }
  const cutoff = Date.now() - 30 * 60_000;
  for (const [k, v] of globalMC.__minesClassicRounds.entries()) {
    if (v.createdAtMs < cutoff) globalMC.__minesClassicRounds.delete(k);
  }
  return globalMC.__minesClassicRounds;
}

function generateMinePositions(traps: number): number[] {
  const pool = Array.from({ length: MINES_GRID_SIZE }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, traps).sort((a, b) => a - b);
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    traps: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(7)]),
  }),
  z.object({
    action: z.literal("reveal"),
    gameId: z.string().min(4),
    tileIndex: z.number().int().min(0).max(MINES_GRID_SIZE - 1),
  }),
  z.object({
    action: z.literal("cashout"),
    gameId: z.string().min(4),
  }),
]);

async function creditPayoutTx(
  db: AppDatabase,
  round: ServerMinesRound,
  multiplier: number,
  payout: number
): Promise<number> {
  return db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const locked = await dbTx.execute(
      sql`SELECT id, balance FROM wallets WHERE id = ${round.walletId} FOR UPDATE`
    );
    const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
    if (!wRow) throw new Error("Wallet not found.");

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
      referenceType: "mines_classic",
      referenceId: round.gameId,
      idempotencyKey: `mc-payout:${round.gameId}`,
      description: `Mines Classic win at x${multiplier.toFixed(2)} (${round.currency} ${payout.toLocaleString()})`,
      metadata: {
        gameId: round.gameId,
        stake: round.stake,
        traps: round.traps,
        revealedCount: round.revealed.length,
        multiplier,
        payout,
        currency: round.currency,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: round.userId,
      action: "casino.mines_classic_cashout",
      entityType: "mines_classic",
      entityId: round.gameId,
      details: {
        stake: round.stake,
        traps: round.traps,
        revealedCount: round.revealed.length,
        multiplier,
        payout,
        currency: round.currency,
      },
    });

    return after;
  });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ history: [] });
  }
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
        eq(walletTransactions.referenceType, "mines_classic")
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
    return NextResponse.json({ error: "Invalid Mines Classic request." }, { status: 400 });
  }

  const body = parsed.data;
  const db = await ensureDatabaseReady();
  const store = getRoundStore();

  if (body.action === "start") {
    const currency = normalizeCurrency(user.wallet.currency) as SupportedCurrency;
    const cfg = MINES_STAKE_CONFIG[currency];
    const stake = roundMoney(body.stake);
    if (stake < cfg.min || stake > cfg.max) {
      return NextResponse.json(
        {
          error: `Stake must be between ${currency} ${cfg.min.toLocaleString()} and ${currency} ${cfg.max.toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const gameId = `mc_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const minePositions = generateMinePositions(body.traps);

    try {
      const txRes = await db.transaction(async (tx) => {
        const dbTx = tx as unknown as AppDatabase;
        const locked = await dbTx.execute(
          sql`SELECT id, balance, currency FROM wallets WHERE id = ${user.wallet.id} FOR UPDATE`
        );
        const wRow = (locked.rows as Array<{ id: number; balance: string; currency: string }>)[0];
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
          referenceType: "mines_classic",
          referenceId: gameId,
          idempotencyKey: `mc-stake:${gameId}`,
          description: `Mines Classic bet (${currency} ${stake.toLocaleString()}, ${body.traps} traps)`,
          metadata: { gameId, stake, traps: body.traps, currency },
        });

        return { balance: after, walletId: wRow.id };
      });

      const round: ServerMinesRound = {
        gameId,
        userId: user.id,
        walletId: txRes.walletId,
        currency,
        stake,
        traps: body.traps,
        minePositions,
        revealed: [],
        status: "active",
        createdAtMs: Date.now(),
      };
      store.set(gameId, round);

      return NextResponse.json({
        ok: true,
        gameId,
        balance: txRes.balance,
        currency,
        traps: body.traps,
        stake,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not start round." },
        { status: 400 }
      );
    }
  }

  if (body.action === "reveal") {
    const round = store.get(body.gameId);
    if (!round || round.userId !== user.id) {
      return NextResponse.json({ error: "Active game not found." }, { status: 404 });
    }
    if (round.status !== "active") {
      return NextResponse.json({ error: "Round already finished." }, { status: 400 });
    }
    if (round.revealed.includes(body.tileIndex)) {
      return NextResponse.json({
        ok: true,
        alreadyRevealed: true,
        hitTrap: false,
        revealed: round.revealed,
        multiplier: getMinesMultiplier(round.traps, round.revealed.length),
      });
    }

    if (round.minePositions.includes(body.tileIndex)) {
      round.status = "lost";
      return NextResponse.json({
        ok: true,
        hitTrap: true,
        tileIndex: body.tileIndex,
        revealed: round.revealed,
        minePositions: round.minePositions,
        multiplier: 0,
        payout: 0,
      });
    }

    round.revealed.push(body.tileIndex);
    const mult = getMinesMultiplier(round.traps, round.revealed.length);
    const maxSafe = MINES_GRID_SIZE - round.traps;

    // Auto-cashout if every safe star on the board is cleared
    if (round.revealed.length >= maxSafe) {
      round.status = "cashed_out";
      const payout = roundMoney(round.stake * mult);
      round.multiplier = mult;
      round.payout = payout;
      const balance = await creditPayoutTx(db, round, mult, payout);
      return NextResponse.json({
        ok: true,
        hitTrap: false,
        clearedAll: true,
        tileIndex: body.tileIndex,
        revealed: round.revealed,
        minePositions: round.minePositions,
        multiplier: mult,
        payout,
        balance,
      });
    }

    return NextResponse.json({
      ok: true,
      hitTrap: false,
      clearedAll: false,
      tileIndex: body.tileIndex,
      revealed: round.revealed,
      multiplier: mult,
      payout: roundMoney(round.stake * mult),
    });
  }

  if (body.action === "cashout") {
    const round = store.get(body.gameId);
    if (!round || round.userId !== user.id) {
      return NextResponse.json({ error: "Active game not found." }, { status: 404 });
    }
    if (round.status === "cashed_out") {
      return NextResponse.json({
        ok: true,
        alreadyCashedOut: true,
        multiplier: round.multiplier,
        payout: round.payout,
        minePositions: round.minePositions,
      });
    }
    if (round.status !== "active") {
      return NextResponse.json({ error: "Round already ended." }, { status: 400 });
    }
    if (round.revealed.length === 0) {
      return NextResponse.json(
        { error: "Reveal at least one star before withdrawing." },
        { status: 400 }
      );
    }

    round.status = "cashed_out";
    const mult = getMinesMultiplier(round.traps, round.revealed.length);
    const payout = roundMoney(round.stake * mult);
    round.multiplier = mult;
    round.payout = payout;

    const balance = await creditPayoutTx(db, round, mult, payout);
    return NextResponse.json({
      ok: true,
      multiplier: mult,
      payout,
      balance,
      revealed: round.revealed,
      minePositions: round.minePositions,
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
