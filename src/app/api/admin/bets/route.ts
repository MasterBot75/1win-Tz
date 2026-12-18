import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { bets, betSelections, settlements, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin-guard";

export async function GET(req: Request) {
  const guard = await requireAdmin("bets.read");
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "all";
  const q = searchParams.get("q")?.trim().toLowerCase() || "";

  const db = await ensureDatabaseReady();

  const betRows = await db
    .select({
      id: bets.id,
      betCode: bets.betCode,
      betType: bets.betType,
      stake: bets.stake,
      totalOdds: bets.totalOdds,
      potentialReturn: bets.potentialReturn,
      payout: bets.payout,
      status: bets.status,
      placedAt: bets.placedAt,
      settledAt: bets.settledAt,
      username: users.username,
      email: users.email,
    })
    .from(bets)
    .innerJoin(users, eq(bets.userId, users.id))
    .orderBy(desc(bets.placedAt))
    .limit(100);

  const filtered = betRows.filter((b) => {
    if (status !== "all" && b.status !== status) return false;
    if (q) {
      return (
        b.betCode.toLowerCase().includes(q) ||
        b.username.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const betIds = filtered.map((b) => b.id);
  const [legRows, settleRows] =
    betIds.length > 0
      ? await Promise.all([
          db.select().from(betSelections).where(inArray(betSelections.betId, betIds)),
          db.select().from(settlements).where(inArray(settlements.betId, betIds)),
        ])
      : [[], []];

  const legsMap = new Map<number, typeof legRows>();
  for (const l of legRows) {
    const arr = legsMap.get(l.betId) || [];
    arr.push(l);
    legsMap.set(l.betId, arr);
  }
  const settleMap = new Map(settleRows.map((s) => [s.betId, s]));

  return NextResponse.json({
    bets: filtered.map((b) => ({
      id: b.id,
      betCode: b.betCode,
      betType: b.betType,
      username: b.username,
      email: b.email,
      stake: parseFloat(b.stake),
      totalOdds: parseFloat(b.totalOdds),
      potentialReturn: parseFloat(b.potentialReturn),
      payout: parseFloat(b.payout),
      status: b.status,
      placedAt: b.placedAt.toISOString(),
      settledAt: b.settledAt ? b.settledAt.toISOString() : null,
      settlement: settleMap.get(b.id) ?? null,
      selections: (legsMap.get(b.id) || []).map((l) => ({
        id: l.id,
        matchTitle: l.matchTitle,
        marketName: l.marketName,
        selectionLabel: l.selectionLabel,
        oddsAtPlacement: parseFloat(l.oddsAtPlacement),
        status: l.status,
      })),
    })),
  });
}
