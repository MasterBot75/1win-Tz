"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight, Clock, Globe, Radio, Search, Trophy, X } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { LeagueMatchTable } from "./LeagueMatchTable";
import { MatchCard, type CardMarketKey } from "./MatchCard";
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
  initialSport?: string;
  providerName: string;
  usingRealFeed: boolean;
}

const SPORT_TILES: Array<{
  key: string;
  label: string;
  icon: string;
  comingSoonDesc?: string;
}> = [
  { key: "top", label: "Top", icon: "🔥" },
  { key: "football", label: "Football", icon: "⚽" },
  {
    key: "basketball",
    label: "Basketball",
    icon: "🏀",
    comingSoonDesc: "NBA, EuroLeague & FIBA markets activate once the authorized basketball feed is connected.",
  },
  {
    key: "tennis",
    label: "Tennis",
    icon: "🎾",
    comingSoonDesc: "ATP, WTA & Grand Slam in-play markets are scheduled after football launch.",
  },
  {
    key: "table-tennis",
    label: "Table tennis",
    icon: "🏓",
    comingSoonDesc: "International Table Tennis feeds are queued for Phase 2 multi-sport expansion.",
  },
  {
    key: "volleyball",
    label: "Volleyball",
    icon: "🏐",
    comingSoonDesc: "International & African Volleyball leagues activate with multi-sport expansion.",
  },
  {
    key: "hockey",
    label: "Ice Hockey",
    icon: "🏒",
    comingSoonDesc: "NHL & KHL lines activate once the authorized ice hockey provider is enabled.",
  },
  {
    key: "esports",
    label: "Esports",
    icon: "🎮",
    comingSoonDesc: "CS2, Dota 2 & League of Legends lines are awaiting licensed esports data feeds.",
  },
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
  initialSport = "football",
}: FootballHubClientProps) {
  const [matches, setMatches] = useState<MatchDTO[]>(initialMatches);
  const [selectedSport, setSelectedSport] = useState<string>(initialSport || "football");
  const [competition, setCompetition] = useState(initialCompetition);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [timeWindow, setTimeWindow] = useState<TimeWindowKey>("all");
  const [visibleLeaguesCount, setVisibleLeaguesCount] = useState(20);
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "upcoming" | "top">("all");
  const [activeMarket, setActiveMarket] = useState<CardMarketKey>("1x2");
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(initialSearch));
  const [search, setSearch] = useState(initialSearch);
  const circlesRef = useRef<HTMLDivElement>(null);
  const topLiveRef = useRef<HTMLDivElement>(null);
  const topUpcomingRef = useRef<HTMLDivElement>(null);
  const [liveScroll, setLiveScroll] = useState({ left: false, right: true });
  const [upcomingScroll, setUpcomingScroll] = useState({ left: false, right: true });

  const syncScrollEdge = (
    el: HTMLDivElement | null,
    setter: React.Dispatch<React.SetStateAction<{ left: boolean; right: boolean }>>
  ) => {
    if (!el) return;
    const left = el.scrollLeft > 6;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 6;
    setter((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  };

  const scrollCarousel = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
  };

  useEffect(() => {
    setCompetition(initialCompetition);
    setSelectedCountry(null);
    setVisibleLeaguesCount(20);
  }, [initialCompetition]);

  useEffect(() => {
    if (initialSport) setSelectedSport(initialSport);
  }, [initialSport]);

  useEffect(() => {
    setSearch(initialSearch);
    if (initialSearch) setSearchOpen(true);
  }, [initialSearch]);

  useLiveOddsStream(setMatches);

  const liveTotal = useMemo(
    () => matches.filter((m) => m.status === "live" || m.status === "halftime").length,
    [matches]
  );

  const topLiveMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === "live" || m.status === "halftime")
        .sort((a, b) => {
          const aOdds = a.marketCount > 0 ? 0 : 1;
          const bOdds = b.marketCount > 0 ? 0 : 1;
          if (aOdds !== bOdds) return aOdds - bOdds;
          return a.competition.priority - b.competition.priority;
        })
        .slice(0, 14),
    [matches]
  );

  const topUpcomingMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === "scheduled")
        .sort((a, b) => {
          const aOdds = a.marketCount > 0 ? 0 : 1;
          const bOdds = b.marketCount > 0 ? 0 : 1;
          if (aOdds !== bOdds) return aOdds - bOdds;
          if (a.competition.priority !== b.competition.priority) {
            return a.competition.priority - b.competition.priority;
          }
          return new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();
        })
        .slice(0, 14),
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
      if (statusFilter === "top" && !m.isFeatured && m.marketCount === 0) return false;
      if (selectedSport === "top" && !m.isFeatured && m.competition.priority > 17) return false;
      if (q) {
        const hay = `${m.homeTeam.name} ${m.awayTeam.name} ${m.competition.name} ${m.competition.countryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, competition, selectedCountry, timeWindow, statusFilter, selectedSport, search]);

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
        if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
        const aTop = a.comp.priority <= 17 ? 0 : 1;
        const bTop = b.comp.priority <= 17 ? 0 : 1;
        if (aTop !== bTop) return aTop - bTop;
        return a.comp.priority - b.comp.priority;
      });
  }, [filtered]);

  // Top football leagues shown as round "story" circles under the Top tab
  const topLeagueCircles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of matches) counts.set(m.competition.slug, (counts.get(m.competition.slug) ?? 0) + 1);
    return competitions
      .filter((c) => (c.priority <= 15 || c.isPopular) && (counts.get(c.slug) ?? 0) > 0)
      .sort((a, b) => a.priority - b.priority)
      .slice(0, 14)
      .map((c) => ({ ...c, liveCount: counts.get(c.slug) ?? 0 }));
  }, [competitions, matches]);

  const activeCompObj = competitions.find((c) => c.slug === competition);
  const selectedComingSoonSport = SPORT_TILES.find(
    (s) => s.key === selectedSport && s.comingSoonDesc
  );

  const isSearchMode = searchOpen;
  const isTopOverviewOnly =
    !isSearchMode &&
    !selectedComingSoonSport &&
    statusFilter === "all" &&
    competition === "all" &&
    !selectedCountry &&
    !search.trim();

  useEffect(() => {
    const update = () => {
      syncScrollEdge(topLiveRef.current, setLiveScroll);
      syncScrollEdge(topUpcomingRef.current, setUpcomingScroll);
    };
    const raf = requestAnimationFrame(update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
    };
  }, [matches.length, statusFilter, searchOpen]);

  const renderTopLiveCarousel = () =>
    topLiveMatches.length > 0 ? (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF3B6B] text-white">
              <Radio className="h-4 w-4" />
            </span>
            <h2 className="text-[20px] font-bold tracking-tight text-white">Top Live</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSearchOpen(false);
                setStatusFilter("live");
              }}
              className="inline-flex h-9 items-center rounded-[8px] bg-[#6B8698]/35 px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#6B8698]/55"
            >
              View all
            </button>
            <button
              type="button"
              aria-label="Scroll Top Live left"
              disabled={!liveScroll.left}
              onClick={() => scrollCarousel(topLiveRef, -1)}
              className={cn(
                "hidden h-9 w-9 items-center justify-center rounded-[8px] bg-[#112C3C] transition sm:flex",
                liveScroll.left
                  ? "text-white hover:bg-[#183C52]"
                  : "text-[#638092] opacity-60 cursor-default"
              )}
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              aria-label="Scroll Top Live right"
              disabled={!liveScroll.right}
              onClick={() => scrollCarousel(topLiveRef, 1)}
              className={cn(
                "hidden h-9 w-9 items-center justify-center rounded-[8px] bg-[#112C3C] transition sm:flex",
                liveScroll.right
                  ? "text-white hover:bg-[#183C52]"
                  : "text-[#638092] opacity-60 cursor-default"
              )}
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <div className="relative">
          <div
            ref={topLiveRef}
            onScroll={() => syncScrollEdge(topLiveRef.current, setLiveScroll)}
            className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-1"
          >
            {topLiveMatches.map((m) => (
              <div
                key={`tl-${m.id}`}
                className="w-[300px] shrink-0 sm:w-[320px] lg:w-[calc((100%-24px)/3.33)] lg:min-w-[285px]"
              >
                <MatchCard match={m} compactCard activeMarket={activeMarket} />
              </div>
            ))}

            {/* End-of-carousel "View all >" card */}
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSearchOpen(false);
                setStatusFilter("live");
              }}
              className="relative flex w-[132px] shrink-0 flex-col justify-between overflow-hidden rounded-[8px] border border-white/[0.04] bg-[#102B3D] p-3.5 text-left transition hover:bg-[#15364B] sm:w-[144px]"
            >
              <span className="relative z-10 inline-flex items-center gap-1 text-[13.5px] font-semibold text-white">
                <span>View all</span>
                <ChevronRight className="h-4 w-4 text-[#9BB7C7]" />
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-1.5 -bottom-1.5 flex h-[54px] w-[54px] -rotate-12 items-center justify-center rounded-[16px] bg-gradient-to-br from-[#FF4090] to-[#FF2D65] shadow-lg"
              >
                <Radio className="h-7 w-7 text-white" />
              </span>
            </button>
          </div>

          {liveScroll.left && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-24 bg-gradient-to-r from-[#081922] via-[#081922]/85 to-transparent lg:block"
            />
          )}
          {liveScroll.right && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-24 bg-gradient-to-l from-[#081922] via-[#081922]/85 to-transparent lg:block"
            />
          )}
        </div>
      </section>
    ) : null;

  return (
    <div className="space-y-3">
      {/* Dedicated Search Header + Input Mode (Exact Screenshot!) */}
      {isSearchMode ? (
        <div className="space-y-4">
          <div className="relative flex items-center justify-center py-1">
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSearchOpen(false);
              }}
              className="absolute left-0 inline-flex items-center gap-1 text-[13.5px] font-medium text-[#D3E4EE] transition hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <div className="inline-flex items-center gap-2 text-[16px] font-bold text-white">
              <Search className="h-4.5 w-4.5 text-[#8EA8B8]" />
              <span>Search</span>
            </div>
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4.5 w-4.5 text-[#7F9CAC]" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team, country or league..."
              className="h-[44px] w-full rounded-[8px] border border-[#2C6C92] bg-[#0B2331] pr-10 pl-10 text-[14px] text-white placeholder-[#7F9CAC] outline-none focus:border-[#38BDF8]"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#688699] text-[#081922] transition hover:bg-white"
              >
                <X className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}
          </div>

          {search.trim().length > 0 && groupedLeagues.length === 0 ? (
            <div className="space-y-10 pt-10">
              <div className="py-12 text-center">
                <p className="text-[18px] font-bold text-white">No results</p>
                <p className="mt-1.5 text-[13.5px] text-[#7F9CAC]">
                  Check for typos or enter a different query
                </p>
              </div>
              {renderTopLiveCarousel()}
            </div>
          ) : search.trim().length === 0 ? (
            <div className="pt-4">{renderTopLiveCarousel()}</div>
          ) : (
            <div className="space-y-3">
              {groupedLeagues.slice(0, visibleLeaguesCount).map(({ comp, items }) => (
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
      ) : (
        <>
      {/* Row 1: Top | Live | Upcoming | NEW TOP Bets | Esports | Bet history + Right Search Icon */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pr-8">
          {[
            { id: "all", label: "Top" },
            { id: "live", label: "Live", liveCount: liveTotal },
            { id: "upcoming", label: "Upcoming" },
            { id: "top", label: "TOP Bets", isNew: true },
          ].map((tab) => {
            const active = !selectedComingSoonSport && statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (selectedComingSoonSport) setSelectedSport("football");
                  setStatusFilter(tab.id as typeof statusFilter);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[15px] font-semibold transition",
                  active
                    ? "bg-[#153547] text-white"
                    : "text-[#D3E4EE] hover:text-white"
                )}
              >
                {tab.isNew && (
                  <span className="rounded-full bg-[#F05A3B] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-white">
                    NEW
                  </span>
                )}
                {typeof tab.liveCount === "number" && tab.liveCount > 0 && (
                  <span className="live-dot h-2 w-2 rounded-full bg-[#FF3B6B]" />
                )}
                <span>{tab.label}</span>
                {typeof tab.liveCount === "number" && tab.liveCount > 0 && (
                  <span className="rounded-md bg-[#FF3B6B]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#FF7A9A] tabular-nums">
                    {tab.liveCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setSelectedSport("esports")}
            className={cn(
              "inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold transition",
              selectedSport === "esports"
                ? "bg-[#153547] text-white"
                : "text-[#D3E4EE] hover:text-white"
            )}
          >
            Esports
          </button>

          <Link
            href="/my-bets"
            className="inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            Bet history
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          aria-label="Toggle match search"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#081922] text-white transition hover:bg-[#133244]"
        >
          <Search className="h-5 w-5" />
        </button>
      </div>

      {/* Top tab: round Top Football League circles + right scroll arrow */}
      {!selectedComingSoonSport && statusFilter === "all" && topLeagueCircles.length > 0 && (
        <div className="relative">
          <div
            ref={circlesRef}
            className="no-scrollbar -mx-1 flex items-start gap-3 overflow-x-auto px-1 pb-1 sm:pr-11"
          >
            {topLeagueCircles.map((league) => {
              const isActive = competition === league.slug;
              return (
                <button
                  key={league.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSport("football");
                    setCompetition(isActive ? "all" : league.slug);
                    setSelectedCountry(isActive ? null : league.countryName ?? null);
                    setVisibleLeaguesCount(isActive ? 20 : 50);
                  }}
                  className="flex w-[84px] shrink-0 flex-col items-center gap-2 text-center"
                  aria-pressed={isActive}
                >
                  <span
                    className={cn(
                      "flex h-[76px] w-[76px] items-center justify-center rounded-full p-[3px] transition",
                      isActive
                        ? "bg-[#0075FF] shadow-[0_0_0_2px_rgba(0,117,255,0.35)]"
                        : "bg-gradient-to-br from-[#3E6B86] to-[#1B3A4D]"
                    )}
                  >
                    <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white">
                      {league.logoUrl ? (
                        <img
                          src={league.logoUrl}
                          alt={league.name}
                          className="h-[70%] w-[70%] object-contain"
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-[13px] font-black text-[#0B2230]">{league.countryCode}</span>
                      )}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "line-clamp-2 text-[12.5px] leading-tight font-semibold",
                      isActive ? "text-white" : "text-[#D3E4EE]"
                    )}
                  >
                    {league.name}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-20 bg-gradient-to-l from-[#081922] via-[#081922]/85 to-transparent sm:block"
          />
          <button
            type="button"
            onClick={() => scrollCarousel(circlesRef, 1)}
            aria-label="Scroll leagues right"
            className="hidden h-9 w-9 items-center justify-center rounded-xl bg-[#133244]/95 text-[#D3E4EE] shadow-lg ring-1 ring-white/10 transition hover:bg-[#1A435B] hover:text-white sm:absolute sm:top-[20px] sm:right-0 sm:z-10 sm:flex"
          >
            <ChevronRight className="h-4.5 w-4.5" />
          </button>
        </div>
      )}

      {/* Top Tab Featured Carousels: Top Live + Top Upcoming (3 full cards + 1/3 of 4th card fading cleanly) */}
      {isTopOverviewOnly && (
        <div className="space-y-6 pt-1">
          {renderTopLiveCarousel()}

          {topUpcomingMatches.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1ED760]/20 text-[#1ED760]">
                    <Calendar className="h-4 w-4" />
                  </span>
                  <h2 className="text-[20px] font-bold tracking-tight text-white">Top Upcoming</h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("upcoming")}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-[#112C3C] px-4 text-[13.5px] font-semibold text-[#D3E4EE] transition hover:bg-[#183C52] hover:text-white"
                  >
                    <span>All</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll Top Upcoming left"
                    disabled={!upcomingScroll.left}
                    onClick={() => scrollCarousel(topUpcomingRef, -1)}
                    className={cn(
                      "hidden h-9 w-9 items-center justify-center rounded-[8px] bg-[#112C3C] transition sm:flex",
                      upcomingScroll.left
                        ? "text-white hover:bg-[#183C52]"
                        : "text-[#638092] opacity-60 cursor-default"
                    )}
                  >
                    <ChevronLeft className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll Top Upcoming right"
                    disabled={!upcomingScroll.right}
                    onClick={() => scrollCarousel(topUpcomingRef, 1)}
                    className={cn(
                      "hidden h-9 w-9 items-center justify-center rounded-[8px] bg-[#112C3C] transition sm:flex",
                      upcomingScroll.right
                        ? "text-white hover:bg-[#183C52]"
                        : "text-[#638092] opacity-60 cursor-default"
                    )}
                  >
                    <ChevronRight className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <div
                  ref={topUpcomingRef}
                  onScroll={() => syncScrollEdge(topUpcomingRef.current, setUpcomingScroll)}
                  className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-1"
                >
                  {topUpcomingMatches.map((m) => (
                    <div
                      key={`tu-${m.id}`}
                      className="w-[300px] shrink-0 sm:w-[320px] lg:w-[calc((100%-24px)/3.33)] lg:min-w-[285px]"
                    >
                      <MatchCard match={m} compactCard activeMarket={activeMarket} />
                    </div>
                  ))}

                  {/* End-of-carousel "View all >" card */}
                  <button
                    type="button"
                    onClick={() => setStatusFilter("upcoming")}
                    className="relative flex w-[132px] shrink-0 flex-col justify-between overflow-hidden rounded-[8px] border border-white/[0.04] bg-[#102B3D] p-3.5 text-left transition hover:bg-[#15364B] sm:w-[144px]"
                  >
                    <span className="relative z-10 inline-flex items-center gap-1 text-[13.5px] font-semibold text-white">
                      <span>View all</span>
                      <ChevronRight className="h-4 w-4 text-[#9BB7C7]" />
                    </span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-1.5 -bottom-1.5 flex h-[54px] w-[54px] -rotate-12 items-center justify-center rounded-[16px] bg-gradient-to-br from-[#37D67A] to-[#1EB85C] shadow-lg"
                    >
                      <span className="flex h-8 w-8 flex-col items-center justify-center rounded-[8px] bg-white text-[13px] font-extrabold leading-none text-[#1EB85C]">
                        31
                      </span>
                    </span>
                  </button>
                </div>

                {upcomingScroll.left && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-24 bg-gradient-to-r from-[#081922] via-[#081922]/85 to-transparent lg:block"
                  />
                )}
                {upcomingScroll.right && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-24 bg-gradient-to-l from-[#081922] via-[#081922]/85 to-transparent lg:block"
                  />
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Row 2: Horizontal Square-Rounded Sport Tiles (shown on Live / Upcoming / TOP Bets / Esports / filtered views) */}
      {!isTopOverviewOnly && (
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
        {SPORT_TILES.map((tile) => {
          const isSelected = selectedSport === tile.key;
          const countLabel =
            tile.key === "football"
              ? String(matches.length)
              : tile.key === "top"
              ? ""
              : "Soon";

          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => {
                setSelectedSport(tile.key);
                if (tile.key === "top" || tile.key === "football") {
                  setCompetition("all");
                  setSelectedCountry(null);
                  setTimeWindow("all");
                  setVisibleLeaguesCount(20);
                }
              }}
              className={cn(
                "relative flex h-[70px] w-[94px] shrink-0 flex-col justify-between overflow-hidden rounded-[10px] p-2.5 text-left transition sm:w-[104px]",
                isSelected
                  ? "bg-gradient-to-br from-[#527C97] to-[#3B637E] text-white"
                  : "bg-[#112C3C] text-[#E6F1F7] hover:bg-[#16374B]"
              )}
            >
              <span className="truncate pr-1 text-[13px] font-semibold leading-tight">
                {tile.label}
              </span>
              <span
                className={cn(
                  "text-[12px] font-normal tabular-nums",
                  isSelected ? "text-white/90" : "text-[#839FAF]"
                )}
              >
                {countLabel}
              </span>
              <span className="pointer-events-none absolute -right-1 -bottom-1.5 text-[28px] leading-none">
                {tile.icon}
              </span>
            </button>
          );
        })}
        </div>
      )}

      {/* Row 3: Choose a tournament + Clock Time Filter (exact 1win bar) */}
      {!isTopOverviewOnly && (
        <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTournamentOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#112C3C] px-3.5 text-[13px] font-medium text-white transition hover:bg-[#173A4E]"
          >
            {activeCompObj?.logoUrl ? (
              <img
                src={activeCompObj.logoUrl}
                alt={activeCompObj.name}
                className="h-4 w-4 rounded-full bg-white p-0.5 object-contain"
              />
            ) : selectedCountry ? (
              <Globe className="h-4 w-4 text-[#38BDF8]" />
            ) : (
              <Trophy className="h-4 w-4 text-[#8CA8B8]" />
            )}
            <span className="truncate">
              {activeCompObj
                ? activeCompObj.name
                : selectedCountry
                ? `${selectedCountry} · All Leagues`
                : "Choose a tournament"}
            </span>
            {timeWindow !== "all" && (
              <span className="rounded-md bg-[#0075FF]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                {timeWindow}
              </span>
            )}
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
              className="h-9 rounded-xl bg-[#16374A] px-3 text-[12px] font-medium text-[#38BDF8] hover:bg-[#1D465E]"
            >
              Clear ×
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Desktop quick markets switcher */}
          <div className="hidden items-center gap-1 md:flex">
            {QUICK_MARKETS.map((mk) => (
              <button
                key={mk.key}
                type="button"
                onClick={() => setActiveMarket(mk.key)}
                className={cn(
                  "h-9 rounded-xl px-2.5 text-[12px] font-medium transition",
                  activeMarket === mk.key
                    ? "bg-[#0075FF] text-white"
                    : "bg-[#112C3C] text-[#8CA8B8] hover:text-white"
                )}
              >
                {mk.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setTournamentOpen(true)}
            title="Filter by kickoff time & country"
            aria-label="Filter by kickoff time"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#112C3C] text-white transition hover:bg-[#173A4E]"
          >
            <Clock className="h-4 w-4" />
          </button>
        </div>
        </div>
      )}

      {/* Centered Country -> League Tournament Modal */}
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

      {/* Coming Soon Banner for non-football expansion sports (honest, no fake odds) */}
      {selectedComingSoonSport && (
        <div className="rounded-2xl bg-[#0F2A3A] p-4 ring-1 ring-white/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
              <span>{selectedComingSoonSport.icon}</span>
              <span>{selectedComingSoonSport.label}</span>
              <span className="rounded-full bg-[#16374A] px-2 py-0.5 text-[10.5px] font-medium text-[#8CA8B8]">
                Coming soon
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSport("football")}
              className="rounded-xl bg-[#0075FF] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1A88FF]"
            >
              Back to Football
            </button>
          </div>
          <p className="mt-1.5 text-[12.5px] text-[#8CA8B8]">
            {selectedComingSoonSport.comingSoonDesc}
          </p>
        </div>
      )}

      {/* Row 4: League-Grouped Match Cards (hidden on clean Top overview so footer follows Top Live & Top Upcoming) */}
      {!isTopOverviewOnly &&
        !selectedComingSoonSport &&
        (groupedLeagues.length === 0 ? (
          <div className="space-y-3 rounded-2xl bg-[#0F2A3A] p-10 text-center text-[13px] text-[#8CA8B8] ring-1 ring-white/[0.04]">
            <p>No football fixtures match the selected filter.</p>
            <button
              type="button"
              onClick={() => {
                setCompetition("all");
                setSelectedCountry(null);
                setTimeWindow("all");
                setStatusFilter("all");
                setSelectedSport("football");
                setSearch("");
              }}
              className="rounded-xl bg-[#0075FF] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1A88FF]"
            >
              Show All Matches
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedLeagues.slice(0, visibleLeaguesCount).map(({ comp, items }) => (
              <LeagueMatchTable
                key={comp.slug}
                competition={comp}
                matches={items}
                activeMarket={activeMarket}
              />
            ))}

            {groupedLeagues.length > visibleLeaguesCount && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setVisibleLeaguesCount((c) => c + 25)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#112C3C] px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#173A4E]"
                >
                  Load more leagues ({groupedLeagues.length - visibleLeaguesCount} more)
                </button>
              </div>
            )}
          </div>
        ))}
        </>
      )}
    </div>
  );
}
