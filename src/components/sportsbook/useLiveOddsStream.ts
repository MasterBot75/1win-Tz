"use client";

import { useEffect } from "react";
import type { MatchDTO, SelectionStatus } from "@/types/sportsbook";
import { useBetSlip } from "@/context/BetSlipContext";

interface LiveStreamPayload {
  type: "odds_tick" | "match_clock" | "market_status" | "heartbeat";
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

export function useLiveOddsStream(
  setMatches: React.Dispatch<React.SetStateAction<MatchDTO[]>>
) {
  const { updateLiveSelectionOdds } = useBetSlip();

  useEffect(() => {
    const source = new EventSource("/api/stream/live");

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as LiveStreamPayload;
        if ((data.type !== "odds_tick" && data.type !== "match_clock") || !data.matchId) return;

        if (data.selectionUpdates) {
          for (const upd of data.selectionUpdates) {
            updateLiveSelectionOdds(
              upd.selectionId,
              upd.odds,
              upd.status as SelectionStatus
            );
          }
        }

        setMatches((prev) =>
          prev.map((m) => {
            if (m.id !== data.matchId) return m;
            return {
              ...m,
              clockMinute: data.clockMinute !== undefined ? data.clockMinute : m.clockMinute,
              homeScore: data.homeScore !== undefined ? data.homeScore : m.homeScore,
              awayScore: data.awayScore !== undefined ? data.awayScore : m.awayScore,
              status: (data.matchStatus as MatchDTO["status"]) ?? m.status,
              markets: data.selectionUpdates
                ? m.markets.map((mk) => ({
                    ...mk,
                    selections: mk.selections.map((sel) => {
                      const found = data.selectionUpdates?.find(
                        (u) => u.selectionId === sel.id
                      );
                      if (!found) return sel;
                      return {
                        ...sel,
                        previousOdds: found.previousOdds,
                        odds: found.odds,
                        status: found.status as SelectionStatus,
                      };
                    }),
                  }))
                : m.markets,
            };
          })
        );
      } catch {
        // Ignore malformed SSE chunks
      }
    };

    return () => {
      source.close();
    };
  }, [setMatches, updateLiveSelectionOdds]);
}
