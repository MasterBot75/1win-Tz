"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Clock, Lock, Search, ShieldAlert } from "lucide-react";
import type { MatchDTO, SelectionStatus } from "@/types/sportsbook";
import { TeamBadge } from "./TeamBadge";
import { OddsButton } from "./OddsButton";
import { useBetSlip } from "@/context/BetSlipContext";
import { cn, formatEATDateTime } from "@/lib/utils";

const CATEGORIES = [
  { key: "all", label: "All Markets" },
  { key: "main", label: "Main" },
  { key: "goals", label: "Goals" },
  { key: "halves", label: "Halves" },
  { key: "handicaps", label: "Handicaps" },
  { key: "stats", label: "Corners & Cards" },
];

export function MatchDetailClient({ initialMatch }: { initialMatch: MatchDTO }) {
  const [match, setMatch] = useState<MatchDTO>(initialMatch);
  const [category, setCategory] = useState("all");
  const [marketSearch, setMarketSearch] = useState("");
  const { updateLiveSelectionOdds } = useBetSlip();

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
    return match.markets.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.marketKey.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [match.markets, category, marketSearch]);

  return (
    <div className="space-y-4">
      <Link
        href="/football"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8EA8B8] hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Football
      </Link>

      {/* Scoreboard & Live Tracker Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#123042] via-[#0E2431] to-[#081922] p-5 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {match.competition.flagUrl && (
              <img
                src={match.competition.flagUrl}
                alt={match.competition.countryName}
                className="h-5 w-5 rounded-full object-cover"
              />
            )}
            {match.competition.logoUrl && (
              <img
                src={match.competition.logoUrl}
                alt={match.competition.name}
                className="h-6 w-6 rounded-full bg-white p-0.5 object-contain"
              />
            )}
            <span className="font-extrabold text-[#38BDF8]">{match.competition.name}</span>
            <span className="text-[#6E8B9C]">·</span>
            <span className="text-[#9AB4C3]">{match.competition.countryName}</span>
          </div>
          <div className="flex items-center gap-2">
            {match.isDemoData && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                <ShieldAlert className="h-3 w-3" /> DEMO SAMPLE DATA
              </span>
            )}
            {isLive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF3B6B]/20 px-2.5 py-0.5 text-xs font-black text-[#FF3B6B]">
                <span className="live-dot h-2 w-2 rounded-full bg-[#FF3B6B]" />
                {match.status === "halftime" ? "BREAK TIME 45'" : `LIVE ${match.clockMinute ?? 1}'`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#9AB4C3]">
                <Clock className="h-3.5 w-3.5" />
                {formatEATDateTime(match.kickoffAt)} EAT
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 items-center gap-3 py-2 text-center">
          <div className="flex flex-col items-center gap-2">
            <TeamBadge team={match.homeTeam} size="lg" />
            <span className="text-sm font-black text-white sm:text-base">{match.homeTeam.name}</span>
          </div>

          <div className="flex flex-col items-center justify-center">
            {isLive || match.status === "finished" ? (
              <>
                <div className="rounded-2xl border border-white/10 bg-[#081922] px-5 py-2.5 text-2xl font-black tracking-wider text-white tabular-nums sm:text-3xl">
                  <span>{match.homeScore}</span>
                  <span className="mx-2 text-[#6E8B9C]">:</span>
                  <span>{match.awayScore}</span>
                </div>
                {match.htHomeScore !== null && match.htAwayScore !== null && (
                  <span className="mt-1.5 text-[11px] font-semibold text-[#8EA8B8]">
                    HT {match.htHomeScore} - {match.htAwayScore}
                  </span>
                )}
              </>
            ) : (
              <span className="rounded-xl bg-[#163648] px-4 py-2 text-sm font-black text-[#38BDF8]">
                VS
              </span>
            )}
          </div>

          <div className="flex flex-col items-center gap-2">
            <TeamBadge team={match.awayTeam} size="lg" />
            <span className="text-sm font-black text-white sm:text-base">{match.awayTeam.name}</span>
          </div>
        </div>

        {/* Live Pitch Progress Bar */}
        {isLive && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-[10px] font-bold text-[#8EA8B8]">
              <span>0&apos;</span>
              <span>HT 45&apos;</span>
              <span>90&apos;</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#163648]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0075FF] to-[#38BDF8] transition-all duration-500"
                style={{ width: `${Math.min(100, ((match.clockMinute ?? 1) / 90) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Live Match Statistics + Events */}
        {(match.stats || (match.events && match.events.length > 0)) && (
          <div className="mt-5 grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2">
            {match.stats && (
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#CFE2EC]">
                  <BarChart3 className="h-3.5 w-3.5 text-[#0075FF]" />
                  Live Match Statistics
                </h3>
                {[
                  { label: "Possession %", vals: match.stats.possession },
                  { label: "Total Shots", vals: match.stats.shots },
                  { label: "Shots on Target", vals: match.stats.shotsOnTarget },
                  { label: "Dangerous Attacks", vals: match.stats.dangerousAttacks },
                  { label: "Corners", vals: match.stats.corners },
                  { label: "Yellow Cards", vals: match.stats.yellowCards },
                ]
                  .filter((row) => row.vals)
                  .map((row) => {
                    const [h, a] = row.vals!;
                    const sum = Math.max(1, h + a);
                    return (
                      <div key={row.label} className="space-y-1 text-[11px]">
                        <div className="flex justify-between font-bold">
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
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#CFE2EC]">Match Timeline</h3>
                <div className="space-y-1.5 text-xs">
                  {match.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-xl bg-[#081922]/85 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-[#38BDF8]">{ev.minute}&apos;</span>
                        <span>
                          {ev.eventType === "goal"
                            ? "⚽"
                            : ev.eventType === "yellow_card"
                            ? "🟨"
                            : ev.eventType === "red_card"
                            ? "🟥"
                            : "•"}
                        </span>
                        <span className="font-bold text-white">{ev.playerName}</span>
                      </div>
                      <span className="text-[11px] text-[#8EA8B8]">
                        {ev.teamSide === "home"
                          ? match.homeTeam.shortName
                          : match.awayTeam.shortName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Market Category Tabs + Market Search */}
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setCategory(cat.key)}
              className={cn(
                "shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                category === cat.key
                  ? "bg-[#0075FF] text-white shadow-[0_4px_14px_rgba(0,117,255,0.4)]"
                  : "bg-[#0E2431] text-[#CFE2EC] ring-1 ring-white/[0.06] hover:bg-[#153445]"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7F9CAC]" />
          <input
            type="text"
            value={marketSearch}
            onChange={(e) => setMarketSearch(e.target.value)}
            placeholder={
              match.markets.length > 0
                ? `Search ${match.markets.length} markets...`
                : "Search markets..."
            }
            className="w-full rounded-xl border border-white/10 bg-[#0E2431] py-2 pr-3 pl-8 text-xs text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
          />
        </div>
      </div>

      {/* Markets Grid */}
      {visibleMarkets.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-[#0E2431] p-8 text-center">
          {marketSearch.trim() ? (
            <p className="text-xs text-[#8EA8B8]">
              No markets match &ldquo;{marketSearch}&rdquo;.
            </p>
          ) : match.markets.length === 0 ? (
            <>
              <p className="text-sm font-extrabold text-white">
                Betting markets opening soon
              </p>
              <p className="mx-auto max-w-md text-xs text-[#8EA8B8]">
                Pre-match odds for this fixture are not open yet. Markets will appear here
                automatically once lines open closer to kickoff.
              </p>
              <div className="pt-2">
                <Link
                  href="/football"
                  className="inline-flex items-center rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1A88FF]"
                >
                  Browse Matches With Open Odds
                </Link>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#8EA8B8]">
              No markets in this category for this fixture. Switch to &ldquo;All Markets&rdquo; to
              view available lines.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleMarkets.map((market) => (
            <section
              key={market.id}
              className="rounded-2xl border border-white/[0.06] bg-[#0E2431] p-3.5"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-extrabold text-white sm:text-sm">{market.name}</h2>
                {market.status !== "open" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
                    <Lock className="h-3 w-3" /> {market.status}
                  </span>
                )}
              </div>
              <div
                className={cn(
                  "grid gap-2",
                  market.selections.length === 2
                    ? "grid-cols-2"
                    : market.selections.length === 3
                    ? "grid-cols-1 sm:grid-cols-3"
                    : "grid-cols-2 sm:grid-cols-3"
                )}
              >
                {market.selections.map((sel) => (
                  <OddsButton key={sel.id} match={match} market={market} selection={sel} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
