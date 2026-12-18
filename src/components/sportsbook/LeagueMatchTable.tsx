"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Flame, Radio, Tv } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { TeamBadge } from "./TeamBadge";
import { OddsButton } from "./OddsButton";
import { cn, formatEATDateTime } from "@/lib/utils";
import { useLocale } from "@/context/LocaleContext";
import type { CardMarketKey } from "./MatchCard";

interface LeagueMatchTableProps {
  competition: CompetitionDTO;
  matches: MatchDTO[];
  activeMarket?: CardMarketKey;
  defaultOpen?: boolean;
}

/**
 * Screenshot 4-inspired Collapsible League Group with High-Density Horizontal Desktop Match Rows
 * showing side-by-side 1X2 + Total Goals 2.5 (or Double Chance/BTTS) markets + "+N" pill.
 */
export function LeagueMatchTable({
  competition,
  matches,
  activeMarket = "1x2",
  defaultOpen = true,
}: LeagueMatchTableProps) {
  const { locale } = useLocale();
  const [open, setOpen] = useState(defaultOpen);

  const compTitle = competition.name.startsWith(competition.countryName)
    ? `${competition.countryName}. ${competition.name.slice(competition.countryName.length).trim()}`
    : `${competition.countryName}. ${competition.name}`;

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0B212E] shadow-md">
      {/* League Header Bar (Matches Screenshot 4 exact bar!) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between bg-[#102C3D] px-4 py-3 text-left transition hover:bg-[#133447]"
      >
        <div className="flex min-w-0 items-center gap-2">
          {competition.flagUrl && (
            <img
              src={competition.flagUrl}
              alt={competition.countryName}
              className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-white/15"
            />
          )}
          {competition.logoUrl ? (
            <img
              src={competition.logoUrl}
              alt={competition.name}
              className="h-6 w-6 shrink-0 rounded-full bg-white p-0.5 object-contain"
            />
          ) : (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#163A4E] text-xs">
              ⚽
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <h3 className="truncate text-[13px] font-extrabold text-white">{compTitle}</h3>
            <p className="text-[10.5px] font-medium text-[#7F9CAC]">
              Football · {matches.length} {matches.length === 1 ? "match" : "matches"}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[#8EA8B8]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[#8EA8B8]" />
        )}
      </button>

      {/* Stacked Match Rows */}
      {open && (
        <div className="divide-y divide-white/[0.05]">
          {matches.map((match) => {
            const isLive = match.status === "live" || match.status === "halftime";
            const isFinished = match.status === "finished";

            const m1x2 = match.markets.find((m) => m.marketKey === "1x2");
            const mOU = match.markets.find((m) => m.marketKey === "over_under_goals");
            const mBTTS = match.markets.find((m) => m.marketKey === "btts");
            const mDC = match.markets.find((m) => m.marketKey === "double_chance");

            // Secondary market on wide desktop row (O/U 2.5 preferred, fallback BTTS or Double Chance)
            const over25 = mOU?.selections.find((s) => s.outcomeKey === "over_2.5");
            const under25 = mOU?.selections.find((s) => s.outcomeKey === "under_2.5");
            const bttsYes = mBTTS?.selections.find((s) => s.outcomeKey === "yes");
            const bttsNo = mBTTS?.selections.find((s) => s.outcomeKey === "no");

            // Primary market for narrow/mobile or switcher override
            const chosenMarket =
              match.markets.find((m) => m.marketKey === activeMarket) || m1x2;

            return (
              <div
                key={match.id}
                className="group px-3.5 py-3 transition hover:bg-[#0E2736]/90 sm:px-4"
              >
                <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(220px,1.05fr)_minmax(240px,1fr)_minmax(190px,0.85fr)_auto] lg:items-end lg:gap-2.5">
                  {/* Column 1: Time/Live Pill + Team Rows */}
                  <div className="min-w-0">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5E3A] text-white">
                        <Flame className="h-3 w-3 fill-current" />
                      </span>
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#153344] px-2 py-0.5 text-[10.5px] font-bold text-white">
                          <Radio className="live-dot h-3 w-3 text-[#FF3B6B]" />
                          {match.status === "halftime"
                            ? "Break Time 45'"
                            : `Live ${match.clockMinute ?? 1}'`}
                        </span>
                      ) : isFinished ? (
                        <span className="rounded-full bg-[#153344] px-2 py-0.5 text-[10.5px] font-bold text-[#9AB4C3]">
                          Full Time
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-[#CFE2EC]">
                          {formatEATDateTime(match.kickoffAt, locale)}
                        </span>
                      )}

                      <Link
                        href={`/football/${match.id}`}
                        className="inline-flex h-5 w-6 items-center justify-center rounded-md bg-[#143040] text-[#8EA8B8] hover:bg-[#1B4055] hover:text-white"
                      >
                        <Tv className="h-3 w-3" />
                      </Link>
                    </div>

                    <Link href={`/football/${match.id}`} className="block space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <TeamBadge team={match.homeTeam} size="sm" />
                          <span className="truncate text-[13px] font-bold text-white group-hover:text-[#38BDF8]">
                            {match.homeTeam.name}
                          </span>
                        </div>
                        {(isLive || isFinished) && (
                          <span className="min-w-5 text-right text-sm font-black text-white tabular-nums">
                            {match.homeScore}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <TeamBadge team={match.awayTeam} size="sm" />
                          <span className="truncate text-[13px] font-bold text-white group-hover:text-[#38BDF8]">
                            {match.awayTeam.name}
                          </span>
                        </div>
                        {(isLive || isFinished) && (
                          <span className="min-w-5 text-right text-sm font-black text-white tabular-nums">
                            {match.awayScore}
                          </span>
                        )}
                      </div>
                    </Link>
                  </div>

                  {/* Column 2: Primary Market (1X2 or user-selected activeMarket) */}
                  <div>
                    <p className="mb-1.5 text-center text-[10px] font-medium text-[#7F9CAC]">
                      {chosenMarket?.name || "Full time result"}
                    </p>
                    {chosenMarket && chosenMarket.marketKey === "1x2" && chosenMarket.selections.length >= 3 ? (
                      <div className="grid grid-cols-3 gap-1.5">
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
                      </div>
                    ) : chosenMarket && chosenMarket.marketKey === "double_chance" && mDC ? (
                      <div className="grid grid-cols-3 gap-1.5">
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
                      </div>
                    ) : chosenMarket && chosenMarket.selections.length >= 2 ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {chosenMarket.selections.slice(0, 2).map((s) => (
                          <OddsButton
                            key={s.id}
                            match={match}
                            market={chosenMarket}
                            selection={s}
                            compact
                          />
                        ))}
                      </div>
                    ) : (
                      <Link
                        href={`/football/${match.id}`}
                        className="flex h-10 items-center justify-center rounded-xl border border-white/[0.06] bg-[#132F3F] text-[11px] font-semibold text-[#8EA8B8] hover:border-[#0075FF] hover:text-white"
                      >
                        Odds opening soon
                      </Link>
                    )}
                  </div>

                  {/* Column 3 (Desktop Dual Market): Total 2.5 or BTTS */}
                  <div className="hidden lg:block">
                    {mOU && over25 && under25 ? (
                      <>
                        <p className="mb-1.5 text-center text-[10px] font-medium text-[#7F9CAC]">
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
                        <p className="mb-1.5 text-center text-[10px] font-medium text-[#7F9CAC]">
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
                        <p className="mb-1.5 text-center text-[10px] font-medium text-[#7F9CAC]">
                          More Markets
                        </p>
                        <Link
                          href={`/football/${match.id}`}
                          className="flex h-10 items-center justify-center rounded-xl border border-white/[0.06] bg-[#122D3C] text-[11px] font-semibold text-[#8EA8B8] hover:border-[#0075FF] hover:text-white"
                        >
                          View stats
                        </Link>
                      </>
                    )}
                  </div>

                  {/* Column 4: "+N" Market Count Pill */}
                  <Link
                    href={`/football/${match.id}`}
                    className={cn(
                      "flex h-10 items-center justify-center rounded-xl border border-white/[0.06] bg-[#163648] px-3 text-xs font-extrabold text-[#CFE2EC] transition hover:border-[#0075FF] hover:bg-[#1B4257] hover:text-white lg:min-w-[48px]"
                    )}
                  >
                    +{match.marketCount}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
