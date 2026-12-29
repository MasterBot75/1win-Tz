"use client";

import React from "react";
import Link from "next/link";
import { Flame, Radio, Tv } from "lucide-react";
import type { MatchDTO } from "@/types/sportsbook";
import { cn, formatEATDateTime } from "@/lib/utils";
import { useLocale } from "@/context/LocaleContext";
import { TeamBadge } from "./TeamBadge";
import { OddsButton } from "./OddsButton";

export type CardMarketKey = "1x2" | "double_chance" | "over_under_goals" | "btts";

interface MatchCardProps {
  match: MatchDTO;
  featured?: boolean;
  compactCard?: boolean;
  activeMarket?: CardMarketKey;
}

const MARKET_TITLES: Record<CardMarketKey, string> = {
  "1x2": "Full time result",
  double_chance: "Double chance (1X · 12 · X2)",
  over_under_goals: "Total goals (Over / Under 2.5)",
  btts: "Both teams to score (GG / NG)",
};

/**
 * 1win-inspired Compact Ocean-Slate Match Card (#0E2431) with instant multi-market switching:
 * - Supports 1X2, Double Chance, O/U 2.5, and BTTS directly on the card
 * - Displays live match clock, HT score, possession/corners mini stats, and +15 full markets link
 */
export function MatchCard({
  match,
  featured = false,
  compactCard = false,
  activeMarket = "1x2",
}: MatchCardProps) {
  const { locale } = useLocale();
  const isLive = match.status === "live" || match.status === "halftime";
  const isFinished = match.status === "finished";

  const market =
    match.markets.find((m) => m.marketKey === activeMarket) ||
    match.markets.find((m) => m.marketKey === "1x2");

  const renderOddsButtons = () => {
    if (!market || market.selections.length === 0) {
      return (
        <Link
          href={`/football/${match.id}`}
          className="flex h-10 w-full items-center justify-center rounded-[6px] border border-white/[0.06] bg-[#163648] text-xs font-bold text-[#9AB4C3] transition hover:border-[#0075FF] hover:text-white"
        >
          Odds awaiting bookmaker line · Match Info →
        </Link>
      );
    }

    if (market.marketKey === "1x2") {
      const homeSel = market.selections.find((s) => s.outcomeKey === "home");
      const drawSel = market.selections.find((s) => s.outcomeKey === "draw");
      const awaySel = market.selections.find((s) => s.outcomeKey === "away");
      if (!homeSel || !drawSel || !awaySel) return null;
      return (
        <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
          <div className="grid grid-cols-3 divide-x divide-[#0B1F2B] overflow-hidden rounded-[6px] border border-white/[0.06] bg-[#173649]">
            <OddsButton match={match} market={market} selection={homeSel} labelOverride="1" compact segmented />
            <OddsButton match={match} market={market} selection={drawSel} labelOverride="x" compact segmented />
            <OddsButton match={match} market={market} selection={awaySel} labelOverride="2" compact segmented />
          </div>
          <Link
            href={`/football/${match.id}`}
            className="flex h-[36px] min-w-[40px] items-center justify-center rounded-[6px] border border-white/[0.06] bg-[#173649] px-2 text-[12.5px] font-bold text-[#CFE2EC] transition hover:border-[#0075FF] hover:text-white"
          >
            +{match.marketCount}
          </Link>
        </div>
      );
    }

    if (market.marketKey === "double_chance") {
      const s1x = market.selections.find((s) => s.outcomeKey === "1x");
      const s12 = market.selections.find((s) => s.outcomeKey === "12");
      const sx2 = market.selections.find((s) => s.outcomeKey === "x2");
      if (!s1x || !s12 || !sx2) return null;
      return (
        <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
          <div className="grid grid-cols-3 divide-x divide-[#0B1F2B] overflow-hidden rounded-[6px] border border-white/[0.06] bg-[#173649]">
            <OddsButton match={match} market={market} selection={s1x} labelOverride="1X" compact segmented />
            <OddsButton match={match} market={market} selection={s12} labelOverride="12" compact segmented />
            <OddsButton match={match} market={market} selection={sx2} labelOverride="X2" compact segmented />
          </div>
          <Link
            href={`/football/${match.id}`}
            className="flex h-[36px] min-w-[40px] items-center justify-center rounded-[6px] border border-white/[0.06] bg-[#173649] px-2 text-[12.5px] font-bold text-[#CFE2EC] transition hover:border-[#0075FF] hover:text-white"
          >
            +{match.marketCount}
          </Link>
        </div>
      );
    }

    if (market.marketKey === "over_under_goals") {
      const ov = market.selections.find((s) => s.outcomeKey === "over_2.5");
      const un = market.selections.find((s) => s.outcomeKey === "under_2.5");
      if (!ov || !un) return null;
      return (
        <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
          <div className="grid grid-cols-2 divide-x divide-[#0B1F2B] overflow-hidden rounded-[6px] border border-white/[0.06] bg-[#173649]">
            <OddsButton match={match} market={market} selection={ov} labelOverride="Over 2.5" compact segmented />
            <OddsButton match={match} market={market} selection={un} labelOverride="Under 2.5" compact segmented />
          </div>
          <Link
            href={`/football/${match.id}`}
            className="flex h-[36px] min-w-[40px] items-center justify-center rounded-[6px] border border-white/[0.06] bg-[#173649] px-2 text-[12.5px] font-bold text-[#CFE2EC] transition hover:border-[#0075FF] hover:text-white"
          >
            +{match.marketCount}
          </Link>
        </div>
      );
    }

    // BTTS
    const yes = market.selections.find((s) => s.outcomeKey === "yes");
    const no = market.selections.find((s) => s.outcomeKey === "no");
    if (!yes || !no) return null;
    return (
      <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
        <div className="grid grid-cols-2 divide-x divide-[#0B1F2B] overflow-hidden rounded-[8px] border border-white/[0.06] bg-[#173649]">
          <OddsButton match={match} market={market} selection={yes} labelOverride="GG (Yes)" compact segmented />
          <OddsButton match={match} market={market} selection={no} labelOverride="NG (No)" compact segmented />
        </div>
        <Link
          href={`/football/${match.id}`}
          className="flex h-[36px] min-w-[40px] items-center justify-center rounded-[8px] border border-white/[0.06] bg-[#173649] px-2 text-[12.5px] font-bold text-[#CFE2EC] transition hover:border-[#0075FF] hover:text-white"
        >
          +{match.marketCount}
        </Link>
      </div>
    );
  };

  return (
    <div
      className={cn(
        "group flex flex-col justify-between rounded-[8px] border border-white/[0.06] bg-[#0F2635] p-3 transition hover:border-white/15",
        compactCard && "w-full",
        featured && "ring-1 ring-[#0075FF]/20"
      )}
    >
      <div>
        {/* Competition Header with Fire + Country Flag + Real League Logo */}
        <div className="mb-2 flex items-start justify-between gap-2 border-b border-white/[0.05] pb-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5E3A] text-white shadow-xs">
              <Flame className="h-3 w-3 fill-current" />
            </span>
            {match.competition.flagUrl && (
              <img
                src={match.competition.flagUrl}
                alt={match.competition.countryName}
                className="h-5 w-5 shrink-0 rounded-full bg-white/10 object-cover ring-1 ring-white/15"
              />
            )}
            {match.competition.logoUrl && (
              <img
                src={match.competition.logoUrl}
                alt={match.competition.name}
                className="h-5 w-5 shrink-0 rounded-full bg-white p-0.5 object-contain shadow-xs"
              />
            )}
            <div className="ml-0.5 min-w-0 leading-tight">
              <Link
                href={`/football?competition=${match.competition.slug}`}
                className="block truncate text-[13px] font-bold text-white hover:text-[#38BDF8]"
              >
                {match.competition.name.startsWith(match.competition.countryName)
                  ? `${match.competition.countryName}. ${match.competition.name.slice(match.competition.countryName.length).trim()}`
                  : `${match.competition.countryName}. ${match.competition.name}`}
              </Link>
              <span className="block text-[11px] font-normal text-[#87A3B3]">
                Football
              </span>
            </div>
          </div>

          {isLive && match.htHomeScore !== null && match.htAwayScore !== null && (
            <span className="shrink-0 rounded-md bg-[#143040] px-1.5 py-0.5 text-[10px] font-bold text-[#9AB4C3]">
              HT {match.htHomeScore}-{match.htAwayScore}
            </span>
          )}
        </div>

        {/* Status Pill Row */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#153344] px-2 py-0.5 text-[11px] font-semibold text-white">
              <Radio className="live-dot h-3 w-3 text-[#FF3B6B]" />
              <span>
                {match.status === "halftime" ? "Break Time 45'" : `Live ${match.clockMinute ?? 1}'`}
              </span>
            </span>
          ) : isFinished ? (
            <span className="inline-flex items-center rounded-full bg-[#153344] px-2 py-0.5 text-[11px] font-semibold text-[#9BB7C7]">
              Full Time
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[#153344] px-2 py-0.5 text-[11px] font-semibold text-[#CFE2EC]">
              {formatEATDateTime(match.kickoffAt, locale)} EAT
            </span>
          )}

          <Link
            href={`/football/${match.id}`}
            title="Match stats & 15+ markets"
            className="inline-flex h-5 w-6 items-center justify-center rounded-full bg-[#153344] text-[#8EA8B8] transition hover:bg-[#1D4359] hover:text-white"
          >
            <Tv className="h-3 w-3" />
          </Link>

          {isLive && match.stats?.corners && (
            <span className="rounded-full bg-[#122D3C] px-2 py-0.5 text-[10px] font-semibold text-[#8EA8B8]">
              ⚑ {match.stats.corners[0]}-{match.stats.corners[1]}
            </span>
          )}
        </div>

        {/* Teams + Right-Aligned Scores */}
        <Link href={`/football/${match.id}`} className="mb-2.5 block space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <TeamBadge team={match.homeTeam} size="sm" />
              <span className="truncate text-[13.5px] font-semibold text-white group-hover:text-[#38BDF8]">
                {match.homeTeam.name}
              </span>
            </div>
            {(isLive || isFinished) && (
              <span className="min-w-5 text-right text-[13.5px] font-bold text-white tabular-nums">
                {match.homeScore}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <TeamBadge team={match.awayTeam} size="sm" />
              <span className="truncate text-[13.5px] font-semibold text-white group-hover:text-[#38BDF8]">
                {match.awayTeam.name}
              </span>
            </div>
            {(isLive || isFinished) && (
              <span className="min-w-5 text-right text-[13.5px] font-bold text-white tabular-nums">
                {match.awayScore}
              </span>
            )}
          </div>
        </Link>
      </div>

      {/* Active Market Odds Row */}
      <div>
        <p className="mb-1.5 text-[11px] font-medium text-[#7F9CAC]">
          {MARKET_TITLES[market?.marketKey as CardMarketKey] || "Full time result"}
        </p>
        {renderOddsButtons()}
      </div>
    </div>
  );
}
