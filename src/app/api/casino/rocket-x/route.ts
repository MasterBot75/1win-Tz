import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

interface ServerRocketXTicket {
  ticketId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  crashPoint: number;
  status: "queued" | "flying" | "cashed_out" | "exploded" | "cancelled";
  startedAtMs: number | null;
  createdAtMs: number;
  payout?: number;
  cashedMultiplier?: number;
}

const globalRX = globalThis as unknown as {
  __rocketXTickets?: Map<string, ServerRocketXTicket>;
};

function getTicketStore(): Map<string, ServerRocketXTicket> {
  if (!globalRX.__rocketXTickets) {
    globalRX.__rocketXTickets = new Map();
  }
  const cutoff = Date.now() - 15 * 60_000;
  for (const [k, v] of globalRX.__rocketXTickets.entries()) {
    if (v.createdAtMs < cutoff) globalRX.__rocketXTickets.delete(k);
  }
  return globalRX.__rocketXTickets;
}

function generateFairCrashPoint(): number {
  const bytes = crypto.randomBytes(4);
  const randInt = bytes.readUInt32BE(0);
  const r = randInt / 0xffffffff;
  if (r < 0.03) return 1.01;
  const raw = 0.97 / (1 - r);
  return Math.min(200, Math.max(1.01, Math.floor(raw * 100) / 100));
}

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 500,
  KES: 25,
  UGX: 1000,
};

const MAX_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 25_000_000,
  KES: 1_000_000,
  UGX: 35_000_000,
};

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("bet"),
    stake: z.number().positive(),
    panel: z.union([z.literal(1), z.literal(2)]).default(1),
  }),
  z.object({
    action: z.literal("start"),
    ticketIds: z.array(z.string().min(4)).min(1).max(2),
  }),
  z.object({
    action: z.literal("cashout"),
    ticketId: z.string().min(4),
    multiplier: z.number().min(1.01).max(200),
  }),
  z.object({
    action: z.literal("cancel"),
    ticketId: z.string().min(4),
  }),
  z.object({
    action: z.literal("round_end"),
    ticketIds: z.array(z.string().min(4)).max(2),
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
        eq(walletTransactions.referenceType, "rocket_x")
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
    return NextResponse.json({ error: "Invalid Rocket X request." }, { status: 400 });
  }

  const body = parsed.data;
  const db = await ensureDatabaseReady();
  const store = getTicketStore();

  if (body.action === "bet") {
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

    const ticketId = `rx_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    const crashPoint = generateFairCrashPoint();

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
          referenceType: "rocket_x",
          referenceId: ticketId,
          idempotencyKey: `rx_bet_${ticketId}`,
          description: `Rocket X · Stake (Panel ${body.panel})`,
          metadata: { game: "rocket_x", panel: body.panel, ticketId, stake, currency },
        });

        await dbTx.insert(auditLogs).values({
          userId: user.id,
          action: "casino.rocket_x.bet",
          entityType: "casino_round",
          entityId: ticketId,
          details: { stake, currency, panel: body.panel },
        });

        return { balance: after, walletId: wRow.id };
      });

      const ticket: ServerRocketXTicket = {
        ticketId,
        userId: user.id,
        walletId: txRes.walletId,
        currency,
        stake,
        crashPoint,
        status: "queued",
        startedAtMs: null,
        createdAtMs: Date.now(),
      };
      store.set(ticketId, ticket);

      return NextResponse.json({
        ok: true,
        ticketId,
        stake,
        crashPoint,
        balance: txRes.balance,
        currency,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not place bet." },
        { status: 400 }
      );
    }
  }

  if (body.action === "start") {
    const now = Date.now();
    let sharedCrash: number | null = null;
    for (const id of body.ticketIds) {
      const t = store.get(id);
      if (t && t.userId === user.id && t.status === "queued") {
        if (sharedCrash === null) sharedCrash = t.crashPoint;
        else t.crashPoint = sharedCrash;
        t.status = "flying";
        t.startedAtMs = now;
      }
    }
    return NextResponse.json({ ok: true, crashPoint: sharedCrash });
  }

  if (body.action === "cancel") {
    const t = store.get(body.ticketId);
    if (!t || t.userId !== user.id) {
      return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
    }
    if (t.status !== "queued") {
      return NextResponse.json({ error: "Cannot cancel after liftoff." }, { status: 400 });
    }
    t.status = "cancelled";

    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${t.walletId} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      if (!wRow) throw new Error("Wallet not found.");
      const before = roundMoney(parseFloat(wRow.balance));
      const after = roundMoney(before + t.stake);

      await dbTx
        .update(wallets)
        .set({ balance: after.toFixed(2), updatedAt: new Date() })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId: user.id,
        txType: "bet_void_refund",
        amount: t.stake.toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "rocket_x",
        referenceId: t.ticketId,
        idempotencyKey: `rx_cancel_${t.ticketId}`,
        description: `Rocket X · Cancelled Bet Refund`,
        metadata: { game: "rocket_x", ticketId: t.ticketId, refunded: t.stake },
      });

      return { balance: after };
    });

    return NextResponse.json({ ok: true, balance: txRes.balance });
  }

  if (body.action === "cashout") {
    const t = store.get(body.ticketId);
    if (!t || t.userId !== user.id) {
      return NextResponse.json({ error: "Active bet not found." }, { status: 404 });
    }
    if (t.status === "cashed_out") {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        payout: t.payout,
        multiplier: t.cashedMultiplier,
      });
    }
    if (t.status !== "flying") {
      return NextResponse.json({ error: "Rocket already exploded." }, { status: 400 });
    }

    const requestedMult = Math.floor(body.multiplier * 100) / 100;
    if (requestedMult > t.crashPoint) {
      t.status = "exploded";
      return NextResponse.json(
        { error: `Rocket exploded at x${t.crashPoint.toFixed(2)}.`, crashPoint: t.crashPoint },
        { status: 400 }
      );
    }

    const payout = roundMoney(t.stake * requestedMult);
    t.status = "cashed_out";
    t.payout = payout;
    t.cashedMultiplier = requestedMult;

    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${t.walletId} FOR UPDATE`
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
        referenceType: "rocket_x",
        referenceId: t.ticketId,
        idempotencyKey: `rx_win_${t.ticketId}`,
        description: `Rocket X · Win @ x${requestedMult.toFixed(2)}`,
        metadata: {
          game: "rocket_x",
          ticketId: t.ticketId,
          stake: t.stake,
          multiplier: requestedMult,
          payout,
          currency: t.currency,
        },
      });

      return { balance: after };
    });

    return NextResponse.json({
      ok: true,
      multiplier: requestedMult,
      payout,
      balance: txRes.balance,
      currency: t.currency,
    });
  }

  if (body.action === "round_end") {
    for (const id of body.ticketIds) {
      const t = store.get(id);
      if (t && t.userId === user.id && t.status === "flying") {
        t.status = "exploded";
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
