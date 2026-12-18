"use client";

import React, { useMemo, useState } from "react";
import { Radio } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { LeagueMatchTable } from "./LeagueMatchTable";
import type { CardMarketKey } from "./MatchCard";
import { useLiveOddsStream } from "./useLiveOddsStream";
import { cn } from "@/lib/utils";

const QUICK_MARKETS: Array<{ key: CardMarketKey; label: string }> = [
  { key: "1x2", label: "1X2" },
  { key: "double_chance", label: "Double Chance" },
  { key: "over_under_goals", label: "O/U 2.5" },
  { key: "btts", label: "BTTS" },
];

export function LiveCenterClient({ initialMatches }: { initialMatches: MatchDTO[] }) {
  const [matches, setMatches] = useState<MatchDTO[]>(initialMatches);
  const [compFilter, setCompFilter] = useState("all");
  const [activeMarket, setActiveMarket] = useState<CardMarketKey>("1x2");

  useLiveOddsStream(setMatches);

  const liveCompetitions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of matches) {
      map.set(m.competition.slug, m.competition.name);
    }
    return Array.from(map.entries());
  }, [matches]);

  const visibleMatches = useMemo(() => {
    if (compFilter === "all") return matches;
    return matches.filter((m) => m.competition.slug === compFilter);
  }, [matches, compFilter]);

  const groupedLive = useMemo(() => {
    const map = new Map<string, { comp: CompetitionDTO; items: MatchDTO[] }>();
    for (const m of visibleMatches) {
      const ex = map.get(m.competition.slug);
      if (ex) ex.items.push(m);
      else map.set(m.competition.slug, { comp: m.competition, items: [m] });
    }
    return Array.from(map.values());
  }, [visibleMatches]);

  return (
    <div className="space-y-4">
      {/* Live Center Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-gradient-to-r from-[#2D1020] via-[#132638] to-[#0E2431] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF3B6B] to-[#C81E6E] text-white shadow-lg">
            <Radio className="live-dot h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Live In-Play Betting</h1>
            <p className="text-xs text-[#B8CEDB]">
              Real-time scores, match clocks, and live odds updates streaming automatically via SSE.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#081922]/75 px-3 py-1.5 text-[11px] font-bold text-white">
            <span className="live-dot h-2 w-2 rounded-full bg-[#1ED760]" />
            SSE Connected
          </span>
          <span className="rounded-xl bg-[#FF3B6B] px-3 py-1.5 text-xs font-black text-white">
            {matches.length} LIVE
          </span>
        </div>
      </div>

      {/* Live Competition Filter + Quick Market Switcher */}
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCompFilter("all")}
            className={cn(
              "shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition",
              compFilter === "all"
                ? "bg-[#0075FF] text-white"
                : "bg-[#0E2431] text-[#9AB4C3] hover:text-white"
            )}
          >
            All Live ({matches.length})
          </button>
          {liveCompetitions.map(([slug, name]) => (
            <button
              key={slug}
              type="button"
              onClick={() => setCompFilter(slug)}
              className={cn(
                "shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition",
                compFilter === slug
                  ? "bg-[#0075FF] text-white"
                  : "bg-[#0E2431] text-[#9AB4C3] hover:text-white"
              )}
            >
              {name}
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {QUICK_MARKETS.map((mk) => (
            <button
              key={mk.key}
              type="button"
              onClick={() => setActiveMarket(mk.key)}
              className={cn(
                "shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition",
                activeMarket === mk.key
                  ? "bg-[#194057] text-white ring-1 ring-[#0075FF]"
                  : "bg-[#0E2431] text-[#8EA8B8] hover:text-white"
              )}
            >
              {mk.label}
            </button>
          ))}
        </div>
      </div>

      {groupedLive.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0E2431] p-10 text-center text-xs text-[#8EA8B8]">
          No live matches are currently in play for this filter.
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedLive.map(({ comp, items }) => (
            <LeagueMatchTable
              key={comp.slug}
              competition={comp}
              matches={items}
              activeMarket={activeMarket}
            />
          ))}
        </div>
      )}
    </div>
  );
}
