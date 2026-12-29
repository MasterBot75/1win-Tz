"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Settings,
  Share2,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { cn, getCurrencyShortBadge, normalizeCurrency } from "@/lib/utils";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import {
  getLuckyRoadStepMultiplier,
  LUCKY_ROAD_DIFFICULTIES,
  LUCKY_ROAD_STAKE_CONFIG,
  LUCKY_ROAD_STEPS,
  type LuckyRoadDifficulty,
  type SupportedCurrency,
} from "@/lib/casino/lucky-road";

interface LuckyRoadGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RoundStatus = "idle" | "active" | "busted" | "cashed_out";
type BetType = "manual" | "auto";
type HistoryTab = "live" | "my" | "top";

interface HistoryRow {
  id: string;
  player: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const LIVE_NAMES = [
  "DarDiamond255",
  "MwanzaRoad",
  "ZanzibarX",
  "ArushaStep",
  "SimbaLuck",
  "KiliPro",
  "BongoGem",
  "Kirill990",
];

function getDesktopDifficultyLabel(d: LuckyRoadDifficulty): string {
  if (d === "easy") return "Low";
  return LUCKY_ROAD_DIFFICULTIES[d].label;
}

function CoinBadge({
  badge,
  className,
}: {
  badge: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922]",
        className
      )}
    >
      {badge}
    </span>
  );
}

/* Flowing Three Bold Chevron Arrows (>>>) — animated sequentially on both desktop & mobile */
function AnimatedGoArrows({
  active = false,
  compact = false,
}: {
  active?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-center select-none",
        compact ? "gap-0.5" : "gap-1"
      )}
      aria-hidden="true"
    >
      {[0, 1, 2].map((i) => (
        <svg
          key={i}
          viewBox="0 0 28 48"
          className={cn(
            "lr-arrow-wave",
            compact ? "h-11 w-6" : "h-16 w-9"
          )}
          style={{
            animationDelay: `${i * 0.22}s`,
          }}
        >
          <path
            d="M4 4 L14 4 L26 24 L14 44 L4 44 L16 24 Z"
            fill={active ? "#38BDF8" : "#2D5A73"}
          />
        </svg>
      ))}
    </div>
  );
}

function formatPlainTwoDec(amount: number): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function rollLocalBustStep(difficulty: LuckyRoadDifficulty): number {
  const cfg = LUCKY_ROAD_DIFFICULTIES[difficulty];
  for (let step = 1; step <= LUCKY_ROAD_STEPS; step++) {
    const prob = step === 1 && difficulty === "easy" ? 0.94 : cfg.stepSurvivalProb;
    if (Math.random() >= prob) return step;
  }
  return LUCKY_ROAD_STEPS + 1;
}

/* Faceted 3D Diamond SVG — Supports Silhouette, Emerald Safe, Icy Bonus, and Shattered Red */
function DiamondGlyph({
  variant,
  className = "h-16 w-16",
}: {
  variant: "idle" | "emerald" | "bonus" | "shattered";
  className?: string;
}) {
  if (variant === "shattered") {
    return (
      <svg viewBox="0 0 80 72" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="lrRedLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFA5A5" />
            <stop offset="45%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
          <linearGradient id="lrRedRight" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="45%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </linearGradient>
        </defs>
        {/* Left cracked half */}
        <g transform="translate(-3, 0) rotate(-7 24 36)">
          <polygon points="18,12 36,12 32,28 6,28" fill="#FCA5A5" />
          <polygon points="6,28 32,28 36,62" fill="url(#lrRedLeft)" />
          <polygon points="18,12 24,28 32,28 36,12" fill="#EF4444" opacity="0.85" />
        </g>
        {/* Right cracked half */}
        <g transform="translate(3, 0) rotate(7 56 36)">
          <polygon points="44,12 62,12 74,28 48,28" fill="#FCA5A5" />
          <polygon points="48,28 74,28 44,62" fill="url(#lrRedRight)" />
          <polygon points="44,12 48,28 56,28 62,12" fill="#DC2626" opacity="0.85" />
        </g>
      </svg>
    );
  }

  if (variant === "idle") {
    return (
      <svg viewBox="0 0 80 72" className={className} aria-hidden="true">
        <polygon points="20,12 60,12 74,28 40,64 6,28" fill="rgba(255,255,255,0.035)" />
        <polygon points="20,12 60,12 52,28 28,28" fill="rgba(255,255,255,0.025)" />
      </svg>
    );
  }

  const isBonus = variant === "bonus";
  return (
    <svg viewBox="0 0 80 72" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={isBonus ? "lrBonusTop" : "lrEmerTop"} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isBonus ? "#F0F9FF" : "#A7F3D0"} />
          <stop offset="100%" stopColor={isBonus ? "#7DD3FC" : "#34D399"} />
        </linearGradient>
        <linearGradient id={isBonus ? "lrBonusBody" : "lrEmerBody"} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isBonus ? "#BAE6FD" : "#34D399"} />
          <stop offset="50%" stopColor={isBonus ? "#38BDF8" : "#10B981"} />
          <stop offset="100%" stopColor={isBonus ? "#0284C7" : "#047857"} />
        </linearGradient>
      </defs>
      {/* Top crown */}
      <polygon points="20,12 60,12 74,28 6,28" fill={`url(#${isBonus ? "lrBonusTop" : "lrEmerTop"})`} />
      {/* Center table facet */}
      <polygon points="26,12 54,12 50,28 30,28" fill={isBonus ? "#FFFFFF" : "#D1FAE5"} opacity="0.65" />
      {/* Bottom pavilion */}
      <polygon points="6,28 74,28 40,64" fill={`url(#${isBonus ? "lrBonusBody" : "lrEmerBody"})`} />
      {/* Center vertical pavilion highlight */}
      <polygon points="30,28 50,28 40,64" fill={isBonus ? "#E0F2FE" : "#6EE7B7"} opacity="0.45" />
    </svg>
  );
}

export function LuckyRoadGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: LuckyRoadGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = LUCKY_ROAD_STAKE_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [turbo, setTurbo] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [howToOpen, setHowToOpen] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Desktop mode & Bet history state
  const [betType, setBetType] = useState<BetType>("manual");
  const [autoTargetSteps, setAutoTargetSteps] = useState<number>(5);
  const [autoRunning, setAutoRunning] = useState(false);
  const autoRunningRef = useRef(false);
  const [historyTab, setHistoryTab] = useState<HistoryTab>("live");
  const [historyLimit, setHistoryLimit] = useState<number>(10);
  const [desktopHistoryOpen, setDesktopHistoryOpen] = useState(false);
  const [onlineCount, setOnlineCount] = useState(38);
  const [liveHistory, setLiveHistory] = useState<HistoryRow[]>(() => [
    { id: "lr-1", player: "DarDiamond255", bet: 1300, multiplier: 1.45, win: 1885 },
    { id: "lr-2", player: "MwanzaRoad", bet: 2600, multiplier: null, win: null },
    { id: "lr-3", player: "ZanzibarX", bet: 1300, multiplier: 2.28, win: 2964 },
    { id: "lr-4", player: "ArushaStep", bet: 5000, multiplier: 1.24, win: 6200 },
    { id: "lr-5", player: "SimbaLuck", bet: 1300, multiplier: null, win: null },
  ]);
  const [myHistory, setMyHistory] = useState<HistoryRow[]>([]);

  // Balances
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  // Settings & Round state
  const [difficulty, setDifficulty] = useState<LuckyRoadDifficulty>("easy");
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [roundStatus, setRoundStatus] = useState<RoundStatus>("idle");
  const [gameId, setGameId] = useState<string | null>(null);
  const [activeStake, setActiveStake] = useState<number>(cfg.defaultStake);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [demoBustStep, setDemoBustStep] = useState<number>(6);
  const [busy, setBusy] = useState(false);
  const [winBanner, setWinBanner] = useState<{ mult: number; payout: number } | null>(null);

  const roadRef = useRef<HTMLDivElement>(null);
  const desktopRoadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDemoBalance(LUCKY_ROAD_STAKE_CONFIG[currency].demoStart);
    setStake(LUCKY_ROAD_STAKE_CONFIG[currency].defaultStake);
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const diffCfg = LUCKY_ROAD_DIFFICULTIES[difficulty];
  const currentMultiplier = getLuckyRoadStepMultiplier(difficulty, currentStep);
  const currentPayout = currentStep > 0 ? +(activeStake * currentMultiplier).toFixed(2) : 0;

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

  useEffect(() => {
    return () => {
      autoRunningRef.current = false;
    };
  }, []);

  // Ambient live history ticker while playing
  useEffect(() => {
    if (stage !== "playing") return;
    const iv = setInterval(() => {
      setOnlineCount((c) => Math.max(24, Math.min(72, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const sampleBet = [500, 1300, 2600, 5000][Math.floor(Math.random() * 4)];
      const won = Math.random() < 0.58;
      const mult = won ? [1.06, 1.18, 1.37, 1.72, 2.28, 3.45][Math.floor(Math.random() * 6)] : null;
      setLiveHistory((prev) => [
        {
          id: `lr-${Date.now()}-${Math.random()}`,
          player,
          bet: sampleBet,
          multiplier: mult,
          win: mult ? +(sampleBet * mult).toFixed(2) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3600);
    return () => clearInterval(iv);
  }, [stage]);

  const recordHistoryRow = useCallback(
    (bet: number, multiplier: number | null, win: number | null) => {
      const player = user?.username || user?.email?.split("@")[0] || "You";
      const row: HistoryRow = {
        id: `lr-my-${Date.now()}-${Math.random()}`,
        player,
        bet,
        multiplier,
        win,
      };
      setMyHistory((prev) => [row, ...prev.slice(0, 24)]);
      setLiveHistory((prev) => [row, ...prev.slice(0, 24)]);
    },
    [user?.email, user?.username]
  );

  // Smoothly scroll the active step column into view on both mobile & desktop road containers
  useEffect(() => {
    const containers = [roadRef.current, desktopRoadRef.current];
    for (const el of containers) {
      if (!el) continue;
      if (currentStep === 0) {
        el.scrollTo({ left: 0, behavior: "smooth" });
        continue;
      }
      const target = el.children[currentStep] as HTMLElement | undefined;
      if (target) {
        target.scrollIntoView({
          behavior: "smooth",
          inline: currentStep === 1 ? "start" : "center",
          block: "nearest",
        });
      }
    }
  }, [currentStep, roundStatus]);

  const scheduleResetAfterBust = useCallback(() => {
    window.setTimeout(() => {
      setRoundStatus("idle");
      setCurrentStep(0);
      setGameId(null);
    }, turbo ? 800 : 1450);
  }, [turbo]);

  const handleStartBet = async () => {
    if (busy || roundStatus === "active") return;
    const safeStake = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake)));
    setErrorBanner(null);
    setWinBanner(null);

    if (playMode === "demo") {
      if (demoBalance < safeStake) {
        setDemoBalance(cfg.demoStart);
        setErrorBanner("Demo credits topped up — tap Bet again.");
        return;
      }
      setBusy(true);
      setDemoBalance((b) => Math.max(0, +(b - safeStake).toFixed(2)));
      setActiveStake(safeStake);
      const rolledBust = rollLocalBustStep(difficulty);
      setDemoBustStep(rolledBust);

      window.setTimeout(() => {
        setBusy(false);
        setCurrentStep(1);
        if (rolledBust === 1) {
          setRoundStatus("busted");
          recordHistoryRow(safeStake, null, null);
          playTone(150, 0.25, "sawtooth");
          scheduleResetAfterBust();
        } else {
          setRoundStatus("active");
          playTone(540, 0.1, "triangle");
        }
      }, turbo ? 90 : 220);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/casino/lucky-road", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", stake: safeStake, difficulty }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not start round.");
        return;
      }
      setRealBalance(data.balance);
      setGameId(data.gameId);
      setActiveStake(safeStake);
      setCurrentStep(1);
      if (data.busted) {
        setRoundStatus("busted");
        recordHistoryRow(safeStake, null, null);
        playTone(150, 0.25, "sawtooth");
        scheduleResetAfterBust();
      } else {
        setRoundStatus("active");
        playTone(540, 0.1, "triangle");
      }
      void refreshUser();
    } catch {
      setErrorBanner("Network error starting round.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoNextStep = async () => {
    if (busy || roundStatus !== "active") return;

    if (playMode === "demo") {
      setBusy(true);
      window.setTimeout(() => {
        setBusy(false);
        const next = currentStep + 1;
        setCurrentStep(next);
        if (next >= demoBustStep) {
          setRoundStatus("busted");
          recordHistoryRow(activeStake, null, null);
          playTone(150, 0.25, "sawtooth");
          scheduleResetAfterBust();
          return;
        }
        playTone(540 + next * 32, 0.1, "triangle");
        if (next >= LUCKY_ROAD_STEPS) {
          const mult = getLuckyRoadStepMultiplier(difficulty, next);
          const payout = +(activeStake * mult).toFixed(2);
          setDemoBalance((b) => +(b + payout).toFixed(2));
          setRoundStatus("cashed_out");
          setWinBanner({ mult, payout });
          recordHistoryRow(activeStake, mult, payout);
          playTone(900, 0.22, "triangle");
          window.setTimeout(() => {
            setRoundStatus("idle");
            setCurrentStep(0);
          }, turbo ? 900 : 1800);
        }
      }, turbo ? 90 : 220);
      return;
    }

    if (!gameId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/casino/lucky-road", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "step", gameId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not advance step.");
        return;
      }
      setCurrentStep(data.step);
      if (data.busted) {
        setRoundStatus("busted");
        recordHistoryRow(activeStake, null, null);
        playTone(150, 0.25, "sawtooth");
        scheduleResetAfterBust();
        return;
      }
      playTone(540 + data.step * 32, 0.1, "triangle");
      if (data.autoCashedOut) {
        if (typeof data.balance === "number") setRealBalance(data.balance);
        setRoundStatus("cashed_out");
        setWinBanner({ mult: data.multiplier, payout: data.payout });
        recordHistoryRow(activeStake, data.multiplier, data.payout);
        playTone(900, 0.22, "triangle");
        void refreshUser();
        window.setTimeout(() => {
          setRoundStatus("idle");
          setCurrentStep(0);
          setGameId(null);
        }, turbo ? 900 : 1800);
      }
    } catch {
      setErrorBanner("Network error advancing step.");
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (busy || roundStatus !== "active" || currentStep < 1) return;

    if (playMode === "demo") {
      const mult = getLuckyRoadStepMultiplier(difficulty, currentStep);
      const payout = +(activeStake * mult).toFixed(2);
      setDemoBalance((b) => +(b + payout).toFixed(2));
      setRoundStatus("cashed_out");
      setWinBanner({ mult, payout });
      recordHistoryRow(activeStake, mult, payout);
      playTone(900, 0.22, "triangle");
      window.setTimeout(() => {
        setRoundStatus("idle");
        setCurrentStep(0);
      }, turbo ? 800 : 1400);
      return;
    }

    if (!gameId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/casino/lucky-road", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cashout", gameId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not cash out.");
        return;
      }
      setRealBalance(data.balance);
      setRoundStatus("cashed_out");
      setWinBanner({ mult: data.multiplier, payout: data.payout });
      recordHistoryRow(activeStake, data.multiplier, data.payout);
      playTone(900, 0.22, "triangle");
      void refreshUser();
      window.setTimeout(() => {
        setRoundStatus("idle");
        setCurrentStep(0);
        setGameId(null);
      }, turbo ? 800 : 1400);
    } catch {
      setErrorBanner("Network error during cashout.");
    } finally {
      setBusy(false);
    }
  };

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-lucky-road`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Lucky Road · 1win", url });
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
    <div className="hidden items-center justify-between border-b border-white/[0.06] bg-[#071622] px-4 py-2.5 lg:flex">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-[8px] bg-[#10293B] px-3 py-1.5 text-xs font-semibold text-[#D5E4EE] transition hover:bg-[#173A52] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="flex items-center gap-2">
          <img src="/games/lucky-road.jpg" alt="Lucky Road" className="h-7 w-7 rounded-lg object-cover" />
          <div className="leading-tight">
            <p className="text-[13px] font-bold text-white">Lucky Road</p>
            <p className="text-[10.5px] font-medium text-[#7F9CAC]">1win Games</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label="Toggle sound"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#10293B] text-[#D5E4EE] hover:bg-[#173A52]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={handleShareGame}
          aria-label="Share Lucky Road"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#10293B] text-[#D5E4EE] hover:bg-[#173A52]"
        >
          {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Lucky Road"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#10293B] text-[#D5E4EE] hover:bg-[#173A52]"
        >
          <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#10293B] text-[#D5E4EE] hover:bg-[#173A52]"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (Exact 00:01–00:02) ================= */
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
              aria-label="Share Lucky Road"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Lucky Road"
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
                    "radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.22) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/lucky-road.jpg" alt="Lucky Road" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Lucky Road</h2>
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
                    setStage("playing");
                  }}
                  className="h-[46px] rounded-[10px] bg-white text-[14.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode("demo");
                    setStage("playing");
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
          title="Lucky Road"
          description="Lucky Road — step forward across 20 diamond tiles, boost your multiplier on every safe step, and cash out anytime."
          coverSrc="/games/lucky-road.jpg"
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

  /* ================= STAGE 2: LIVE LUCKY ROAD GAME (Exact 00:10–00:47) ================= */
  const isPlaying = roundStatus === "active";
  const currencyBadge = getCurrencyShortBadge(currency);
  const desktopHistoryRows =
    historyTab === "live"
      ? liveHistory
      : historyTab === "my"
      ? myHistory
      : [...myHistory, ...liveHistory]
          .filter((r) => r.win !== null)
          .sort((a, b) => (b.win ?? 0) - (a.win ?? 0));

  const handleDesktopBetOrAuto = async () => {
    if (betType === "auto") {
      if (autoRunningRef.current) {
        autoRunningRef.current = false;
        setAutoRunning(false);
        return;
      }
      if (busy || isPlaying) return;
      const safeStake = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake)));
      if (playMode === "demo" && demoBalance < safeStake) {
        setDemoBalance(cfg.demoStart);
        setErrorBanner("Demo credits topped up — tap Start Auto again.");
        return;
      }
      autoRunningRef.current = true;
      setAutoRunning(true);
      setErrorBanner(null);
      setWinBanner(null);

      try {
        let activeId: string | null = null;
        let bustStep = LUCKY_ROAD_STEPS + 1;
        let stepNow = 1;

        if (playMode === "demo") {
          setDemoBalance((b) => Math.max(0, +(b - safeStake).toFixed(2)));
          setActiveStake(safeStake);
          bustStep = rollLocalBustStep(difficulty);
          setDemoBustStep(bustStep);
          setCurrentStep(1);
          if (bustStep === 1) {
            setRoundStatus("busted");
            recordHistoryRow(safeStake, null, null);
            playTone(150, 0.25, "sawtooth");
            scheduleResetAfterBust();
            return;
          }
          setRoundStatus("active");
          playTone(540, 0.1, "triangle");
        } else {
          const res = await fetch("/api/casino/lucky-road", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "start", stake: safeStake, difficulty }),
          });
          const data = await res.json();
          if (!res.ok) {
            setErrorBanner(data.error || "Could not start round.");
            return;
          }
          activeId = data.gameId;
          setGameId(activeId);
          setRealBalance(data.balance);
          setActiveStake(safeStake);
          setCurrentStep(1);
          if (data.busted) {
            setRoundStatus("busted");
            recordHistoryRow(safeStake, null, null);
            playTone(150, 0.25, "sawtooth");
            scheduleResetAfterBust();
            return;
          }
          setRoundStatus("active");
          playTone(540, 0.1, "triangle");
          void refreshUser();
        }

        while (autoRunningRef.current && stepNow < autoTargetSteps) {
          await new Promise((r) => setTimeout(r, turbo ? 180 : 380));
          if (!autoRunningRef.current) break;

          if (playMode === "demo") {
            stepNow += 1;
            setCurrentStep(stepNow);
            if (stepNow >= bustStep) {
              setRoundStatus("busted");
              recordHistoryRow(safeStake, null, null);
              playTone(150, 0.25, "sawtooth");
              scheduleResetAfterBust();
              return;
            }
            playTone(540 + stepNow * 32, 0.1, "triangle");
          } else if (activeId) {
            const res = await fetch("/api/casino/lucky-road", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "step", gameId: activeId }),
            });
            const data = await res.json();
            if (!res.ok) {
              setErrorBanner(data.error || "Step failed.");
              return;
            }
            stepNow = data.step;
            setCurrentStep(stepNow);
            if (data.busted) {
              setRoundStatus("busted");
              recordHistoryRow(safeStake, null, null);
              playTone(150, 0.25, "sawtooth");
              scheduleResetAfterBust();
              return;
            }
            playTone(540 + stepNow * 32, 0.1, "triangle");
            if (data.autoCashedOut) {
              if (typeof data.balance === "number") setRealBalance(data.balance);
              setRoundStatus("cashed_out");
              setWinBanner({ mult: data.multiplier, payout: data.payout });
              recordHistoryRow(safeStake, data.multiplier, data.payout);
              playTone(900, 0.22, "triangle");
              void refreshUser();
              window.setTimeout(() => {
                setRoundStatus("idle");
                setCurrentStep(0);
                setGameId(null);
              }, 900);
              return;
            }
          }
        }

        // Cash out at target step
        if (autoRunningRef.current && stepNow >= 1) {
          if (playMode === "demo") {
            const mult = getLuckyRoadStepMultiplier(difficulty, stepNow);
            const payout = +(safeStake * mult).toFixed(2);
            setDemoBalance((b) => +(b + payout).toFixed(2));
            setRoundStatus("cashed_out");
            setWinBanner({ mult, payout });
            recordHistoryRow(safeStake, mult, payout);
            playTone(900, 0.22, "triangle");
            window.setTimeout(() => {
              setRoundStatus("idle");
              setCurrentStep(0);
            }, 900);
          } else if (activeId) {
            const res = await fetch("/api/casino/lucky-road", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "cashout", gameId: activeId }),
            });
            const data = await res.json();
            if (res.ok) {
              setRealBalance(data.balance);
              setRoundStatus("cashed_out");
              setWinBanner({ mult: data.multiplier, payout: data.payout });
              recordHistoryRow(safeStake, data.multiplier, data.payout);
              playTone(900, 0.22, "triangle");
              void refreshUser();
              window.setTimeout(() => {
                setRoundStatus("idle");
                setCurrentStep(0);
                setGameId(null);
              }, 900);
            }
          }
        }
      } finally {
        autoRunningRef.current = false;
        setAutoRunning(false);
      }
      return;
    }

    await handleStartBet();
  };

  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#071724] text-white lg:overflow-y-auto lg:p-4"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#071724] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* ==================== DESKTOP THEATER LAYOUT (Exact match to screenshot) ==================== */}
      <div className="hidden lg:block">
        {/* Outer Desktop Utility Bar */}
        <div className="flex items-center justify-between pb-3 pt-1">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                autoRunningRef.current = false;
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#102533] px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/[0.06] transition hover:bg-[#173446]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2.5 text-xs font-medium text-[#D6E6F0]">
              <span>Demo mode</span>
              <button
                type="button"
                role="switch"
                aria-checked={playMode === "demo"}
                aria-label="Toggle demo mode"
                onClick={() => {
                  if (isPlaying || autoRunning) return;
                  if (playMode === "demo") {
                    if (!user) openAuthModal("login");
                    else setPlayMode("real");
                  } else {
                    setPlayMode("demo");
                  }
                }}
                className={cn(
                  "relative inline-flex h-5 w-9 items-center rounded-full transition",
                  playMode === "demo" ? "bg-[#0075FF]" : "bg-[#1C3D50]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform",
                    playMode === "demo" ? "translate-x-[18px]" : "translate-x-[3px]"
                  )}
                />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareGame()}
              aria-label="Share Lucky Road"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              {copiedShare ? (
                <Check className="h-3.5 w-3.5 text-[#1ED760]" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark Lucky Road"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
              >
                <Bookmark
                  className={cn(
                    "h-3.5 w-3.5",
                    isFavorite && "fill-[#0075FF] text-[#0075FF]"
                  )}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              aria-label="Toggle fullscreen"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              {fullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Main 2-Column Petrol-Teal Lucky Road Theater */}
        <div
          className={cn(
            "grid grid-cols-[318px_1fr] overflow-hidden bg-[#081A24] xl:grid-cols-[336px_1fr]",
            !fullscreen &&
              "min-h-[580px] rounded-2xl border border-white/[0.07] shadow-2xl"
          )}
        >
          {/* LEFT CONTROL SIDEBAR */}
          <div className="flex flex-col justify-between border-r border-white/[0.06] bg-[#112A38] p-4">
            <div className="space-y-4">
              {/* Balance + Sound / Turbo / Settings */}
              <div className="flex items-start justify-between gap-2">
                <div className="leading-tight">
                  <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7D9BB0]">
                    <Wallet className="h-3 w-3" />
                    <span>Balance</span>
                    {playMode === "demo" && (
                      <button
                        type="button"
                        onClick={() => setDemoBalance(cfg.demoStart)}
                        className="ml-1 rounded bg-[#183B4E] px-1.5 py-0.5 text-[10px] font-bold text-[#60A5FA] hover:bg-[#204C64]"
                      >
                        Reset
                      </button>
                    )}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-black text-white tabular-nums">
                    <CoinBadge badge={currencyBadge} className="h-4 w-4 text-[6.5px]" />
                    <span>{formatPlainTwoDec(activeBalance)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Unmute sound" : "Mute sound"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A394A] text-[#CFE2EC] hover:bg-[#234A60] hover:text-white"
                  >
                    {muted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTurbo((t) => !t)}
                    aria-label="Toggle turbo speed"
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg transition",
                      turbo
                        ? "bg-[#0075FF] text-white"
                        : "bg-[#1A394A] text-[#7D9BB0] hover:bg-[#234A60] hover:text-white"
                    )}
                  >
                    <Zap className={cn("h-4 w-4", turbo && "fill-current")} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHowToOpen(true)}
                    aria-label="Lucky Road rules"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A394A] text-[#CFE2EC] hover:bg-[#234A60] hover:text-white"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Manual mode | Auto Toggle */}
              <div className="grid grid-cols-2 rounded-lg bg-[#0A202C] p-1">
                <button
                  type="button"
                  onClick={() => {
                    autoRunningRef.current = false;
                    setAutoRunning(false);
                    setBetType("manual");
                  }}
                  className={cn(
                    "h-9 rounded-md text-xs font-semibold transition",
                    betType === "manual"
                      ? "bg-[#1C3D50] text-white"
                      : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  Manual mode
                </button>
                <button
                  type="button"
                  onClick={() => setBetType("auto")}
                  className={cn(
                    "h-9 rounded-md text-xs font-semibold transition",
                    betType === "auto"
                      ? "bg-[#1C3D50] text-white"
                      : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  Auto
                </button>
              </div>

              {/* Bet Amount */}
              <div className={cn(isPlaying && "pointer-events-none opacity-45")}>
                <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">
                  Bet amount
                </p>
                <div className="flex h-11 items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0A202C] p-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5">
                    <CoinBadge badge={currencyBadge} className="h-4.5 w-4.5 text-[6.5px]" />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={cfg.min}
                      max={cfg.max}
                      disabled={isPlaying || autoRunning}
                      value={stake > 0 ? stake : ""}
                      onChange={(e) => setStake(Math.max(0, Number(e.target.value)))}
                      className="w-full min-w-0 bg-transparent text-xs font-extrabold text-white tabular-nums outline-none disabled:opacity-65"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isPlaying || autoRunning}
                    onClick={() => setStake((s) => Math.max(cfg.min, Math.round(s / 2)))}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    disabled={isPlaying || autoRunning}
                    onClick={() => setStake((s) => Math.min(cfg.max, Math.round(s * 2)))}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    X2
                  </button>
                  <button
                    type="button"
                    disabled={isPlaying || autoRunning}
                    onClick={() =>
                      setStake(Math.min(cfg.max, Math.max(cfg.min, Math.floor(activeBalance))))
                    }
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Difficulty Dropdown (Low / Medium / Hard / Hardcore — matches screenshot) */}
              <div className={cn(isPlaying && "pointer-events-none opacity-45")}>
                <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">
                  Difficulty
                </p>
                <div className="relative">
                  <select
                    value={difficulty}
                    disabled={isPlaying || autoRunning}
                    onChange={(e) => setDifficulty(e.target.value as LuckyRoadDifficulty)}
                    className="h-11 w-full appearance-none rounded-lg border border-white/[0.06] bg-[#0A202C] pr-9 pl-3.5 text-xs font-bold text-white outline-none focus:border-[#0075FF] disabled:opacity-60"
                  >
                    {(["easy", "medium", "hard", "hardcore"] as LuckyRoadDifficulty[]).map((d) => (
                      <option key={`dt-diff-${d}`} value={d} className="bg-[#0A202C] text-white">
                        {getDesktopDifficultyLabel(d)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#8EA8B8]" />
                </div>
              </div>

              {betType === "auto" && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#7D9BB0]">
                    Auto cashout at step
                  </p>
                  <div className="grid grid-cols-5 gap-1">
                    {[3, 5, 8, 10, 15].map((n) => (
                      <button
                        key={`dt-step-${n}`}
                        type="button"
                        disabled={autoRunning}
                        onClick={() => setAutoTargetSteps(n)}
                        className={cn(
                          "rounded-md py-1.5 text-xs font-bold transition",
                          autoTargetSteps === n
                            ? "bg-[#0075FF] text-white"
                            : "bg-[#0A202C] text-[#7D9BB0] hover:text-white"
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {errorBanner && (
                <div className="flex items-center justify-between rounded-lg border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="ml-2 text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              {isPlaying && !autoRunning ? (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoNextStep()}
                    className="flex h-10 w-full items-center justify-center rounded-lg bg-[#1C4D6A] text-xs font-bold text-white transition hover:bg-[#235F82] active:scale-[0.99] disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : "Go"}
                  </button>
                  <button
                    type="button"
                    disabled={busy || currentStep < 1}
                    onClick={() => void handleCashout()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0075FF] text-sm font-bold text-white tabular-nums shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-50"
                  >
                    <span>Cashout</span>
                    <CoinBadge badge={currencyBadge} className="h-4 w-4 text-[6.5px]" />
                    <span>{formatPlainTwoDec(currentPayout)}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={(busy && !autoRunning) || roundStatus === "busted"}
                  onClick={() => void handleDesktopBetOrAuto()}
                  className={cn(
                    "flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition active:scale-[0.99] disabled:opacity-60",
                    autoRunning
                      ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C]"
                      : "bg-[#0075FF] hover:bg-[#1A88FF]"
                  )}
                >
                  {autoRunning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-white" />
                      Stop Auto
                    </>
                  ) : busy ? (
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  ) : betType === "auto" ? (
                    "Start Auto"
                  ) : (
                    "Bet"
                  )}
                </button>
              )}
            </div>

            {/* Bottom Left Panel Footer: LUCKY ROAD + Provably Fair protected */}
            <div className="mt-6 flex items-end justify-between pt-3">
              <div className="text-[12px] font-black leading-[1.05] tracking-[0.06em] text-[#7D9BB0]">
                LUCKY
                <br />
                ROAD
              </div>
              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7D9BB0] hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-white" />
                <span>
                  <strong className="font-semibold text-white">Provably Fair</strong>{" "}
                  protected
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT STAGE + BOTTOM BET HISTORY */}
          <div className="relative flex min-w-0 flex-col justify-between p-5">
            {/* Centered Top Step Progress Strip */}
            <div className="mx-auto flex w-full max-w-[460px] items-center justify-between gap-4 pt-1">
              <div className="shrink-0 text-center leading-tight">
                <p className="text-[10.5px] font-medium text-[#7F9CAC]">Step</p>
                <p className="mt-0.5 text-xs font-bold text-white tabular-nums">
                  {currentStep > 0 ? currentStep : "-"}
                  <span className="font-normal text-[#7F9CAC]"> / {LUCKY_ROAD_STEPS}</span>
                </p>
              </div>

              <div className="flex flex-1 items-center justify-center gap-1 px-1">
                {Array.from({ length: LUCKY_ROAD_STEPS }, (_, i) => {
                  const s = i + 1;
                  const isDone =
                    currentStep >= s && !(roundStatus === "busted" && currentStep === s);
                  const isBustedHere = roundStatus === "busted" && currentStep === s;
                  const isBonusDot = s % 5 === 0;
                  return (
                    <span
                      key={`dt-dot-${s}`}
                      className={cn(
                        "shrink-0 rounded-full transition-colors",
                        isBonusDot ? "h-[9px] w-[9px]" : "h-[6px] w-[6px]",
                        isBustedHere
                          ? "bg-[#EF4444]"
                          : isDone
                          ? isBonusDot
                            ? "bg-[#38BDF8] ring-2 ring-[#38BDF8]/40"
                            : "bg-[#22C55E]"
                          : isBonusDot
                          ? "bg-[#1E455C]"
                          : "bg-[#143042]"
                      )}
                    />
                  );
                })}
              </div>

              <div className="shrink-0 text-center leading-tight">
                <p className="text-[10.5px] font-medium text-[#7F9CAC]">Max. x</p>
                <p className="mt-0.5 text-xs font-bold text-white tabular-nums">
                  {diffCfg.maxMultiplier}
                </p>
              </div>
            </div>

            {/* 5-Column Visible Sliding Diamond Road Arena */}
            <div className="relative my-auto py-3">
              {winBanner && (
                <div className="absolute top-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-[10px] border border-[#22C55E]/40 bg-[#0B2A22]/95 px-4 py-2 text-[13px] font-bold text-white shadow-2xl">
                  <span className="text-[#34D399]">x{winBanner.mult.toFixed(2)}</span>
                  <span>
                    +{formatPlainTwoDec(winBanner.payout)} {currency}
                  </span>
                </div>
              )}

              <div
                ref={desktopRoadRef}
                className="no-scrollbar flex h-[380px] snap-x snap-mandatory divide-x divide-white/[0.04] overflow-x-auto"
              >
                {/* Lane 0: Start "GO ->" Lane with 3 Animated Flowing Arrows */}
                <div className="flex w-1/5 shrink-0 snap-start flex-col items-center justify-between px-4 py-6">
                  <div className="h-5" />
                  <AnimatedGoArrows active={roundStatus === "idle" || isPlaying} />
                  <button
                    type="button"
                    disabled={busy || isPlaying}
                    onClick={() => void handleStartBet()}
                    className="flex h-[42px] w-full max-w-[104px] items-center justify-center rounded-lg border border-white/75 bg-transparent text-xs font-bold text-white transition hover:border-[#0075FF] hover:bg-[#102E42] disabled:opacity-40"
                  >
                    GO →
                  </button>
                </div>

                {/* Lanes 1..20: Diamond Steps */}
                {diffCfg.multipliers.map((mult, idx) => {
                  const stepNum = idx + 1;
                  const isCurrent = currentStep === stepNum;
                  const isCleared =
                    currentStep >= stepNum && !(roundStatus === "busted" && isCurrent);
                  const isBustedHere = roundStatus === "busted" && isCurrent;
                  const isBonusStep = stepNum % 5 === 0;

                  const colGradient = isBustedHere
                    ? "linear-gradient(180deg, rgba(239, 68, 68, 0.04) 0%, rgba(239, 68, 68, 0.34) 100%)"
                    : isCurrent && isCleared && isBonusStep
                    ? "linear-gradient(180deg, rgba(56, 189, 248, 0.06) 0%, rgba(56, 189, 248, 0.42) 100%)"
                    : isCurrent && isCleared
                    ? "linear-gradient(180deg, rgba(16, 185, 129, 0.04) 0%, rgba(16, 185, 129, 0.36) 100%)"
                    : isCleared
                    ? "linear-gradient(180deg, rgba(16, 185, 129, 0.01) 0%, rgba(16, 185, 129, 0.12) 100%)"
                    : undefined;

                  const diamondVariant: "idle" | "emerald" | "bonus" | "shattered" =
                    isBustedHere
                      ? "shattered"
                      : isCleared
                      ? isBonusStep
                        ? "bonus"
                        : "emerald"
                      : "idle";

                  return (
                    <div
                      key={`dt-lane-${stepNum}`}
                      style={colGradient ? { background: colGradient } : undefined}
                      className="relative flex w-1/5 shrink-0 snap-center flex-col items-center justify-between px-4 py-6 transition-all duration-300"
                    >
                      <div className="h-5 text-center">
                        {isBonusStep && isCleared && !isBustedHere && (
                          <span className="text-[12px] font-bold tracking-wide text-[#BAE6FD]">
                            Bonus
                          </span>
                        )}
                      </div>

                      <div
                        className={cn(
                          "transition-transform duration-300",
                          isCurrent && "mines-tile-pop scale-110"
                        )}
                      >
                        <DiamondGlyph
                          variant={diamondVariant}
                          className={cn(
                            "h-[86px] w-[86px]",
                            isCurrent &&
                              isCleared &&
                              !isBustedHere &&
                              "drop-shadow-[0_0_22px_rgba(52,211,153,0.65)]",
                            isBustedHere && "drop-shadow-[0_0_22px_rgba(239,68,68,0.65)]"
                          )}
                        />
                      </div>

                      <div
                        className={cn(
                          "flex h-[42px] w-full max-w-[104px] items-center justify-center rounded-lg border text-[15px] font-bold tabular-nums transition-colors",
                          isBustedHere
                            ? "border-[#F87171]/60 bg-[#EF4444]/30 text-white"
                            : isCurrent && isCleared && isBonusStep
                            ? "border-[#7DD3FC]/70 bg-[#38BDF8]/30 text-white"
                            : isCurrent && isCleared
                            ? "border-[#34D399]/70 bg-[#10B981]/35 text-white"
                            : isCleared
                            ? "border-white/20 bg-white/[0.06] text-white"
                            : "border-white/[0.08] bg-[#0B1F2E]/60 text-[#5C7A8C]"
                        )}
                      >
                        x{mult.toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Horizontal Bet history Bar (Exact match to screenshot) */}
            <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#0F2A3A]">
              <div className="flex items-center justify-between px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setDesktopHistoryOpen((v) => !v)}
                  className="text-xs font-bold text-white hover:text-[#38BDF8]"
                >
                  Bet history
                </button>

                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-lg bg-[#0A202C] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("live");
                        setDesktopHistoryOpen(true);
                      }}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition",
                        historyTab === "live"
                          ? "bg-[#1A4E6E] text-white"
                          : "text-[#8EA8B8] hover:text-white"
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#3898FF] shadow-[0_0_6px_#3898FF]" />
                      <span>Live</span>
                      <span className="tabular-nums opacity-90">{onlineCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("my");
                        setDesktopHistoryOpen(true);
                      }}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        historyTab === "my"
                          ? "bg-[#1A4E6E] text-white"
                          : "text-[#8EA8B8] hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("top");
                        setDesktopHistoryOpen(true);
                      }}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        historyTab === "top"
                          ? "bg-[#1A4E6E] text-white"
                          : "text-[#8EA8B8] hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setHistoryLimit((l) => (l === 10 ? 20 : l === 20 ? 30 : 10))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A202C] px-2.5 py-1.5 text-xs font-bold text-white tabular-nums hover:bg-[#163648]"
                  >
                    <span>{historyLimit}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
                  </button>
                </div>
              </div>

              {desktopHistoryOpen && (
                <div className="border-t border-white/[0.06] px-4 pb-3 pt-2">
                  <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr] pb-1.5 text-[11px] font-semibold text-[#7CA0B5]">
                    <span>Name / Bet {currency}</span>
                    <span className="text-center">Multiplier</span>
                    <span className="text-right">Win {currency}</span>
                  </div>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto">
                    {desktopHistoryRows.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#7CA0B5]">
                        No bets yet. Place your first step!
                      </div>
                    ) : (
                      desktopHistoryRows.slice(0, historyLimit).map((row) => (
                        <div
                          key={`dt-lr-${row.id}`}
                          className="grid grid-cols-[1.2fr_0.8fr_0.8fr] items-center text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[#8EA8B8]">
                              {row.player}
                            </span>
                            <span className="ml-2 font-bold text-[#DCEBF4] tabular-nums">
                              {formatPlainTwoDec(row.bet)}
                            </span>
                          </div>
                          <div className="text-center font-bold tabular-nums">
                            {row.multiplier !== null ? (
                              <span className="text-white">
                                x {row.multiplier.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-[#7CA0B5]">x --</span>
                            )}
                          </div>
                          <div className="text-right font-extrabold tabular-nums">
                            {row.win !== null ? (
                              <span className="text-[#35E67A]">
                                {formatPlainTwoDec(row.win)}
                              </span>
                            ) : (
                              <span className="text-[#7CA0B5]">--</span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Game Info Card */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/lucky-road.jpg"
              alt="Lucky Road"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Lucky Road</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Lucky Road by 1win Games: play this instant game online at 1win.
            </p>
          </div>
        </div>
      </div>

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
                if (isPlaying) return;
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
            aria-label="Bookmark Lucky Road"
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

      {/* Main Lucky Road Midnight Navy Canvas (Mobile Only) */}
      <div
        className={cn(
          "relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#071724] lg:hidden"
        )}
      >
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-3 px-3.5 py-3 pb-8">
          {/* Top Bar: Balance | LUCKY ROAD | Sound + Help */}
          <div className="grid grid-cols-3 items-center">
            <div className="leading-tight">
              <p className="flex items-center gap-1 text-[11px] font-medium text-[#7F9CAC]">
                <Wallet className="h-3 w-3" />
                <span>Balance</span>
              </p>
              <p className="mt-0.5 text-[14px] font-bold text-white tabular-nums">
                {formatPlainTwoDec(activeBalance)}
              </p>
            </div>

            <div className="text-center leading-[1.05] select-none">
              <p className="text-[14px] font-black tracking-[0.06em] text-[#9CB5C5] uppercase">
                LUCKY
              </p>
              <p className="text-[14px] font-black tracking-[0.06em] text-[#9CB5C5] uppercase">
                ROAD
              </p>
            </div>

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Toggle sound"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CB5C5] hover:bg-white/5 hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                aria-label="How to play"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CB5C5] hover:bg-white/5 hover:text-white"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Step Progress Bar: Step - / 20 | 20 dots | Max. x 25 */}
          <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#0B2130] px-3 py-2 ring-1 ring-white/[0.05]">
            <div className="shrink-0 leading-tight">
              <p className="text-[10.5px] font-medium text-[#7F9CAC]">Step</p>
              <p className="text-[13px] font-bold text-white tabular-nums">
                {currentStep > 0 ? currentStep : "-"}
                <span className="font-normal text-[#7F9CAC]"> / {LUCKY_ROAD_STEPS}</span>
              </p>
            </div>

            <div className="flex flex-1 items-center justify-center gap-[3px] overflow-hidden px-1">
              {Array.from({ length: LUCKY_ROAD_STEPS }, (_, i) => {
                const s = i + 1;
                const isDone = currentStep >= s && !(roundStatus === "busted" && currentStep === s);
                const isBustedHere = roundStatus === "busted" && currentStep === s;
                const isBonusDot = s % 5 === 0;
                return (
                  <span
                    key={s}
                    className={cn(
                      "h-[7px] w-[7px] shrink-0 rounded-full transition-colors",
                      isBustedHere
                        ? "bg-[#EF4444]"
                        : isDone
                        ? isBonusDot
                          ? "bg-[#38BDF8] ring-2 ring-[#38BDF8]/40"
                          : "bg-[#22C55E]"
                        : isBonusDot
                        ? "bg-[#1E455C]"
                        : "bg-[#143042]"
                    )}
                  />
                );
              })}
            </div>

            <div className="shrink-0 text-right leading-tight">
              <p className="text-[10.5px] font-medium text-[#7F9CAC]">Max. x</p>
              <p className="text-[13px] font-bold text-white tabular-nums">
                {diffCfg.maxMultiplier}
              </p>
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

          {/* Sliding 3-Column Diamond Road Arena (Exact 00:14–00:47) */}
          <div className="relative overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#061520]">
            {/* Cashout Win Toast */}
            {winBanner && (
              <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-[10px] border border-[#22C55E]/40 bg-[#0B2A22]/95 px-4 py-2 text-[13px] font-bold text-white shadow-2xl">
                <span className="text-[#34D399]">x{winBanner.mult.toFixed(2)}</span>
                <span>+{formatPlainTwoDec(winBanner.payout)} {currency}</span>
              </div>
            )}

            <div
              ref={roadRef}
              className="no-scrollbar flex h-[286px] snap-x snap-mandatory divide-x divide-white/[0.04] overflow-x-auto lg:h-[320px]"
            >
              {/* Lane 0: Start "GO ->" Lane with 3 Animated Flowing Arrows */}
              <div className="flex w-1/3 shrink-0 snap-start flex-col items-center justify-between px-3 py-5">
                <div className="h-4" />
                <AnimatedGoArrows compact active={roundStatus === "idle" || isPlaying} />
                <button
                  type="button"
                  disabled={busy || isPlaying}
                  onClick={() => void handleStartBet()}
                  className="flex h-[38px] w-full items-center justify-center rounded-[8px] border border-white/25 bg-[#0A1E2D] text-[13.5px] font-bold text-white transition hover:border-[#0075FF] hover:bg-[#102E42] disabled:opacity-40"
                >
                  GO →
                </button>
              </div>

              {/* Lanes 1..20: Diamond Steps */}
              {diffCfg.multipliers.map((mult, idx) => {
                const stepNum = idx + 1;
                const isCurrent = currentStep === stepNum;
                const isCleared = currentStep >= stepNum && !(roundStatus === "busted" && isCurrent);
                const isBustedHere = roundStatus === "busted" && isCurrent;
                const isBonusStep = stepNum % 5 === 0;

                const colGradient = isBustedHere
                  ? "linear-gradient(180deg, rgba(239, 68, 68, 0.04) 0%, rgba(239, 68, 68, 0.34) 100%)"
                  : isCurrent && isCleared && isBonusStep
                  ? "linear-gradient(180deg, rgba(56, 189, 248, 0.06) 0%, rgba(56, 189, 248, 0.42) 100%)"
                  : isCurrent && isCleared
                  ? "linear-gradient(180deg, rgba(16, 185, 129, 0.04) 0%, rgba(16, 185, 129, 0.36) 100%)"
                  : isCleared
                  ? "linear-gradient(180deg, rgba(16, 185, 129, 0.01) 0%, rgba(16, 185, 129, 0.12) 100%)"
                  : undefined;

                const diamondVariant: "idle" | "emerald" | "bonus" | "shattered" = isBustedHere
                  ? "shattered"
                  : isCleared
                  ? isBonusStep
                    ? "bonus"
                    : "emerald"
                  : "idle";

                return (
                  <div
                    key={stepNum}
                    style={colGradient ? { background: colGradient } : undefined}
                    className="relative flex w-1/3 shrink-0 snap-center flex-col items-center justify-between px-3 py-5 transition-all duration-300"
                  >
                    <div className="h-5 text-center">
                      {isBonusStep && isCleared && !isBustedHere && (
                        <span className="text-[12px] font-bold tracking-wide text-[#BAE6FD]">
                          Bonus
                        </span>
                      )}
                    </div>

                    <div
                      className={cn(
                        "transition-transform duration-300",
                        isCurrent && "mines-tile-pop scale-110"
                      )}
                    >
                      <DiamondGlyph
                        variant={diamondVariant}
                        className={cn(
                          "h-[68px] w-[68px]",
                          isCurrent && isCleared && !isBustedHere && "drop-shadow-[0_0_18px_rgba(52,211,153,0.65)]",
                          isBustedHere && "drop-shadow-[0_0_18px_rgba(239,68,68,0.65)]"
                        )}
                      />
                    </div>

                    <div
                      className={cn(
                        "flex h-[38px] w-full items-center justify-center rounded-[8px] border text-[14px] font-bold tabular-nums transition-colors",
                        isBustedHere
                          ? "border-[#F87171]/60 bg-[#EF4444]/30 text-white"
                          : isCurrent && isCleared && isBonusStep
                          ? "border-[#7DD3FC]/70 bg-[#38BDF8]/30 text-white"
                          : isCurrent && isCleared
                          ? "border-[#34D399]/70 bg-[#10B981]/35 text-white"
                          : isCleared
                          ? "border-white/20 bg-white/[0.06] text-white"
                          : "border-white/[0.08] bg-[#0A1D2B]/60 text-[#5C7A8C]"
                      )}
                    >
                      x{mult.toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Primary Action Buttons: [Bet] when idle OR [Go] + [Cashout] when active */}
          {isPlaying ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoNextStep()}
                className="flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#16364A] text-[15px] font-bold text-white transition hover:bg-[#1E4761] active:scale-[0.99] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin text-white" /> : "Go"}
              </button>

              <button
                type="button"
                disabled={busy || currentStep < 1}
                onClick={() => void handleCashout()}
                className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0075FF] text-[15px] font-bold text-white tabular-nums transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
              >
                <span>Cashout</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922]">
                  {getCurrencyShortBadge(currency)}
                </span>
                <span>{formatPlainTwoDec(currentPayout)}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || roundStatus === "busted"}
              onClick={() => void handleStartBet()}
              className="flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin text-white" /> : "Bet"}
            </button>
          )}

          {/* Bet Amount Row (Exact 00:14, 00:31) */}
          <div className={cn("space-y-1.5", isPlaying && "pointer-events-none opacity-45")}>
            <label htmlFor="lr-stake-input" className="block text-[11.5px] font-medium text-[#7F9CAC]">
              Bet amount
            </label>
            <div className="flex items-center gap-1.5">
              <div className="flex h-[44px] flex-1 items-center gap-2 rounded-[8px] border border-white/[0.08] bg-[#0B2231] px-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922]">
                  {getCurrencyShortBadge(currency)}
                </span>
                <input
                  id="lr-stake-input"
                  type="number"
                  inputMode="numeric"
                  min={cfg.min}
                  max={cfg.max}
                  value={stake > 0 ? stake : ""}
                  onChange={(e) => setStake(Math.max(0, Number(e.target.value)))}
                  className="w-full bg-transparent text-[14.5px] font-bold text-white tabular-nums outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setStake((s) => Math.max(cfg.min, Math.round(s / 2)))}
                className="h-[44px] rounded-[8px] bg-[#122D3F] px-3.5 text-[12.5px] font-bold text-[#CFE0EA] transition hover:bg-[#1A3E55] hover:text-white"
              >
                1/2
              </button>
              <button
                type="button"
                onClick={() => setStake((s) => Math.min(cfg.max, Math.round(s * 2)))}
                className="h-[44px] rounded-[8px] bg-[#122D3F] px-3.5 text-[12.5px] font-bold text-[#CFE0EA] transition hover:bg-[#1A3E55] hover:text-white"
              >
                X2
              </button>
              <button
                type="button"
                onClick={() => setStake(Math.min(cfg.max, Math.max(cfg.min, Math.floor(activeBalance))))}
                className="h-[44px] rounded-[8px] bg-[#122D3F] px-3 text-[12px] font-bold text-[#CFE0EA] transition hover:bg-[#1A3E55] hover:text-white"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Difficulty Selector (Easy / Medium / Hard / Hardcore) */}
          <div className={cn("space-y-1.5", isPlaying && "pointer-events-none opacity-45")}>
            <span className="block text-[11.5px] font-medium text-[#7F9CAC]">Difficulty</span>
            <div className="grid grid-cols-4 gap-1.5 rounded-[8px] bg-[#0B2231] p-1 ring-1 ring-white/[0.06]">
              {(["easy", "medium", "hard", "hardcore"] as LuckyRoadDifficulty[]).map((d) => {
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={cn(
                      "rounded-[6px] py-2 text-[12px] font-semibold transition",
                      active
                        ? "bg-[#224A62] text-white"
                        : "text-[#8FA9B9] hover:text-white"
                    )}
                  >
                    {LUCKY_ROAD_DIFFICULTIES[d].label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* "How to play?" Onboarding Modal (Exact 00:10–00:13) — Shared Desktop & Mobile */}
      {howToOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[1px]"
          onClick={() => setHowToOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] overflow-hidden rounded-[16px] bg-[#0B2231] p-4 text-white shadow-2xl ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-bold text-white">How to play?</h3>
              <button
                type="button"
                onClick={() => setHowToOpen(false)}
                aria-label="Close how to play"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#9CB5C5] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-3 flex h-[156px] items-center justify-center gap-4 overflow-hidden rounded-[12px] bg-[#071724] px-3">
              <div className="flex flex-col items-center opacity-45">
                <DiamondGlyph variant="emerald" className="h-12 w-12" />
                <span className="mt-2 rounded-[6px] border border-white/15 px-2.5 py-1 text-[11px] font-bold">
                  x24.01
                </span>
              </div>
              <div
                className="flex h-full flex-col items-center justify-center rounded-[10px] px-5"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(16, 185, 129, 0.04) 0%, rgba(16, 185, 129, 0.34) 100%)",
                }}
              >
                <DiamondGlyph variant="emerald" className="h-14 w-14 drop-shadow-[0_0_16px_rgba(52,211,153,0.6)]" />
                <span className="mt-2 rounded-[6px] border border-[#34D399]/60 bg-[#10B981]/30 px-3 py-1 text-[12px] font-bold text-white">
                  x52.66
                </span>
              </div>
              <div className="flex flex-col items-center opacity-45">
                <DiamondGlyph variant="idle" className="h-12 w-12" />
                <span className="mt-2 rounded-[6px] border border-white/15 px-2.5 py-1 text-[11px] font-bold">
                  x100.0
                </span>
              </div>
            </div>

            <p className="mt-3 text-center text-[13px] leading-snug text-[#CFE0EA]">
              Open cells and step forward — every step raises the multiplier!
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setHowToOpen(false)}
                className="h-[42px] rounded-[10px] bg-[#16364A] text-[13.5px] font-semibold text-white transition hover:bg-[#1E4761]"
              >
                Learn More
              </button>
              <button
                type="button"
                onClick={() => setHowToOpen(false)}
                className="h-[42px] rounded-[10px] bg-[#0075FF] text-[13.5px] font-semibold text-white transition hover:bg-[#1A88FF]"
              >
                Dive In
              </button>
            </div>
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
