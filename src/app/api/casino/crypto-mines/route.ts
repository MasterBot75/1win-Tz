import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

export type CryptoMinesRisk = "low" | "medium" | "high";

export interface CryptoMinesCell {
  index: number;
  type: "pump" | "dump" | "burn";
  delta: number; // positive for pump, negative for dump, 0 for burn
}

interface ServerCryptoMinesRound {
  roundId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  risk: CryptoMinesRisk;
  stake: number;
  cells: CryptoMinesCell[];
  revealed: number[];
  multiplier: number;
  status: "active" | "cashed_out" | "burned";
  createdAtMs: number;
}

const RISK_CONFIG: Record<
  CryptoMinesRisk,
  { pumps: number; dumps: number; burns: number; pumpRange: [number, number]; dumpRange: [number, number] }
> = {
  low: { pumps: 14, dumps: 5, burns: 1, pumpRange: [0.04, 0.17], dumpRange: [0.03, 0.21] },
  medium: { pumps: 12, dumps: 6, burns: 2, pumpRange: [0.08, 0.34], dumpRange: [0.05, 0.28] },
  high: { pumps: 9, dumps: 7, burns: 4, pumpRange: [0.16, 0.78], dumpRange: [0.08, 0.38] },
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

const globalCM = globalThis as unknown as {
  __cryptoMinesRounds?: Map<string, ServerCryptoMinesRound>;
};

function getRoundStore(): Map<string, ServerCryptoMinesRound> {
  if (!globalCM.__cryptoMinesRounds) {
    globalCM.__cryptoMinesRounds = new Map();
  }
  const cutoff = Date.now() - 20 * 60_000;
  for (const [k, v] of globalCM.__cryptoMinesRounds.entries()) {
    if (v.createdAtMs < cutoff) globalCM.__cryptoMinesRounds.delete(k);
  }
  return globalCM.__cryptoMinesRounds;
}

function randomInRange(min: number, max: number): number {
  const r = crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
  return Math.round((min + r * (max - min)) * 100) / 100;
}

function generateCryptoBoard(risk: CryptoMinesRisk): CryptoMinesCell[] {
  const cfg = RISK_CONFIG[risk];
  const types: Array<"pump" | "dump" | "burn"> = [
    ...Array(cfg.pumps).fill("pump"),
    ...Array(cfg.dumps).fill("dump"),
    ...Array(cfg.burns).fill("burn"),
  ];
  for (let i = types.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = types[i];
    types[i] = types[j];
    types[j] = tmp;
  }
  return types.map((type, index) => {
    if (type === "burn") return { index, type, delta: 0 };
    if (type === "pump") {
      return { index, type, delta: randomInRange(cfg.pumpRange[0], cfg.pumpRange[1]) };
    }
    return { index, type, delta: -randomInRange(cfg.dumpRange[0], cfg.dumpRange[1]) };
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stake: z.number().positive(),
    risk: z.enum(["low", "medium", "high"]).default("low"),
  }),
  z.object({
    action: z.literal("reveal"),
    roundId: z.string().min(4),
    cellIndex: z.number().int().min(0).max(19),
  }),
  z.object({
    action: z.literal("cashout"),
    roundId: z.string().min(4),
  }),
  z.object({
    action: z.literal("auto_round"),
    stake: z.number().positive(),
    risk: z.enum(["low", "medium", "high"]).default("low"),
    selectedCells: z.array(z.number().int().min(0).max(19)).min(1).max(14),
  }),
]);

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
    return NextResponse.json({ error: "Invalid Crypto Mines request." }, { status: 400 });
  }

  const body = parsed.data;
  const db = await ensureDatabaseReady();
  const store = getRoundStore();

  if (body.action === "start") {
    const currency = normalizeCurrency(user.wallet.currency);
    const stake = roundMoney(body.stake);
    if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
      return NextResponse.json(
        {
          error: `Stake must be between ${currency} ${MIN_STAKE[currency].toLocaleString()} and ${currency} ${MAX_STAKE[currency].toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const roundId = `cm_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const cells = generateCryptoBoard(body.risk);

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
          referenceType: "crypto_mines",
          referenceId: roundId,
          idempotencyKey: `cm_bet_${roundId}`,
          description: `Crypto Mines (${body.risk}) · Stake`,
          metadata: { game: "crypto_mines", roundId, risk: body.risk, stake, currency },
        });

        return { balance: after, walletId: wRow.id };
      });

      store.set(roundId, {
        roundId,
        userId: user.id,
        walletId: txRes.walletId,
        currency,
        risk: body.risk,
        stake,
        cells,
        revealed: [],
        multiplier: 1.0,
        status: "active",
        createdAtMs: Date.now(),
      });

      return NextResponse.json({
        ok: true,
        roundId,
        balance: txRes.balance,
        currency,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not start round." },
        { status: 400 }
      );
    }
  }

  if (body.action === "reveal") {
    const round = store.get(body.roundId);
    if (!round || round.userId !== user.id) {
      return NextResponse.json({ error: "Round not found." }, { status: 404 });
    }
    if (round.status !== "active") {
      return NextResponse.json({ error: "Round already ended." }, { status: 400 });
    }
    if (round.revealed.includes(body.cellIndex)) {
      return NextResponse.json({ error: "Cell already opened." }, { status: 400 });
    }

    const cell = round.cells[body.cellIndex];
    round.revealed.push(body.cellIndex);

    if (cell.type === "burn") {
      round.status = "burned";
      round.multiplier = 0;
      return NextResponse.json({
        ok: true,
        burned: true,
        cell,
        multiplier: 0,
        board: round.cells,
      });
    }

    round.multiplier = Math.max(0.1, Math.round((round.multiplier + cell.delta) * 100) / 100);
    return NextResponse.json({
      ok: true,
      burned: false,
      cell,
      multiplier: round.multiplier,
      payoutPreview: roundMoney(round.stake * round.multiplier),
    });
  }

  if (body.action === "cashout") {
    const round = store.get(body.roundId);
    if (!round || round.userId !== user.id) {
      return NextResponse.json({ error: "Round not found." }, { status: 404 });
    }
    if (round.status !== "active" || round.revealed.length === 0) {
      return NextResponse.json({ error: "Open at least one cell before cashing out." }, { status: 400 });
    }

    const payout = roundMoney(round.stake * round.multiplier);
    round.status = "cashed_out";

    const txRes = await db.transaction(async (tx) => {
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
        userId: user.id,
        txType: "bet_payout",
        amount: payout.toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "crypto_mines",
        referenceId: round.roundId,
        idempotencyKey: `cm_win_${round.roundId}`,
        description: `Crypto Mines · Cashout @ x${round.multiplier.toFixed(2)}`,
        metadata: { game: "crypto_mines", roundId: round.roundId, multiplier: round.multiplier, payout },
      });

      return { balance: after };
    });

    return NextResponse.json({
      ok: true,
      multiplier: round.multiplier,
      payout,
      balance: txRes.balance,
      board: round.cells,
    });
  }

  if (body.action === "auto_round") {
    const currency = normalizeCurrency(user.wallet.currency);
    const stake = roundMoney(body.stake);
    if (stake < MIN_STAKE[currency] || stake > MAX_STAKE[currency]) {
      return NextResponse.json({ error: "Invalid stake." }, { status: 400 });
    }

    const roundId = `cma_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const cells = generateCryptoBoard(body.risk);
    const uniqueSelected = Array.from(new Set(body.selectedCells));

    let burned = false;
    let mult = 1.0;
    for (const idx of uniqueSelected) {
      const c = cells[idx];
      if (c.type === "burn") {
        burned = true;
        mult = 0;
        break;
      }
      mult = Math.max(0.1, Math.round((mult + c.delta) * 100) / 100);
    }

    const payout = burned ? 0 : roundMoney(stake * mult);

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
          referenceType: "crypto_mines",
          referenceId: roundId,
          idempotencyKey: `cm_auto_bet_${roundId}`,
          description: `Crypto Mines Auto (${body.risk}) · Stake`,
          metadata: { game: "crypto_mines", roundId, risk: body.risk, stake, selected: uniqueSelected },
        });

        if (payout > 0) {
          await dbTx.insert(walletTransactions).values({
            walletId: wRow.id,
            userId: user.id,
            txType: "bet_payout",
            amount: payout.toFixed(2),
            balanceBefore: afterStake.toFixed(2),
            balanceAfter: finalBal.toFixed(2),
            referenceType: "crypto_mines",
            referenceId: roundId,
            idempotencyKey: `cm_auto_win_${roundId}`,
            description: `Crypto Mines Auto · Win @ x${mult.toFixed(2)}`,
            metadata: { game: "crypto_mines", roundId, multiplier: mult, payout },
          });
        }

        await dbTx.insert(auditLogs).values({
          userId: user.id,
          action: "casino.crypto_mines.auto",
          entityType: "casino_round",
          entityId: roundId,
          details: { risk: body.risk, stake, burned, mult, payout },
        });

        return { balance: finalBal };
      });

      return NextResponse.json({
        ok: true,
        roundId,
        burned,
        multiplier: mult,
        payout,
        balance: txRes.balance,
        board: cells,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Auto round failed." },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
