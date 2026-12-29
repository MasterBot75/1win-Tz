"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight, Radio, ShieldCheck } from "lucide-react";
import type { CasinoGameDTO, CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { PromoCarousel } from "./PromoCarousel";
import { MatchCard } from "./MatchCard";
import { useLiveOddsStream } from "./useLiveOddsStream";
import { GameArtwork } from "@/components/casino/GameArtwork";
import { getGameImagePath } from "@/components/casino/gameImages";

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
  const coverImage = getGameImagePath(game.slug);

  return (
    <Link
      href={`/casino?launch=${game.slug}`}
      className="group flex w-[calc((100%-16px)/3)] min-w-[104px] shrink-0 flex-col sm:w-[152px]"
    >
      {coverImage ? (
        <div className="relative aspect-[3/4.1] w-full overflow-hidden rounded-2xl bg-[#102A39] ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF]">
          <img
            src={coverImage}
            alt={game.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </div>
      ) : (
        <div
          className={`relative flex aspect-[3/4.1] w-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-b ${game.thumbnailGradient} p-2 ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF] sm:p-2.5`}
        >
          <div className="flex justify-center">
            <span className="rounded-full bg-[#081922]/70 px-2 py-0.5 text-[7.5px] font-bold tracking-wider text-white/95 uppercase backdrop-blur-xs sm:px-2.5 sm:text-[8.5px]">
              1WIN GAMES
            </span>
          </div>
          <h3 className="mt-1 text-center text-[13px] leading-[1.02] font-bold tracking-tight text-white drop-shadow-md sm:mt-1.5 sm:text-base">
            {shortTitle}
          </h3>
          <div className="mt-auto h-[84px] w-full transition duration-300 group-hover:scale-105 sm:h-28">
            <GameArtwork slug={game.slug} accentColor={game.accentColor} />
          </div>
        </div>
      )}

      {/* Live Playing Counter Beneath Card */}
      <div className="mt-1.5 flex items-center gap-1 px-0.5 text-[11px] font-medium text-[#C9DDE8] sm:gap-1.5">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1ED760]" />
        <span className="font-semibold text-white tabular-nums">{demoPlayers.toLocaleString()}</span>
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

  // Order "Continue playing" matching reference: Mines Classic, Lucky Jet, Rocket Queen, Crash, Mines, Crypto Mines, Coinflip, Keno, Plinko
  const continueRowGames = useMemo(() => {
    const priority = [
      "1wintz-mines-classic",
      "1wintz-jet-xpress",
      "1wintz-rocket-boost",
      "1wintz-crash",
      "1wintz-mines",
      "1wintz-crypto-mines",
      "1wintz-coinflip",
      "1wintz-keno",
      "1wintz-plinko",
      "1wintz-tower",
      "1wintz-dice",
    ];
    const bySlug = new Map(playableGames.map((g) => [g.slug, g]));
    const ordered: CasinoGameDTO[] = [];
    for (const s of priority) {
      const hit = bySlug.get(s);
      if (hit) ordered.push(hit);
    }
    for (const g of playableGames) {
      if (!ordered.some((o) => o.id === g.id)) ordered.push(g);
    }
    return ordered.slice(0, 9);
  }, [playableGames]);

  // Order "1win games" starting with Lucky Jet, Crash, Rocket Queen, Speed N Cash, Rocket X...
  const oneWinRowGames = useMemo(() => {
    const priority = [
      "1wintz-jet-xpress",
      "1wintz-crash",
      "1wintz-rocket-boost",
      "1wintz-speed-n-cash",
      "1wintz-rocket-x",
      "1wintz-plinko",
      "1wintz-tower",
      "1wintz-dice",
      "1wintz-coinflip",
      "1wintz-limbo",
      "1wintz-penalty",
      "1wintz-lucky-road",
      "1wintz-crypto-merge",
      "1wintz-instant-double",
      "1wintz-cash-girls",
      "1wintz-poker",
      "1wintz-blackjack",
      "1wintz-hilo",
    ];
    const bySlug = new Map(playableGames.map((g) => [g.slug, g]));
    const ordered: CasinoGameDTO[] = [];
    for (const s of priority) {
      const hit = bySlug.get(s);
      if (hit) ordered.push(hit);
    }
    for (const g of playableGames) {
      if (!ordered.some((o) => o.id === g.id)) ordered.push(g);
    }
    return ordered;
  }, [playableGames]);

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
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:gap-2.5"
        >
          {continueRowGames.map((game, idx) => (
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
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:gap-2.5"
        >
          {oneWinRowGames.map((game, idx) => (
            <PortraitGameCard
              key={`row2-${game.id}`}
              game={game}
              demoPlayers={game.playCount || 42 + idx * 29}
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
