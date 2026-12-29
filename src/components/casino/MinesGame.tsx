"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { cn, getCurrencyShortBadge, normalizeCurrency } from "@/lib/utils";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import {
  getMinesMultiplier,
  getMinesMultiplierLadder,
  MINES_1WIN_TRAP_OPTIONS,
  MINES_GRID_SIZE,
  MINES_STAKE_CONFIG,
  type Mines1winTrapOption,
  type SupportedCurrency,
} from "@/lib/casino/mines-classic";

interface MinesGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type RoundStatus = "idle" | "active" | "cashed_out" | "lost";

interface WinToast {
  id: number;
  multiplier: number;
  payout: number;
}

interface LiveFeedRow {
  id: string;
  player: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const LIVE_FEED_NAMES = [
  "KibayaKibibi836",
  "AlphaFitness5301",
  "DopeSoul0920",
  "BoldVortex1962",
  "QuickNinja3306",
  "MightyFalcon777",
  "TiziLagos9484",
  "WorthyRadium3099",
  "ScarletSabato482",
  "PixelCompass4567",
  "RecklessSabi9547",
  "GoldenViper4112",
  "TurboLion8821",
  "MambaStrike204",
];

const INITIAL_LIVE_MINES_BETS: LiveFeedRow[] = [
  { id: "lm-1", player: "KibayaKibibi836", bet: 526.0, multiplier: 1.37, win: 720.62 },
  { id: "lm-2", player: "PixelCompass4567", bet: 300.0, multiplier: 1.48, win: 444.0 },
  { id: "lm-3", player: "DopeSoul0920", bet: 1636.0, multiplier: 1.22, win: 1995.92 },
  { id: "lm-4", player: "AlphaFitness5301", bet: 2095.66, multiplier: 2.35, win: 4924.8 },
  { id: "lm-5", player: "RecklessSabi9547", bet: 500.0, multiplier: null, win: null },
  { id: "lm-6", player: "QuickNinja3306", bet: 475.34, multiplier: 1.4, win: 665.48 },
  { id: "lm-7", player: "BoldVortex1962", bet: 860.0, multiplier: 3.89, win: 3345.4 },
  { id: "lm-8", player: "TiziLagos9484", bet: 2500.0, multiplier: 1.84, win: 4600.0 },
];

function formatSpaceMoney(amount: number): string {
  return amount
    .toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/,/g, " ");
}

function splitMoney(amount: number): { whole: string; frac: string } {
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const dot = formatted.lastIndexOf(".");
  if (dot < 0) return { whole: formatted, frac: ".00" };
  return { whole: formatted.slice(0, dot), frac: formatted.slice(dot) };
}

function formatAmount(amount: number, currency: SupportedCurrency): string {
  return `${currency} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function generateLocalMines(traps: number): number[] {
  const pool = Array.from({ length: MINES_GRID_SIZE }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, traps);
}

/* Glossy 3D Rounded Sky-Blue Star SVG matching 1win · MINES video (00:02.000-00:04.667) */
function BlueStarIcon({ className = "h-8 w-8", muted = false }: { className?: string; muted?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="m1wStarGrad" x1="20%" y1="8%" x2="80%" y2="94%">
          <stop offset="0%" stopColor="#B8F0FF" />
          <stop offset="38%" stopColor="#5BB8FF" />
          <stop offset="75%" stopColor="#2E86FF" />
          <stop offset="100%" stopColor="#1B5CE6" />
        </linearGradient>
        <linearGradient id="m1wStarTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M32 6.2c2.4 0 4.6 1.3 5.7 3.5l4.9 9.9 11 1.6c2.4.3 4.4 2 5.1 4.3.7 2.3.1 4.8-1.6 6.5l-7.9 7.7 1.9 10.9c.4 2.4-.6 4.8-2.5 6.2-2 1.4-4.5 1.6-6.7.5L32 52.1l-9.9 5.2c-2.2 1.1-4.7.9-6.7-.5-1.9-1.4-2.9-3.8-2.5-6.2l1.9-10.9-7.9-7.7c-1.7-1.7-2.3-4.2-1.6-6.5.7-2.3 2.7-4 5.1-4.3l11-1.6 4.9-9.9c1.1-2.2 3.3-3.5 5.7-3.5z"
        fill={muted ? "#1F3B5C" : "url(#m1wStarGrad)"}
      />
      {!muted && (
        <path
          d="M32 10.5c1.3 0 2.4.7 3 1.9l3.9 7.9 8.7 1.3c1.1.2 1.8 1.5 1 2.3l-6.3 6.1 1.5 8.6c.2 1.1-1 2-2 1.5L32 36l-7.8 4.1c-1 .5-2.2-.4-2-1.5l1.5-8.6-6.3-6.1c-.8-.8-.1-2.1 1-2.3l8.7-1.3 3.9-7.9c.6-1.2 1.7-1.9 3-1.9z"
          fill="url(#m1wStarTop)"
          opacity="0.48"
        />
      )}
    </svg>
  );
}

/* Glossy 3D Coral-Red Bomb SVG with metallic silver cap & sparkling fuse (exact 00:04.333-00:04.667) */
function RedBombIcon({ className = "h-8 w-8", muted = false }: { className?: string; muted?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="m1wBombGrad" cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FF8866" />
          <stop offset="42%" stopColor="#EF4438" />
          <stop offset="82%" stopColor="#C81E1E" />
          <stop offset="100%" stopColor="#7F1313" />
        </radialGradient>
        <linearGradient id="m1wBombCap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="50%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
      </defs>
      {/* Curved fuse */}
      <path
        d="M38 18c2.6-4 7-6 11-4.8"
        fill="none"
        stroke={muted ? "#6B3330" : "#D97706"}
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Bright fuse spark */}
      {!muted && (
        <g>
          <circle cx="51" cy="13.5" r="4.8" fill="#F97316" opacity="0.45" />
          <path
            d="M51 7.5 L52.3 12.2 L57 13.5 L52.3 14.8 L51 19.5 L49.7 14.8 L45 13.5 L49.7 12.2 Z"
            fill="#FEF08A"
          />
        </g>
      )}
      {/* Metallic silver cylindrical cap */}
      <rect
        x="29"
        y="14"
        width="11"
        height="7"
        rx="2"
        transform="rotate(26 34.5 17.5)"
        fill={muted ? "#4A2727" : "url(#m1wBombCap)"}
      />
      {/* Bomb Sphere */}
      <circle
        cx="28"
        cy="39"
        r="18.5"
        fill={muted ? "#4F1F21" : "url(#m1wBombGrad)"}
      />
      {/* Specular glossy highlight */}
      {!muted && (
        <ellipse
          cx="22"
          cy="32"
          rx="5.2"
          ry="3.1"
          transform="rotate(-32 22 32)"
          fill="rgba(255,255,255,0.38)"
        />
      )}
    </svg>
  );
}

export function MinesGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: MinesGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = MINES_STAKE_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [loadPct, setLoadPct] = useState(17);
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Balances
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  // Game settings
  const [traps, setTraps] = useState<Mines1winTrapOption>(3);
  const [trapsMenuOpen, setTrapsMenuOpen] = useState(false);
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [autobetEnabled, setAutobetEnabled] = useState(false);
  const [autobetRounds, setAutobetRounds] = useState<number | "inf">(10);

  // Active round state
  const [roundStatus, setRoundStatus] = useState<RoundStatus>("idle");
  const [gameId, setGameId] = useState<string | null>(null);
  const [activeStake, setActiveStake] = useState<number>(cfg.defaultStake);
  const [demoMinePositions, setDemoMinePositions] = useState<number[]>([]);
  const [revealedMines, setRevealedMines] = useState<number[]>([]);
  const [revealedSafe, setRevealedSafe] = useState<number[]>([]);
  const [hitTile, setHitTile] = useState<number | null>(null);
  const [openingTile, setOpeningTile] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [feedTab, setFeedTab] = useState<"live" | "my" | "top">("live");
  const [liveFeed, setLiveFeed] = useState<LiveFeedRow[]>(INITIAL_LIVE_MINES_BETS);
  const [liveOnlineCount, setLiveOnlineCount] = useState<number>(84);
  const [myFeed, setMyFeed] = useState<LiveFeedRow[]>([]);
  const [desktopBombMenuOpen, setDesktopBombMenuOpen] = useState(false);

  useEffect(() => {
    if (stage !== "playing") return;
    const multPool = [1.06, 1.17, 1.22, 1.3, 1.37, 1.4, 1.48, 1.62, 1.84, 1.89, 2.35, 2.64, 3.88];
    const betPool = [500, 750, 1000, 1250, 1500, 2000, 2500, 5000];
    const interval = window.setInterval(() => {
      const name = LIVE_FEED_NAMES[Math.floor(Math.random() * LIVE_FEED_NAMES.length)];
      const bet = betPool[Math.floor(Math.random() * betPool.length)];
      const didWin = Math.random() > 0.28;
      const mult = didWin ? multPool[Math.floor(Math.random() * multPool.length)] : null;
      const win = mult ? +(bet * mult).toFixed(2) : null;
      setLiveFeed((prev) => [
        { id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, player: name, bet, multiplier: mult, win },
        ...prev.slice(0, 11),
      ]);
      setLiveOnlineCount((c) => {
        const delta = Math.floor(Math.random() * 5) - 2;
        return Math.max(72, Math.min(96, c + delta));
      });
    }, 2400);
    return () => window.clearInterval(interval);
  }, [stage]);

  const ladderRef = useRef<HTMLDivElement>(null);
  const trapsMenuRef = useRef<HTMLDivElement>(null);
  const desktopBombMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDemoBalance(MINES_STAKE_CONFIG[currency].demoStart);
    setStake(MINES_STAKE_CONFIG[currency].defaultStake);
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  // Close mine dropdown on outside click
  useEffect(() => {
    if (!trapsMenuOpen && !desktopBombMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (trapsMenuRef.current && !trapsMenuRef.current.contains(e.target as Node)) {
        setTrapsMenuOpen(false);
      }
      if (desktopBombMenuRef.current && !desktopBombMenuRef.current.contains(e.target as Node)) {
        setDesktopBombMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [trapsMenuOpen, desktopBombMenuOpen]);

  // Brief sky-blue MINES splash loader (00:08–00:09)
  useEffect(() => {
    if (stage !== "loading") return;
    setLoadPct(17);
    const t1 = window.setTimeout(() => setLoadPct(52), 180);
    const t2 = window.setTimeout(() => setLoadPct(86), 380);
    const t3 = window.setTimeout(() => setLoadPct(100), 540);
    const t4 = window.setTimeout(() => setStage("playing"), 680);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [stage]);

  // Web Audio tones
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playTone = useCallback(
    (freq: number, dur = 0.12, type: OscillatorType = "sine") => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.055, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // non-blocking
      }
    },
    [muted]
  );

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const balanceParts = splitMoney(activeBalance);
  const stakeParts = splitMoney(stake);

  const ladder = useMemo(() => getMinesMultiplierLadder(traps), [traps]);
  const currentMultiplier =
    revealedSafe.length > 0 ? getMinesMultiplier(traps, revealedSafe.length) : 0;
  const currentPayout =
    revealedSafe.length > 0 ? +(activeStake * currentMultiplier).toFixed(2) : 0;

  const remainingStars =
    roundStatus === "active"
      ? Math.max(0, MINES_GRID_SIZE - traps - revealedSafe.length)
      : MINES_GRID_SIZE - traps;

  // Auto-scroll multiplier ladder so active step stays centered
  useEffect(() => {
    if (!ladderRef.current) return;
    if (revealedSafe.length === 0) {
      ladderRef.current.scrollTo({ left: 0, behavior: "smooth" });
      return;
    }
    const target = ladderRef.current.children[revealedSafe.length - 1] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [revealedSafe.length]);

  const handleStartRound = async () => {
    if (busy || roundStatus === "active") return;
    const safeStake = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake)));
    setErrorBanner(null);
    setTrapsMenuOpen(false);
    setWinToast(null);
    setHitTile(null);
    setRevealedSafe([]);
    setRevealedMines([]);
    setOpeningTile(null);

    if (playMode === "demo") {
      if (demoBalance < safeStake) {
        setDemoBalance(cfg.demoStart);
        setErrorBanner("Demo balance refreshed — tap Bet again.");
        return;
      }
      setDemoBalance((b) => Math.max(0, +(b - safeStake).toFixed(2)));
      setDemoMinePositions(generateLocalMines(traps));
      setActiveStake(safeStake);
      setGameId(`demo_mines_${Date.now()}`);
      setRoundStatus("active");
      playTone(440, 0.08);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/casino/mines-classic", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", stake: safeStake, traps }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not start round.");
        return;
      }
      setRealBalance(data.balance);
      setGameId(data.gameId);
      setActiveStake(safeStake);
      setRoundStatus("active");
      playTone(440, 0.08);
      void refreshUser();
    } catch {
      setErrorBanner("Network error starting round.");
    } finally {
      setBusy(false);
    }
  };

  const handleTileTap = async (tileIndex: number) => {
    if (roundStatus !== "active" || busy || openingTile !== null) return;
    if (revealedSafe.includes(tileIndex)) return;

    // Exact 140ms gold-border highlight before revealing (00:29 -> 00:30)
    setOpeningTile(tileIndex);
    playTone(520, 0.05);

    if (playMode === "demo") {
      window.setTimeout(() => {
        setOpeningTile(null);
        if (demoMinePositions.includes(tileIndex)) {
          setHitTile(tileIndex);
          setRevealedMines(demoMinePositions);
          setRoundStatus("lost");
          playTone(150, 0.25, "sawtooth");
          return;
        }
        const nextSafe = [...revealedSafe, tileIndex];
        setRevealedSafe(nextSafe);
        playTone(680 + nextSafe.length * 35, 0.1, "triangle");

        // Auto-cashout if all safe stars uncovered
        if (nextSafe.length >= MINES_GRID_SIZE - traps) {
          const mult = getMinesMultiplier(traps, nextSafe.length);
          const payout = +(activeStake * mult).toFixed(2);
          setDemoBalance((b) => +(b + payout).toFixed(2));
          setRevealedMines(demoMinePositions);
          setRoundStatus("cashed_out");
          const toastId = Date.now();
          setWinToast({ id: toastId, multiplier: mult, payout });
          window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
          playTone(920, 0.2, "triangle");
        }
      }, 140);
      return;
    }

    if (!gameId) {
      setOpeningTile(null);
      return;
    }

    setBusy(true);
    try {
      const [res] = await Promise.all([
        fetch("/api/casino/mines-classic", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reveal", gameId, tileIndex }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 140)),
      ]);
      const data = await res.json();
      setOpeningTile(null);

      if (!res.ok) {
        setErrorBanner(data.error || "Could not reveal tile.");
        return;
      }

      if (data.hitTrap) {
        setHitTile(tileIndex);
        setRevealedMines(Array.isArray(data.minePositions) ? data.minePositions : [tileIndex]);
        setRoundStatus("lost");
        playTone(150, 0.25, "sawtooth");
        return;
      }

      const nextSafe: number[] = Array.isArray(data.revealed)
        ? data.revealed
        : [...revealedSafe, tileIndex];
      setRevealedSafe(nextSafe);
      playTone(680 + nextSafe.length * 35, 0.1, "triangle");

      if (data.autoCashedOut) {
        if (typeof data.balance === "number") setRealBalance(data.balance);
        setRevealedMines(Array.isArray(data.minePositions) ? data.minePositions : []);
        setRoundStatus("cashed_out");
        const toastId = Date.now();
        setWinToast({
          id: toastId,
          multiplier: data.multiplier || getMinesMultiplier(traps, nextSafe.length),
          payout: data.payout || +(activeStake * getMinesMultiplier(traps, nextSafe.length)).toFixed(2),
        });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
        playTone(920, 0.2, "triangle");
        void refreshUser();
      }
    } catch {
      setOpeningTile(null);
      setErrorBanner("Network error revealing tile.");
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (roundStatus !== "active" || revealedSafe.length === 0 || busy) return;

    if (playMode === "demo") {
      const mult = getMinesMultiplier(traps, revealedSafe.length);
      const payout = +(activeStake * mult).toFixed(2);
      setDemoBalance((b) => +(b + payout).toFixed(2));
      setRevealedMines(demoMinePositions);
      setRoundStatus("cashed_out");
      const toastId = Date.now();
      setWinToast({ id: toastId, multiplier: mult, payout });
      setMyFeed((prev) => [
        {
          id: `my-${toastId}`,
          player: user?.username || "You",
          bet: activeStake,
          multiplier: mult,
          win: payout,
        },
        ...prev.slice(0, 14),
      ]);
      window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
      playTone(920, 0.2, "triangle");
      return;
    }

    if (!gameId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/casino/mines-classic", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cashout", gameId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not withdraw payout.");
        return;
      }
      setRealBalance(data.balance);
      setRevealedMines(Array.isArray(data.minePositions) ? data.minePositions : []);
      setRoundStatus("cashed_out");
      const toastId = Date.now();
      setWinToast({ id: toastId, multiplier: data.multiplier, payout: data.payout });
      setMyFeed((prev) => [
        {
          id: `my-${toastId}`,
          player: user?.username || "You",
          bet: activeStake,
          multiplier: data.multiplier,
          win: data.payout,
        },
        ...prev.slice(0, 14),
      ]);
      window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
      playTone(920, 0.2, "triangle");
      void refreshUser();
    } catch {
      setErrorBanner("Network error during withdrawal.");
    } finally {
      setBusy(false);
    }
  };

  const handleSelectTraps = (nextTraps: Mines1winTrapOption) => {
    if (roundStatus === "active") return;
    setTraps(nextTraps);
    setTrapsMenuOpen(false);
    setDesktopBombMenuOpen(false);
    // Reset finished board preview cleanly when changing mine count (00:40 -> 00:41)
    if (roundStatus !== "idle") {
      setRoundStatus("idle");
      setRevealedSafe([]);
      setRevealedMines([]);
      setHitTile(null);
      setWinToast(null);
    }
  };

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-mines`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Mines · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  const renderDesktopUtilityBar = () => (
    <div className="mb-2.5 hidden items-center justify-between lg:flex">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-[#102A39] px-3 text-[13px] font-semibold text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={playMode === "demo"}
          onClick={() => {
            if (roundStatus === "active") return;
            if (playMode === "demo") {
              if (!user) {
                openAuthModal("login");
                return;
              }
              setPlayMode("real");
            } else {
              setPlayMode("demo");
            }
          }}
          className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#D5E4EE] transition hover:text-white"
        >
          <span>Demo mode</span>
          <span
            className={cn(
              "relative inline-flex h-6 w-11 items-center rounded-full transition",
              playMode === "demo" ? "bg-[#0075FF]" : "bg-[#1A3B4E]"
            )}
          >
            <span
              className={cn(
                "inline-block h-4.5 w-4.5 rounded-full bg-white transition-transform",
                playMode === "demo" ? "translate-x-5.5" : "translate-x-1"
              )}
            />
          </span>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleShareGame}
          aria-label="Share Mines"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
        >
          {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Mines"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
        >
          <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (Exact 00:03–00:05) ================= */
  if (stage === "prelaunch") {
    return (
      <div
        className={cn(
          "relative flex min-h-[calc(100dvh-132px)] flex-col overflow-hidden bg-[#081922] text-white lg:block lg:min-h-0 lg:overflow-visible lg:bg-transparent"
        )}
      >
        <div className="relative z-10 flex items-center justify-between px-4 py-3.5 lg:hidden">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[15px] font-medium text-white transition hover:text-[#38BDF8]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShareGame}
              aria-label="Share Mines"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Mines"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col lg:hidden">
          {/* Mobile Pre-launch */}
          <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center px-4 pb-6 lg:hidden">
            <div className="relative flex flex-col items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[380px] w-[420px] -translate-x-1/2 -translate-y-1/2"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(164, 198, 222, 0.15) 1px, transparent 1px), linear-gradient(to bottom, rgba(164, 198, 222, 0.15) 1px, transparent 1px)",
                  backgroundSize: "44px 44px",
                  backgroundPosition: "center center",
                  maskImage:
                    "radial-gradient(ellipse 52% 52% at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 78%)",
                  WebkitMaskImage:
                    "radial-gradient(ellipse 52% 52% at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 78%)",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[300px] w-[320px] -translate-x-1/2 -translate-y-1/2"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 50% 50%, rgba(56, 139, 253, 0.22) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/mines.jpg" alt="Mines" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Mines</h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#CFE0EA]"><span className="text-[11px] font-black italic tracking-tighter text-white">1W</span><span>1win Games</span></p>

            <div className="mt-6 w-full space-y-4 rounded-[12px] bg-[#0F2A3A] p-4 ring-1 ring-white/[0.06]">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5 text-[14px]">
                <span className="font-medium text-[#CFE0EA]">Game balance currency</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FACC15] text-[9px] font-bold text-[#081922]">
                    {getCurrencyShortBadge(currency)}
                  </span>
                  <span>{currency}</span>
                  <ChevronDown className="h-4 w-4 text-[#8FA9B9]" />
                </span>
              </div>

              <div className="flex items-center justify-between text-[14px]">
                <span className="font-medium text-[#CFE0EA]">Fullscreen mode</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={fullscreen}
                  onClick={() => setFullscreen((v) => !v)}
                  className={cn(
                    "relative inline-flex h-7 w-12 items-center rounded-full transition",
                    fullscreen ? "bg-[#0075FF]" : "bg-[#1C3D50]"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 rounded-full bg-white transition-transform",
                      fullscreen ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onClose();
                      openAuthModal("login");
                      return;
                    }
                    setPlayMode("real");
                    setStage("loading");
                  }}
                  className="h-[46px] rounded-[10px] bg-white text-[14.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode("demo");
                    setStage("loading");
                  }}
                  className="h-[46px] rounded-[10px] bg-[#1A3C4F] text-[14.5px] font-semibold text-white transition hover:bg-[#234E66] active:scale-[0.98]"
                >
                  Demo mode
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Pre-launch (Exact 1win Blurred Theater) */}
        <DesktopGamePrelaunch
          title="Mines"
          description="Mines — uncover glowing stars on the 5×5 board, climb the multiplier ladder, and withdraw before hitting a bomb."
          coverSrc="/games/mines.jpg"
          currency={currency}
          isDemoMode={playMode === "demo"}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          onBack={onClose}
          onToggleDemo={() => setPlayMode((m) => (m === "demo" ? "real" : "demo"))}
          onShare={() => void handleShareGame()}
          onToggleFavorite={onToggleFavorite}
          onToggleFullscreen={() => setFullscreen((v) => !v)}
          onPlayReal={() => {
            if (!user) {
              onClose();
              openAuthModal("login");
              return;
            }
            setPlayMode("real");
            setStage("loading");
          }}
          onPlayDemo={() => {
            setPlayMode("demo");
            setStage("loading");
          }}
        />
      </div>
    );
  }

  /* ================= STAGE 2: SKY-BLUE MINES SPLASH LOADER (Exact 00:08–00:09) ================= */
  if (stage === "loading") {
    return (
      <div
        className={cn(
          fullscreen
            ? "fixed inset-0 z-50 flex h-[100dvh] flex-col items-center justify-center text-white"
            : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-center justify-center text-white lg:static lg:z-auto lg:h-[640px] lg:rounded-[12px]"
        )}
        style={{
          background: "linear-gradient(180deg, #00B8FF 0%, #0075FF 55%, #0047FF 100%)",
        }}
      >
        <div className="flex flex-col items-center px-6 text-center">
          <div className="mb-3 flex items-center justify-center gap-2">
            <BlueStarIcon className="h-14 w-14 drop-shadow-[0_10px_24px_rgba(0,0,0,0.28)]" />
          </div>
          <h1 className="text-[38px] font-black tracking-[0.06em] text-white uppercase drop-shadow-md">
            MINES
          </h1>
          <div className="mt-12 flex flex-col items-center">
            <span className="text-[22px] font-black tracking-tight text-white italic">1win</span>
            <div className="mt-3 h-[5px] w-[180px] overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white transition-all duration-200 ease-out"
                style={{ width: `${loadPct}%` }}
              />
            </div>
            <span className="mt-2 text-[12px] font-semibold text-white/90 tabular-nums">
              {loadPct}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  /* ================= STAGE 3: LIVE 1WIN · MINES GAME SCREEN (Exact 00:10–00:48) ================= */
  const isBoardRevealed = roundStatus === "cashed_out" || roundStatus === "lost";
  const controlsLocked = roundStatus === "active";

  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#0D0E12] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#0D0E12] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* Mobile Outer App Bar */}
      <div className="flex h-[54px] shrink-0 items-center justify-between bg-[#081922] px-3.5 lg:hidden">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[15px] font-semibold text-white hover:text-[#38BDF8]"
        >
          <ChevronLeft className="h-5 w-5 stroke-[2.2]" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-[38px] items-center overflow-hidden rounded-[8px] bg-[#162736] pl-2.5">
            <button
              type="button"
              onClick={() => {
                if (roundStatus === "active") return;
                if (playMode === "demo") {
                  if (!user) {
                    openAuthModal("login");
                    return;
                  }
                  setPlayMode("real");
                } else {
                  setPlayMode("demo");
                }
              }}
              className="inline-flex items-center gap-1.5 pr-2.5 text-[13px] font-semibold text-white"
            >
              <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#FACC15] text-[8.5px] font-bold text-[#081922]">
                {playMode === "real" ? getCurrencyShortBadge(currency) : "D"}
              </span>
              <span>{playMode === "real" ? "In play" : "Demo"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#9BB2C2]" />
            </button>
            <button
              type="button"
              onClick={() => (user ? openDepositModal() : openAuthModal("login"))}
              aria-label="Open wallet"
              className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] bg-[#0075FF] text-white"
            >
              <Wallet className="h-[18px] w-[18px]" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label="Bookmark Mines"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[8px] bg-[#162736] text-[#D7E6F0]"
          >
            <Bookmark
              className={cn(
                "h-[17px] w-[17px]",
                isFavorite ? "fill-[#0075FF] text-[#0075FF]" : "fill-current"
              )}
            />
          </button>
        </div>
      </div>

      {/* Desktop Top Utility Bar above the charcoal game frame */}
      {renderDesktopUtilityBar()}

      {/* Main Charcoal Canvas */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#121318]",
          !fullscreen && "lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-white/[0.07]"
        )}
      >
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 px-3 py-2.5 pb-6 lg:max-w-none lg:gap-4 lg:p-4">
          {/* Top Header Row: Mobile stacked / Desktop single-row [Balance | 1win x MINES | Sound pill + Gear] */}
          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:items-center">
            <div className="flex items-center justify-center gap-1.5 py-0.5 select-none lg:order-2">
              <span className="text-[19px] font-black tracking-tight text-white italic lg:text-[21px]">
                1win
              </span>
              <span className="text-[14px] text-[#7A8090]">×</span>
              <span className="text-[16px] font-extrabold tracking-[0.14em] text-white uppercase lg:text-[18px]">
                MINES
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 lg:order-1">
              <div className="inline-flex min-w-0 items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-[#7A8090]" />
                <span className="truncate text-[14px] font-bold tabular-nums">
                  <span className="mr-1.5 font-medium text-[#8B92A3]">{currency}</span>
                  <span className="text-white">{balanceParts.whole}</span>
                  <span className="text-[#8B92A3]">{balanceParts.frac}</span>
                </span>
              </div>

              {/* Mobile-only Sound & Rules */}
              <div className="flex shrink-0 items-center gap-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C8CDD8] transition hover:bg-white/5 hover:text-white"
                >
                  {muted ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Mines rules"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C8CDD8] transition hover:bg-white/5 hover:text-white"
                >
                  <Settings className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Desktop-only Sound Pill Toggle + Gear */}
            <div className="hidden items-center justify-end gap-2.5 lg:order-3 lg:flex">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-8 w-14 items-center rounded-full bg-[#1C1E26] p-1 transition hover:bg-[#252834]"
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full bg-[#2E3240] text-white transition-transform",
                    !muted && "translate-x-6 bg-[#0075FF]"
                  )}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Mines rules"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white transition hover:bg-white/10"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          {errorBanner && (
            <div className="flex items-center justify-between rounded-[8px] border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Main 2-Column Desktop Workspace (Left: Bet + Autobet + Number of Bombs | Right: [Star] [5x5 Grid] [Bomb] + Multipliers + Live Bets) */}
          <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[276px_minmax(0,1fr)] lg:items-start lg:gap-4">
            {/* LEFT COLUMN ON DESKTOP (Bottom controls on mobile) */}
            <div className="order-2 flex flex-col gap-2.5 lg:order-1">
              {/* Bet / Withdraw Control Panel */}
              <div className="rounded-[10px] bg-[#191B22] p-2.5 ring-1 ring-white/[0.06]">
                <div className="grid grid-cols-[1.25fr_0.85fr] gap-2.5 lg:grid-cols-1 lg:gap-2">
                  {/* Stake Input + (/2, x2) */}
                  <div className="space-y-1.5">
                    <div
                      className={cn(
                        "flex h-[42px] items-center justify-between rounded-[6px] bg-[#252832] px-2.5 ring-1 ring-white/[0.06]",
                        controlsLocked && "opacity-55"
                      )}
                    >
                      <span className="truncate text-[13.5px] font-bold tabular-nums">
                        <span className="mr-1.5 font-medium text-[#8B92A3]">{currency}</span>
                        <span className="text-white">{stakeParts.whole}</span>
                        <span className="text-[#8B92A3]">{stakeParts.frac}</span>
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={controlsLocked}
                          onClick={() => setStake((s) => Math.max(cfg.min, s - cfg.stepSmall))}
                          aria-label="Decrease bet"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#D5DAE5] transition hover:bg-white/10 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={controlsLocked}
                          onClick={() => setStake((s) => Math.min(cfg.max, s + cfg.stepSmall))}
                          aria-label="Increase bet"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#D5DAE5] transition hover:bg-white/10 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => setStake((s) => Math.max(cfg.min, Math.round(s / 2)))}
                        className="h-[32px] rounded-[6px] bg-[#252832] text-[12.5px] font-semibold text-[#C8CDD8] transition hover:bg-[#313542] hover:text-white disabled:opacity-40"
                      >
                        /2
                      </button>
                      <button
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => setStake((s) => Math.min(cfg.max, Math.round(s * 2)))}
                        className="h-[32px] rounded-[6px] bg-[#252832] text-[12.5px] font-semibold text-[#C8CDD8] transition hover:bg-[#313542] hover:text-white disabled:opacity-40"
                      >
                        x2
                      </button>
                    </div>
                  </div>

                  {/* Bet ★ / Disabled Withdraw TZS 0.00 / Green Withdraw */}
                  {roundStatus === "active" ? (
                    <button
                      type="button"
                      disabled={revealedSafe.length === 0 || busy}
                      onClick={() => void handleWithdraw()}
                      className={cn(
                        "flex h-full min-h-[80px] flex-col items-center justify-center rounded-[8px] px-2 text-center transition active:scale-[0.98] lg:min-h-[48px]",
                        revealedSafe.length > 0
                          ? "text-white shadow-[0_6px_18px_rgba(30,126,69,0.35)] hover:brightness-110"
                          : "cursor-not-allowed bg-[#252832] text-[#7A8090] ring-1 ring-white/[0.05]"
                      )}
                      style={
                        revealedSafe.length > 0
                          ? { background: "linear-gradient(180deg, #259B54 0%, #1A753E 100%)" }
                          : undefined
                      }
                    >
                      <span className="text-[12px] font-medium opacity-90">Withdraw</span>
                      <span className="mt-0.5 text-[15px] font-bold tabular-nums">
                        {formatAmount(currentPayout, currency)}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStartRound()}
                      className="flex h-full min-h-[80px] items-center justify-center gap-1.5 rounded-[8px] bg-[#0075FF] px-2 text-[16px] font-bold text-white shadow-[0_6px_18px_rgba(0,117,255,0.3)] transition hover:bg-[#1A88FF] active:scale-[0.98] disabled:opacity-50 lg:min-h-[48px]"
                    >
                      <span>Bet</span>
                      <span className="text-[14px]" aria-hidden="true">★</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Autobet Row */}
              <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#191B22] px-3 py-2.5 ring-1 ring-white/[0.06]">
                <div className="flex items-center gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-[#9EA4B3] select-none">
                    <input
                      type="checkbox"
                      checked={autobetEnabled}
                      onChange={(e) => setAutobetEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#0F1015] accent-[#0075FF]"
                    />
                    <span>Autobet</span>
                  </label>
                  <span className="text-[12.5px] font-semibold text-[#7A8090] tabular-nums">
                    {autobetRounds === "inf" ? "∞" : autobetRounds}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {([5, 10, "inf"] as const).map((preset) => (
                    <button
                      key={String(preset)}
                      type="button"
                      onClick={() => setAutobetRounds(preset)}
                      className={cn(
                        "flex h-7 min-w-[30px] items-center justify-center rounded-[6px] px-2 text-[12px] font-semibold transition",
                        autobetRounds === preset
                          ? "bg-[#2C303D] text-white"
                          : "bg-[#22252E] text-[#7A8090] hover:text-white"
                      )}
                    >
                      {preset === "inf" ? "∞" : preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile-only Quick Bombs Row directly below Autobet (exact 00:00–00:07: [💣 2] [💣 3] [💣 5] [💣 7]) */}
              <div className="grid grid-cols-4 gap-2 lg:hidden">
                {MINES_1WIN_TRAP_OPTIONS.map((opt) => {
                  const active = traps === opt;
                  return (
                    <button
                      key={`mob-bomb-${opt}`}
                      type="button"
                      disabled={controlsLocked}
                      onClick={() => handleSelectTraps(opt)}
                      className={cn(
                        "flex h-[40px] items-center justify-center gap-2 rounded-[8px] text-[13.5px] font-bold tabular-nums transition",
                        active
                          ? "bg-[#242834] text-white ring-1 ring-white/15"
                          : "bg-[#191B22] text-[#9EA4B3] ring-1 ring-white/[0.05] hover:bg-[#21242E] hover:text-white",
                        controlsLocked && "cursor-not-allowed opacity-45"
                      )}
                    >
                      <RedBombIcon className="h-4.5 w-4.5" muted={controlsLocked && !active} />
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Desktop-Only "Number of bombs" Card + Provably fair protected (Exact screenshot!) */}
              <div className="hidden flex-col justify-between rounded-[10px] bg-[#191B22] p-3 ring-1 ring-white/[0.06] lg:flex lg:min-h-[195px]">
                <div>
                  <p className="mb-2 text-[12px] font-medium text-[#8B92A3]">Number of bombs</p>
                  <div className="grid grid-cols-4 gap-1 rounded-[8px] bg-[#121318] p-1 ring-1 ring-white/[0.05]">
                    {MINES_1WIN_TRAP_OPTIONS.map((opt) => {
                      const active = traps === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={controlsLocked}
                          onClick={() => handleSelectTraps(opt)}
                          className={cn(
                            "h-8 rounded-[6px] text-[13px] font-semibold tabular-nums transition disabled:opacity-50",
                            active
                              ? "bg-[#2C303D] font-bold text-white"
                              : "text-[#8B92A3] hover:text-white"
                          )}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-4 text-[11.5px] font-medium text-[#8B92A3]">
                  <ShieldCheck className="h-4 w-4 text-white" />
                  <span>
                    Provably fair <strong className="font-semibold text-white">protected</strong>
                  </span>
                </div>
              </div>

              {/* Mobile-only Live Bets Table directly below Stake & Autobet controls */}
              <div className="rounded-[10px] bg-[#191B22] p-3.5 ring-1 ring-white/[0.06] lg:hidden">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[14.5px] font-bold text-white">Live Bets</h3>

                  <div className="flex items-center gap-1 rounded-[8px] bg-[#121318] p-1">
                    <button
                      type="button"
                      onClick={() => setFeedTab("live")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "live"
                          ? "bg-[#0075FF] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <span>Live</span>
                      <span className="opacity-50">|</span>
                      <Users className="h-3 w-3" />
                      <span className="tabular-nums">{liveOnlineCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("my")}
                      className={cn(
                        "rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "my"
                          ? "bg-[#2C303D] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("top")}
                      className={cn(
                        "rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "top"
                          ? "bg-[#2C303D] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[1.45fr_0.75fr_0.8fr] border-b border-white/[0.06] pb-2 text-[11px] font-medium text-[#7A8090]">
                  <span>Name / Bet {currency}</span>
                  <span className="text-center">Multiplier</span>
                  <span className="text-right">Win {currency}</span>
                </div>

                <div className="divide-y divide-white/[0.04]">
                  {(feedTab === "my"
                    ? myFeed
                    : feedTab === "top"
                    ? [...liveFeed, ...myFeed]
                        .filter((r) => (r.win ?? 0) > 0)
                        .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
                        .slice(0, 7)
                    : [...myFeed.slice(0, 2), ...liveFeed].slice(0, 7)
                  ).map((row) => (
                    <div
                      key={`m-${row.id}`}
                      className="grid grid-cols-[1.45fr_0.75fr_0.8fr] items-center py-2.5 text-[12px] tabular-nums"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3A3E4A] text-[#A0A7B8]">
                          <User className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <p className="truncate text-[12.5px] font-semibold text-white">
                            {row.player}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-[#8B92A3]">
                            {formatSpaceMoney(row.bet)}
                          </p>
                        </div>
                      </div>

                      <span className="text-center text-[12px] font-medium text-[#D5DAE5]">
                        {row.multiplier !== null ? `× ${row.multiplier.toFixed(2)}` : ""}
                      </span>

                      <span className="text-right text-[12.5px] font-bold text-[#3B82F6]">
                        {row.win !== null ? formatSpaceMoney(row.win) : ""}
                      </span>
                    </div>
                  ))}
                  {feedTab === "my" && myFeed.length === 0 && (
                    <p className="py-5 text-center text-[12px] text-[#7A8090]">
                      Cash out a round to see your wins here.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN ON DESKTOP (Top on mobile): Board + Multipliers + Live Bets */}
            <div className="order-1 flex min-w-0 flex-col gap-2.5 lg:order-2 lg:gap-3.5">
              {/* Mobile-only 2-Column Stars Remaining | Mine Count Dropdown */}
              <div className="relative grid grid-cols-2 gap-2 lg:hidden">
                <div className="flex h-[40px] items-center justify-center gap-2 rounded-[8px] bg-[#191B22] ring-1 ring-white/[0.06]">
                  <BlueStarIcon className="h-4.5 w-4.5" />
                  <span className="text-[14px] font-bold text-white tabular-nums">
                    {remainingStars}
                  </span>
                </div>

                <div ref={trapsMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={controlsLocked}
                    onClick={() => setTrapsMenuOpen((v) => !v)}
                    className={cn(
                      "flex h-[40px] w-full items-center justify-between rounded-[8px] bg-[#191B22] px-3 ring-1 ring-white/[0.06] transition hover:bg-[#22252F]",
                      controlsLocked && "opacity-55 cursor-not-allowed"
                    )}
                  >
                    <span className="w-4" />
                    <span className="inline-flex items-center gap-2">
                      <RedBombIcon className="h-4.5 w-4.5" />
                      <span className="text-[14px] font-bold text-white tabular-nums">{traps}</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-[#8B92A3] transition-transform",
                        trapsMenuOpen && "rotate-180 text-white"
                      )}
                    />
                  </button>

                  {trapsMenuOpen && (
                    <div className="absolute top-[46px] right-0 left-0 z-40 overflow-hidden rounded-[10px] border border-white/10 bg-[#191B22] p-1.5 shadow-2xl">
                      {MINES_1WIN_TRAP_OPTIONS.map((opt) => {
                        const selected = traps === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleSelectTraps(opt)}
                            className={cn(
                              "flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-[14px] font-semibold transition",
                              selected
                                ? "bg-[#292D3A] text-white"
                                : "text-[#D5DAE5] hover:bg-white/[0.05]"
                            )}
                          >
                            <span className="inline-flex items-center gap-2.5">
                              <RedBombIcon className="h-4.5 w-4.5" />
                              <span className="tabular-nums">{opt}</span>
                            </span>
                            {selected && <Check className="h-4 w-4 text-[#22C55E]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Board Row: On Desktop = [Floating Star Card] — [Centered 5x5 Matte Grid] — [Floating Bomb Card] */}
              <div className="relative flex items-center justify-center lg:gap-10 lg:py-1">
                {/* Desktop Left Floating Star Counter Card */}
                <div className="hidden h-[112px] w-[78px] shrink-0 flex-col items-center justify-center gap-2.5 rounded-[10px] bg-[#191B22] ring-1 ring-white/[0.05] lg:flex">
                  <BlueStarIcon className="h-9 w-9 drop-shadow-[0_0_12px_rgba(59,130,246,0.5)]" />
                  <span className="flex h-6 min-w-[42px] items-center justify-center rounded-[6px] bg-[#252832] px-2 text-[12.5px] font-bold text-white tabular-nums">
                    {remainingStars}
                  </span>
                </div>

                {/* 5x5 Matte Charcoal 1W Tile Grid (Exact pasted pattern + 1W logo) */}
                <div className="relative w-full lg:w-[390px] lg:shrink-0">
                  {winToast && (
                    <div className="absolute top-1.5 left-1/2 z-30 flex w-[94%] max-w-[360px] -translate-x-1/2 items-center justify-between gap-3 rounded-[12px] bg-[#1C1F27]/95 px-4 py-2.5 shadow-2xl ring-1 ring-white/10 backdrop-blur-xs">
                      <div className="leading-tight">
                        <p className="text-[13.5px] font-bold text-white">You Win! 🎉</p>
                        <p className="mt-0.5 text-[12px] text-[#9EA4B3]">
                          Cash out:{" "}
                          <span className="font-bold text-[#3B82F6] tabular-nums">
                            x{winToast.multiplier.toFixed(2)}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-[8px] bg-[#2B2F3B] px-3.5 py-2 text-[14px] font-bold text-white tabular-nums">
                        {formatAmount(winToast.payout, currency)}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-5 gap-[6px] rounded-[8px] bg-[#141416] p-1">
                    {Array.from({ length: MINES_GRID_SIZE }, (_, idx) => {
                      const isPickedSafe = revealedSafe.includes(idx);
                      const isHitBomb = hitTile === idx;
                      const isRevealedMine =
                        isBoardRevealed && revealedMines.includes(idx) && !isHitBomb;
                      const isRevealedUnpickedSafe =
                        isBoardRevealed && !isPickedSafe && !isHitBomb && !isRevealedMine;
                      const isOpening = openingTile === idx;
                      const clickable =
                        roundStatus === "active" && !isPickedSafe && !busy && openingTile === null;

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!clickable}
                          onClick={() => void handleTileTap(idx)}
                          aria-label={`Tile ${idx + 1}`}
                          className={cn(
                            "relative flex aspect-[221/176] items-center justify-center overflow-hidden rounded-[6px] transition-all duration-150 select-none",
                            isPickedSafe
                              ? "mines-tile-pop bg-[#0E1E34] ring-1 ring-[#3B82F6]/35 shadow-[inset_0_0_24px_rgba(59,130,246,0.38)]"
                              : isHitBomb
                              ? "mines-trap-hit-spin bg-[#241114] ring-1 ring-[#EF4444]/45 shadow-[inset_0_0_26px_rgba(239,68,68,0.42)]"
                              : isRevealedMine
                              ? "bg-[#181216] ring-1 ring-white/[0.03]"
                              : isRevealedUnpickedSafe
                              ? "bg-[#111620] ring-1 ring-white/[0.03]"
                              : isOpening
                              ? "bg-[#2C2F37] ring-[1.5px] ring-[#C9963B]"
                              : "bg-[#2C2F37]",
                            clickable && "cursor-pointer hover:brightness-115 active:scale-[0.95]"
                          )}
                        >
                          {isPickedSafe ? (
                            <>
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0"
                                style={{
                                  background:
                                    "radial-gradient(circle at 50% 50%, rgba(96,185,255,0.42) 0%, rgba(14,30,52,0) 70%)",
                                }}
                              />
                              <BlueStarIcon className="relative z-10 h-[66%] w-[66%] drop-shadow-[0_0_12px_rgba(96,185,255,0.85)]" />
                            </>
                          ) : isHitBomb ? (
                            <>
                              <span
                                aria-hidden="true"
                                className="mines-bomb-burst pointer-events-none absolute inset-1 rounded-full"
                                style={{
                                  background:
                                    "radial-gradient(circle, rgba(255,140,66,0.85) 0%, rgba(239,68,68,0.45) 45%, rgba(239,68,68,0) 75%)",
                                }}
                              />
                              <RedBombIcon className="relative z-10 h-[68%] w-[68%] drop-shadow-[0_0_14px_rgba(239,68,68,0.85)]" />
                            </>
                          ) : isRevealedMine ? (
                            <RedBombIcon className="h-[58%] w-[58%] opacity-45" muted />
                          ) : isRevealedUnpickedSafe ? (
                            <BlueStarIcon className="h-[56%] w-[56%] opacity-30" muted />
                          ) : (
                            <img
                              src="/games/mines-1w-tile.png"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              loading="eager"
                              decoding="async"
                              className="pointer-events-none block h-full w-full rounded-[6px] object-cover"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Desktop Right Floating Bomb Selector Card */}
                <div ref={desktopBombMenuRef} className="relative hidden lg:block">
                  <button
                    type="button"
                    disabled={controlsLocked}
                    onClick={() => setDesktopBombMenuOpen((v) => !v)}
                    className={cn(
                      "flex h-[112px] w-[78px] shrink-0 flex-col items-center justify-center gap-2.5 rounded-[10px] bg-[#191B22] ring-1 ring-white/[0.05] transition hover:bg-[#21242E]",
                      controlsLocked && "opacity-55 cursor-not-allowed"
                    )}
                  >
                    <RedBombIcon className="h-9 w-9 drop-shadow-[0_0_12px_rgba(239,68,68,0.45)]" />
                    <span className="inline-flex h-6 min-w-[44px] items-center justify-center gap-1 rounded-[6px] bg-[#252832] px-2 text-[12.5px] font-bold text-white tabular-nums">
                      <span>{traps}</span>
                      <ChevronDown className="h-3 w-3 text-[#9EA4B3]" />
                    </span>
                  </button>

                  {desktopBombMenuOpen && (
                    <div className="absolute top-[118px] right-0 z-40 w-[112px] overflow-hidden rounded-[10px] border border-white/10 bg-[#191B22] p-1.5 shadow-2xl">
                      {MINES_1WIN_TRAP_OPTIONS.map((opt) => {
                        const selected = traps === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleSelectTraps(opt)}
                            className={cn(
                              "flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13px] font-semibold transition",
                              selected
                                ? "bg-[#292D3A] text-white"
                                : "text-[#D5DAE5] hover:bg-white/[0.05]"
                            )}
                          >
                            <span className="inline-flex items-center gap-2">
                              <RedBombIcon className="h-4 w-4" />
                              <span className="tabular-nums">{opt}</span>
                            </span>
                            {selected && <Check className="h-3.5 w-3.5 text-[#22C55E]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Horizontal Multiplier Ladder with Right Scroll Arrow */}
              <div className="relative flex items-center justify-center">
                <div
                  ref={ladderRef}
                  className="no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto py-0.5 lg:max-w-[540px]"
                >
                  {ladder.map((mult, idx) => {
                    const stepNum = idx + 1;
                    const isCleared = revealedSafe.length >= stepNum;
                    return (
                      <div
                        key={`${traps}-${stepNum}`}
                        className={cn(
                          "flex h-[32px] shrink-0 items-center justify-center rounded-[6px] px-2.5 text-[12px] font-semibold tabular-nums transition-colors",
                          isCleared
                            ? "bg-[#0075FF] font-bold text-white"
                            : "bg-[#22252F] text-[#C8CDD8]"
                        )}
                      >
                        x {mult.toFixed(2)}
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label="Scroll multipliers right"
                  onClick={() => ladderRef.current?.scrollBy({ left: 180, behavior: "smooth" })}
                  className="ml-1.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#252832] text-[#C8CDD8] transition hover:bg-[#313542] hover:text-white lg:flex"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Desktop-only Live Bets Table under multiplier strip */}
              <div className="hidden rounded-[10px] bg-[#191B22] p-3.5 ring-1 ring-white/[0.06] lg:block">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[14.5px] font-bold text-white">Live Bets</h3>

                  <div className="flex items-center gap-1 rounded-[8px] bg-[#121318] p-1">
                    <button
                      type="button"
                      onClick={() => setFeedTab("live")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "live"
                          ? "bg-[#0075FF] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <span>Live</span>
                      <span className="opacity-50">|</span>
                      <Users className="h-3 w-3" />
                      <span className="tabular-nums">{liveOnlineCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("my")}
                      className={cn(
                        "rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "my"
                          ? "bg-[#2C303D] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("top")}
                      className={cn(
                        "rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition",
                        feedTab === "top"
                          ? "bg-[#2C303D] text-white"
                          : "text-[#8B92A3] hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[1.45fr_0.75fr_0.8fr] border-b border-white/[0.06] pb-2 text-[11px] font-medium text-[#7A8090]">
                  <span>Name / Bet {currency}</span>
                  <span className="text-center">Multiplier</span>
                  <span className="text-right">Win {currency}</span>
                </div>

                <div className="divide-y divide-white/[0.04]">
                  {(feedTab === "my"
                    ? myFeed
                    : feedTab === "top"
                    ? [...liveFeed, ...myFeed]
                        .filter((r) => (r.win ?? 0) > 0)
                        .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
                        .slice(0, 7)
                    : [...myFeed.slice(0, 2), ...liveFeed].slice(0, 7)
                  ).map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-[1.45fr_0.75fr_0.8fr] items-center py-2.5 text-[12px] tabular-nums"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3A3E4A] text-[#A0A7B8]">
                          <User className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <p className="truncate text-[12.5px] font-semibold text-white">
                            {row.player}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-[#8B92A3]">
                            {formatSpaceMoney(row.bet)}
                          </p>
                        </div>
                      </div>

                      <span className="text-center text-[12px] font-medium text-[#D5DAE5]">
                        {row.multiplier !== null ? `× ${row.multiplier.toFixed(2)}` : ""}
                      </span>

                      <span className="text-right text-[12.5px] font-bold text-[#3B82F6]">
                        {row.win !== null ? formatSpaceMoney(row.win) : ""}
                      </span>
                    </div>
                  ))}
                  {feedTab === "my" && myFeed.length === 0 && (
                    <p className="py-5 text-center text-[12px] text-[#7A8090]">
                      Cash out a round to see your wins here.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How to Play Modal */}
      {rulesOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[380px] rounded-[12px] bg-[#16181F] p-5 text-white shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Mines</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#9EA4B3] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#C8CDD8]">
              <li>1. Choose the number of mines (<strong>2</strong>, <strong>3</strong>, <strong>5</strong>, or <strong>7</strong>) and set your stake.</li>
              <li>2. Tap <strong>Bet ★</strong> to start the round on the 5×5 board.</li>
              <li>3. Tap tiles to uncover blue stars and climb the multiplier ladder.</li>
              <li>4. Tap the green <strong>Withdraw</strong> button anytime to collect your win before hitting a bomb!</li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="mt-5 h-11 w-full rounded-[8px] bg-[#0075FF] text-[14px] font-semibold text-white hover:bg-[#1A88FF]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
          <DemoModePromptModal
        active={stage === "playing" && playMode === "demo"}
        onSwitchToReal={() => {
          if (!user) {
            openAuthModal("login");
            return;
          }
          setPlayMode("real");
        }}
      />
    </div>
  );
}
