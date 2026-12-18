"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Clock, Globe, Search, Trophy } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { LeagueMatchTable } from "./LeagueMatchTable";
import type { CardMarketKey } from "./MatchCard";
import { useLiveOddsStream } from "./useLiveOddsStream";
import {
  TournamentModal,
  filterMatchesByTimeWindow,
  type TimeWindowKey,
} from "./TournamentModal";
import { cn } from "@/lib/utils";

interface FootballHubClientProps {
  initialMatches: MatchDTO[];
  competitions: CompetitionDTO[];
  initialCompetition?: string;
  initialSearch?: string;
  providerName: string;
  usingRealFeed: boolean;
}

const SPORT_TILES = [
  { key: "top", label: "Top", icon: "🔥", activeBg: "from-[#356380] to-[#234861]", href: null },
  { key: "football", label: "Football", icon: "⚽", activeBg: "from-[#0075FF] to-[#0052B4]", href: null },
  { key: "hockey", label: "Ice Hockey", icon: "🏒", activeBg: "", href: "/sports?sport=hockey" },
  { key: "basketball", label: "Basketball", icon: "🏀", activeBg: "", href: "/sports?sport=basketball" },
  { key: "tennis", label: "Tennis", icon: "🎾", activeBg: "", href: "/sports?sport=tennis" },
  { key: "volleyball", label: "Volleyball", icon: "🏐", activeBg: "", href: "/sports?sport=volleyball" },
  { key: "esports", label: "Esports", icon: "🎮", activeBg: "", href: "/sports?sport=esports" },
];

const QUICK_MARKETS: Array<{ key: CardMarketKey; label: string }> = [
  { key: "1x2", label: "1X2" },
  { key: "double_chance", label: "Double Chance" },
  { key: "over_under_goals", label: "O/U 2.5" },
  { key: "btts", label: "BTTS" },
];

export function FootballHubClient({
  initialMatches,
  competitions,
  initialCompetition = "all",
  initialSearch = "",
}: FootballHubClientProps) {
  const [matches, setMatches] = useState<MatchDTO[]>(initialMatches);
  const [competition, setCompetition] = useState(initialCompetition);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [timeWindow, setTimeWindow] = useState<TimeWindowKey>("all");
  const [visibleLeaguesCount, setVisibleLeaguesCount] = useState(20);
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "upcoming" | "odds" | "top">("all");
  const [activeMarket, setActiveMarket] = useState<CardMarketKey>("1x2");
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(initialSearch));
  const [search, setSearch] = useState(initialSearch);

  useEffect(() => {
    setCompetition(initialCompetition);
    setSelectedCountry(null);
    setVisibleLeaguesCount(20);
  }, [initialCompetition]);

  useEffect(() => {
    setSearch(initialSearch);
    if (initialSearch) setSearchOpen(true);
  }, [initialSearch]);

  useLiveOddsStream(setMatches);

  const liveTotal = useMemo(
    () => matches.filter((m) => m.status === "live" || m.status === "halftime").length,
    [matches]
  );

  const countryTotal = useMemo(
    () => new Set(matches.map((m) => m.competition.countryName)).size,
    [matches]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const windowed = filterMatchesByTimeWindow(matches, timeWindow);
    return windowed.filter((m) => {
      if (competition !== "all" && m.competition.slug !== competition) return false;
      if (competition === "all" && selectedCountry && m.competition.countryName !== selectedCountry) {
        return false;
      }
      if (statusFilter === "live" && m.status !== "live" && m.status !== "halftime") return false;
      if (statusFilter === "upcoming" && m.status !== "scheduled") return false;
      if (statusFilter === "odds" && m.marketCount === 0) return false;
      if (statusFilter === "top" && !m.isFeatured && m.marketCount === 0) return false;
      if (q) {
        const hay = `${m.homeTeam.name} ${m.awayTeam.name} ${m.competition.name} ${m.competition.countryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, competition, selectedCountry, timeWindow, statusFilter, search]);

  // Group filtered matches by competition, sorting top leagues with open odds first
  const groupedLeagues = useMemo(() => {
    const map = new Map<
      string,
      { comp: CompetitionDTO; items: MatchDTO[]; hasLive: boolean; openOddsCount: number }
    >();
    for (const m of filtered) {
      const isLive = m.status === "live" || m.status === "halftime";
      const hasOdds = m.marketCount > 0;
      const existing = map.get(m.competition.slug);
      if (existing) {
        existing.items.push(m);
        if (isLive) existing.hasLive = true;
        if (hasOdds) existing.openOddsCount += 1;
      } else {
        map.set(m.competition.slug, {
          comp: m.competition,
          items: [m],
          hasLive: isLive,
          openOddsCount: hasOdds ? 1 : 0,
        });
      }
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        items: [...g.items].sort((a, b) => {
          const aLive = a.status === "live" || a.status === "halftime" ? 0 : 1;
          const bLive = b.status === "live" || b.status === "halftime" ? 0 : 1;
          if (aLive !== bLive) return aLive - bLive;
          const aOdds = a.marketCount > 0 ? 0 : 1;
          const bOdds = b.marketCount > 0 ? 0 : 1;
          if (aOdds !== bOdds) return aOdds - bOdds;
          return new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();
        }),
      }))
      .sort((a, b) => {
        const aHasOdds = a.openOddsCount > 0 ? 0 : 1;
        const bHasOdds = b.openOddsCount > 0 ? 0 : 1;
        if (aHasOdds !== bHasOdds) return aHasOdds - bHasOdds;
        const aTop = a.comp.priority <= 17 ? 0 : 1;
        const bTop = b.comp.priority <= 17 ? 0 : 1;
        if (aTop !== bTop) return aTop - bTop;
        if (aTop === 0) return a.comp.priority - b.comp.priority;
        if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
        return a.comp.priority - b.comp.priority;
      });
  }, [filtered]);

  const activeCompObj = competitions.find((c) => c.slug === competition);

  return (
    <div className="space-y-4">
      {/* Row 1: Exact Screenshot 4 Sub-Nav Tabs + Search Icon */}
      <div className="flex items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {[
            { id: "all", label: "Top" },
            { id: "live", label: `Live${liveTotal ? ` (${liveTotal})` : ""}` },
            { id: "odds", label: "With Odds" },
            { id: "upcoming", label: "Upcoming" },
            { id: "top", label: "TOP Bets", isNew: true },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition",
                statusFilter === tab.id
                  ? "bg-[#153445] text-white"
                  : "text-[#9AB4C3] hover:text-white"
              )}
            >
              {tab.isNew && (
                <span className="rounded-md bg-[#FF5E3A] px-1.5 py-0.5 text-[9px] font-black text-white">
                  NEW
                </span>
              )}
              <span>{tab.label}</span>
            </button>
          ))}
          <Link
            href="/my-bets"
            className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold text-[#9AB4C3] transition hover:text-white"
          >
            Bet history
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          aria-label="Toggle match search"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#102A39] text-white transition hover:bg-[#17394C]"
        >
          <Search className="h-4 w-4" />
        </button>
      </div>

      {searchOpen && (
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team, country or league..."
          className="w-full rounded-2xl border border-white/10 bg-[#0E2431] px-4 py-2.5 text-xs text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
        />
      )}

      {/* Row 2: Exact Screenshot 4 Horizontal Square-Rounded Sport Tiles */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {SPORT_TILES.map((tile) => {
          const isSelected =
            (tile.key === "top" && competition === "all" && statusFilter !== "live") ||
            (tile.key === "football" && (competition !== "all" || statusFilter === "live"));

          const content = (
            <div
              className={cn(
                "relative flex h-[70px] w-[96px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5 text-left transition sm:w-[106px]",
                isSelected
                  ? `border-white/20 bg-gradient-to-br ${tile.activeBg} text-white shadow-lg`
                  : "border-white/[0.06] bg-[#0E2634] text-[#CFE2EC] hover:border-white/15 hover:bg-[#133244]"
              )}
            >
              <span className="text-xs font-extrabold">{tile.label}</span>
              <span className="text-[11px] font-bold text-[#8EA8B8]">
                {tile.key === "football" ? matches.length : tile.key === "top" ? "" : "Soon"}
              </span>
              <span className="pointer-events-none absolute -right-1 -bottom-1.5 text-3xl opacity-90">
                {tile.icon}
              </span>
            </div>
          );

          if (tile.href) {
            return (
              <Link key={tile.key} href={tile.href}>
                {content}
              </Link>
            );
          }

          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => {
                setCompetition("all");
                setSelectedCountry(null);
                setTimeWindow("all");
                setStatusFilter("all");
                setVisibleLeaguesCount(20);
              }}
            >
              {content}
            </button>
          );
        })}
      </div>

      {/* Row 3: Exact Screenshot 4 "Choose a tournament" Pill + Quick Market Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTournamentOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#102B3B] px-3.5 py-2 text-xs font-bold text-white transition hover:border-[#0075FF]"
          >
            {activeCompObj?.logoUrl ? (
              <img
                src={activeCompObj.logoUrl}
                alt={activeCompObj.name}
                className="h-4 w-4 rounded-full bg-white p-0.5 object-contain"
              />
            ) : selectedCountry ? (
              <Globe className="h-3.5 w-3.5 text-[#38BDF8]" />
            ) : (
              <Trophy className="h-3.5 w-3.5 text-[#8EA8B8]" />
            )}
            <span>
              {activeCompObj
                ? activeCompObj.name
                : selectedCountry
                ? `${selectedCountry} · All Leagues`
                : `Choose a tournament (${countryTotal} countries)`}
            </span>
            {timeWindow !== "all" && (
              <span className="rounded-md bg-[#0075FF]/25 px-1.5 py-0.5 text-[10px] font-black text-[#38BDF8]">
                {timeWindow}
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
          </button>

          {(competition !== "all" || selectedCountry !== null || timeWindow !== "all") && (
            <button
              type="button"
              onClick={() => {
                setCompetition("all");
                setSelectedCountry(null);
                setTimeWindow("all");
                setVisibleLeaguesCount(20);
              }}
              className="rounded-xl bg-[#163648] px-3 py-2 text-xs font-bold text-[#38BDF8] hover:bg-[#1D445A]"
            >
              Clear filter ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {QUICK_MARKETS.map((mk) => (
            <button
              key={mk.key}
              type="button"
              onClick={() => setActiveMarket(mk.key)}
              className={cn(
                "rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition",
                activeMarket === mk.key
                  ? "bg-[#0075FF] text-white"
                  : "bg-[#0E2634] text-[#8EA8B8] hover:text-white"
              )}
            >
              {mk.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTournamentOpen(true)}
            title="Filter by kickoff time & country"
            className="hidden h-8 w-8 items-center justify-center rounded-xl bg-[#102B3B] text-[#8EA8B8] transition hover:bg-[#16384B] hover:text-white sm:inline-flex"
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Exact 1win Centered Country -> League Tournament Modal */}
      <TournamentModal
        open={tournamentOpen}
        onClose={() => setTournamentOpen(false)}
        matches={matches}
        timeWindow={timeWindow}
        onTimeWindowChange={(tw) => {
          setTimeWindow(tw);
          setVisibleLeaguesCount(20);
        }}
        selectedCountry={selectedCountry}
        selectedCompetition={competition}
        onSelectTop={() => {
          setCompetition("all");
          setSelectedCountry(null);
          setVisibleLeaguesCount(20);
        }}
        onSelectCountry={(cName) => {
          setCompetition("all");
          setSelectedCountry(cName);
          setVisibleLeaguesCount(50);
        }}
        onSelectCompetition={(slug, cName) => {
          setCompetition(slug);
          setSelectedCountry(cName ?? null);
          setVisibleLeaguesCount(50);
        }}
      />

      {/* Row 4: Collapsible League-Grouped Horizontal Match Tables (Exact Screenshot 4!) */}
      {groupedLeagues.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-[#0E2431] p-10 text-center text-xs text-[#8EA8B8]">
          <p>No football fixtures match the selected filter.</p>
          <button
            type="button"
            onClick={() => {
              setCompetition("all");
              setSelectedCountry(null);
              setTimeWindow("all");
              setStatusFilter("all");
              setSearch("");
            }}
            className="rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A88FF]"
          >
            Show All Matches
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedLeagues.slice(0, visibleLeaguesCount).map(({ comp, items }) => (
            <LeagueMatchTable
              key={comp.slug}
              competition={comp}
              matches={items}
              activeMarket={activeMarket}
            />
          ))}

          {groupedLeagues.length > visibleLeaguesCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLeaguesCount((c) => c + 25)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#102B3B] px-5 py-2.5 text-xs font-extrabold text-white transition hover:border-[#0075FF] hover:bg-[#15374B]"
              >
                Load more leagues ({groupedLeagues.length - visibleLeaguesCount} more countries &amp; leagues)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
