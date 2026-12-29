"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import {
  getMaxMinesWin,
  getMinesMultiplier,
  getMinesMultiplierLadder,
  getNextStake,
  MINES_GRID_SIZE,
  MINES_STAKE_CONFIG,
  TRAP_OPTIONS,
  type SupportedCurrency,
  type TrapOption,
} from "@/lib/casino/mines-classic";
import { cn, getCurrencyShortBadge, normalizeCurrency } from "@/lib/utils";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import { MinesLiveFeed, type MinesMyRound } from "./MinesLiveFeed";

interface MinesClassicGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RoundStatus = "idle" | "active" | "cashed_out" | "lost";

interface WinToast {
  id: number;
  multiplier: number;
  payout: number;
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

function formatMoneyAmount(amount: number): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMult(val: number): string {
  return `X${val.toFixed(2)}`;
}

/** Exact glossy orange-gold 5-pointed star with bright cream rim matching screenshots */
function StarIcon3D({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("select-none", className)} aria-hidden="true">
      <defs>
        <linearGradient id="mcStarFill" x1="15%" y1="6%" x2="82%" y2="96%">
          <stop offset="0%" stopColor="#FFD88A" />
          <stop offset="32%" stopColor="#FFAE4A" />
          <stop offset="72%" stopColor="#EE8228" />
          <stop offset="100%" stopColor="#C85312" />
        </linearGradient>
        <linearGradient id="mcStarRim" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFF5CC" />
          <stop offset="55%" stopColor="#F8C268" />
          <stop offset="100%" stopColor="#9C3C08" />
        </linearGradient>
      </defs>
      {/* Thick bottom bevel */}
      <path
        d="M32 6.8c1.4 0 2.7.8 3.4 2.1l6 11.9 13.2 1.9c3.1.5 4.3 4.2 2.1 6.4l-9.6 9.3 2.3 13.1c.5 3-2.7 5.3-5.5 3.9L32 49.2l-11.9 6.2c-2.8 1.4-6-.9-5.5-3.9l2.3-13.1-9.6-9.3c-2.2-2.2-1-5.9 2.1-6.4l13.2-1.9 6-11.9c.7-1.3 2-2.1 3.4-2.1z"
        fill="#FCE3A3"
        transform="translate(0 2.4)"
        opacity="0.92"
      />
      {/* Main orange-gold face */}
      <path
        d="M32 5.2c1.4 0 2.7.8 3.4 2.1l6 11.9 13.2 1.9c3.1.5 4.3 4.2 2.1 6.4l-9.6 9.3 2.3 13.1c.5 3-2.7 5.3-5.5 3.9L32 47.6l-11.9 6.2c-2.8 1.4-6-.9-5.5-3.9l2.3-13.1-9.6-9.3c-2.2-2.2-1-5.9 2.1-6.4l13.2-1.9 6-11.9c.7-1.3 2-2.1 3.4-2.1z"
        fill="url(#mcStarFill)"
        stroke="url(#mcStarRim)"
        strokeWidth="2.1"
      />
      {/* Glossy top-left sheen */}
      <path
        d="M32 9.4l-4.9 9.7c-.5.9-1.4 1.6-2.5 1.8l-10.7 1.5 7.8 7.5c.7.7 1.1 1.7 1 2.7l-.5 3.2C25 26 30.8 20.6 39 18.6l-3.6-7.1c-.6-1.3-2-2.1-3.4-2.1z"
        fill="#FFF7D6"
        opacity="0.34"
      />
    </svg>
  );
}

/** Exact icy sky-blue beveled 3D X matching screenshot 2 */
function TrapXIcon3D({ className }: { className?: string; hit?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("select-none", className)} aria-hidden="true">
      <defs>
        <linearGradient id="mcXFill" x1="12%" y1="8%" x2="88%" y2="92%">
          <stop offset="0%" stopColor="#D4EEFF" />
          <stop offset="40%" stopColor="#6FA8CB" />
          <stop offset="100%" stopColor="#3A6B8C" />
        </linearGradient>
      </defs>
      {/* Crisp thick light bottom bevel matching screenshot */}
      <path
        d="M17.2 13.5L32 28.3L46.8 13.5a4.4 4.4 0 0 1 6.2 6.2L38.2 34.5l14.8 14.8a4.4 4.4 0 0 1-6.2 6.2L32 40.7 17.2 55.5a4.4 4.4 0 0 1-6.2-6.2l14.8-14.8L11 19.7a4.4 4.4 0 0 1 6.2-6.2z"
        fill="#CBE7F7"
        transform="translate(0 1.8)"
        opacity="0.72"
      />
      {/* Main glossy X body */}
      <path
        d="M17.2 11.4L32 26.2L46.8 11.4a4.4 4.4 0 0 1 6.2 6.2L38.2 32.4 53 47.2a4.4 4.4 0 0 1-6.2 6.2L32 38.6 17.2 53.4a4.4 4.4 0 0 1-6.2-6.2l14.8-14.8L11 17.6a4.4 4.4 0 0 1 6.2-6.2z"
        fill="url(#mcXFill)"
        stroke="#E3F4FF"
        strokeOpacity="0.65"
        strokeWidth="1.2"
      />
      {/* Upper diagonal highlight */}
      <path
        d="M14.5 14.8l13 13M49.5 14.8l-13 13"
        stroke="#FFFFFF"
        strokeOpacity="0.4"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function generateLocalMines(traps: number): number[] {
  const pool = Array.from({ length: MINES_GRID_SIZE }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, traps).sort((a, b) => a - b);
}

export function MinesClassicGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: MinesClassicGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = MINES_STAKE_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">(
    user ? "real" : "demo"
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [winToast, setWinToast] = useState<WinToast | null>(null);

  // Balances
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  useEffect(() => {
    setDemoBalance(MINES_STAKE_CONFIG[currency].demoStart);
    setStake(MINES_STAKE_CONFIG[currency].defaultStake);
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const balanceParts = splitMoney(activeBalance);

  // Game round state (traps strictly 1, 3, 5, 7)
  const [traps, setTraps] = useState<TrapOption>(3);
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(String(cfg.defaultStake));
  const [editingStake, setEditingStake] = useState(false);
  const [status, setStatus] = useState<RoundStatus>("idle");
  const [gameId, setGameId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [minePositions, setMinePositions] = useState<number[]>([]);
  const [hitTile, setHitTile] = useState<number | null>(null);
  const [busyTile, setBusyTile] = useState<number | null>(null);
  const [openingTile, setOpeningTile] = useState<number | null>(null);
  const [endRevealPhase, setEndRevealPhase] = useState<"none" | "hit_only" | "clearing" | "revealed">("none");
  const [roundKey, setRoundKey] = useState(0);
  const [starting, setStarting] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);

  const demoMinesRef = useRef<number[]>([]);
  const activeStepRef = useRef<HTMLDivElement | null>(null);
  const animTimersRef = useRef<number[]>([]);

  const clearAnimTimers = useCallback(() => {
    for (const id of animTimersRef.current) window.clearTimeout(id);
    animTimersRef.current = [];
  }, []);

  useEffect(() => clearAnimTimers, [clearAnimTimers]);

  const scheduleAnim = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    animTimersRef.current.push(id);
  }, []);

  const triggerLossRevealSequence = useCallback(() => {
    clearAnimTimers();
    setEndRevealPhase("hit_only");
    scheduleAnim(() => setEndRevealPhase("clearing"), 320);
    scheduleAnim(() => setEndRevealPhase("revealed"), 580);
  }, [clearAnimTimers, scheduleAnim]);

  const triggerCashoutRevealSequence = useCallback(() => {
    clearAnimTimers();
    setEndRevealPhase("clearing");
    scheduleAnim(() => setEndRevealPhase("revealed"), 240);
  }, [clearAnimTimers, scheduleAnim]);

  // CAVEMINES feed: personal round history + floating "To the game" button
  const [myRounds, setMyRounds] = useState<MinesMyRound[]>([]);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardOutOfView, setBoardOutOfView] = useState(false);
  const prevStatusRef = useRef<RoundStatus>("idle");

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (prev !== "active") return;
    if (status === "lost") {
      setMyRounds((r) => [{ id: `my-${Date.now()}`, stake, multiplier: null, win: 0 }, ...r].slice(0, 30));
    } else if (status === "cashed_out" && revealed.length > 0) {
      const mult = getMinesMultiplier(traps, revealed.length);
      const win = Math.round(stake * mult * 100) / 100;
      setMyRounds((r) => [{ id: `my-${Date.now()}`, stake, multiplier: mult, win }, ...r].slice(0, 30));
    }
  }, [status, stake, traps, revealed.length]);

  useEffect(() => {
    if (stage !== "playing") return;
    const el = boardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => setBoardOutOfView(!entry.isIntersecting),
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [stage]);

  useEffect(() => {
    setStakeInput(stake.toFixed(2));
  }, [stake]);

  const ladder = useMemo(() => getMinesMultiplierLadder(traps), [traps]);
  const currentMult = useMemo(
    () => (revealed.length > 0 ? getMinesMultiplier(traps, revealed.length) : 0),
    [traps, revealed.length]
  );
  const nextMult = useMemo(() => {
    const nextIdx = revealed.length + 1;
    const maxSafe = MINES_GRID_SIZE - traps;
    if (nextIdx > maxSafe) return currentMult;
    return getMinesMultiplier(traps, nextIdx);
  }, [traps, revealed.length, currentMult]);

  const cashoutAmount = useMemo(
    () => (revealed.length > 0 ? Math.round(stake * currentMult * 100) / 100 : 0),
    [stake, currentMult, revealed.length]
  );
  const nextStepAmount = useMemo(
    () => Math.round(stake * nextMult * 100) / 100,
    [stake, nextMult]
  );
  const maxWinAmount = useMemo(() => getMaxMinesWin(stake, traps), [stake, traps]);
  const maxWinParts = splitMoney(maxWinAmount);
  const stakeParts = splitMoney(stake);

  useEffect(() => {
    if (status === "active" && activeStepRef.current) {
      activeStepRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [status, revealed.length]);

  // Web Audio effects
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playTone = useCallback(
    (freq: number, dur = 0.12, type: OscillatorType = "sine", vol = 0.06) => {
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
        gain.gain.setValueAtTime(vol, ctx.currentTime);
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

  const playStarChime = useCallback(
    (stepCount: number) => {
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
      const f = notes[Math.min(notes.length - 1, Math.max(0, stepCount - 1))];
      playTone(f, 0.16, "triangle", 0.075);
    },
    [playTone]
  );

  const playWinFanfare = useCallback(() => {
    playTone(523.25, 0.12, "triangle", 0.07);
    window.setTimeout(() => playTone(659.25, 0.12, "triangle", 0.07), 80);
    window.setTimeout(() => playTone(783.99, 0.22, "triangle", 0.08), 160);
  }, [playTone]);

  const showWinToast = useCallback((mult: number, payout: number) => {
    const id = Date.now();
    setWinToast({ id, multiplier: mult, payout });
    window.setTimeout(() => {
      setWinToast((cur) => (cur?.id === id ? null : cur));
    }, 3200);
  }, []);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-mines-classic`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Mines Classic · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  const stepTraps = (dir: -1 | 1) => {
    if (status === "active") return;
    const currentIdx = TRAP_OPTIONS.indexOf(traps);
    const safeIdx = currentIdx >= 0 ? currentIdx : 1;
    const nextIdx = Math.max(0, Math.min(TRAP_OPTIONS.length - 1, safeIdx + dir));
    setTraps(TRAP_OPTIONS[nextIdx]);
  };

  const handleStartRound = async () => {
    if (starting || status === "active") return;
    clearAnimTimers();
    const safeStake = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake)));
    setStake(safeStake);
    setErrorBanner(null);
    setWinToast(null);
    setOpeningTile(null);
    setEndRevealPhase("none");

    if (playMode === "demo") {
      if (demoBalance < safeStake) {
        setDemoBalance(cfg.demoStart);
        setErrorBanner("Demo credits topped up — tap Play to start.");
        return;
      }
      setDemoBalance((b) => Math.max(0, Math.round((b - safeStake) * 100) / 100));
      demoMinesRef.current = generateLocalMines(traps);
      setGameId(`demo_${Date.now()}`);
      setRevealed([]);
      setMinePositions([]);
      setHitTile(null);
      setRoundKey((k) => k + 1);
      setStatus("active");
      playTone(340, 0.08, "sine", 0.05);
      return;
    }

    setStarting(true);
    try {
      const res = await fetch("/api/casino/mines-classic", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", stake: safeStake, traps }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not start game.");
        return;
      }
      setRealBalance(data.balance);
      setGameId(data.gameId);
      setRevealed([]);
      setMinePositions([]);
      setHitTile(null);
      setRoundKey((k) => k + 1);
      setStatus("active");
      playTone(340, 0.08, "sine", 0.05);
      void refreshUser();
    } catch {
      setErrorBanner("Network error starting game.");
    } finally {
      setStarting(false);
    }
  };

  const handleTileClick = async (idx: number) => {
    if (status !== "active" || busyTile !== null || openingTile !== null || cashingOut) return;
    if (revealed.includes(idx)) return;
    setErrorBanner(null);

    if (playMode === "demo") {
      setOpeningTile(idx);
      setBusyTile(idx);
      scheduleAnim(() => {
        setOpeningTile(null);
        setBusyTile(null);
        if (demoMinesRef.current.includes(idx)) {
          setHitTile(idx);
          setMinePositions(demoMinesRef.current);
          setStatus("lost");
          triggerLossRevealSequence();
          playTone(130, 0.34, "sawtooth", 0.08);
          return;
        }
        const nextRev = [...revealed, idx];
        setRevealed(nextRev);
        playStarChime(nextRev.length);

        const maxSafe = MINES_GRID_SIZE - traps;
        if (nextRev.length >= maxSafe) {
          const mult = getMinesMultiplier(traps, nextRev.length);
          const payout = Math.round(stake * mult * 100) / 100;
          setDemoBalance((b) => Math.round((b + payout) * 100) / 100);
          setMinePositions(demoMinesRef.current);
          setStatus("cashed_out");
          triggerCashoutRevealSequence();
          showWinToast(mult, payout);
          playWinFanfare();
        }
      }, 200);
      return;
    }

    if (!gameId) return;
    setOpeningTile(idx);
    setBusyTile(idx);
    const clickStartedAt = performance.now();
    try {
      const res = await fetch("/api/casino/mines-classic", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reveal", gameId, tileIndex: idx }),
      });
      const data = await res.json();
      const elapsed = performance.now() - clickStartedAt;
      if (elapsed < 180) {
        await new Promise((r) => window.setTimeout(r, 180 - elapsed));
      }
      if (!res.ok) {
        setErrorBanner(data.error || "Could not reveal tile.");
        return;
      }

      if (data.hitTrap) {
        setHitTile(idx);
        setMinePositions(data.minePositions || []);
        setStatus("lost");
        triggerLossRevealSequence();
        playTone(130, 0.34, "sawtooth", 0.08);
        return;
      }

      const nextRev: number[] = data.revealed || [...revealed, idx];
      setRevealed(nextRev);
      playStarChime(nextRev.length);

      if (data.clearedAll) {
        setRealBalance(data.balance);
        setMinePositions(data.minePositions || []);
        setStatus("cashed_out");
        triggerCashoutRevealSequence();
        showWinToast(data.multiplier, data.payout);
        playWinFanfare();
        void refreshUser();
      }
    } catch {
      setErrorBanner("Network error revealing tile.");
    } finally {
      setOpeningTile(null);
      setBusyTile(null);
    }
  };

  const handleCashout = async () => {
    if (status !== "active" || revealed.length === 0 || cashingOut || openingTile !== null) return;
    setErrorBanner(null);

    if (playMode === "demo") {
      const mult = getMinesMultiplier(traps, revealed.length);
      const payout = Math.round(stake * mult * 100) / 100;
      setDemoBalance((b) => Math.round((b + payout) * 100) / 100);
      setMinePositions(demoMinesRef.current);
      setStatus("cashed_out");
      triggerCashoutRevealSequence();
      showWinToast(mult, payout);
      playWinFanfare();
      return;
    }

    if (!gameId) return;
    setCashingOut(true);
    try {
      const res = await fetch("/api/casino/mines-classic", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cashout", gameId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not withdraw.");
        return;
      }
      setRealBalance(data.balance);
      setMinePositions(data.minePositions || []);
      setStatus("cashed_out");
      triggerCashoutRevealSequence();
      showWinToast(data.multiplier, data.payout);
      playWinFanfare();
      void refreshUser();
    } catch {
      setErrorBanner("Network error withdrawing.");
    } finally {
      setCashingOut(false);
    }
  };

  const isRoundEnded = status === "lost" || status === "cashed_out";

  /* Desktop Utility Bar (Exact match to screenshot: < Back on left, Share/Bookmark/Fullscreen on right; NO Demo toggle at top) */
  const renderDesktopUtilityBar = () => (
    <div className="hidden items-center justify-between pb-3 pt-1 lg:flex">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#102533] px-3.5 py-2 text-xs font-bold text-[#DCEBF4] ring-1 ring-white/[0.06] transition hover:bg-[#173446] hover:text-white"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleShareGame}
          aria-label="Share Mines Classic"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Mines Classic"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          <Bookmark className={cn("h-3.5 w-3.5", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (With Draft Grid Background) ================= */
  if (stage === "prelaunch") {
    return (
      <div
        className={cn(
          "relative flex min-h-[calc(100dvh-132px)] flex-col overflow-hidden bg-[#081922] text-white lg:block lg:min-h-0 lg:overflow-visible lg:bg-transparent"
        )}
      >
        {/* Mobile Top Bar */}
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
              aria-label="Share Mines Classic"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Mines Classic"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col lg:hidden">
          {/* Mobile Pre-launch */}
          <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center px-4 pb-10 lg:hidden">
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
                    "radial-gradient(circle at 50% 50%, rgba(58, 152, 168, 0.18) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/mines-classic.jpg" alt="Mines Classic" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Mines Classic</h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#CFE0EA]"><span className="text-[11px] font-black italic tracking-tighter text-white">1W</span><span>1win Games</span></p>

            <div className="mt-6 w-full space-y-4 rounded-2xl bg-[#0F2A3A] p-4 ring-1 ring-white/[0.06]">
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
                    setStage("playing");
                  }}
                  className="h-[46px] rounded-xl bg-white text-[14.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode("demo");
                    setStage("playing");
                  }}
                  className="h-[46px] rounded-xl bg-[#1A3C4F] text-[14.5px] font-semibold text-white transition hover:bg-[#234E66] active:scale-[0.98]"
                >
                  Demo mode
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Pre-launch (Exact Mines Classic Start Screen: Play only, Demo mode lives inside the game) */}
        <DesktopGamePrelaunch
          title="Mines 1win"
          description="Mines Classic at 1win: game, grid and controls overview"
          coverSrc="/games/mines-classic.jpg"
          currency={currency}
          isDemoMode={playMode === "demo"}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          hideDemoControls
          onBack={onClose}
          onToggleDemo={() => setPlayMode((m) => (m === "demo" ? "real" : "demo"))}
          onShare={() => void handleShareGame()}
          onToggleFavorite={onToggleFavorite}
          onToggleFullscreen={() => setFullscreen((v) => !v)}
          onPlayReal={() => {
            setPlayMode(user ? "real" : "demo");
            setStage("playing");
          }}
          onPlayDemo={() => {
            setPlayMode("demo");
            setStage("playing");
          }}
        />
      </div>
    );
  }

  /* ================= STAGE 2: EXACT PIXEL-ACCURATE MINES CLASSIC SCREEN ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#080E1A] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#080E1A] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* Mobile Outer App Top Bar: < Back  |  [TSh In play ▾ | Blue Wallet]  [Bookmark] */}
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
          {/* Joined Mode Selector + Blue Wallet Pill */}
          <div className="flex h-[38px] items-center overflow-hidden rounded-[12px] bg-[#162736] pl-2.5">
            <button
              type="button"
              onClick={() => {
                if (status === "active") return;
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
              className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] bg-[#0075FF] text-white"
            >
              <Wallet className="h-[18px] w-[18px]" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label="Bookmark Mines Classic"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] bg-[#162736] text-[#D7E6F0]"
          >
            <Bookmark className={cn("h-[17px] w-[17px]", isFavorite ? "fill-[#0075FF] text-[#0075FF]" : "fill-current")} />
          </button>
        </div>
      </div>

      {/* Desktop Top Bar (outside the cave container, matching screenshot) */}
      {renderDesktopUtilityBar()}

      {/* Game Arena Canvas */}
      <div
        className={cn(
          "relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain bg-[#090F1D]",
          !fullscreen && "lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.07]"
        )}
        style={{
          backgroundImage:
            "radial-gradient(ellipse 90% 65% at 40% 42%, rgba(28, 62, 92, 0.24) 0%, rgba(9, 15, 29, 0) 70%), linear-gradient(180deg, #08121E 0%, #090F1D 52%, #080D18 100%)",
        }}
      >
        {/* Subtle crystalline side flecks & desktop cave rocky bottom ridge */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span className="absolute top-[29%] left-[-6px] h-3.5 w-3.5 rotate-12 rounded-[2px] bg-gradient-to-br from-[#A6D8F0]/55 to-[#2D6585]/25 blur-[0.3px]" />
          <span className="absolute top-[25%] left-[6px] h-1.5 w-1.5 rounded-full bg-[#7FD3F4]/70 shadow-[0_0_8px_#7FD3F4]" />
          <span className="absolute top-[52%] left-[4px] h-1 w-1 rounded-full bg-[#8ADFFF]/65" />
          <span className="absolute top-[19%] right-[-4px] h-4 w-4 -rotate-12 rounded-[3px] bg-gradient-to-br from-[#BCE6FA]/55 to-[#2D6585]/20" />
          <span className="absolute top-[60%] right-[4px] h-1.5 w-1.5 rounded-full bg-[#5EEAD4]/75 shadow-[0_0_10px_#5EEAD4]" />

          {/* Desktop Cave Rocky Silhouette + Glowing Cyan Crystals */}
          <div className="hidden lg:block">
            <div className="absolute bottom-0 left-0 right-[320px] h-28 bg-gradient-to-t from-[#0D1626] via-[#0B1322]/85 to-transparent" />
            <svg
              viewBox="0 0 800 120"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 h-28 w-[calc(100%-320px)] opacity-90"
            >
              <polygon points="0,120 0,68 48,54 92,76 146,58 205,72 280,62 355,78 440,66 530,74 620,56 710,70 800,52 800,120" fill="#131C2E" />
              <polygon points="0,120 0,88 70,74 160,92 260,80 390,94 520,82 660,90 800,76 800,120" fill="#0B111F" />
              {/* Left glowing cyan crystal cluster */}
              <polygon points="36,72 46,34 58,48 54,74" fill="#38BDF8" opacity="0.9" />
              <polygon points="56,74 68,54 78,74" fill="#7DD3FC" opacity="0.85" />
              {/* Right glowing cyan crystal cluster */}
              <polygon points="710,70 726,38 742,50 738,72" fill="#38BDF8" opacity="0.9" />
              <polygon points="740,72 752,48 762,72" fill="#7DD3FC" opacity="0.8" />
            </svg>
          </div>
        </div>

        {/* Desktop 2-Column Layout: Left Cave Stage + Right Docked CAVEMINES Live Feed */}
        <div className="relative z-10 flex flex-1 flex-col lg:grid lg:min-h-[600px] lg:grid-cols-[1fr_320px] lg:gap-4 lg:p-4 xl:grid-cols-[1fr_340px]">
          <div className="relative mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-between gap-2.5 px-3 pt-2.5 pb-2.5 lg:max-w-none lg:justify-between lg:gap-4 lg:px-2 lg:py-0">
            {/* Top Utility Row: [Mute]  [Balance + In-game Demo/Real toggle]  [? How to play] */}
            <div className="flex items-center justify-between gap-2 lg:justify-end">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-[34px] w-[36px] shrink-0 items-center justify-center rounded-[10px] bg-[#182231] text-[#A9B9CC] transition hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <div className="flex min-w-0 items-center gap-2">
                <div className="inline-flex h-[34px] min-w-0 items-center gap-2 rounded-[10px] bg-[#141D2D] px-3 ring-1 ring-white/[0.04]">
                  <Wallet className="h-3.5 w-3.5 shrink-0 fill-[#8B9CB3] text-[#141D2D]" />
                  <span className="truncate text-[12.5px] font-medium tabular-nums">
                    <span className="mr-1.5 text-[#7A8BA3]">{currency}</span>
                    <span className="font-semibold text-white">{balanceParts.whole}</span>
                    <span className="text-[#7A8BA3]">{balanceParts.frac}</span>
                  </span>
                </div>

                {/* In-game Demo / Real switcher (inside the game, not at top bar) */}
                <button
                  type="button"
                  disabled={status === "active"}
                  onClick={() => {
                    if (status === "active") return;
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
                  className={cn(
                    "hidden h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 text-[11.5px] font-bold ring-1 transition disabled:opacity-50 lg:inline-flex",
                    playMode === "demo"
                      ? "bg-amber-500/15 text-amber-300 ring-amber-400/30 hover:bg-amber-500/25"
                      : "bg-[#141D2D] text-[#A9B9CC] ring-white/[0.06] hover:bg-[#1C283D] hover:text-white"
                  )}
                  title="Switch between Demo and Real mode"
                >
                  <span>{playMode === "demo" ? "Demo" : "Real"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#141D2D] px-3 text-[12.5px] font-medium text-[#D6E0EB] ring-1 ring-white/[0.04] transition hover:bg-[#1C283D] hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5 fill-[#8FA2B8] text-[#141D2D]" />
                  <span>How to play</span>
                </button>
              </div>
            </div>

          {errorBanner && (
            <div className="flex items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Win Toast */}
          {winToast && (
            <div className="pointer-events-none fixed top-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#101828]/95 px-4 py-2.5 shadow-2xl ring-1 ring-[#FF991A]/60 backdrop-blur-xs">
              <StarIcon3D className="h-7 w-7" />
              <div className="leading-tight">
                <p className="text-[10.5px] font-medium text-[#9DB0C6]">Cashout at</p>
                <p className="text-[14px] font-bold text-white tabular-nums">
                  {formatMult(winToast.multiplier)}
                </p>
              </div>
              <div
                className="rounded-xl px-3 py-1 text-center leading-tight"
                style={{
                  background: "linear-gradient(135deg, #FFB340 0%, #FF7700 100%)",
                }}
              >
                <p className="text-[13px] font-bold text-white tabular-nums">
                  {currency} {formatMoneyAmount(winToast.payout)}
                </p>
                <p className="text-[10px] font-medium text-white/90">You Win!</p>
              </div>
            </div>
          )}

          {/* 5x5 Board Frame — Exact pasted pattern: #0C1020 void interior, metallic icy-cyan outer bevel, exact cropped tile pattern */}
          <div
            ref={boardRef}
            className="relative mx-auto w-full scroll-mt-3 rounded-[24px] p-[3px] shadow-[0_0_20px_rgba(110,178,218,0.16),0_14px_38px_rgba(0,0,0,0.55)] lg:max-w-[326px]"
            style={{
              background:
                "linear-gradient(125deg, #26384A 0%, #86C8E4 22%, #213042 48%, #7AC0DE 78%, #1C2939 100%)",
            }}
          >
            <div className="relative overflow-hidden rounded-[21px] bg-[#0C1020] p-3">
              {/* Play-Start Diagonal Icy-White Glass Sweep across the entire 5x5 board (exact 00:03.750-00:04.250) */}
              {status === "active" && roundKey > 0 && (
                <div
                  key={`sweep-${roundKey}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[21px]"
                >
                  <div
                    className="mines-board-sweep absolute -inset-y-1/2 left-0 w-[52%]"
                    style={{
                      background:
                        "linear-gradient(90deg, rgba(210,245,255,0) 0%, rgba(210,245,255,0.42) 50%, rgba(210,245,255,0) 100%)",
                    }}
                  />
                </div>
              )}

              <div className="grid grid-cols-5 gap-[10px]">
                {Array.from({ length: MINES_GRID_SIZE }, (_, idx) => {
                  const isPlayerStar = revealed.includes(idx);
                  const isMine = minePositions.includes(idx);
                  const isHitMine = hitTile === idx;
                  const isOpening = openingTile === idx;
                  const showFullBoard = isRoundEnded && endRevealPhase === "revealed";
                  const showClearing = isRoundEnded && endRevealPhase === "clearing";
                  const showOtherMine = showFullBoard && isMine && !isHitMine;
                  const showUnclickedStar = showFullBoard && !isPlayerStar && !isMine;
                  const showCoverTile =
                    !isPlayerStar &&
                    !isHitMine &&
                    (!isRoundEnded || endRevealPhase === "hit_only" || showClearing);

                  return (
                    <button
                      key={`${roundKey}-${idx}`}
                      type="button"
                      disabled={status !== "active" || isPlayerStar || busyTile !== null || openingTile !== null}
                      onClick={() => void handleTileClick(idx)}
                      aria-label={`Tile ${idx + 1}`}
                      className={cn(
                        "relative flex aspect-square w-full items-center justify-center rounded-[12px] bg-[#121728] ring-1 ring-white/[0.03] select-none",
                        showCoverTile && !isOpening && status === "active" && "cursor-pointer transition-transform active:scale-[0.93]",
                        status !== "active" && "cursor-default"
                      )}
                    >
                      {/* Exact pasted Classic Mines tile pattern (vanishes smoothly when clicked or during end-of-round clearing) */}
                      {showCoverTile && (
                        <img
                          src="/games/mines-classic-tile.png"
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          loading="eager"
                          decoding="async"
                          className={cn(
                            "pointer-events-none block h-full w-full rounded-[12px] object-cover",
                            isOpening || showClearing
                              ? "mines-tile-vanish"
                              : roundKey > 0
                              ? "mines-tile-reset-in"
                              : undefined
                          )}
                        />
                      )}

                      {/* Player's opened star (grows smoothly out of recessed dark socket 00:07.750-00:11.750) */}
                      {isPlayerStar && (
                        <StarIcon3D className="mines-tile-pop h-[84%] w-[84%] drop-shadow-[0_4px_14px_rgba(245,150,36,0.5)]" />
                      )}

                      {/* Clicked fatal trap X (spins & pops in while other tiles stay closed 00:15.500) */}
                      {isHitMine && (
                        <TrapXIcon3D
                          hit
                          className="mines-trap-hit-spin h-[76%] w-[76%] drop-shadow-[0_0_18px_rgba(145,210,255,0.85)]"
                        />
                      )}

                      {/* End-of-round simultaneous pop-in for remaining stars (00:16.000-00:16.250) */}
                      {showUnclickedStar && (
                        <StarIcon3D
                          className={cn(
                            "mines-board-reveal-pop h-[84%] w-[84%] drop-shadow-[0_3px_10px_rgba(245,150,36,0.28)]",
                            status === "lost" ? "opacity-90" : "opacity-65"
                          )}
                        />
                      )}

                      {/* End-of-round simultaneous pop-in for remaining traps (00:16.000-00:16.250) */}
                      {showOtherMine && (
                        <TrapXIcon3D
                          className={cn(
                            "mines-board-reveal-pop h-[76%] w-[76%] drop-shadow-[0_3px_10px_rgba(120,190,235,0.28)]",
                            status === "cashed_out" ? "opacity-80" : "opacity-85"
                          )}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Info Bar: Max. win (mint green label) + Recessed [< 3 Traps >] selector OR Next step + Multiplier strip */}
          <div className="mx-auto flex h-[62px] w-full items-center justify-between gap-2.5 rounded-[16px] bg-[#131A29] px-3.5 ring-1 ring-white/[0.04] lg:max-w-[420px]">
            {status === "active" ? (
              <>
                <div className="flex shrink-0 items-center gap-2.5">
                  <StarIcon3D className="h-8 w-8 shrink-0" />
                  <div className="leading-tight">
                    <p className="text-[11.5px] font-medium text-[#38D989]">Next step</p>
                    <p className="text-[15px] font-bold tabular-nums">
                      <span className="mr-1 font-medium text-[#7A8BA3]">{currency}</span>
                      <span className="text-white">{splitMoney(nextStepAmount).whole}</span>
                      <span className="text-[#A8B6C8]">{splitMoney(nextStepAmount).frac}</span>
                    </p>
                  </div>
                </div>

                {/* Horizontal scrolling multiplier strip */}
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pl-1">
                  {ladder.map((m, i) => {
                    const stepNum = i + 1;
                    const isCurrent = stepNum === revealed.length;
                    const isPast = stepNum < revealed.length;
                    return (
                      <div
                        key={stepNum}
                        ref={isCurrent ? activeStepRef : undefined}
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums transition",
                          isCurrent
                            ? "bg-[#222E44] text-white ring-1 ring-white/20"
                            : isPast
                            ? "text-[#586880]"
                            : "text-[#8FA0B8]"
                        )}
                      >
                        {formatMult(m)}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="flex min-w-0 items-center gap-2.5">
                  <StarIcon3D className="h-8 w-8 shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[11.5px] font-medium text-[#38D989]">Max. win</p>
                    <p className="truncate text-[15.5px] font-bold tabular-nums">
                      <span className="mr-1.5 font-medium text-[#7A8BA3]">{currency}</span>
                      <span className="text-white">{maxWinParts.whole}</span>
                      <span className="text-white">{maxWinParts.frac}</span>
                    </p>
                  </div>
                </div>

                {/* Recessed dark pill: <  3 Traps  > (Strictly 1, 3, 5, 7) */}
                <div className="flex h-[46px] shrink-0 items-center gap-1 rounded-[12px] bg-[#0B111E] px-1.5 ring-1 ring-white/[0.04]">
                  <button
                    type="button"
                    onClick={() => stepTraps(-1)}
                    disabled={traps <= TRAP_OPTIONS[0]}
                    aria-label="Decrease traps"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#B5C4D8] transition hover:bg-white/5 hover:text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4.5 w-4.5 stroke-[2.2]" />
                  </button>
                  <div className="w-[44px] text-center leading-[1.08]">
                    <p className="text-[15.5px] font-bold text-white tabular-nums">{traps}</p>
                    <p className="text-[11px] font-medium text-[#7E8FA6]">Traps</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => stepTraps(1)}
                    disabled={traps >= TRAP_OPTIONS[TRAP_OPTIONS.length - 1]}
                    aria-label="Increase traps"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#B5C4D8] transition hover:bg-white/5 hover:text-white disabled:opacity-30"
                  >
                    <ChevronRight className="h-4.5 w-4.5 stroke-[2.2]" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Unified Bottom Stake + Play Card (Stacked on mobile, horizontal bar on desktop matching screenshot) */}
          <div className="mx-auto w-full max-w-[440px] space-y-3 rounded-[18px] bg-[#131A29] p-3 ring-1 ring-white/[0.04] lg:flex lg:max-w-[420px] lg:items-center lg:gap-2.5 lg:space-y-0 lg:p-2">
            <div
              className={cn(
                "flex h-[50px] items-center justify-between rounded-[12px] bg-[#0B111E] p-1.5 lg:flex-1",
                status === "active" && "opacity-60"
              )}
            >
              <button
                type="button"
                disabled={status === "active" || stake <= cfg.min}
                onClick={() => setStake((s) => getNextStake(s, -1, currency))}
                aria-label="Decrease stake"
                className="flex h-[38px] w-[42px] items-center justify-center rounded-[10px] bg-[#1B2435] text-[#CBD6E4] transition hover:bg-[#243046] hover:text-white disabled:opacity-35"
              >
                <Minus className="h-4 w-4 stroke-[2.4]" />
              </button>

              <div className="relative flex flex-1 items-center justify-center gap-1.5 text-[16.5px] font-bold tabular-nums">
                <span className="font-medium text-[#7E8FA6]">{currency}</span>
                {status === "active" || !editingStake ? (
                  <button
                    type="button"
                    disabled={status === "active"}
                    onClick={() => {
                      setStakeInput(String(stake));
                      setEditingStake(true);
                    }}
                    className="cursor-text px-1 text-[17px] font-bold tracking-tight"
                  >
                    <span className="text-white">{stakeParts.whole}</span>
                    <span className="text-[#7E8FA6]">{stakeParts.frac}</span>
                  </button>
                ) : (
                  <input
                    type="number"
                    inputMode="decimal"
                    autoFocus
                    value={stakeInput}
                    onChange={(e) => {
                      setStakeInput(e.target.value);
                      const n = parseFloat(e.target.value);
                      if (Number.isFinite(n) && n > 0) setStake(n);
                    }}
                    onBlur={() => {
                      const clamped = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake || cfg.min)));
                      setStake(clamped);
                      setStakeInput(clamped.toFixed(2));
                      setEditingStake(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-28 bg-transparent text-center text-[17px] font-bold text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                )}
              </div>

              <button
                type="button"
                disabled={status === "active" || stake >= cfg.max}
                onClick={() => setStake((s) => getNextStake(s, 1, currency))}
                aria-label="Increase stake"
                className="flex h-[38px] w-[42px] items-center justify-center rounded-[10px] bg-[#1B2435] text-[#CBD6E4] transition hover:bg-[#243046] hover:text-white disabled:opacity-35"
              >
                <Plus className="h-4 w-4 stroke-[2.4]" />
              </button>
            </div>

            {status === "active" ? (
                <button
                type="button"
                disabled={revealed.length === 0 || cashingOut}
                onClick={() => void handleCashout()}
                className={cn(
                  "relative flex h-[52px] w-full flex-col items-center justify-center overflow-hidden rounded-[12px] leading-tight text-white transition active:scale-[0.985] lg:h-[50px] lg:w-[156px] lg:shrink-0",
                  revealed.length === 0
                    ? "cursor-not-allowed bg-[#5A3923]/80 text-white/55"
                    : "shadow-[0_6px_18px_rgba(255,122,0,0.28)] hover:brightness-110"
                )}
                style={
                  revealed.length > 0
                    ? {
                        background: "linear-gradient(180deg, #FFB340 0%, #FF8C1A 52%, #FF6B00 100%)",
                      }
                    : undefined
                }
              >
                {revealed.length > 0 && (
                  <span
                    key={`wd-shine-${revealed.length}`}
                    aria-hidden="true"
                    className="mines-withdraw-shine pointer-events-none absolute inset-y-0 left-0 w-1/3"
                    style={{
                      background:
                        "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 100%)",
                    }}
                  />
                )}
                <span className="relative z-10 text-[12px] font-medium opacity-95">
                  {cashingOut ? "Withdrawing..." : "Withdraw"}
                </span>
                <span className="text-[16px] font-bold tabular-nums">
                  {currency} {formatMoneyAmount(cashoutAmount)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={starting}
                onClick={() => void handleStartRound()}
                className="flex h-[52px] w-full items-center justify-center rounded-[12px] bg-[#0075FF] text-[16px] font-semibold text-white shadow-[0_6px_18px_rgba(0,117,255,0.28)] transition hover:bg-[#1A88FF] active:scale-[0.985] disabled:opacity-60 lg:h-[50px] lg:w-[156px] lg:shrink-0"
              >
                {starting ? "Starting..." : "Play"}
              </button>
            )}
          </div>

          {/* Desktop Provably Fair Footer inside Cave Arena */}
          <div className="hidden items-center gap-1.5 pt-1 text-[11px] font-medium text-[#8B9CB3] lg:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-[#A9B9CC]" />
            <span>
              Provably fair <strong className="font-semibold text-white">protected</strong>
            </span>
          </div>

          {/* Mobile CAVEMINES Live / My bets feed */}
          <div className="lg:hidden">
            <MinesLiveFeed currency={currency} myRounds={myRounds} username={user?.username} />
          </div>

          {/* Floating "To the game" button when the board is scrolled away */}
          {boardOutOfView && (
            <button
              type="button"
              onClick={() => boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="fixed right-3 bottom-[calc(4rem+env(safe-area-inset-bottom)+14px)] z-50 inline-flex h-[46px] items-center gap-2.5 rounded-[12px] bg-[#0075FF] px-5 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(0,117,255,0.4)] transition active:scale-[0.97] lg:hidden"
            >
              To the game
              <ChevronUp className="h-4.5 w-4.5 stroke-[2.4]" />
            </button>
          )}
          </div>

          {/* Desktop Right Docked CAVEMINES Live / My Bets Panel */}
          <div className="hidden lg:block">
            <MinesLiveFeed currency={currency} myRounds={myRounds} username={user?.username} />
          </div>
        </div>
      </div>

      {/* Desktop Game Info Row below theater (exact match to bottom of screenshot) */}
      <div className="mt-4 hidden items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4 lg:flex">
        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
          <img
            src="/games/mines-classic.jpg"
            alt="Mines Classic"
            className="h-full w-full object-cover"
          />
        </div>
        <div>
          <h2 className="text-xl font-black text-white">Mines 1win</h2>
          <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
            <span className="mr-1 italic text-white">1W</span> 1win Games
          </p>
          <p className="mt-1.5 text-xs text-[#7DA1B6]">
            Mines Classic at 1win: game, grid and controls overview
          </p>
        </div>
      </div>

      {/* How to Play Modal (with exact odds table for 1, 3, 5, 7 traps) */}
      {rulesOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#131A29] p-5 text-white shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StarIcon3D className="h-6 w-6" />
                <h3 className="text-[16px] font-bold">How to play Mines Classic</h3>
              </div>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-[#A8C0CE] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#C7DBE6]">
              <li>1. Choose <strong>1, 3, 5, or 7 Traps (X)</strong> hidden on the 5×5 board and set your stake.</li>
              <li>2. Tap <strong>Play</strong>, then open turquoise tiles one by one to reveal orange <strong>Stars</strong>.</li>
              <li>3. Every star increases your multiplier in the live strip below the board.</li>
              <li>4. Tap <strong>Withdraw</strong> anytime to lock in your winnings before hitting a trap.</li>
              <li>5. Hitting a trap ends the round and reveals all remaining stars and traps.</li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="mt-5 h-11 w-full rounded-xl bg-[#0075FF] text-[14px] font-semibold text-white hover:bg-[#1A88FF]"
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
