import { and, eq, inArray, or } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { markets, matches, oddsHistory, selections } from "@/db/schema";
import { roundOdds } from "@/lib/utils";

export interface LiveUpdateEvent {
  type: "odds_tick" | "match_clock" | "market_status" | "heartbeat";
  timestamp: string;
  matchId?: number;
  clockMinute?: number | null;
  homeScore?: number;
  awayScore?: number;
  matchStatus?: string;
  selectionUpdates?: Array<{
    selectionId: number;
    marketId: number;
    odds: number;
    previousOdds: number;
    status: string;
  }>;
}

type Listener = (event: LiveUpdateEvent) => void;

const globalBus = globalThis as unknown as {
  __liveListeners?: Set<Listener>;
};

function getListeners(): Set<Listener> {
  if (!globalBus.__liveListeners) {
    globalBus.__liveListeners = new Set<Listener>();
  }
  return globalBus.__liveListeners;
}

export function subscribeLiveEvents(listener: Listener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishLiveEvent(event: LiveUpdateEvent) {
  for (const listener of getListeners()) {
    try {
      listener(event);
    } catch {
      // Ignore closed stream listeners
    }
  }
}

/**
 * Generates a gentle, bounded odds tick ONLY on clearly labeled isDemoData=true live matches
 * so live odds animations and bet-slip odds-change prompts can be verified in real time.
 */
export async function tickDemoLiveOddsOnce(): Promise<LiveUpdateEvent | null> {
  try {
    const db = await ensureDatabaseReady();
    const liveDemoMatches = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.isDemoData, true),
          or(eq(matches.status, "live"), eq(matches.status, "halftime"))
        )
      )
      .limit(5);

    if (liveDemoMatches.length === 0) return null;

    const chosen = liveDemoMatches[Math.floor(Math.random() * liveDemoMatches.length)];
    const openMarkets = await db
      .select()
      .from(markets)
      .where(and(eq(markets.matchId, chosen.id), eq(markets.status, "open")))
      .limit(6);

    if (openMarkets.length === 0) return null;
    const marketIds = openMarkets.map((m) => m.id);
    const openSelections = await db
      .select()
      .from(selections)
      .where(and(inArray(selections.marketId, marketIds), eq(selections.status, "open")));

    if (openSelections.length === 0) return null;

    // Pick 2 distinct selections to nudge smoothly within safe bounds
    const shuffled = [...openSelections].sort(() => Math.random() - 0.5).slice(0, 2);
    const selectionUpdates: NonNullable<LiveUpdateEvent["selectionUpdates"]> = [];

    for (const sampleSel of shuffled) {
      const oldOdds = parseFloat(sampleSel.odds);
      const delta = (Math.random() > 0.5 ? 1 : -1) * (0.02 + Math.floor(Math.random() * 5) * 0.01);
      const nextOdds = roundOdds(Math.max(1.04, Math.min(25, oldOdds + delta)));
      if (Math.abs(nextOdds - oldOdds) < 0.005) continue;

      await db
        .update(selections)
        .set({
          previousOdds: oldOdds.toFixed(4),
          odds: nextOdds.toFixed(4),
          updatedAt: new Date(),
        })
        .where(eq(selections.id, sampleSel.id));

      await db.insert(oddsHistory).values({
        selectionId: sampleSel.id,
        oldOdds: oldOdds.toFixed(4),
        newOdds: nextOdds.toFixed(4),
        source: "demo_live_ticker",
      });

      selectionUpdates.push({
        selectionId: sampleSel.id,
        marketId: sampleSel.marketId,
        odds: nextOdds,
        previousOdds: oldOdds,
        status: sampleSel.status,
      });
    }

    if (selectionUpdates.length === 0) return null;

    // Advance demo match clock gently if under 89'
    let nextClock = chosen.clockMinute;
    if (chosen.status === "live" && nextClock != null && nextClock < 89 && Math.random() > 0.5) {
      nextClock = nextClock + 1;
      await db
        .update(matches)
        .set({ clockMinute: nextClock, updatedAt: new Date() })
        .where(eq(matches.id, chosen.id));
    }

    const event: LiveUpdateEvent = {
      type: "odds_tick",
      timestamp: new Date().toISOString(),
      matchId: chosen.id,
      clockMinute: nextClock,
      homeScore: chosen.homeScore,
      awayScore: chosen.awayScore,
      matchStatus: chosen.status,
      selectionUpdates,
    };

    publishLiveEvent(event);
    return event;
  } catch {
    return null;
  }
}
