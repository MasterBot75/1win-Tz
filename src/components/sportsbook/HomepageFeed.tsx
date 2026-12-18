"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight, Radio, ShieldCheck } from "lucide-react";
import type { CasinoGameDTO, CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { PromoCarousel } from "./PromoCarousel";
import { MatchCard } from "./MatchCard";
import { useLiveOddsStream } from "./useLiveOddsStream";
import { GameArtwork } from "@/components/casino/GameArtwork";

interface HomepageFeedProps {
  initialMatches: MatchDTO[];
  competitions: CompetitionDTO[];
  featuredGames: CasinoGameDTO[];
  allGames?: CasinoGameDTO[];
}

function PortraitGameCard({
  game,
  demoPlayers,
}: {
  game: CasinoGameDTO;
  demoPlayers: number;
}) {
  const shortTitle = game.title.replace(" (Demo)", "").toUpperCase();
  return (
    <Link
      href={`/casino?launch=${game.slug}`}
      className="group flex w-[132px] shrink-0 flex-col sm:w-[152px]"
    >
      <div
        className={`relative flex h-[176px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-b ${game.thumbnailGradient} p-2.5 shadow-lg ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF] sm:h-[200px]`}
      >
        {/* Top Dark Frosted Label Pill ("1WIN TZ GAMES") */}
        <div className="flex justify-center">
          <span className="rounded-full bg-[#081922]/75 px-2.5 py-0.5 text-[8.5px] font-black tracking-wider text-white/95 uppercase backdrop-blur-xs">
            1WIN TZ GAMES
          </span>
        </div>

        {/* Bold Centered Game Title (Exact Screenshot 1 Typography) */}
        <h3 className="mt-1.5 text-center text-[15px] leading-[1.05] font-black tracking-tight text-white drop-shadow-md sm:text-base">
          {shortTitle}
        </h3>

        {/* Center/Bottom Artwork */}
        <div className="mt-auto h-24 w-full transition duration-300 group-hover:scale-105 sm:h-28">
          <GameArtwork slug={game.slug} accentColor={game.accentColor} />
        </div>
      </div>

      {/* Live Playing Demo Counter Beneath Card (Exact Screenshot 1 detail!) */}
      <div className="mt-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-semibold text-[#C9DDE8]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
        <span className="font-bold text-white tabular-nums">{demoPlayers.toLocaleString()}</span>
        <span className="truncate text-[#8EA8B8]">playing</span>
      </div>
    </Link>
  );
}

export function HomepageFeed({
  initialMatches,
  featuredGames,
  allGames,
}: HomepageFeedProps) {
  const [matches, setMatches] = useState<MatchDTO[]>(initialMatches);
  const continueRef = useRef<HTMLDivElement>(null);
  const demoGamesRef = useRef<HTMLDivElement>(null);

  useLiveOddsStream(setMatches);

  const liveMatches = useMemo(
    () => matches.filter((m) => m.status === "live" || m.status === "halftime"),
    [matches]
  );

  const upcomingMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === "scheduled")
        .sort((a, b) => {
          const aOdds = a.marketCount > 0 ? 0 : 1;
          const bOdds = b.marketCount > 0 ? 0 : 1;
          if (aOdds !== bOdds) return aOdds - bOdds;
          const aTop = a.competition.priority <= 15 ? 0 : 1;
          const bTop = b.competition.priority <= 15 ? 0 : 1;
          if (aTop !== bTop) return aTop - bTop;
          if (a.competition.priority !== b.competition.priority) {
            return a.competition.priority - b.competition.priority;
          }
          return new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();
        }),
    [matches]
  );

  const playableGames = useMemo(
    () => (allGames || featuredGames).filter((g) => g.isDemoAvailable),
    [allGames, featuredGames]
  );

  const scrollRow = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      {/* Screenshot 1 Metallic Hero Banner Carousel */}
      <PromoCarousel />

      {/* Screenshot 1 Section 1: "Continue playing >" 3:4 Portrait Carousel */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <Link
            href="/casino"
            className="inline-flex items-center gap-1 text-base font-black text-white hover:text-[#38BDF8]"
          >
            <span>Continue playing</span>
            <ChevronRight className="h-4 w-4 text-[#8EA8B8]" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Scroll left"
              onClick={() => scrollRow(continueRef, -1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#102A39] text-[#8EA8B8] transition hover:bg-[#17394C] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Scroll right"
              onClick={() => scrollRow(continueRef, 1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#102A39] text-white transition hover:bg-[#17394C]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={continueRef}
          className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1"
        >
          {playableGames.slice(0, 6).map((game, idx) => (
            <PortraitGameCard
              key={game.id}
              game={game}
              demoPlayers={game.playCount || 59 + idx * 34}
            />
          ))}
        </div>
      </section>

      {/* Screenshot 1 Section 2: "1win TZ games >" 3:4 Portrait Carousel */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <Link
            href="/casino?category=popular"
            className="inline-flex items-center gap-1 text-base font-black text-white hover:text-[#38BDF8]"
          >
            <span>1win games</span>
            <ChevronRight className="h-4 w-4 text-[#8EA8B8]" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Scroll left"
              onClick={() => scrollRow(demoGamesRef, -1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#102A39] text-[#8EA8B8] transition hover:bg-[#17394C] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Scroll right"
              onClick={() => scrollRow(demoGamesRef, 1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#102A39] text-white transition hover:bg-[#17394C]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={demoGamesRef}
          className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1"
        >
          {[...playableGames].reverse().map((game) => (
            <PortraitGameCard
              key={`rev-${game.id}`}
              game={game}
              demoPlayers={game.playCount}
            />
          ))}
        </div>
      </section>

      {/* Screenshot 2 Style "Top Live" Section (Horizontal Cards on Mobile, 2-Col Grid on Desktop) */}
      {liveMatches.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF3B6B] to-[#C81E6E] text-white shadow-sm">
                <Radio className="live-dot h-4 w-4" />
              </span>
              <h2 className="text-base font-black text-white">Top Live</h2>
            </div>
            <Link
              href="/live"
              className="rounded-xl bg-[#163648] px-3.5 py-1.5 text-xs font-bold text-[#D7E8F2] transition hover:bg-[#1E475E] hover:text-white"
            >
              View all
            </Link>
          </div>

          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible">
            {liveMatches.map((match) => (
              <MatchCard key={match.id} match={match} featured compactCard />
            ))}
          </div>
        </section>
      )}

      {/* Screenshot 2 Style "Top Upcoming" Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#1ED760] to-[#0D9F4A] text-white shadow-sm">
              <Calendar className="h-4 w-4" />
            </span>
            <h2 className="text-base font-black text-white">Top Upcoming</h2>
          </div>
          <Link
            href="/football"
            className="inline-flex items-center gap-1 rounded-xl bg-[#102A39] px-3 py-1.5 text-xs font-bold text-[#CFE2EC] transition hover:bg-[#163648] hover:text-white"
          >
            All <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {upcomingMatches.slice(0, 12).map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      </section>

      {/* Responsible Gambling & Demo Mode Footer Card */}
      <section className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#0E2431] p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1ED760]/15 text-[#1ED760]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-white">
              Responsible Gaming · 18+ East Africa
            </h3>
            <p className="mt-0.5 text-xs text-[#8EA8B8]">
              Play responsibly across Tanzania (TZS), Kenya (KSh), and Uganda (UGX). Manage stake
              limits and self-exclusion controls anytime in your Profile.
            </p>
          </div>
        </div>
        <Link
          href="/profile"
          className="shrink-0 rounded-xl bg-[#163648] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1E475E]"
        >
          Responsible Gambling
        </Link>
      </section>
    </div>
  );
}
