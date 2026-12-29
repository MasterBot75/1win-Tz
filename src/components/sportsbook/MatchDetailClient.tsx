"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Lock,
  Radio,
  Search,
  ShieldAlert,
  Tv,
} from "lucide-react";
import type { MarketDTO, MatchDTO, SelectionDTO, SelectionStatus } from "@/types/sportsbook";
import { TeamBadge } from "./TeamBadge";
import { LiveBroadcastPlayer } from "./LiveBroadcastPlayer";
import { useBetSlip } from "@/context/BetSlipContext";
import { cn, formatOdds } from "@/lib/utils";

const CATEGORIES = [
  { key: "all", label: "All" },
  { key: "main", label: "Main" },
  { key: "goals", label: "Total" },
  { key: "handicaps", label: "Handicap" },
  { key: "away_team", label: "Away Team" },
  { key: "home_team", label: "Home Team" },
  { key: "halves", label: "Halves" },
  { key: "stats", label: "Corners & Cards" },
];

function formatMatchDateNice(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
  return `${datePart} at ${timePart}`;
}

function getCleanMarketTitle(market: MarketDTO, match: MatchDTO): string {
  switch (market.marketKey) {
    case "1x2":
      return "Full time result";
    case "double_chance":
      return "Double chance";
    case "dnb":
      return "Draw no bet";
    case "over_under_goals":
      return "Total";
    case "asian_handicap":
      return "Handicap";
    case "home_team_goals":
      return `${match.homeTeam.name} total`;
    case "away_team_goals":
      return `${match.awayTeam.name} total`;
    case "btts":
      return "Both teams to score";
    case "ht_result":
      return "1st half. Result";
    case "double_chance_ht":
      return "1st half. Double chance";
    case "over_under_ht":
      return "1st half. Total";
    case "over_under_2h":
      return "2nd half. Total";
    case "btts_ht":
      return "1st half. Both teams to score";
    case "btts_2h":
      return "2nd half. Both teams to score";
    case "second_half_winner":
      return "2nd half. Result";
    default:
      return market.name;
  }
}

function getCleanSelectionLabel(market: MarketDTO, sel: SelectionDTO, match: MatchDTO): string {
  const k = sel.outcomeKey.toLowerCase();
  if (market.marketKey === "1x2" || market.marketKey === "ht_result" || market.marketKey === "second_half_winner") {
    if (k === "home" || k === "ht_home" || k === "2h_home") return match.homeTeam.name;
    if (k === "draw" || k === "ht_draw" || k === "2h_draw") return "Draw";
    if (k === "away" || k === "ht_away" || k === "2h_away") return match.awayTeam.name;
  }
  if (market.marketKey === "double_chance" || market.marketKey === "double_chance_ht") {
    if (k === "1x") return `${match.homeTeam.name} Or Draw`;
    if (k === "12") return `${match.homeTeam.name} Or ${match.awayTeam.name}`;
    if (k === "x2") return `Draw Or ${match.awayTeam.name}`;
  }
  if (market.marketKey === "dnb") {
    if (k === "home") return match.homeTeam.name;
    if (k === "away") return match.awayTeam.name;
  }
  if (market.marketKey === "btts" || market.marketKey === "btts_ht" || market.marketKey === "btts_2h") {
    if (k === "yes") return "Yes";
    if (k === "no") return "No";
  }
  return sel.label;
}

/** Interactive Odds Pill tailored for Match Detail cards (stacked 3-way OR horizontal 2-way with crisp wrapping) */
function MarketOddsPill({
  match,
  market,
  selection,
  displayLabel,
  stacked = false,
}: {
  match: MatchDTO;
  market: MarketDTO;
  selection: SelectionDTO;
  displayLabel: string;
  stacked?: boolean;
}) {
  const { isSelected, toggleSelection } = useBetSlip();
  const selected = isSelected(selection.id);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [flashSeq, setFlashSeq] = useState(0);
  const prevOddsRef = useRef(selection.odds);
  const prevSelIdRef = useRef(selection.id);

  useEffect(() => {
    if (prevSelIdRef.current !== selection.id) {
      prevSelIdRef.current = selection.id;
      prevOddsRef.current = selection.odds;
      setFlash(null);
      return;
    }
    const diff = selection.odds - prevOddsRef.current;
    if (Math.abs(diff) > 0.0001) {
      setFlash(diff > 0 ? "up" : "down");
      setFlashSeq((n) => n + 1);
      prevOddsRef.current = selection.odds;
      const timer = setTimeout(() => setFlash(null), 1600);
      return () => clearTimeout(timer);
    }
  }, [selection.id, selection.odds]);

  const suspended =
    market.status !== "open" ||
    selection.status !== "open" ||
    ["finished", "cancelled", "postponed", "abandoned"].includes(match.status);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (suspended) return;
    const rect = e.currentTarget.getBoundingClientRect();
    toggleSelection(
      {
        selectionId: selection.id,
        marketId: market.id,
        matchId: match.id,
        matchTitle: `${match.homeTeam.name} - ${match.awayTeam.name}`,
        competitionName: match.competition.name,
        marketName: getCleanMarketTitle(market, match),
        selectionLabel: displayLabel,
        odds: selection.odds,
        isLive: match.status === "live" || match.status === "halftime",
        status: selection.status,
        kickoffAt: match.kickoffAt,
        sportName: match.competition.sportSlug
          ? match.competition.sportSlug.charAt(0).toUpperCase() + match.competition.sportSlug.slice(1)
          : "Football",
        countryName: match.competition.countryName,
        homeTeamName: match.homeTeam.name,
        awayTeamName: match.awayTeam.name,
      },
      { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    );
  };

  const oddsColorClass = selected
    ? "text-white"
    : flash === "up"
    ? "text-[#1ED760] animate-odds-text-up"
    : flash === "down"
    ? "text-[#FF3B6B] animate-odds-text-down"
    : "text-white";

  if (suspended) {
    return (
      <div
        className={cn(
          "flex cursor-not-allowed items-center justify-center rounded-[8px] bg-[#132E3E]/60 text-[#688699]",
          stacked ? "min-h-[62px] px-2 py-2" : "min-h-[42px] px-3 py-2"
        )}
      >
        <Lock className="h-3.5 w-3.5" />
      </div>
    );
  }

  if (stacked) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "flex min-h-[66px] w-full flex-col items-center justify-between gap-1.5 rounded-[8px] border px-2 py-2.5 text-center transition active:scale-[0.98]",
          selected
            ? "border-[#0075FF] bg-[#0075FF] text-white"
            : "border-white/[0.04] bg-[#16374A] text-white hover:border-[#0075FF]/60 hover:bg-[#1D465E]",
          !selected && flash === "up" && "animate-odds-up",
          !selected && flash === "down" && "animate-odds-down"
        )}
      >
        <span
          className={cn(
            "line-clamp-2 text-[12px] leading-tight font-normal",
            selected ? "text-white/95" : "text-[#B6CCD9]"
          )}
        >
          {displayLabel}
        </span>
        <span
          key={flash ? `${flash}-${flashSeq}` : "idle"}
          className={cn("text-[14.5px] font-bold tabular-nums", oddsColorClass)}
        >
          {formatOdds(selection.odds)}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-left transition active:scale-[0.98]",
        selected
          ? "border-[#0075FF] bg-[#0075FF] text-white"
          : "border-white/[0.04] bg-[#16374A] text-white hover:border-[#0075FF]/60 hover:bg-[#1D465E]",
        !selected && flash === "up" && "animate-odds-up",
        !selected && flash === "down" && "animate-odds-down"
      )}
    >
      <span
        className={cn(
          "text-[12.5px] leading-tight font-normal whitespace-normal",
          selected ? "text-white/95" : "text-[#B6CCD9]"
        )}
      >
        {displayLabel}
      </span>
      <span
        key={flash ? `${flash}-${flashSeq}` : "idle"}
        className={cn("shrink-0 text-[13.5px] font-bold tabular-nums", oddsColorClass)}
      >
        {formatOdds(selection.odds)}
      </span>
    </button>
  );
}

/** Parse Over/Under side & numeric line cleanly so lines pair identically (Under left | Over right) */
function parseOverUnder(sel: SelectionDTO): { side: "under" | "over"; line: string; num: number } | null {
  const k = sel.outcomeKey.toLowerCase();
  const mKey = k.match(/(over|under)[_\s]+([0-9]+(?:\.[0-9]+)?)/);
  if (mKey) {
    const line = mKey[2];
    return { side: mKey[1] as "under" | "over", line, num: parseFloat(line) };
  }
  const mLabel = sel.label.toLowerCase().match(/\b(over|under)\s+([0-9]+(?:\.[0-9]+)?)/);
  if (mLabel) {
    const line = mLabel[2];
    return { side: mLabel[1] as "under" | "over", line, num: parseFloat(line) };
  }
  return null;
}

/** Parse Handicap side (home/away) & numeric line so opposites (+1.5 / -1.5) pair side-by-side */
function parseHandicap(sel: SelectionDTO): { side: "home" | "away"; hcp: number; rawStr: string } | null {
  const k = sel.outcomeKey.toLowerCase();
  const m = k.match(/^(home|away)[_\s]+([+-]?[0-9]+(?:\.[0-9]+)?)$/);
  if (!m) return null;
  const num = parseFloat(m[2]);
  if (!Number.isFinite(num)) return null;
  const cleanStr = Number.isInteger(num) ? String(num) : String(num);
  return {
    side: m[1] as "home" | "away",
    hcp: num,
    rawStr: num > 0 ? `+${cleanStr}` : cleanStr,
  };
}

function MarketAccordionCard({
  match,
  market,
}: {
  match: MatchDTO;
  market: MarketDTO;
}) {
  const [open, setOpen] = useState(true);
  const title = getCleanMarketTitle(market, match);

  // 1. Check if this is an Over/Under market (Total, Team Total, 1st Half Total, Corners, Cards)
  const ouParsed = useMemo(() => {
    const hasHomePrefix = market.selections.some((s) => s.outcomeKey.toLowerCase().startsWith("home_"));
    const hasAwayPrefix = market.selections.some((s) => s.outcomeKey.toLowerCase().startsWith("away_"));
    if (hasHomePrefix && hasAwayPrefix) return null;

    const parsed = market.selections.map((s) => ({ sel: s, ou: parseOverUnder(s) }));
    const valid = parsed.filter((p) => p.ou !== null);
    if (valid.length < 2 || valid.length !== parsed.length) return null;

    const byLine = new Map<string, { num: number; line: string; under?: SelectionDTO; over?: SelectionDTO }>();
    for (const item of valid) {
      const ou = item.ou!;
      const existing = byLine.get(ou.line) || { num: ou.num, line: ou.line };
      if (ou.side === "under") existing.under = item.sel;
      else existing.over = item.sel;
      byLine.set(ou.line, existing);
    }
    return Array.from(byLine.values()).sort((a, b) => a.num - b.num);
  }, [market.selections]);

  // 2. Check if this is a 2-way Asian Handicap market
  const handicapRows = useMemo(() => {
    if (market.marketKey !== "asian_handicap") return null;
    const parsed = market.selections.map((s) => ({ sel: s, hc: parseHandicap(s) }));
    const valid = parsed.filter((p) => p.hc !== null);
    if (valid.length < 2) return null;

    // Pair Home (+X) with Away (-X) keyed by Home's handicap value
    const pairMap = new Map<
      number,
      { keyNum: number; home?: { sel: SelectionDTO; str: string }; away?: { sel: SelectionDTO; str: string } }
    >();
    for (const item of valid) {
      const hc = item.hc!;
      const pairKey = hc.side === "home" ? hc.hcp : -hc.hcp;
      const existing = pairMap.get(pairKey) || { keyNum: pairKey };
      if (hc.side === "home") existing.home = { sel: item.sel, str: hc.rawStr };
      else existing.away = { sel: item.sel, str: hc.rawStr };
      pairMap.set(pairKey, existing);
    }
    return Array.from(pairMap.values()).sort((a, b) => a.keyNum - b.keyNum);
  }, [market.marketKey, market.selections]);

  // 3. Check if this is a 3-way horizontal stacked market (1X2, Double Chance, 1st Half Result, etc.)
  const isThreeWayHorizontal =
    !ouParsed &&
    !handicapRows &&
    market.selections.length === 3 &&
    [
      "1x2",
      "double_chance",
      "ht_result",
      "double_chance_ht",
      "second_half_winner",
      "highest_scoring_half",
      "total_goals",
      "first_team_score",
      "last_team_score",
    ].includes(market.marketKey);

  return (
    <section className="overflow-hidden rounded-[10px] bg-[#0F2A3A] ring-1 ring-white/[0.04]">
      {/* Collapsible Market Header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[#133346]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[14px] font-semibold tracking-tight text-white">
            {title}
          </h2>
          {market.status !== "open" && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
              <Lock className="h-2.5 w-2.5" /> {market.status}
            </span>
          )}
        </div>
        {open ? (
          <ChevronUp className="h-4.5 w-4.5 shrink-0 text-[#87A3B3]" />
        ) : (
          <ChevronDown className="h-4.5 w-4.5 shrink-0 text-[#87A3B3]" />
        )}
      </button>

      {open && (
        <div className="border-t border-white/[0.06] px-3.5 py-3">
          {ouParsed ? (
            /* Paired Under | Over Layout (Exact 00:13, 00:19, 00:22) */
            <div>
              <div className="mb-2 grid grid-cols-2 gap-2 text-center text-[12px] font-normal text-[#87A3B3]">
                <span>Under</span>
                <span>Over</span>
              </div>
              <div className="space-y-2">
                {ouParsed.map((row) => (
                  <div key={row.line} className="grid grid-cols-2 gap-2">
                    {row.under ? (
                      <MarketOddsPill
                        match={match}
                        market={market}
                        selection={row.under}
                        displayLabel={`Under ${row.line}`}
                      />
                    ) : (
                      <div />
                    )}
                    {row.over ? (
                      <MarketOddsPill
                        match={match}
                        market={market}
                        selection={row.over}
                        displayLabel={`Over ${row.line}`}
                      />
                    ) : (
                      <div />
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : handicapRows ? (
            /* Paired Handicap Layout (Exact 00:17 - 00:18, 00:23 - 00:24) */
            <div>
              <div className="mb-2 grid grid-cols-2 gap-2 text-center text-[12px] font-normal text-[#87A3B3]">
                <span className="truncate px-1">{match.homeTeam.name}</span>
                <span className="truncate px-1">{match.awayTeam.name}</span>
              </div>
              <div className="space-y-2">
                {handicapRows.map((row) => (
                  <div key={row.keyNum} className="grid grid-cols-2 gap-2">
                    {row.home ? (
                      <MarketOddsPill
                        match={match}
                        market={market}
                        selection={row.home.sel}
                        displayLabel={`${match.homeTeam.name} (${row.home.str})`}
                      />
                    ) : (
                      <div />
                    )}
                    {row.away ? (
                      <MarketOddsPill
                        match={match}
                        market={market}
                        selection={row.away.sel}
                        displayLabel={`${match.awayTeam.name} (${row.away.str})`}
                      />
                    ) : (
                      <div />
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : isThreeWayHorizontal ? (
            /* 3-Column Horizontal Stacked Cards (Exact 00:13, 00:20, 00:21) */
            <div className="grid grid-cols-3 gap-2">
              {market.selections.map((sel) => (
                <MarketOddsPill
                  key={sel.id}
                  match={match}
                  market={market}
                  selection={sel}
                  displayLabel={getCleanSelectionLabel(market, sel, match)}
                  stacked
                />
              ))}
            </div>
          ) : (
            /* Clean 2-Column / Multi-Column Grid (DNB, BTTS, Correct Score, HT/FT, etc.) */
            <div
              className={cn(
                "grid gap-2",
                market.selections.length === 2
                  ? "grid-cols-2"
                  : market.marketKey === "correct_score" || market.marketKey === "exact_goals"
                  ? "grid-cols-2 sm:grid-cols-3"
                  : "grid-cols-2"
              )}
            >
              {market.selections.map((sel) => (
                <MarketOddsPill
                  key={sel.id}
                  match={match}
                  market={market}
                  selection={sel}
                  displayLabel={getCleanSelectionLabel(market, sel, match)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function MatchDetailClient({ initialMatch }: { initialMatch: MatchDTO }) {
  const [match, setMatch] = useState<MatchDTO>(initialMatch);
  const [category, setCategory] = useState("all");
  const [marketSearch, setMarketSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [heroTab, setHeroTab] = useState<"about" | "broadcast" | "stats">("about");
  const [showStickyScore, setShowStickyScore] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);
  const { updateLiveSelectionOdds } = useBetSlip();

  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setShowStickyScore(!entry.isIntersecting);
      },
      { threshold: 0.05, rootMargin: "-56px 0px 0px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const source = new EventSource("/api/stream/live");
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if ((data.type !== "odds_tick" && data.type !== "match_clock") || data.matchId !== match.id) return;

        if (data.selectionUpdates) {
          for (const upd of data.selectionUpdates) {
            updateLiveSelectionOdds(upd.selectionId, upd.odds, upd.status as SelectionStatus);
          }
        }

        setMatch((prev) => ({
          ...prev,
          clockMinute: data.clockMinute !== undefined ? data.clockMinute : prev.clockMinute,
          homeScore: data.homeScore !== undefined ? data.homeScore : prev.homeScore,
          awayScore: data.awayScore !== undefined ? data.awayScore : prev.awayScore,
          markets: prev.markets.map((mk) => ({
            ...mk,
            selections: mk.selections.map((sel) => {
              const found = data.selectionUpdates?.find(
                (u: { selectionId: number }) => u.selectionId === sel.id
              );
              if (!found) return sel;
              return {
                ...sel,
                previousOdds: found.previousOdds,
                odds: found.odds,
                status: found.status as SelectionStatus,
              };
            }),
          })),
        }));
      } catch {
        // Ignore parse errors
      }
    };
    return () => source.close();
  }, [match.id, updateLiveSelectionOdds]);

  const isLive = match.status === "live" || match.status === "halftime";

  const visibleMarkets = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    const hasAnyOpenMarket = match.markets.some(
      (m) => m.status === "open" && m.selections.some((s) => s.status === "open")
    );
    return match.markets.filter((m) => {
      // On live matches, hide stale/closed pre-match markets whose selections are all suspended
      // as long as at least one live market is currently open
      if (
        isLive &&
        hasAnyOpenMarket &&
        (m.status !== "open" || m.selections.every((s) => s.status !== "open"))
      ) {
        return false;
      }
      if (category === "home_team") {
        if (m.marketKey !== "home_team_goals") return false;
      } else if (category === "away_team") {
        if (m.marketKey !== "away_team_goals") return false;
      } else if (category !== "all" && m.category !== category) {
        return false;
      }
      if (q) {
        const cleanTitle = getCleanMarketTitle(m, match).toLowerCase();
        if (!cleanTitle.includes(q) && !m.name.toLowerCase().includes(q) && !m.marketKey.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [match, isLive, category, marketSearch]);

  const compBreadcrumb = match.competition.name.startsWith(match.competition.countryName)
    ? `${match.competition.countryName}, ${match.competition.name.slice(match.competition.countryName.length).trim()}`
    : `${match.competition.countryName}, ${match.competition.name}`;

  const livePhaseLabel =
    match.status === "halftime"
      ? "Break Time 45'"
      : match.status === "live"
      ? (match.clockMinute ?? 1) > 45
        ? `2nd Half ${match.clockMinute}'`
        : `1st Half ${match.clockMinute ?? 1}'`
      : match.status === "finished"
      ? "Finished"
      : formatMatchDateNice(match.kickoffAt);

  const hasSecondHalf =
    (match.status === "live" && (match.clockMinute ?? 0) > 45) ||
    match.status === "finished";
  const h1 = match.htHomeScore ?? match.homeScore;
  const a1 = match.htAwayScore ?? match.awayScore;
  const h2 = Math.max(0, match.homeScore - h1);
  const a2 = Math.max(0, match.awayScore - a1);

  return (
    <div className="space-y-3">
      {/* Top Match Hero Section (Exact reference 1win ongoing match layout) */}
      <section ref={heroRef} className="space-y-2.5">
        {/* Row 1: < Back | Flag + Country, League | Search */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <Link
            href="/football"
            aria-label="Back to Sports"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[#CFE0EA] transition hover:bg-[#133243] hover:text-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>

          <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-[#C8DCE8]">
            {match.competition.flagUrl && (
              <img
                src={match.competition.flagUrl}
                alt={match.competition.countryName}
                className="h-4 w-4 shrink-0 rounded-full object-cover"
              />
            )}
            <span className="truncate font-medium">{compBreadcrumb}</span>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search markets"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[#CFE0EA] transition hover:bg-[#133243] hover:text-white"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>

        {/* Row 2: Exact 1win Centered Toggle — About the event | Broadcast */}
        <div className="flex items-center justify-center py-0.5">
          <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#0D2330] p-1 ring-1 ring-white/[0.06]">
            <button
              type="button"
              onClick={() => setHeroTab("about")}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-[8px] px-4 text-[13px] font-bold transition cursor-pointer",
                heroTab === "about" || heroTab === "stats"
                  ? "bg-[#153447] text-white ring-1 ring-[#0075FF]"
                  : "text-[#B6CCD9] hover:bg-white/[0.04] hover:text-white"
              )}
            >
              <span className="rounded bg-white/15 px-1 py-0.5 text-[9px] font-black leading-none text-white">
                1:1
              </span>
              <span>About the event</span>
            </button>

            <button
              type="button"
              onClick={() => setHeroTab("broadcast")}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-[8px] px-4 text-[13px] font-bold transition cursor-pointer",
                heroTab === "broadcast"
                  ? "bg-[#153447] text-white ring-1 ring-[#0075FF]"
                  : "text-[#B6CCD9] hover:bg-white/[0.04] hover:text-white"
              )}
            >
              <Tv className="h-4 w-4" />
              <span>Broadcast</span>
            </button>
          </div>
        </div>

        {/* Row 3: Either EXACT 1win Broadcast Stage OR Classic Match Scoreboard */}
        {heroTab === "broadcast" ? (
          <div className="space-y-2">
            {/* Compact Broadcast Score Strip above the 16:9 screen */}
            <div className="rounded-[10px] bg-[#0D2330] px-3.5 py-2.5 ring-1 ring-white/[0.05]">
              <div className="mb-1 flex items-center justify-between text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#C8DCE8]">
                  {isLive && (
                    <Radio className="live-dot h-3.5 w-3.5 text-[#FF3B6B]" />
                  )}
                  <span>
                    {match.status === "halftime"
                      ? "HT 45'"
                      : match.status === "live"
                      ? `${(match.clockMinute ?? 1) > 45 ? "H2" : "H1"} ${match.clockMinute ?? 1}'`
                      : livePhaseLabel}
                  </span>
                </span>
                <div className="flex items-center gap-3.5 pr-0.5 text-[11px] font-semibold text-[#7F9CAC] tabular-nums">
                  <span className="w-3 text-center">1</span>
                  {hasSecondHalf && <span className="w-3 text-center">2</span>}
                  <span className="w-3 text-center text-white">S</span>
                </div>
              </div>

              <div className="space-y-1 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamBadge team={match.homeTeam} size="sm" />
                    <span className="truncate font-semibold text-white">
                      {match.homeTeam.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3.5 pr-0.5 tabular-nums">
                    <span className="w-3 text-center text-[#A9C2D1]">{h1}</span>
                    {hasSecondHalf && (
                      <span className="w-3 text-center text-[#A9C2D1]">{h2}</span>
                    )}
                    <span className="w-3 text-center font-bold text-white">
                      {match.homeScore}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamBadge team={match.awayTeam} size="sm" />
                    <span className="truncate font-semibold text-white">
                      {match.awayTeam.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3.5 pr-0.5 tabular-nums">
                    <span className="w-3 text-center text-[#A9C2D1]">{a1}</span>
                    {hasSecondHalf && (
                      <span className="w-3 text-center text-[#A9C2D1]">{a2}</span>
                    )}
                    <span className="w-3 text-center font-bold text-white">
                      {match.awayScore}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 16:9 Live Broadcast Stage (Exact 1win HUD + Animated 2D Pitch Tracker / Authorized Stream) */}
            <LiveBroadcastPlayer match={match} />
          </div>
        ) : (
        <div className="rounded-[10px] bg-[#0D2330] px-3.5 py-3.5 ring-1 ring-white/[0.05]">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <TeamBadge team={match.homeTeam} size="md" />
              <span className="line-clamp-2 text-[13px] leading-tight font-semibold text-white sm:text-[14.5px]">
                {match.homeTeam.name}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center px-1">
              {isLive || match.status === "finished" ? (
                <div className="flex items-center gap-1.5 text-[18px] font-bold text-white tabular-nums sm:text-[20px]">
                  <span className="flex h-9 min-w-[32px] items-center justify-center rounded-[7px] bg-[#18384A] px-2">
                    {match.homeScore}
                  </span>
                  <span className="text-[#6E8B9C]">:</span>
                  <span className="flex h-9 min-w-[32px] items-center justify-center rounded-[7px] bg-[#18384A] px-2">
                    {match.awayScore}
                  </span>
                </div>
              ) : (
                <span className="text-[12px] font-medium text-[#9BB4C4] tabular-nums">
                  {formatMatchDateNice(match.kickoffAt)}
                </span>
              )}
              {match.isDemoData && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[9.5px] font-semibold text-amber-300">
                  <ShieldAlert className="h-2.5 w-2.5" /> DEMO
                </span>
              )}
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <TeamBadge team={match.awayTeam} size="md" />
              <span className="line-clamp-2 text-[13px] leading-tight font-semibold text-white sm:text-[14.5px]">
                {match.awayTeam.name}
              </span>
            </div>
          </div>

          {/* Period Breakdown Strip (Exact reference 00:10-00:14: ((•)) Break Time 45' | 1  S) */}
          {(isLive || match.status === "finished") && (
            <div className="mt-3.5 border-t border-white/[0.06] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#A9C2D1]">
                  {isLive && (
                    <Radio className="live-dot h-3.5 w-3.5 text-[#FF3B6B]" />
                  )}
                  <span>{livePhaseLabel}</span>
                </span>
                <div className="flex items-center gap-3.5 pr-0.5 font-semibold text-[#7F9CAC] tabular-nums">
                  <span className="w-3 text-center">1</span>
                  {hasSecondHalf && <span className="w-3 text-center">2</span>}
                  <span className="w-3 text-center text-white">S</span>
                </div>
              </div>

              <div className="space-y-1 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-white">
                    {match.homeTeam.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-3.5 pr-0.5 tabular-nums">
                    <span className="w-3 text-center text-[#A9C2D1]">{h1}</span>
                    {hasSecondHalf && (
                      <span className="w-3 text-center text-[#A9C2D1]">{h2}</span>
                    )}
                    <span className="w-3 text-center font-bold text-white">
                      {match.homeScore}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-white">
                    {match.awayTeam.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-3.5 pr-0.5 tabular-nums">
                    <span className="w-3 text-center text-[#A9C2D1]">{a1}</span>
                    {hasSecondHalf && (
                      <span className="w-3 text-center text-[#A9C2D1]">{a2}</span>
                    )}
                    <span className="w-3 text-center font-bold text-white">
                      {match.awayScore}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Expandable Stats & Timeline Panel (when user taps Stats tab or on non-live finished match with stats) */}
          {heroTab === "stats" && (match.stats || (match.events && match.events.length > 0)) && (
            <div className="mt-3.5 grid gap-4 border-t border-white/[0.06] pt-3 md:grid-cols-2">
              {match.stats && (
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#CFE2EC]">
                    <BarChart3 className="h-3.5 w-3.5 text-[#0075FF]" />
                    Live Statistics
                  </h3>
                  {[
                    { label: "Possession %", vals: match.stats.possession },
                    { label: "Total Shots", vals: match.stats.shots },
                    { label: "Shots on Target", vals: match.stats.shotsOnTarget },
                    { label: "Corners", vals: match.stats.corners },
                    { label: "Yellow Cards", vals: match.stats.yellowCards },
                  ]
                    .filter((row) => row.vals)
                    .map((row) => {
                      const [h, a] = row.vals!;
                      const sum = Math.max(1, h + a);
                      return (
                        <div key={row.label} className="space-y-1 text-[11px]">
                          <div className="flex justify-between font-medium">
                            <span className="text-white tabular-nums">{h}</span>
                            <span className="text-[#8EA8B8]">{row.label}</span>
                            <span className="text-white tabular-nums">{a}</span>
                          </div>
                          <div className="flex h-1.5 overflow-hidden rounded-full bg-[#163648]">
                            <div className="bg-[#0075FF]" style={{ width: `${(h / sum) * 100}%` }} />
                            <div className="bg-[#38BDF8]" style={{ width: `${(a / sum) * 100}%` }} />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {match.events && match.events.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#CFE2EC]">Match Timeline</h3>
                  {match.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-[8px] bg-[#081922]/85 px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#38BDF8]">{ev.minute}&apos;</span>
                        <span>
                          {ev.eventType === "goal"
                            ? "⚽"
                            : ev.eventType === "yellow_card"
                            ? "🟨"
                            : ev.eventType === "red_card"
                            ? "🟥"
                            : "•"}
                        </span>
                        <span className="font-medium text-white">{ev.playerName}</span>
                      </div>
                      <span className="text-[11px] text-[#8EA8B8]">
                        {ev.teamSide === "home" ? match.homeTeam.shortName : match.awayTeam.shortName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </section>

      {/* Sticky Compact Live Score Header (appears when scrolled past hero, exact 00:16-00:20!) + Category Filter Bar */}
      <div className="sticky top-[56px] z-30 -mx-1 bg-[#081922]/96 px-1 py-2 backdrop-blur-md">
        {isLive && showStickyScore && (
          <div className="mb-2 rounded-[8px] border border-white/[0.06] bg-[#0E2635] px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[12.5px]">
              <div className="flex min-w-0 items-center gap-2">
                <TeamBadge team={match.homeTeam} size="xs" />
                <span className="truncate font-semibold text-white">{match.homeTeam.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <span className="text-[#8EA8B8]">{h1}</span>
                <span className="font-bold text-white">{match.homeScore}</span>
                <Radio className="live-dot h-3.5 w-3.5 text-[#FF3B6B]" />
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[12.5px]">
              <div className="flex min-w-0 items-center gap-2">
                <TeamBadge team={match.awayTeam} size="xs" />
                <span className="truncate font-semibold text-white">{match.awayTeam.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <span className="text-[#8EA8B8]">{a1}</span>
                <span className="font-bold text-white">{match.awayScore}</span>
                <span className="text-[11px] font-medium text-[#8EA8B8]">
                  {match.status === "halftime" ? "Break Time" : `${match.clockMinute ?? 1}'`}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setCategory(cat.key)}
              className={cn(
                "shrink-0 rounded-[8px] border px-3.5 py-2 text-[13px] font-semibold transition",
                category === cat.key
                  ? "border-[#0075FF] bg-[#143447] text-white"
                  : "border-transparent bg-[#102A39] text-[#D3E4EE] hover:bg-[#173A4E] hover:text-white"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {searchOpen && (
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7F9CAC]" />
            <input
              type="text"
              value={marketSearch}
              onChange={(e) => setMarketSearch(e.target.value)}
              placeholder={`Search ${match.markets.length} markets...`}
              className="w-full rounded-[8px] border border-white/10 bg-[#0F2A3A] py-2 pr-3 pl-8 text-[13px] text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
            />
          </div>
        )}
      </div>

      {/* Collapsible Structured Market Cards */}
      {visibleMarkets.length === 0 ? (
        <div className="space-y-2 rounded-2xl bg-[#0F2A3A] p-8 text-center ring-1 ring-white/[0.04]">
          {marketSearch.trim() ? (
            <p className="text-xs text-[#8EA8B8]">
              No markets match &ldquo;{marketSearch}&rdquo;.
            </p>
          ) : match.markets.length === 0 ? (
            <>
              <p className="text-sm font-semibold text-white">Betting markets opening soon</p>
              <p className="mx-auto max-w-md text-xs text-[#8EA8B8]">
                Pre-match odds for this fixture are not open yet.
              </p>
              <div className="pt-2">
                <Link
                  href="/football"
                  className="inline-flex items-center rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A88FF]"
                >
                  Browse Matches With Open Odds
                </Link>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#8EA8B8]">
              No markets in this category for this fixture. Switch to &ldquo;All&rdquo; to view
              available lines.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleMarkets.map((market) => (
            <MarketAccordionCard key={market.id} match={match} market={market} />
          ))}
        </div>
      )}
    </div>
  );
}
