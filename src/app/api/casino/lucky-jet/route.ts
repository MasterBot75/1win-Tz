import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { normalizeCurrency, roundMoney } from "@/lib/utils";

interface ServerLuckyJetTicket {
  ticketId: string;
  userId: number;
  walletId: number;
  currency: "TZS" | "KES" | "UGX";
  stake: number;
  crashPoint: number;
  status: "queued" | "flying" | "cashed_out" | "crashed" | "cancelled";
  startedAtMs: number | null;
  createdAtMs: number;
  payout?: number;
  cashedMultiplier?: number;
}

const globalLJ = globalThis as unknown as {
  __luckyJetTickets?: Map<string, ServerLuckyJetTicket>;
};

function getTicketStore(): Map<string, ServerLuckyJetTicket> {
  if (!globalLJ.__luckyJetTickets) {
    globalLJ.__luckyJetTickets = new Map();
  }
  // Prune stale tickets older than 15 minutes
  const cutoff = Date.now() - 15 * 60_000;
  for (const [k, v] of globalLJ.__luckyJetTickets.entries()) {
    if (v.createdAtMs < cutoff) globalLJ.__luckyJetTickets.delete(k);
  }
  return globalLJ.__luckyJetTickets;
}

/**
 * Cryptographically fair 97% RTP crash point generator (matching standard Lucky Jet math).
 * ~3% instant 1.00x edge, heavy tail up to 100.00x.
 */
function generateFairCrashPoint(): number {
  const bytes = crypto.randomBytes(4);
  const randInt = bytes.readUInt32BE(0);
  const r = randInt / 0xffffffff;
  if (r < 0.03) return 1.0;
  const raw = 0.97 / (1 - r);
  return Math.min(100, Math.max(1.01, Math.floor(raw * 100) / 100));
}

/**
 * Standard Lucky Jet exponential growth curve: M(t) = e^(0.068 * t)
 * At t=0s -> 1.00x, t=10s -> 1.97x, t=20s -> 3.90x, t=30s -> 7.69x
 */
const GROWTH_RATE = 0.068;

function multiplierAtElapsedMs(elapsedMs: number): number {
  const sec = Math.max(0, elapsedMs / 1000);
  return Math.floor(Math.exp(GROWTH_RATE * sec) * 100) / 100;
}

const MIN_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 500,
  KES: 25,
  UGX: 1000,
};

const MAX_STAKE: Record<"TZS" | "KES" | "UGX", number> = {
  TZS: 5_000_000,
  KES: 250_000,
  UGX: 7_000_000,
};

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("bet"),
    stake: z.number().positive(),
    panel: z.union([z.literal(1), z.literal(2)]).default(1),
    sharedCrashPoint: z.number().min(1).max(100).optional(),
  }),
  z.object({
    action: z.literal("start"),
    ticketIds: z.array(z.string().min(4)).min(1).max(2),
  }),
  z.object({
    action: z.literal("cashout"),
    ticketId: z.string().min(4),
    multiplier: z.number().min(1.01).max(100),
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
        eq(walletTransactions.referenceType, "lucky_jet")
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
    return NextResponse.json({ error: "Please log in to play with your balance." }, { status: 401 });
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Lucky Jet request." }, { status: 400 });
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

    const ticketId = `lj_${user.id}_${crypto.randomBytes(6).toString("hex")}`;
    // Generate server-authoritative crash point (if user places panel 2 in same round, reuse panel 1's server crashPoint)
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
          throw new Error(`Insufficient balance. Available: ${currency} ${before.toLocaleString()}.`);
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
          referenceType: "lucky_jet",
          referenceId: ticketId,
          idempotencyKey: `lj-stake:${ticketId}`,
          description: `Lucky Jet bet (${currency} ${stake.toLocaleString()})`,
          metadata: { ticketId, panel: body.panel, stake, currency },
        });

        return { balance: after, walletId: wRow.id };
      });

      // If the user already has another queued ticket in this exact waiting window, align crashPoint
      let resolvedCrash = crashPoint;
      for (const existing of store.values()) {
        if (existing.userId === user.id && existing.status === "queued") {
          resolvedCrash = existing.crashPoint;
          break;
        }
      }

      const ticket: ServerLuckyJetTicket = {
        ticketId,
        userId: user.id,
        walletId: txRes.walletId,
        currency,
        stake,
        crashPoint: resolvedCrash,
        status: "queued",
        startedAtMs: null,
        createdAtMs: Date.now(),
      };
      store.set(ticketId, ticket);

      return NextResponse.json({
        ok: true,
        ticketId,
        balance: txRes.balance,
        currency,
        crashPoint: resolvedCrash,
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
    let crashPoint = generateFairCrashPoint();
    for (const id of body.ticketIds) {
      const t = store.get(id);
      if (t && t.userId === user.id && t.status === "queued") {
        t.status = "flying";
        t.startedAtMs = now;
        crashPoint = t.crashPoint;
      }
    }
    return NextResponse.json({ ok: true, crashPoint, startedAtMs: now });
  }

  if (body.action === "cancel") {
    const ticket = store.get(body.ticketId);
    if (!ticket || ticket.userId !== user.id) {
      return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
    }
    if (ticket.status !== "queued") {
      return NextResponse.json(
        { error: "Round already started — cannot cancel." },
        { status: 400 }
      );
    }
    ticket.status = "cancelled";

    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${ticket.walletId} FOR UPDATE`
      );
      const wRow = (locked.rows as Array<{ id: number; balance: string }>)[0];
      if (!wRow) throw new Error("Wallet not found.");
      const before = roundMoney(parseFloat(wRow.balance));
      const after = roundMoney(before + ticket.stake);

      await dbTx
        .update(wallets)
        .set({ balance: after.toFixed(2), updatedAt: new Date() })
        .where(eq(wallets.id, wRow.id));

      await dbTx.insert(walletTransactions).values({
        walletId: wRow.id,
        userId: user.id,
        txType: "bet_void_refund",
        amount: ticket.stake.toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "lucky_jet",
        referenceId: ticket.ticketId,
        idempotencyKey: `lj-cancel:${ticket.ticketId}`,
        description: `Lucky Jet bet cancelled (${ticket.currency} ${ticket.stake.toLocaleString()})`,
        metadata: { ticketId: ticket.ticketId },
      });

      return { balance: after };
    });

    return NextResponse.json({ ok: true, balance: txRes.balance });
  }

  if (body.action === "cashout") {
    const ticket = store.get(body.ticketId);
    if (!ticket || ticket.userId !== user.id) {
      return NextResponse.json({ error: "Active bet not found." }, { status: 404 });
    }
    if (ticket.status === "cashed_out") {
      return NextResponse.json({
        ok: true,
        alreadyCashedOut: true,
        payout: ticket.payout,
        multiplier: ticket.cashedMultiplier,
      });
    }
    if (ticket.status !== "flying" && ticket.status !== "queued") {
      return NextResponse.json({ error: "Round already ended (Flew away)." }, { status: 400 });
    }

    const elapsedMs = ticket.startedAtMs ? Date.now() - ticket.startedAtMs : 1500;
    // Allow small network jitter (+400ms) while strictly enforcing server crashPoint ceiling
    const maxServerMult = multiplierAtElapsedMs(elapsedMs + 450);
    const verifiedMult = Math.min(
      Math.floor(body.multiplier * 100) / 100,
      maxServerMult,
      ticket.crashPoint
    );

    if (verifiedMult < 1.01 || verifiedMult >= ticket.crashPoint + 0.001) {
      ticket.status = "crashed";
      return NextResponse.json({ error: "Flew away before withdrawal." }, { status: 400 });
    }

    // Lock status before DB tx to prevent double payout race
    ticket.status = "cashed_out";
    const payout = roundMoney(ticket.stake * verifiedMult);
    ticket.payout = payout;
    ticket.cashedMultiplier = verifiedMult;

    const txRes = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;
      const locked = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${ticket.walletId} FOR UPDATE`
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
        referenceType: "lucky_jet",
        referenceId: ticket.ticketId,
        idempotencyKey: `lj-payout:${ticket.ticketId}`,
        description: `Lucky Jet win at x${verifiedMult.toFixed(2)} (${ticket.currency} ${payout.toLocaleString()})`,
        metadata: {
          ticketId: ticket.ticketId,
          stake: ticket.stake,
          multiplier: verifiedMult,
          payout,
          currency: ticket.currency,
        },
      });

      await dbTx.insert(auditLogs).values({
        userId: user.id,
        action: "casino.lucky_jet_cashout",
        entityType: "lucky_jet",
        entityId: ticket.ticketId,
        details: {
          stake: ticket.stake,
          multiplier: verifiedMult,
          payout,
          currency: ticket.currency,
        },
      });

      return { balance: after };
    });

    return NextResponse.json({
      ok: true,
      payout,
      multiplier: verifiedMult,
      balance: txRes.balance,
    });
  }

  if (body.action === "round_end") {
    for (const id of body.ticketIds) {
      const t = store.get(id);
      if (t && t.userId === user.id && t.status === "flying") {
        t.status = "crashed";
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
