"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Heart, LayoutGrid, Play, Rocket, Search } from "lucide-react";
import type { CasinoGameDTO } from "@/types/sportsbook";
import { useAuth } from "@/context/AuthContext";
import { DemoSandboxModal } from "./DemoSandboxModal";
import { LuckyJetGame } from "./LuckyJetGame";
import { MinesClassicGame } from "./MinesClassicGame";
import { MinesGame } from "./MinesGame";
import { LuckyRoadGame } from "./LuckyRoadGame";
import { RocketQueenGame } from "./RocketQueenGame";
import { CrashGame } from "./CrashGame";
import { SpeedNCashGame } from "./SpeedNCashGame";
import { LimboGame } from "./LimboGame";
import { RocketXGame } from "./RocketXGame";
import { CryptoMinesGame } from "./CryptoMinesGame";
import { InstantDoubleGame } from "./InstantDoubleGame";
import { CashGirlsGame } from "./CashGirlsGame";
import { PenaltyGame } from "./PenaltyGame";
import { CoinFlipGame } from "./CoinFlipGame";
import { PlinkoGame } from "./PlinkoGame";
import { CryptoMergeGame } from "./CryptoMergeGame";
import { DiceGame } from "./DiceGame";
import { KenoGame } from "./KenoGame";
import { PokerGame } from "./PokerGame";
import { HiLoGame } from "./HiLoGame";
import { BlackjackGame } from "./BlackjackGame";
import { TowersGame } from "./TowersGame";
import { GameArtwork } from "./GameArtwork";
import { getGameImagePath } from "./gameImages";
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
  const router = useRouter();
  const [topTab, setTopTab] = useState<"lobby" | "live" | "quick">(
    liveOnly ? "live" : "quick"
  );
  const [category, setCategory] = useState(
    liveOnly ? "live-casino" : initialCategory === "all" ? "1win-games" : initialCategory
  );
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState<number[]>(initialFavorites);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [bannerSlide, setBannerSlide] = useState(0);
  const [bannerDragX, setBannerDragX] = useState(0);
  const [bannerDragging, setBannerDragging] = useState(false);
  const bannerTouchStartX = useRef<number | null>(null);
  const bannerTouchStartY = useRef<number | null>(null);
  const [compactGrid, setCompactGrid] = useState(false);

  const [activeGame, setActiveGame] = useState<CasinoGameDTO | null>(null);
  const [launchResp, setLaunchResp] = useState<{
    authorized: boolean;
    launchType: string;
    providerName: string;
    message: string;
  } | null>(null);

  const scrollToTopImmediate = useCallback(() => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const mainEl = document.querySelector("main");
    if (mainEl) mainEl.scrollTop = 0;
  }, []);

  const handleLaunchGame = useCallback(async (game: CasinoGameDTO) => {
    scrollToTopImmediate();
    setActiveGame(game);
    const res = await fetch("/api/casino", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "launch", gameSlug: game.slug, mode: "demo" }),
    });
    const data = await res.json().catch(() => null);
    if (data) setLaunchResp(data);
  }, [scrollToTopImmediate]);

  useEffect(() => {
    if (!activeGame) return;
    scrollToTopImmediate();
    const raf = requestAnimationFrame(() => scrollToTopImmediate());
    return () => cancelAnimationFrame(raf);
  }, [activeGame, scrollToTopImmediate]);

  useEffect(() => {
    if (!initialLaunchSlug) return;
    const match = initialGames.find((g) => g.slug === initialLaunchSlug);
    if (match) {
      void handleLaunchGame(match);
    }
  }, [initialLaunchSlug, initialGames, handleLaunchGame]);

  const PRIORITY_ORDER = useMemo(
    () => [
      "1wintz-jet-xpress",
      "1wintz-crash",
      "1wintz-rocket-boost",
      "1wintz-mines-classic",
      "1wintz-lucky-road",
      "1wintz-speed-n-cash",
      "1wintz-mines",
      "1wintz-rocket-x",
      "1wintz-limbo",
      "1wintz-crypto-mines",
      "1wintz-instant-double",
      "1wintz-cash-girls",
      "1wintz-penalty",
      "1wintz-coinflip",
      "1wintz-crypto-merge",
      "1wintz-dice",
      "1wintz-keno",
      "1wintz-poker",
      "1wintz-hilo",
      "1wintz-blackjack",
      "1wintz-tower",
    ],
    []
  );

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = initialGames.filter((g) => {
      if (liveOnly || topTab === "live") {
        if (!g.isLiveDealer) return false;
      }
      if (onlyFavorites && !favorites.includes(g.id)) return false;
      if (category !== "all" && category !== "1win-games") {
        if (category === "crash") {
          const isCrash =
            g.categories.includes("crash") ||
            [
              "1wintz-jet-xpress",
              "1wintz-crash",
              "1wintz-rocket-boost",
              "1wintz-speed-n-cash",
              "1wintz-rocket-x",
            ].includes(g.slug);
          if (!isCrash) return false;
        } else if (!g.categories.includes(category)) {
          return false;
        }
      }
      if (q) {
        const hay = `${g.title} ${g.providerName} ${g.categories.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const ia = PRIORITY_ORDER.indexOf(a.slug);
      const ib = PRIORITY_ORDER.indexOf(b.slug);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return b.playCount - a.playCount;
    });
  }, [initialGames, liveOnly, topTab, onlyFavorites, favorites, category, search, PRIORITY_ORDER]);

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

  const isLuckyJetActive = activeGame?.slug === "1wintz-jet-xpress";
  const isMinesClassicActive = activeGame?.slug === "1wintz-mines-classic";
  const isMinesActive = activeGame?.slug === "1wintz-mines";
  const isLuckyRoadActive = activeGame?.slug === "1wintz-lucky-road";
  const isRocketQueenActive = activeGame?.slug === "1wintz-rocket-boost";
  const isCrashActive = activeGame?.slug === "1wintz-crash";
  const isSpeedNCashActive = activeGame?.slug === "1wintz-speed-n-cash";
  const isLimboActive = activeGame?.slug === "1wintz-limbo";
  const isRocketXActive = activeGame?.slug === "1wintz-rocket-x";
  const isCryptoMinesActive = activeGame?.slug === "1wintz-crypto-mines";
  const isInstantDoubleActive = activeGame?.slug === "1wintz-instant-double";
  const isCashGirlsActive = activeGame?.slug === "1wintz-cash-girls";
  const isPenaltyActive = activeGame?.slug === "1wintz-penalty";
  const isCoinFlipActive = activeGame?.slug === "1wintz-coinflip";
  const isPlinkoActive = activeGame?.slug === "1wintz-plinko";
  const isCryptoMergeActive = activeGame?.slug === "1wintz-crypto-merge";
  const isDiceActive = activeGame?.slug === "1wintz-dice";
  const isKenoActive = activeGame?.slug === "1wintz-keno";
  const isPokerActive = activeGame?.slug === "1wintz-poker";
  const isHiLoActive = activeGame?.slug === "1wintz-hilo";
  const isBlackjackActive = activeGame?.slug === "1wintz-blackjack";
  const isTowersActive = activeGame?.slug === "1wintz-tower";
  const isInlineGameActive =
    isLuckyJetActive ||
    isMinesClassicActive ||
    isMinesActive ||
    isLuckyRoadActive ||
    isRocketQueenActive ||
    isCrashActive ||
    isSpeedNCashActive ||
    isLimboActive ||
    isRocketXActive ||
    isCryptoMinesActive ||
    isInstantDoubleActive ||
    isCashGirlsActive ||
    isPenaltyActive ||
    isCoinFlipActive ||
    isPlinkoActive ||
    isCryptoMergeActive ||
    isDiceActive ||
    isKenoActive ||
    isPokerActive ||
    isHiLoActive ||
    isBlackjackActive ||
    isTowersActive;

  const BANNER_SLIDES = useMemo(
    () => [
      {
        lines: ["Discover", "the newest games", "by 1win games"],
        image: "/games/1win-games-banner.jpg",
        bg: "from-[#071B28]/95 via-[#071B28]/65 to-transparent",
      },
      {
        lines: ["Instant multipliers", "Lucky Jet, Crash", "& 1win Originals"],
        image: "/games/1win-games-banner.jpg",
        bg: "from-[#0A1E36]/95 via-[#0F2C4C]/65 to-transparent",
      },
      {
        lines: ["Drop 100 balls", "Plinko, Dice", "& Crypto Merge"],
        image: "/games/1win-games-banner.jpg",
        bg: "from-[#0B2230]/95 via-[#13384D]/65 to-transparent",
      },
    ],
    []
  );

  // Auto-slide banner every 5 seconds while not dragging
  useEffect(() => {
    if (bannerDragging || isInlineGameActive) return;
    const t = setInterval(() => {
      setBannerSlide((s) => (s + 1) % BANNER_SLIDES.length);
    }, 5000);
    return () => clearInterval(t);
  }, [bannerDragging, isInlineGameActive, BANNER_SLIDES.length]);

  const handleBannerPointerDown = (clientX: number, clientY: number) => {
    bannerTouchStartX.current = clientX;
    bannerTouchStartY.current = clientY;
    setBannerDragging(true);
    setBannerDragX(0);
  };

  const handleBannerPointerMove = (clientX: number, clientY: number) => {
    if (bannerTouchStartX.current === null || bannerTouchStartY.current === null) return;
    const dx = clientX - bannerTouchStartX.current;
    const dy = clientY - bannerTouchStartY.current;
    // Ignore vertical scroll gestures
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 12) return;
    setBannerDragX(dx);
  };

  const handleBannerPointerEnd = () => {
    if (bannerTouchStartX.current === null) return;
    const threshold = 42;
    if (bannerDragX <= -threshold) {
      setBannerSlide((s) => (s + 1) % BANNER_SLIDES.length);
    } else if (bannerDragX >= threshold) {
      setBannerSlide((s) => (s - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
    }
    bannerTouchStartX.current = null;
    bannerTouchStartY.current = null;
    setBannerDragging(false);
    setBannerDragX(0);
  };

  return (
    <div className="space-y-3.5">
      {/* Lobby chrome hides while an inline game (prelaunch or live) is open */}
      <div className={cn("space-y-3.5", isInlineGameActive && "hidden")}>
      {/* 1. Top Segmented Tabs: Lobby | Live Casino | Quick games */}
      <div className="grid grid-cols-3 rounded-xl bg-[#06131B] p-1 ring-1 ring-white/[0.05]">
        <button
          type="button"
          onClick={() => {
            setTopTab("lobby");
            setOnlyFavorites(false);
            setCategory("all");
          }}
          className={cn(
            "rounded-[10px] py-2 text-[13px] font-bold transition",
            topTab === "lobby"
              ? "bg-[#184256] text-white shadow-sm"
              : "text-[#D4E3EC] hover:text-white"
          )}
        >
          Lobby
        </button>
        <Link
          href="/live-casino"
          onClick={() => setTopTab("live")}
          className={cn(
            "flex items-center justify-center rounded-[10px] py-2 text-[13px] font-bold transition",
            topTab === "live"
              ? "bg-[#184256] text-white shadow-sm"
              : "text-[#D4E3EC] hover:text-white"
          )}
        >
          Live Casino
        </Link>
        <button
          type="button"
          onClick={() => {
            setTopTab("quick");
            setOnlyFavorites(false);
            setCategory("1win-games");
          }}
          className={cn(
            "rounded-[10px] py-2 text-[13px] font-bold transition",
            topTab === "quick"
              ? "bg-[#184256] text-white shadow-sm"
              : "text-[#D4E3EC] hover:text-white"
          )}
        >
          Quick games
        </button>
      </div>

      {/* 2. Hero Promo Banner Carousel (Touch-Swipe + Mouse-Drag + Auto-Slide) */}
      <section
        onTouchStart={(e) =>
          handleBannerPointerDown(e.touches[0].clientX, e.touches[0].clientY)
        }
        onTouchMove={(e) =>
          handleBannerPointerMove(e.touches[0].clientX, e.touches[0].clientY)
        }
        onTouchEnd={handleBannerPointerEnd}
        onMouseDown={(e) => handleBannerPointerDown(e.clientX, e.clientY)}
        onMouseMove={(e) => {
          if (bannerDragging) handleBannerPointerMove(e.clientX, e.clientY);
        }}
        onMouseUp={handleBannerPointerEnd}
        onMouseLeave={() => {
          if (bannerDragging) handleBannerPointerEnd();
        }}
        className="group relative h-[168px] w-full cursor-grab overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A2231] select-none active:cursor-grabbing sm:h-[205px]"
      >
        {/* Sliding Track */}
        <div
          className="flex h-full w-full will-change-transform"
          style={{
            transform: `translate3d(calc(-${bannerSlide * 100}% + ${bannerDragX}px), 0, 0)`,
            transition: bannerDragging
              ? "none"
              : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {BANNER_SLIDES.map((slide, idx) => (
            <div
              key={idx}
              className="relative h-full w-full shrink-0 overflow-hidden"
            >
              <img
                src={slide.image}
                alt={slide.lines.join(" ")}
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
              />
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 bg-gradient-to-r",
                  slide.bg
                )}
              />
              <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6">
                <h1 className="max-w-[60%] text-[20px] leading-[1.18] font-extrabold tracking-tight text-white drop-shadow-sm sm:text-[26px]">
                  {slide.lines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </h1>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Subtle Prev / Next Slide Arrows */}
        <button
          type="button"
          aria-label="Previous slide"
          onClick={(e) => {
            e.stopPropagation();
            setBannerSlide((s) => (s - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
          }}
          className="absolute top-1/2 left-2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 hover:bg-black/65 sm:flex"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Next slide"
          onClick={(e) => {
            e.stopPropagation();
            setBannerSlide((s) => (s + 1) % BANNER_SLIDES.length);
          }}
          className="absolute top-1/2 right-2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 hover:bg-black/65 sm:flex"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Carousel Indicator Dots */}
        <div className="absolute bottom-3.5 left-4 z-20 flex items-center gap-1.5 sm:bottom-5 sm:left-6">
          {BANNER_SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Banner slide ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setBannerSlide(idx);
              }}
              className={cn(
                "h-1.5 rounded-full transition-all",
                bannerSlide === idx ? "w-4 bg-white" : "w-1.5 bg-white/35 hover:bg-white/60"
              )}
            />
          ))}
        </div>
      </section>

      {/* 3. Search Bar + Square Grid Filter Button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7A98AA]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Game and provider search"
            className="h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#06131B] pr-3 pl-10 text-[13.5px] font-medium text-white placeholder-[#7A98AA] outline-none transition focus:border-[#1E7BFF]"
          />
        </div>

        <button
          type="button"
          onClick={() => setCompactGrid((v) => !v)}
          aria-label="Toggle grid layout"
          className={cn(
            "flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.08] transition",
            compactGrid
              ? "bg-[#184256] text-white"
              : "bg-[#0D2433] text-white hover:bg-[#143347]"
          )}
        >
          <LayoutGrid className="h-5 w-5" />
        </button>
      </div>

      {/* 4. Sub-Category Pill Strip: Lobby | 1W 1win games | Crash games ... */}
      {!liveOnly && (
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-[#06131B] p-1 ring-1 ring-white/[0.05]">
          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setCategory("all");
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[13px] font-bold transition",
              !onlyFavorites && category === "all"
                ? "bg-[#1C4B63] text-white"
                : "text-[#D4E3EC] hover:text-white"
            )}
          >
            <svg viewBox="0 0 18 18" className="h-4 w-4 opacity-85" fill="currentColor" aria-hidden="true">
              <rect x="2" y="3" width="2.5" height="12" rx="1" />
              <rect x="6" y="2" width="6" height="14" rx="1.5" />
              <rect x="13.5" y="3" width="2.5" height="12" rx="1" />
            </svg>
            <span>Lobby</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setCategory("1win-games");
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[13px] font-bold transition",
              !onlyFavorites && category === "1win-games"
                ? "bg-[#1C4B63] text-white shadow-sm"
                : "text-[#D4E3EC] hover:text-white"
            )}
          >
            <span className="text-[12px] font-black italic tracking-tighter text-white">1W</span>
            <span>1win games</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setCategory("crash");
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[13px] font-bold transition",
              !onlyFavorites && category === "crash"
                ? "bg-[#1C4B63] text-white"
                : "text-[#D4E3EC] hover:text-white"
            )}
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>Crash games</span>
          </button>

          {categories
            .filter((c) => !["all", "crash", "1win-games"].includes(c.slug))
            .map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => {
                  setOnlyFavorites(false);
                  setCategory(cat.slug);
                }}
                className={cn(
                  "shrink-0 rounded-[10px] px-3.5 py-2 text-[13px] font-bold transition",
                  !onlyFavorites && category === cat.slug
                    ? "bg-[#1C4B63] text-white"
                    : "text-[#D4E3EC] hover:text-white"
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
                "inline-flex shrink-0 items-center gap-1 rounded-[10px] px-3.5 py-2 text-[13px] font-bold transition",
                onlyFavorites
                  ? "bg-[#FF3B6B] text-white"
                  : "text-[#D4E3EC] hover:text-white"
              )}
            >
              <Heart className="h-3.5 w-3.5" /> Favorites ({favorites.length})
            </button>
          )}
        </div>
      )}

      {/* 5. 3:4 Portrait Game Grid Matching Screenshot */}
      {filteredGames.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0E2431] p-10 text-center text-xs text-[#8EA8B8]">
          No games match your search.
        </div>
      ) : (
        <div
          className={cn(
            "grid gap-2.5",
            compactGrid
              ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
              : "grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
          )}
        >
          {filteredGames.map((game) => {
            const isFav = favorites.includes(game.id);
            const shortTitle = game.title.toUpperCase();
            const coverImage = getGameImagePath(game.slug);
            const isLuckyJetActive = activeGame?.slug === "1wintz-jet-xpress";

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
                {coverImage ? (
                  <div className="relative aspect-[3/4.1] w-full overflow-hidden rounded-2xl bg-[#102A39] ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF]">
                    <img
                      src={coverImage}
                      alt={game.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    {user && (
                      <button
                        type="button"
                        aria-label="Toggle favorite"
                        onClick={(e) => void handleToggleFavorite(e, game.id)}
                        className="absolute top-2 right-2 z-10 rounded-full bg-black/50 p-1.5 text-white/90 transition hover:text-[#FF3B6B]"
                      >
                        <Heart
                          className={cn("h-3.5 w-3.5", isFav && "fill-[#FF3B6B] text-[#FF3B6B]")}
                        />
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className={`relative flex aspect-[3/4.1] w-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-b ${game.thumbnailGradient} p-2.5 ring-1 ring-white/10 transition duration-200 group-hover:-translate-y-1 group-hover:ring-[#0075FF]`}
                  >
                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <span className="mx-auto rounded-full bg-[#081922]/75 px-2.5 py-0.5 text-[8px] font-bold tracking-wider text-white/95 uppercase backdrop-blur-xs">
                        1WIN GAMES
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
                    <h3 className="relative z-10 mt-1 text-center text-sm leading-[1.05] font-bold tracking-tight text-white drop-shadow-md sm:text-base">
                      {shortTitle}
                    </h3>
                    <div className="my-0.5 h-24 w-full transition duration-300 group-hover:scale-105 sm:h-28">
                      <GameArtwork slug={game.slug} accentColor={game.accentColor} />
                    </div>
                    <div className="relative z-10 flex justify-center">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#081922]/70 px-2.5 py-0.5 text-[9.5px] font-semibold text-white backdrop-blur-xs transition group-hover:bg-[#0075FF]">
                        <Play className="h-2.5 w-2.5 fill-current" /> Play
                      </span>
                    </div>
                  </div>
                )}

                {/* Live Playing Counter Beneath Card */}
                <div className="mt-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-medium text-[#C9DDE8]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
                  <span className="font-semibold text-white tabular-nums">
                    {game.playCount.toLocaleString()}
                  </span>
                  <span className="truncate text-[#8EA8B8]">playing</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {isLuckyJetActive && activeGame ? (
        <LuckyJetGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isLuckyRoadActive && activeGame ? (
        <LuckyRoadGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isMinesActive && activeGame ? (
        <MinesGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isMinesClassicActive && activeGame ? (
        <MinesClassicGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isRocketQueenActive && activeGame ? (
        <RocketQueenGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isCrashActive && activeGame ? (
        <CrashGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isSpeedNCashActive && activeGame ? (
        <SpeedNCashGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isLimboActive && activeGame ? (
        <LimboGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isRocketXActive && activeGame ? (
        <RocketXGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isCryptoMinesActive && activeGame ? (
        <CryptoMinesGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isInstantDoubleActive && activeGame ? (
        <InstantDoubleGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isCashGirlsActive && activeGame ? (
        <CashGirlsGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isPenaltyActive && activeGame ? (
        <PenaltyGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isCoinFlipActive && activeGame ? (
        <CoinFlipGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isPlinkoActive && activeGame ? (
        <PlinkoGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isCryptoMergeActive && activeGame ? (
        <CryptoMergeGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isDiceActive && activeGame ? (
        <DiceGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isKenoActive && activeGame ? (
        <KenoGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isPokerActive && activeGame ? (
        <PokerGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isHiLoActive && activeGame ? (
        <HiLoGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isBlackjackActive && activeGame ? (
        <BlackjackGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : isTowersActive && activeGame ? (
        <TowersGame
          isFavorite={favorites.includes(activeGame.id)}
          onToggleFavorite={() => {
            if (!user) return;
            void fetch("/api/casino", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "toggle_favorite", gameId: activeGame.id }),
            }).then((res) => {
              if (res.ok) {
                setFavorites((prev) =>
                  prev.includes(activeGame.id)
                    ? prev.filter((id) => id !== activeGame.id)
                    : [...prev, activeGame.id]
                );
              }
            });
          }}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      ) : (
        <DemoSandboxModal
          game={activeGame}
          launchResponse={launchResp}
          onClose={() => {
            setActiveGame(null);
            setLaunchResp(null);
            router.push("/");
          }}
        />
      )}
    </div>
  );
}
