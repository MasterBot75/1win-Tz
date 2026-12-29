"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Flame, Radio, Tv } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { TeamBadge } from "./TeamBadge";
import { OddsButton } from "./OddsButton";
import { cn } from "@/lib/utils";
import type { CardMarketKey } from "./MatchCard";

interface LeagueMatchTableProps {
  competition: CompetitionDTO;
  matches: MatchDTO[];
  activeMarket?: CardMarketKey;
  defaultOpen?: boolean;
}

function formatSportsKickoff(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("hour")}:${get("minute")} • ${get("day")}/${get("month")}/${get("year")}`;
}

/**
 * Exact 1win Collapsible League Group Card:
 * - Overlapping circular country flag + league badge + "Country. League" + "Football"
 * - Mobile: stacked match rows with flame + "HH:mm • DD/MM/YYYY" pill + TV badge,
 *   vertical teams, left-aligned "Full time result", and inline [1] [x] [2] [+N] row
 * - Desktop (lg+): dense 4-column horizontal row with 1X2 + Total (2.5) + [+N]
 */
export function LeagueMatchTable({
  competition,
  matches,
  activeMarket = "1x2",
  defaultOpen = true,
}: LeagueMatchTableProps) {
  const [open, setOpen] = useState(defaultOpen);

  const compTitle = competition.name.startsWith(competition.countryName)
    ? `${competition.countryName}. ${competition.name.slice(competition.countryName.length).trim()}`
    : `${competition.countryName}. ${competition.name}`;

  return (
    <section className="overflow-hidden rounded-[8px] bg-[#0F2A3A] ring-1 ring-white/[0.04]">
      {/* League Header Bar */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3.5 py-3 text-left transition hover:bg-[#133346] sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex shrink-0 items-center -space-x-1.5">
            {competition.flagUrl && (
              <img
                src={competition.flagUrl}
                alt={competition.countryName}
                className="relative z-10 h-6 w-6 rounded-full object-cover ring-2 ring-[#0F2A3A]"
              />
            )}
            {competition.logoUrl ? (
              <img
                src={competition.logoUrl}
                alt={competition.name}
                className="h-6 w-6 rounded-full bg-white p-0.5 object-contain ring-2 ring-[#0F2A3A]"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#173B4F] text-[11px] ring-2 ring-[#0F2A3A]">
                ⚽
              </span>
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <h3 className="truncate text-[14px] font-semibold tracking-tight text-white">
              {compTitle}
            </h3>
            <p className="mt-0.5 text-[11.5px] font-normal text-[#87A3B3]">Football</p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4.5 w-4.5 shrink-0 text-[#87A3B3]" />
        ) : (
          <ChevronDown className="h-4.5 w-4.5 shrink-0 text-[#87A3B3]" />
        )}
      </button>

      {/* Stacked Match Rows */}
      {open && (
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {matches.map((match) => {
            const isLive = match.status === "live" || match.status === "halftime";
            const isFinished = match.status === "finished";

            const m1x2 = match.markets.find((m) => m.marketKey === "1x2");
            const mOU = match.markets.find((m) => m.marketKey === "over_under_goals");
            const mBTTS = match.markets.find((m) => m.marketKey === "btts");
            const mDC = match.markets.find((m) => m.marketKey === "double_chance");

            const over25 = mOU?.selections.find((s) => s.outcomeKey === "over_2.5");
            const under25 = mOU?.selections.find((s) => s.outcomeKey === "under_2.5");
            const bttsYes = mBTTS?.selections.find((s) => s.outcomeKey === "yes");
            const bttsNo = mBTTS?.selections.find((s) => s.outcomeKey === "no");

            const chosenMarket =
              match.markets.find((m) => m.marketKey === activeMarket) || m1x2;

            const marketCountPill = (
              <Link
                href={`/football/${match.id}`}
                className="flex h-[38px] min-w-[44px] items-center justify-center rounded-[6px] border border-white/[0.04] bg-[#16374A] px-2.5 text-[13px] font-semibold text-white transition hover:border-[#0075FF]/60 hover:bg-[#1D465E]"
              >
                +{match.marketCount}
              </Link>
            );

            return (
              <div
                key={match.id}
                className="group px-3.5 py-3 transition hover:bg-[#123143]/70 sm:px-4"
              >
                <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(220px,1.05fr)_minmax(240px,1fr)_minmax(190px,0.85fr)_auto] lg:items-end lg:gap-2.5">
                  {/* Column 1: Meta Pills + Teams */}
                  <div className="min-w-0">
                    <div className="mb-2.5 flex items-center gap-1.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F05A3B] text-white">
                        <Flame className="h-3 w-3 fill-current" />
                      </span>
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#16374A] px-2.5 py-1 text-[11.5px] font-medium text-white">
                          <Radio className="live-dot h-3 w-3 text-[#FF3B6B]" />
                          {match.status === "halftime"
                            ? "Break Time 45'"
                            : `Live ${match.clockMinute ?? 1}'`}
                        </span>
                      ) : isFinished ? (
                        <span className="rounded-lg bg-[#16374A] px-2.5 py-1 text-[11.5px] font-medium text-[#9AB4C3]">
                          Full Time
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#16374A] px-2.5 py-1 text-[11.5px] font-medium text-[#E5F0F6] tabular-nums">
                          {formatSportsKickoff(match.kickoffAt)}
                        </span>
                      )}

                      <Link
                        href={`/football/${match.id}`}
                        aria-label="Match tracker and markets"
                        className="inline-flex h-6 w-7 items-center justify-center rounded-lg bg-[#16374A] text-[#8CA8B8] transition hover:bg-[#1D465E] hover:text-white"
                      >
                        <Tv className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <Link href={`/football/${match.id}`} className="block space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <TeamBadge team={match.homeTeam} size="sm" />
                          <span className="truncate text-[14px] font-semibold tracking-tight text-white group-hover:text-[#38BDF8]">
                            {match.homeTeam.name}
                          </span>
                        </div>
                        {(isLive || isFinished) && (
                          <span className="min-w-5 text-right text-[14px] font-semibold text-white tabular-nums">
                            {match.homeScore}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <TeamBadge team={match.awayTeam} size="sm" />
                          <span className="truncate text-[14px] font-semibold tracking-tight text-white group-hover:text-[#38BDF8]">
                            {match.awayTeam.name}
                          </span>
                        </div>
                        {(isLive || isFinished) && (
                          <span className="min-w-5 text-right text-[14px] font-semibold text-white tabular-nums">
                            {match.awayScore}
                          </span>
                        )}
                      </div>
                    </Link>
                  </div>

                  {/* Column 2: Primary Market (1X2 + inline "+N" on mobile!) */}
                  <div>
                    <p className="mb-1.5 text-left text-[11.5px] font-normal text-[#87A3B3] lg:text-center">
                      {chosenMarket?.marketKey === "1x2"
                        ? "Full time result"
                        : chosenMarket?.name || "Full time result"}
                    </p>
                    {chosenMarket &&
                    chosenMarket.marketKey === "1x2" &&
                    chosenMarket.selections.length >= 3 ? (
                      <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 lg:grid-cols-3">
                        {["home", "draw", "away"].map((k, idx) => {
                          const s = chosenMarket.selections.find((x) => x.outcomeKey === k);
                          if (!s) return <div key={k} />;
                          return (
                            <OddsButton
                              key={s.id}
                              match={match}
                              market={chosenMarket}
                              selection={s}
                              labelOverride={idx === 0 ? "1" : idx === 1 ? "x" : "2"}
                              compact
                            />
                          );
                        })}
                        <div className="lg:hidden">{marketCountPill}</div>
                      </div>
                    ) : chosenMarket && chosenMarket.marketKey === "double_chance" && mDC ? (
                      <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 lg:grid-cols-3">
                        {mDC.selections.slice(0, 3).map((s) => (
                          <OddsButton
                            key={s.id}
                            match={match}
                            market={mDC}
                            selection={s}
                            labelOverride={s.outcomeKey.toUpperCase()}
                            compact
                          />
                        ))}
                        <div className="lg:hidden">{marketCountPill}</div>
                      </div>
                    ) : chosenMarket && chosenMarket.selections.length >= 2 ? (
                      <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 lg:grid-cols-2">
                        {chosenMarket.selections.slice(0, 2).map((s) => (
                          <OddsButton
                            key={s.id}
                            match={match}
                            market={chosenMarket}
                            selection={s}
                            compact
                          />
                        ))}
                        <div className="lg:hidden">{marketCountPill}</div>
                      </div>
                    ) : (
                      <Link
                        href={`/football/${match.id}`}
                        className="flex h-[38px] items-center justify-center rounded-[6px] border border-white/[0.04] bg-[#16374A] text-[12px] font-medium text-[#8CA8B8] hover:border-[#0075FF] hover:text-white"
                      >
                        Odds opening soon
                      </Link>
                    )}
                  </div>

                  {/* Column 3 (Desktop Dual Market): Total 2.5 or BTTS */}
                  <div className="hidden lg:block">
                    {mOU && over25 && under25 ? (
                      <>
                        <p className="mb-1.5 text-center text-[11px] font-normal text-[#87A3B3]">
                          Total (2.5)
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <OddsButton
                            match={match}
                            market={mOU}
                            selection={under25}
                            labelOverride="2.5 U"
                            compact
                          />
                          <OddsButton
                            match={match}
                            market={mOU}
                            selection={over25}
                            labelOverride="2.5 O"
                            compact
                          />
                        </div>
                      </>
                    ) : mBTTS && bttsYes && bttsNo ? (
                      <>
                        <p className="mb-1.5 text-center text-[11px] font-normal text-[#87A3B3]">
                          Both Teams Score
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <OddsButton
                            match={match}
                            market={mBTTS}
                            selection={bttsYes}
                            labelOverride="GG"
                            compact
                          />
                          <OddsButton
                            match={match}
                            market={mBTTS}
                            selection={bttsNo}
                            labelOverride="NG"
                            compact
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="mb-1.5 text-center text-[11px] font-normal text-[#87A3B3]">
                          More Markets
                        </p>
                        <Link
                          href={`/football/${match.id}`}
                          className="flex h-[38px] items-center justify-center rounded-[6px] border border-white/[0.04] bg-[#16374A] text-[12px] font-medium text-[#8CA8B8] hover:border-[#0075FF] hover:text-white"
                        >
                          View stats
                        </Link>
                      </>
                    )}
                  </div>

                  {/* Column 4 (Desktop): "+N" Market Count Pill */}
                  <div className={cn("hidden lg:block")}>{marketCountPill}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
