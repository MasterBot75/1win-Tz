"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Heart, Play, Search, Sparkles } from "lucide-react";
import type { CasinoGameDTO } from "@/types/sportsbook";
import { useAuth } from "@/context/AuthContext";
import { DemoSandboxModal } from "./DemoSandboxModal";
import { GameArtwork } from "./GameArtwork";
import { cn } from "@/lib/utils";

interface CasinoLobbyClientProps {
  categories: Array<{ id: number; slug: string; name: string }>;
  providers: Array<{
    id: number;
    code: string;
    name: string;
    integrationStatus: string;
    licenseNotes: string | null;
  }>;
  initialGames: CasinoGameDTO[];
  initialFavorites: number[];
  initialCategory?: string;
  initialLaunchSlug?: string;
  liveOnly?: boolean;
}

export function CasinoLobbyClient({
  categories,
  initialGames,
  initialFavorites,
  initialCategory = "all",
  initialLaunchSlug,
  liveOnly = false,
}: CasinoLobbyClientProps) {
  const { user } = useAuth();
  const [category, setCategory] = useState(liveOnly ? "live-casino" : initialCategory);
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState<number[]>(initialFavorites);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [activeGame, setActiveGame] = useState<CasinoGameDTO | null>(null);
  const [launchResp, setLaunchResp] = useState<{
    authorized: boolean;
    launchType: string;
    providerName: string;
    message: string;
  } | null>(null);

  const handleLaunchGame = useCallback(async (game: CasinoGameDTO) => {
    const res = await fetch("/api/casino", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "launch", gameSlug: game.slug, mode: "demo" }),
    });
    const data = await res.json();
    setActiveGame(game);
    setLaunchResp(data);
  }, []);

  useEffect(() => {
    if (!initialLaunchSlug) return;
    const match = initialGames.find((g) => g.slug === initialLaunchSlug);
    if (match) {
      void handleLaunchGame(match);
    }
  }, [initialLaunchSlug, initialGames, handleLaunchGame]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialGames.filter((g) => {
      if (liveOnly && !g.isLiveDealer) return false;
      if (onlyFavorites && !favorites.includes(g.id)) return false;
      if (category !== "all" && !g.categories.includes(category)) return false;
      if (q) {
        const hay = `${g.title} ${g.providerName} ${g.categories.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialGames, liveOnly, onlyFavorites, favorites, category, search]);

  const handleToggleFavorite = async (e: React.MouseEvent, gameId: number) => {
    e.stopPropagation();
    if (!user) return;
    const res = await fetch("/api/casino", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_favorite", gameId }),
    });
    if (res.ok) {
      setFavorites((prev) =>
        prev.includes(gameId) ? prev.filter((id) => id !== gameId) : [...prev, gameId]
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* 1win-Style Originals Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r from-[#0C2533] via-[#133855] to-[#0075FF]/60 p-5 sm:p-6">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="max-w-xl space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#081922]/70 px-3 py-1 text-[10px] font-black tracking-widest text-[#38BDF8] uppercase">
              <Sparkles className="h-3 w-3" />
              {liveOnly ? "1WIN TZ TABLE DEMOS" : "1WIN TZ GAMES"} · DEMO MODE
            </span>
            <h1 className="text-2xl font-black text-white">
              {liveOnly ? "1WIN TZ Table Games (Demo)" : "1WIN TZ Games"}
            </h1>
            <p className="text-xs leading-relaxed text-[#CFE2EC]">
              Original in-house instant, crash, mines, plinko &amp; table games built exclusively
              for <strong>1WIN TZ Demo Mode</strong> — every title launches immediately with
              non-monetary fun credits.
            </p>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8EA8B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 1WIN TZ games..."
              className="w-full rounded-2xl border border-white/15 bg-[#081922]/85 py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
            />
          </div>
        </div>
      </section>

      {/* Category Pills */}
      {!liveOnly && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                setCategory(cat.slug);
              }}
              className={cn(
                "shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                !onlyFavorites && category === cat.slug
                  ? "bg-[#0075FF] text-white shadow-[0_4px_16px_rgba(0,117,255,0.4)]"
                  : "bg-[#0E2431] text-[#CFE2EC] ring-1 ring-white/[0.06] hover:bg-[#153445]"
              )}
            >
              {cat.name}
            </button>
          ))}
          {user && (
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                onlyFavorites
                  ? "bg-[#FF3B6B] text-white"
                  : "bg-[#0E2431] text-[#CFE2EC] ring-1 ring-white/[0.06]"
              )}
            >
              <Heart className="h-3.5 w-3.5" /> Favorites ({favorites.length})
            </button>
          )}
        </div>
      )}

      {/* 3:4 Portrait Game Grid Matching Screenshot 1 */}
      {filteredGames.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0E2431] p-10 text-center text-xs text-[#8EA8B8]">
          No games match your search.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {filteredGames.map((game) => {
            const isFav = favorites.includes(game.id);
            const shortTitle = game.title.toUpperCase();
            return (
              <div
                key={game.id}
                onClick={() => void handleLaunchGame(game)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void handleLaunchGame(game);
                  }
                }}
                className="group flex cursor-pointer flex-col"
              >
                <div
                  className={`relative flex h-[178px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-b ${game.thumbnailGradient} p-2.5 shadow-lg ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF] sm:h-[218px]`}
                >
                  {/* Top Badge + Favorite */}
                  <div className="relative z-10 flex items-center justify-between gap-1">
                    <span className="mx-auto rounded-full bg-[#081922]/75 px-2.5 py-0.5 text-[8px] font-black tracking-wider text-white/95 uppercase backdrop-blur-xs">
                      1WIN TZ GAMES
                    </span>
                    {user && (
                      <button
                        type="button"
                        aria-label="Toggle favorite"
                        onClick={(e) => void handleToggleFavorite(e, game.id)}
                        className="absolute top-0 right-0 rounded-full bg-black/45 p-1 text-white/85 transition hover:text-[#FF3B6B]"
                      >
                        <Heart
                          className={cn("h-3 w-3", isFav && "fill-[#FF3B6B] text-[#FF3B6B]")}
                        />
                      </button>
                    )}
                  </div>

                  {/* Bold Centered Game Title */}
                  <h3 className="relative z-10 mt-1 text-center text-sm leading-[1.05] font-black tracking-tight text-white drop-shadow-md sm:text-base">
                    {shortTitle}
                  </h3>

                  {/* Full-Bleed Vector Illustration */}
                  <div className="my-0.5 h-24 w-full transition duration-300 group-hover:scale-105 sm:h-28">
                    <GameArtwork slug={game.slug} accentColor={game.accentColor} />
                  </div>

                  {/* Hover Play Pill */}
                  <div className="relative z-10 flex justify-center">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#081922]/70 px-2.5 py-0.5 text-[9.5px] font-extrabold text-white backdrop-blur-xs transition group-hover:bg-[#0075FF]">
                      <Play className="h-2.5 w-2.5 fill-current" /> Play Demo
                    </span>
                  </div>
                </div>

                {/* Live Demo Playing Counter Beneath Card (Screenshot 1 Style) */}
                <div className="mt-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-semibold text-[#C9DDE8]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
                  <span className="font-bold text-white tabular-nums">
                    {game.playCount.toLocaleString()}
                  </span>
                  <span className="truncate text-[#8EA8B8]">playing</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DemoSandboxModal
        game={activeGame}
        launchResponse={launchResp}
        onClose={() => {
          setActiveGame(null);
          setLaunchResp(null);
        }}
      />
    </div>
  );
}
