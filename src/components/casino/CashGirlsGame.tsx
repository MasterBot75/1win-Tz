"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Loader2,
  Maximize2,
  Minimize2,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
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
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";

interface CashGirlsGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type Difficulty = "easy" | "medium" | "hard";
type BetType = "manual" | "auto";
type HistoryTab = "live" | "my" | "top";

interface WheelOutcome {
  kind: "exp" | "multiplier";
  multiplier: number;
  expGain: number;
  label: string;
}

interface RecentPill {
  id: string;
  kind: "exp" | "multiplier";
  label: string;
  multiplier: number;
}

interface HistoryRow {
  id: string;
  player: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

interface WinToastState {
  id: number;
  payout: number;
  multiplier: number;
}

interface TickerEntry {
  id: string;
  player: string;
  multiplier: number;
}

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 1300, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 100, demoStart: 50_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 2000, demoStart: 1_200_000 },
};

const LEVEL_LOOKS = [
  {
    level: 1,
    character: "Elena",
    lookType: "Original" as const,
    name: "Elena · Golf Chic",
    nextLabel: "New look",
    image: "/games/cash-girls-lvl1.png",
    accent: "from-emerald-400/20 via-cyan-400/15 to-transparent",
  },
  {
    level: 2,
    character: "Elena",
    lookType: "New Look" as const,
    name: "Elena · Beach New Look",
    nextLabel: "Next character",
    image: "/games/cash-girls-lvl1-new.png",
    accent: "from-teal-300/25 via-emerald-400/15 to-transparent",
  },
  {
    level: 3,
    character: "Sophia",
    lookType: "Original" as const,
    name: "Sophia · Tennis Chic",
    nextLabel: "New look",
    image: "/games/cash-girls-lvl2.png",
    accent: "from-sky-400/25 via-cyan-400/15 to-transparent",
  },
  {
    level: 4,
    character: "Sophia",
    lookType: "New Look" as const,
    name: "Sophia · Beach New Look",
    nextLabel: "Next character",
    image: "/games/cash-girls-lvl2-new.png",
    accent: "from-cyan-300/25 via-sky-400/20 to-transparent",
  },
  {
    level: 5,
    character: "Victoria",
    lookType: "Original" as const,
    name: "Victoria · VIP Gala",
    nextLabel: "New look",
    image: "/games/cash-girls-lvl3.png",
    accent: "from-amber-400/25 via-fuchsia-400/15 to-transparent",
  },
  {
    level: 6,
    character: "Victoria",
    lookType: "New Look" as const,
    name: "Victoria · Beach New Look",
    nextLabel: "Next character",
    image: "/games/cash-girls-lvl3-new.png",
    accent: "from-amber-300/25 via-indigo-400/20 to-transparent",
  },
];

const DEMO_TABLES: Record<
  Difficulty,
  Array<{ weight: number; kind: "exp" | "multiplier"; mult: number }>
> = {
  easy: [
    { weight: 520, kind: "exp", mult: 0 },
    { weight: 120, kind: "multiplier", mult: 1.06 },
    { weight: 105, kind: "multiplier", mult: 1.15 },
    { weight: 85, kind: "multiplier", mult: 1.46 },
    { weight: 65, kind: "multiplier", mult: 1.94 },
    { weight: 45, kind: "multiplier", mult: 2.38 },
    { weight: 28, kind: "multiplier", mult: 3.15 },
    { weight: 18, kind: "multiplier", mult: 5.36 },
    { weight: 9, kind: "multiplier", mult: 6.23 },
    { weight: 4, kind: "multiplier", mult: 12.5 },
    { weight: 1, kind: "multiplier", mult: 25.0 },
  ],
  medium: [
    { weight: 680, kind: "exp", mult: 0 },
    { weight: 95, kind: "multiplier", mult: 1.4 },
    { weight: 75, kind: "multiplier", mult: 1.92 },
    { weight: 55, kind: "multiplier", mult: 2.66 },
    { weight: 40, kind: "multiplier", mult: 3.8 },
    { weight: 28, kind: "multiplier", mult: 5.81 },
    { weight: 16, kind: "multiplier", mult: 8.03 },
    { weight: 7, kind: "multiplier", mult: 16.0 },
    { weight: 3, kind: "multiplier", mult: 35.0 },
    { weight: 1, kind: "multiplier", mult: 71.1 },
  ],
  hard: [
    { weight: 800, kind: "exp", mult: 0 },
    { weight: 65, kind: "multiplier", mult: 2.45 },
    { weight: 48, kind: "multiplier", mult: 3.6 },
    { weight: 35, kind: "multiplier", mult: 5.95 },
    { weight: 24, kind: "multiplier", mult: 9.4 },
    { weight: 15, kind: "multiplier", mult: 16.85 },
    { weight: 8, kind: "multiplier", mult: 32.5 },
    { weight: 4, kind: "multiplier", mult: 65.85 },
    { weight: 1, kind: "multiplier", mult: 120.0 },
  ],
};

const DECORATIVE_MULTIPLIERS: Record<Difficulty, number[]> = {
  easy: [1.06, 1.15, 1.46, 1.94, 2.38, 3.15, 5.36, 5.81, 6.23, 12.5],
  medium: [1.4, 1.92, 2.66, 3.8, 5.81, 8.03, 16.0, 35.0, 71.1],
  hard: [2.45, 3.6, 5.95, 9.4, 16.85, 32.5, 65.85, 120.0],
};

const LIVE_TICKER_POOL: Array<{ player: string; multiplier: number }> = [
  { player: "Kirill990", multiplier: 16.0 },
  { player: "S14c14", multiplier: 18.8 },
  { player: "stib6c", multiplier: 65.85 },
  { player: "vugro1991", multiplier: 43.35 },
  { player: "2Qrt7r7", multiplier: 52.72 },
  { player: "5k4seym2...", multiplier: 11.49 },
  { player: "Poovi", multiplier: 16.85 },
  { player: "DarKing255", multiplier: 24.4 },
  { player: "MoshiStar", multiplier: 19.2 },
];

const LIVE_NAMES = [
  "NaturalDalim1766",
  "Kirill990",
  "S14c14",
  "stib6c",
  "vugro1991",
  "Poovi",
  "ZanzibarPro",
  "ArushaKing",
  "TangaSpin",
];

const WHEEL_SEGMENTS = 16;
const SEGMENT_DEG = 360 / WHEEL_SEGMENTS; // 22.5deg per radial wedge

function drawDemoOutcome(difficulty: Difficulty): WheelOutcome {
  const table = DEMO_TABLES[difficulty];
  const totalWeight = table.reduce((acc, r) => acc + r.weight, 0);
  const rand = Math.random() * totalWeight;
  let cursor = 0;
  for (const row of table) {
    cursor += row.weight;
    if (rand < cursor) {
      if (row.kind === "exp") {
        return { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
      }
      return {
        kind: "multiplier",
        multiplier: row.mult,
        expGain: 0,
        label: `x${row.mult.toFixed(2)}`,
      };
    }
  }
  return { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
}

function buildCircularWheel(
  difficulty: Difficulty,
  targetIdx?: number,
  targetOutcome?: WheelOutcome
): WheelOutcome[] {
  const mults = DECORATIVE_MULTIPLIERS[difficulty];
  const wheel: WheelOutcome[] = [];
  for (let i = 0; i < WHEEL_SEGMENTS; i++) {
    if (i % 2 === 0) {
      wheel.push({ kind: "exp", multiplier: 0, expGain: 20, label: "20exp" });
    } else {
      const m = mults[i % mults.length];
      wheel.push({
        kind: "multiplier",
        multiplier: m,
        expGain: 0,
        label: `x${m >= 100 ? m.toFixed(0) : m.toFixed(2)}`,
      });
    }
  }
  if (targetIdx !== undefined && targetOutcome) {
    const idx = ((targetIdx % WHEEL_SEGMENTS) + WHEEL_SEGMENTS) % WHEEL_SEGMENTS;
    const prevIdx = (idx - 1 + WHEEL_SEGMENTS) % WHEEL_SEGMENTS;
    const nextIdx = (idx + 1) % WHEEL_SEGMENTS;
    wheel[idx] = targetOutcome;
    if (targetOutcome.kind === "exp") {
      const mL = mults[Math.floor(Math.random() * mults.length)];
      const mR = mults[Math.floor(Math.random() * mults.length)];
      wheel[prevIdx] = { kind: "multiplier", multiplier: mL, expGain: 0, label: `x${mL.toFixed(2)}` };
      wheel[nextIdx] = { kind: "multiplier", multiplier: mR, expGain: 0, label: `x${mR.toFixed(2)}` };
    } else {
      wheel[prevIdx] = { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
      wheel[nextIdx] = { kind: "exp", multiplier: 0, expGain: 20, label: "20exp" };
    }
  }
  return wheel;
}

function getMultiplierColorClass(mult: number): string {
  if (mult >= 20) return "text-[#FACC15] drop-shadow-[0_0_12px_rgba(250,204,21,0.45)]";
  if (mult >= 5) return "text-[#D96BFF] drop-shadow-[0_0_12px_rgba(217,107,255,0.45)]";
  return "text-[#38D6FF] drop-shadow-[0_0_10px_rgba(56,214,255,0.4)]";
}

function getPillStyle(pill: RecentPill): string {
  if (pill.kind === "exp") {
    return "bg-[#123142] text-[#D7ECF7] border border-white/10";
  }
  if (pill.multiplier >= 10) {
    return "bg-[#5B3D12] text-[#FDE047] border border-[#FACC15]/30";
  }
  if (pill.multiplier >= 4) {
    return "bg-[#43235C] text-[#F0ABFC] border border-[#D96BFF]/30";
  }
  return "bg-[#154A63] text-[#7CE6FF] border border-[#38D6FF]/30";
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

function formatMoney(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function CashGirlsGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: CashGirlsGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const currencyBadge = getCurrencyShortBadge(currency);
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">(user ? "real" : "demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user ? Number(user.wallet.balance) : 0
  );

  const [stakeInput, setStakeInput] = useState<string>(cfg.defaultStake.toFixed(2));
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [betType, setBetType] = useState<BetType>("manual");
  const [autoRounds, setAutoRounds] = useState<number>(10);
  const [autoRunning, setAutoRunning] = useState(false);
  const autoRunningRef = useRef(false);
  const autoRemainingRef = useRef(0);

  const [level, setLevel] = useState(1);
  const [exp, setExp] = useState(20); // 0..100 per level
  const [floatingExpId, setFloatingExpId] = useState(0);
  const [newLookBanner, setNewLookBanner] = useState<string | null>(null);

  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelSlots, setWheelSlots] = useState<WheelOutcome[]>(() =>
    buildCircularWheel("easy")
  );
  const [wheelRotationDeg, setWheelRotationDeg] = useState<number>(0);
  const [pointedSlotIdx, setPointedSlotIdx] = useState<number>(0);
  const [rewardHighlighted, setRewardHighlighted] = useState<boolean>(false);
  const wheelTurnCountRef = useRef<number>(0);

  const [recentPills, setRecentPills] = useState<RecentPill[]>([
    { id: "init-1", kind: "exp", label: "20exp", multiplier: 0 },
    { id: "init-2", kind: "multiplier", label: "x1.15", multiplier: 1.15 },
    { id: "init-3", kind: "exp", label: "20exp", multiplier: 0 },
  ]);

  const [winToast, setWinToast] = useState<WinToastState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Floating live wins ticker on left side of stage
  const [tickerEntries, setTickerEntries] = useState<TickerEntry[]>(() => [
    { id: "t-1", player: "Kirill990", multiplier: 16.0 },
    { id: "t-2", player: "S14c14", multiplier: 18.8 },
    { id: "t-3", player: "stib6c", multiplier: 65.85 },
  ]);

  // Collapsible Bet history
  const [historyOpen, setHistoryOpen] = useState(true);
  const [desktopHistoryOpen, setDesktopHistoryOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState<number>(10);
  const [historyTab, setHistoryTab] = useState<HistoryTab>("live");
  const [onlineCount, setOnlineCount] = useState(37);
  const [liveHistory, setLiveHistory] = useState<HistoryRow[]>(() => [
    { id: "lh-1", player: "NaturalDalim1766", bet: 272.2, multiplier: null, win: null },
    { id: "lh-2", player: "NaturalDalim1766", bet: 272.2, multiplier: 1.94, win: 527.93 },
    { id: "lh-3", player: "NaturalDalim1766", bet: 272.2, multiplier: null, win: null },
    { id: "lh-4", player: "Kirill990", bet: 1300.0, multiplier: 5.81, win: 7553.0 },
    { id: "lh-5", player: "S14c14", bet: 500.0, multiplier: null, win: null },
    { id: "lh-6", player: "Poovi", bet: 1000.0, multiplier: 2.38, win: 2380.0 },
  ]);
  const [myHistory, setMyHistory] = useState<HistoryRow[]>([]);

  const spinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lookTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (user) {
      setLiveBalance(Number(user.wallet.balance));
    }
  }, [user]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStakeInput(cfg.defaultStake.toFixed(2));
  }, [cfg.demoStart, cfg.defaultStake]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      autoRunningRef.current = false;
      if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      if (lookTimeoutRef.current) clearTimeout(lookTimeoutRef.current);
    };
  }, []);

  // Rotate floating live wins ticker & ambient live history rows while playing
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      const pick =
        LIVE_TICKER_POOL[Math.floor(Math.random() * LIVE_TICKER_POOL.length)];
      setTickerEntries((prev) => [
        ...prev.slice(-2),
        {
          id: `t-${Date.now()}-${Math.random()}`,
          player: pick.player,
          multiplier: pick.multiplier,
        },
      ]);

      setOnlineCount((c) => Math.max(28, Math.min(64, c + (Math.random() > 0.5 ? 1 : -1))));

      const name = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const sampleBet = [272.2, 500, 1300, 2600, 5000][Math.floor(Math.random() * 5)];
      const won = Math.random() < 0.44;
      const mult = won
        ? [1.15, 1.46, 1.94, 2.38, 5.36, 6.23][Math.floor(Math.random() * 6)]
        : null;
      setLiveHistory((prev) => [
        {
          id: `lh-${Date.now()}-${Math.random()}`,
          player: name,
          bet: sampleBet,
          multiplier: mult,
          win: mult ? Number((sampleBet * mult).toFixed(2)) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3400);

    return () => clearInterval(interval);
  }, [stage]);

  // Subtle Web Audio chime
  const playTone = useCallback(
    (type: "spin" | "win" | "exp" | "levelup") => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === "spin") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(280, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.14);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
          osc.start();
          osc.stop(ctx.currentTime + 0.16);
        } else if (type === "win") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08);
          osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.16);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        } else if (type === "levelup") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(587.33, ctx.currentTime);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
          osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.22);
          gain.gain.setValueAtTime(0.09, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
          osc.start();
          osc.stop(ctx.currentTime + 0.45);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(410, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.14);
          gain.gain.setValueAtTime(0.045, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
          osc.start();
          osc.stop(ctx.currentTime + 0.16);
        }
      } catch {
        // Ignore audio errors
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const activeLook = LEVEL_LOOKS[(level - 1) % LEVEL_LOOKS.length];

  const topHistory = useMemo(() => {
    const combined = [...myHistory, ...liveHistory].filter(
      (r) => r.win !== null && r.multiplier !== null
    );
    return combined
      .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
      .slice(0, 15);
  }, [myHistory, liveHistory]);

  const stopAuto = useCallback(() => {
    autoRunningRef.current = false;
    autoRemainingRef.current = 0;
    setAutoRunning(false);
  }, []);

  const handleStakeAdjust = (action: "half" | "double" | "max") => {
    const parsed = parseFloat(stakeInput);
    const current = Number.isFinite(parsed) && parsed > 0 ? parsed : cfg.defaultStake;
    let next = current;
    if (action === "half") next = Math.max(cfg.min, current / 2);
    if (action === "double") next = Math.min(cfg.max, current * 2);
    if (action === "max") next = Math.max(cfg.min, Math.min(cfg.max, displayedBalance));
    setStakeInput(next.toFixed(2));
  };

  const executeSingleSpin = useCallback(async (): Promise<boolean> => {
    setErrorMsg(null);
    const stake = parseFloat(stakeInput);
    if (!Number.isFinite(stake) || stake < cfg.min || stake > cfg.max) {
      setErrorMsg(
        `Stake must be between ${currency} ${cfg.min.toLocaleString()} and ${currency} ${cfg.max.toLocaleString()}.`
      );
      return false;
    }

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return false;
      }
      if (liveBalance < stake) {
        setErrorMsg("Insufficient balance. Please deposit or switch to Demo mode.");
        return false;
      }
    } else if (demoBalance < stake) {
      setErrorMsg("Insufficient demo balance. Resetting demo credits...");
      setDemoBalance(cfg.demoStart);
      return false;
    }

    setIsSpinning(true);
    setWinToast(null);
    playTone("spin");

    let outcome: WheelOutcome;
    let payout = 0;
    let nextBalance = displayedBalance;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/cash-girls", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stake, difficulty }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Bet failed. Please try again.");
          setIsSpinning(false);
          return false;
        }
        outcome = data.outcome as WheelOutcome;
        payout = Number(data.payout ?? 0);
        nextBalance = Number(data.balance ?? liveBalance);
        // Immediately show stake deducted while wheel spins
        setLiveBalance(Math.max(0, liveBalance - stake));
      } catch {
        setErrorMsg("Network error. Please try again.");
        setIsSpinning(false);
        return false;
      }
    } else {
      outcome = drawDemoOutcome(difficulty);
      payout =
        outcome.kind === "multiplier"
          ? Number((stake * outcome.multiplier).toFixed(2))
          : 0;
      const afterStake = Math.max(0, demoBalance - stake);
      nextBalance = Number((afterStake + payout).toFixed(2));
      setDemoBalance(afterStake);
    }

    // Pick target radial wedge on the 16-segment circular wheel & guarantee 3+ full smooth rotations EVERY spin
    const stepAdvance = 5 + Math.floor(Math.random() * 6);
    const nextSlotIdx = (pointedSlotIdx + stepAdvance) % WHEEL_SEGMENTS;
    const nextWheel = buildCircularWheel(difficulty, nextSlotIdx, outcome);
    setRewardHighlighted(false);
    setWheelSlots(nextWheel);
    setPointedSlotIdx(nextSlotIdx);

    wheelTurnCountRef.current += 3;
    const targetDeg = -(wheelTurnCountRef.current * 360 + nextSlotIdx * SEGMENT_DEG);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setWheelRotationDeg(targetDeg);
      });
    });

    await new Promise<void>((resolve) => {
      spinTimeoutRef.current = setTimeout(() => {
        setRewardHighlighted(true);
        // Settle UI after spin finishes
        if (playMode === "real") {
          setLiveBalance(nextBalance);
          void refreshUser();
        } else {
          setDemoBalance(nextBalance);
        }

        const pill: RecentPill = {
          id: `p-${Date.now()}-${Math.random()}`,
          kind: outcome.kind,
          label: outcome.label,
          multiplier: outcome.multiplier,
        };
        setRecentPills((prev) => [pill, ...prev.slice(0, 11)]);

        const playerLabel =
          user?.email?.split("@")[0] ||
          "You";
        const newRow: HistoryRow = {
          id: `my-${Date.now()}-${Math.random()}`,
          player: playerLabel,
          bet: stake,
          multiplier: outcome.kind === "multiplier" ? outcome.multiplier : null,
          win: payout > 0 ? payout : null,
        };
        setMyHistory((prev) => [newRow, ...prev.slice(0, 29)]);
        setLiveHistory((prev) => [newRow, ...prev.slice(0, 24)]);

        if (outcome.kind === "multiplier" && payout > 0) {
          playTone("win");
          setWinToast({
            id: Date.now(),
            payout,
            multiplier: outcome.multiplier,
          });
          if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
          toastTimeoutRef.current = setTimeout(() => {
            setWinToast(null);
          }, 2600);
        } else {
          // 20exp gain
          setFloatingExpId(Date.now());
          setExp((prevExp) => {
            const nextExp = prevExp + outcome.expGain;
            if (nextExp >= 100) {
              playTone("levelup");
              setLevel((prevLvl) => {
                const nextLvl = prevLvl + 1;
                const unlocked = LEVEL_LOOKS[(nextLvl - 1) % LEVEL_LOOKS.length];
                setNewLookBanner(`Level ${nextLvl} · ${unlocked.name} unlocked!`);
                if (lookTimeoutRef.current) clearTimeout(lookTimeoutRef.current);
                lookTimeoutRef.current = setTimeout(() => setNewLookBanner(null), 3000);
                return nextLvl;
              });
              return nextExp - 100;
            }
            playTone("exp");
            return nextExp;
          });
        }

        setIsSpinning(false);
        resolve();
      }, 1550);
    });

    return true;
  }, [
    stakeInput,
    cfg.min,
    cfg.max,
    cfg.demoStart,
    currency,
    playMode,
    user,
    liveBalance,
    demoBalance,
    displayedBalance,
    difficulty,
    pointedSlotIdx,
    openAuthModal,
    playTone,
    refreshUser,
  ]);

  const handleBetClick = async () => {
    if (betType === "auto") {
      if (autoRunningRef.current) {
        stopAuto();
        return;
      }
      autoRunningRef.current = true;
      autoRemainingRef.current = autoRounds;
      setAutoRunning(true);

      while (autoRunningRef.current && autoRemainingRef.current > 0) {
        const ok = await executeSingleSpin();
        if (!ok) {
          stopAuto();
          break;
        }
        if (autoRounds < 9999) {
          autoRemainingRef.current -= 1;
        }
        if (!autoRunningRef.current || autoRemainingRef.current <= 0) {
          stopAuto();
          break;
        }
        await new Promise((r) => setTimeout(r, 420));
      }
      return;
    }

    if (isSpinning) return;
    await executeSingleSpin();
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleStartGame = (mode: "real" | "demo") => {
    if (mode === "real" && !user) {
      openAuthModal("login");
      return;
    }
    setPlayMode(mode);
    setStage("playing");
  };

  const handleDifficultyChange = (next: Difficulty) => {
    if (isSpinning) return;
    setDifficulty(next);
    setRewardHighlighted(false);
    setWheelSlots(buildCircularWheel(next));
    setPointedSlotIdx(0);
    setWheelRotationDeg(-(wheelTurnCountRef.current * 360));
  };

  // =========================================================================
  // STAGE 1: PRELAUNCH (Mobile Draft-Grid Card + Desktop Blurred Theater)
  // =========================================================================
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        {/* Desktop Blurred Theater Prelaunch */}
        <DesktopGamePrelaunch
          title="Cash Girls"
          description="1win Games · Spin the wheel for instant multipliers or 20exp to unlock new VIP looks"
          coverSrc="/games/cash-girls.jpg"
          currency={currency}
          isDemoMode={playMode === "demo"}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          onBack={onClose}
          onToggleDemo={() => setPlayMode((m) => (m === "demo" ? "real" : "demo"))}
          onShare={() => void handleShare()}
          onToggleFavorite={onToggleFavorite}
          onToggleFullscreen={() => setFullscreen((f) => !f)}
          onPlayReal={() => handleStartGame("real")}
          onPlayDemo={() => handleStartGame("demo")}
        />

        <MobileGamePrelaunch
          title="Cash Girls"
          coverSrc="/games/cash-girls.jpg"
          currency={currency}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          onBack={onClose}
          onShare={() => void handleShare()}
          onToggleFavorite={onToggleFavorite}
          onToggleFullscreen={() => setFullscreen((v) => !v)}
          onPlayReal={() => handleStartGame("real")}
          onPlayDemo={() => handleStartGame("demo")}
        />
      </div>
    );
  }

  // =========================================================================
  // STAGE 2: LIVE GAMEPLAY (Petrol-Navy #081A24 Theme)
  // =========================================================================
  const historyRows =
    historyTab === "live"
      ? liveHistory
      : historyTab === "my"
      ? myHistory
      : topHistory;

  return (
    <div
      className={cn(
        "w-full bg-[#081A24] text-white lg:bg-transparent",
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-[#081A24] p-4"
          : "fixed inset-0 z-50 overflow-y-auto lg:static lg:z-auto lg:overflow-visible"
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
                stopAuto();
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
                  if (isSpinning || autoRunning) return;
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
              onClick={() => void handleShare()}
              aria-label="Share Cash Girls"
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
                aria-label="Bookmark Cash Girls"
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
              onClick={() => setFullscreen((f) => !f)}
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

        {/* Main 2-Column Petrol-Teal Cash Girls Theater */}
        <div
          className={cn(
            "grid grid-cols-[318px_1fr] overflow-hidden bg-[#081A24] xl:grid-cols-[336px_1fr]",
            !fullscreen &&
              "min-h-[590px] rounded-2xl border border-white/[0.07] shadow-2xl"
          )}
        >
          {/* LEFT CONTROL SIDEBAR */}
          <div className="flex flex-col justify-between border-r border-white/[0.06] bg-[#112A38] p-4">
            <div className="space-y-4">
              {/* Balance + Settings / Mute */}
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
                    <span>{formatMoney(displayedBalance)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRulesOpen(true)}
                    aria-label="Game rules"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A394A] text-[#CFE2EC] hover:bg-[#234A60] hover:text-white"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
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
                </div>
              </div>

              {/* Manual mode | Auto Toggle */}
              <div className="grid grid-cols-2 rounded-lg bg-[#0A202C] p-1">
                <button
                  type="button"
                  onClick={() => {
                    stopAuto();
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
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">
                  Bet amount
                </p>
                <div className="flex h-11 items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0A202C] p-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5">
                    <CoinBadge badge={currencyBadge} className="h-4.5 w-4.5 text-[6.5px]" />
                    <input
                      type="number"
                      step="any"
                      value={stakeInput}
                      disabled={isSpinning || autoRunning}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-extrabold text-white tabular-nums outline-none disabled:opacity-65"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isSpinning || autoRunning}
                    onClick={() => handleStakeAdjust("half")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    disabled={isSpinning || autoRunning}
                    onClick={() => handleStakeAdjust("double")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    X2
                  </button>
                  <button
                    type="button"
                    disabled={isSpinning || autoRunning}
                    onClick={() => handleStakeAdjust("max")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Difficulty Dropdown */}
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">
                  Difficulty
                </p>
                <div className="relative">
                  <select
                    value={difficulty}
                    disabled={isSpinning || autoRunning}
                    onChange={(e) =>
                      handleDifficultyChange(e.target.value as Difficulty)
                    }
                    className="h-11 w-full appearance-none rounded-lg border border-white/[0.06] bg-[#0A202C] pr-9 pl-3.5 text-xs font-bold text-white outline-none focus:border-[#0075FF] disabled:opacity-60"
                  >
                    <option value="easy" className="bg-[#0A202C] text-white">
                      Easy
                    </option>
                    <option value="medium" className="bg-[#0A202C] text-white">
                      Medium
                    </option>
                    <option value="hard" className="bg-[#0A202C] text-white">
                      Hard
                    </option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#8EA8B8]" />
                </div>
              </div>

              {betType === "auto" && (
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "10", val: 10 },
                    { label: "25", val: 25 },
                    { label: "50", val: 50 },
                    { label: "∞", val: 9999 },
                  ].map((opt) => (
                    <button
                      key={`dt-ar-${opt.label}`}
                      type="button"
                      disabled={autoRunning}
                      onClick={() => setAutoRounds(opt.val)}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-bold transition",
                        autoRounds === opt.val
                          ? "bg-[#0075FF] text-white"
                          : "bg-[#0A202C] text-[#7D9BB0] hover:text-white"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Primary Blue Bet Button */}
              <button
                type="button"
                onClick={() => void handleBetClick()}
                disabled={betType === "manual" && isSpinning}
                className={cn(
                  "flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition active:scale-[0.99]",
                  autoRunning
                    ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C]"
                    : "bg-[#0075FF] hover:bg-[#1A88FF]",
                  betType === "manual" && isSpinning && "cursor-wait opacity-85"
                )}
              >
                {autoRunning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Stop Auto
                  </>
                ) : isSpinning ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : betType === "auto" ? (
                  "Start Auto"
                ) : (
                  "Bet"
                )}
              </button>
            </div>

            {/* Bottom Left Panel Footer: CASH GIRLS + Provably Fair protected */}
            <div className="mt-6 flex items-center justify-between pt-3">
              <span className="text-xs font-black tracking-[0.06em] text-[#7D9BB0]">
                CASH GIRLS
              </span>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7D9BB0] hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-white" />
                <span>
                  <strong className="font-semibold text-white">
                    Provably Fair
                  </strong>{" "}
                  protected
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT STAGE + BOTTOM BET HISTORY */}
          <div className="relative flex min-w-0 flex-col justify-between gap-3 p-4">
            {/* Full-Width Emerald-Teal Character & Curved Wheel Stage */}
            <div
              className="relative flex min-h-[470px] flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.06] shadow-xl"
              style={{
                background:
                  "radial-gradient(ellipse 68% 60% at 54% 52%, #245B55 0%, #153E3A 54%, #0B2524 100%)",
              }}
            >
              {/* Top Unobstructed Progress Bar + Level Label */}
              <div className="relative z-20 px-4 pt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/35">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#35E67A] shadow-[0_0_10px_rgba(53,230,122,0.55)] transition-all duration-500"
                    style={{ width: `${Math.max(4, Math.min(100, exp))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                  <div className="flex items-center gap-2">
                    <span className="text-white">Level {level}</span>
                    <span className="text-[#8FC6BE]">
                      {activeLook.character} · {activeLook.lookType}
                    </span>
                    <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold text-[#35E67A] tabular-nums">
                      {exp}/100 EXP
                    </span>
                    {floatingExpId > 0 && (
                      <span
                        key={`dt-fexp-${floatingExpId}`}
                        className="animate-in fade-in zoom-in-95 rounded bg-[#1E9E7A]/30 px-1.5 py-0.5 text-[10px] font-black text-[#35E67A]"
                      >
                        +20 EXP
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {newLookBanner && (
                      <span className="inline-flex items-center gap-1 text-[#35E67A]">
                        <Sparkles className="h-3 w-3" />
                        {newLookBanner}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[#99C8C1]">
                      <ArrowRight className="h-3 w-3" />
                      {activeLook.nextLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Floating Win Toast */}
              {winToast && (
                <div
                  key={`dt-wt-${winToast.id}`}
                  className="absolute top-14 left-1/2 z-30 w-full max-w-sm -translate-x-1/2 animate-in fade-in slide-in-from-top-2 duration-200"
                >
                  <div className="rounded-2xl bg-white px-4 py-3 text-[#0B1E2B] shadow-2xl">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 shrink-0 fill-[#22C55E] text-white" />
                        <span className="text-sm font-black text-[#0B1E2B]">
                          Win!
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setWinToast(null)}
                        className="rounded-lg p-0.5 text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 pl-7 text-xs font-semibold text-[#1B3344]">
                      <CoinBadge badge={currencyBadge} className="h-4 w-4" />
                      <span>
                        <strong className="font-black tabular-nums">
                          {formatMoney(winToast.payout)}
                        </strong>{" "}
                        has been credited to your account
                      </span>
                    </div>
                    <div className="mt-0.5 pl-7 text-xs font-semibold text-[#5E7485]">
                      Payout multiplier{" "}
                      <span className="font-black text-[#12A16C]">
                        x{winToast.multiplier.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Left Floating Fading Live Wins Pills (exact match to screenshot) */}
              <div
                className="pointer-events-none absolute bottom-[92px] left-5 z-20 flex flex-col gap-1.5"
                style={{
                  maskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 35%, black 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 35%, black 100%)",
                }}
              >
                {tickerEntries.map((item, idx) => (
                  <div
                    key={`dt-tk-${item.id}`}
                    className={cn(
                      "inline-flex w-fit items-center gap-2 rounded-lg bg-[#1C554E]/75 px-3 py-1 text-[11px] font-bold backdrop-blur-xs transition-opacity duration-500",
                      idx === 0
                        ? "text-white/45"
                        : idx === 1
                        ? "text-white/75"
                        : "text-white"
                    )}
                  >
                    <span className="max-w-[92px] truncate">{item.player}</span>
                    <span className="shrink-0 font-black text-[#5EF2BE] tabular-nums">
                      x {item.multiplier.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Centered Transparent PNG Character Portrait */}
              <div className="relative flex flex-1 items-end justify-center overflow-hidden">
                <img
                  key={`dt-img-${activeLook.image}`}
                  src={activeLook.image}
                  alt={`Cash Girls - ${activeLook.name}`}
                  className={cn(
                    "animate-in fade-in zoom-in-95 relative z-[5] mb-[48px] h-[360px] w-auto max-w-none select-none object-contain transition-transform duration-500 xl:h-[385px]",
                    isSpinning && "scale-[1.02]"
                  )}
                />

                {/* Translucent Curved Circular Rotating Wheel at Bottom */}
                <div className="absolute inset-x-0 bottom-0 z-20 h-[106px] overflow-hidden">
                  {/* Top-Center Pointer Arrow */}
                  <div className="pointer-events-none absolute top-0 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
                    <div className="h-0 w-0 border-x-[8px] border-t-[11px] border-x-transparent border-t-white/90 drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]" />
                  </div>

                  {/* Soft Edge Fades */}
                  <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-24 bg-gradient-to-r from-[#0D2A28] to-transparent" />
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-24 bg-gradient-to-l from-[#0D2A28] to-transparent" />

                  <div className="absolute top-[8px] left-1/2 -ml-[460px] h-[920px] w-[920px]">
                    <div
                      className="relative h-full w-full rounded-full border-2 border-white/25 bg-gradient-to-b from-white/15 via-[#2C6861]/60 to-[#0C2624]/80 backdrop-blur-sm shadow-[0_-12px_36px_rgba(0,0,0,0.28)] will-change-transform"
                      style={{
                        transform: `rotate(${wheelRotationDeg}deg)`,
                        transition:
                          "transform 1.52s cubic-bezier(0.12, 0.88, 0.18, 1)",
                      }}
                    >
                      {wheelSlots.map((slot, i) => {
                        const angle = i * SEGMENT_DEG;
                        const isPointedWinner =
                          !isSpinning &&
                          rewardHighlighted &&
                          i === pointedSlotIdx;
                        return (
                          <div
                            key={`dt-seg-${i}`}
                            className="pointer-events-none absolute top-0 left-1/2 -ml-[68px] flex h-[86px] w-[136px] flex-col items-center justify-center select-none"
                            style={{
                              transformOrigin: "68px 460px",
                              transform: `rotate(${angle}deg)`,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="absolute top-0 -left-[1px] h-[76px] w-[1px] bg-gradient-to-b from-white/20 via-white/10 to-transparent"
                            />
                            <span
                              className={cn(
                                "rounded-xl px-3 py-0.5 font-black tracking-tight tabular-nums transition-all duration-300",
                                isPointedWinner
                                  ? "scale-110 bg-white/15 text-[30px] ring-1 ring-white/50"
                                  : "text-[26px] opacity-85",
                                slot.kind === "exp"
                                  ? "text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.25)]"
                                  : getMultiplierColorClass(slot.multiplier)
                              )}
                            >
                              {slot.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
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
                      <span className="tabular-nums opacity-90">
                        {onlineCount}
                      </span>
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
                      setHistoryLimit((l) =>
                        l === 10 ? 20 : l === 20 ? 30 : 10
                      )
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
                    {historyRows.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#7CA0B5]">
                        No bets yet. Place your first spin!
                      </div>
                    ) : (
                      historyRows.slice(0, historyLimit).map((row) => (
                        <div
                          key={`dt-cg-${row.id}`}
                          className="grid grid-cols-[1.2fr_0.8fr_0.8fr] items-center text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[#8EA8B8]">
                              {row.player}
                            </span>
                            <span className="ml-2 font-bold text-[#DCEBF4] tabular-nums">
                              {formatMoney(row.bet)}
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
                                {formatMoney(row.win)}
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
              src="/games/cash-girls.jpg"
              alt="Cash Girls"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Cash Girls</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Cash Girls by 1win Games: spin the wheel for multipliers and unlock new looks.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Outer App Header (< Back | TSh In play v | Blue Wallet | Bookmark) */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-[#081A24]/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => {
            stopAuto();
            onClose();
          }}
          className="inline-flex items-center gap-1 text-sm font-bold text-[#E6F2F8]"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (playMode === "demo") {
                if (!user) {
                  openAuthModal("login");
                } else {
                  setPlayMode("real");
                }
              } else {
                setPlayMode("demo");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E2736] px-2.5 py-1.5 text-xs font-bold text-white ring-1 ring-white/10"
          >
            <CoinBadge badge={currencyBadge} className="h-4 w-4" />
            <span>{playMode === "real" ? "In play" : "Demo"}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
          </button>

          <button
            type="button"
            onClick={() => (user ? openDepositModal() : openAuthModal("login"))}
            className="flex h-8 w-10 items-center justify-center rounded-xl bg-[#0075FF] text-white shadow-md shadow-[#0075FF]/30"
            aria-label="Deposit"
          >
            <Wallet className="h-4 w-4" />
          </button>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E2736] text-[#CFE2EC] ring-1 ring-white/10"
              aria-label="Bookmark"
            >
              <Bookmark
                className={cn(
                  "h-4 w-4",
                  isFavorite && "fill-[#FACC15] text-[#FACC15]"
                )}
              />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Container (Mobile Only) */}
      <div className="mx-auto max-w-5xl px-3 pt-3 pb-24 lg:hidden">
        {/* LEFT COLUMN (Mobile top): Balance + Pills + Level Bar + Character & Curved Wheel Stage */}
        <div className="space-y-2.5">
          {/* Balance Row */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs">
              <Wallet className="h-3.5 w-3.5 text-[#7CA0B5]" />
              <span className="font-semibold text-[#8EA8B8]">Balance</span>
              <CoinBadge badge={currencyBadge} className="h-4 w-4" />
              <span className="text-sm font-black tracking-tight text-white tabular-nums">
                {formatMoney(displayedBalance)}
              </span>
            </div>
            {playMode === "demo" && (
              <button
                type="button"
                onClick={() => setDemoBalance(cfg.demoStart)}
                className="rounded-lg bg-[#102B3B] px-2 py-0.5 text-[10px] font-bold text-[#7CE6FF] hover:bg-[#16384C]"
              >
                Reset Demo
              </button>
            )}
          </div>

          {/* Recent Outcomes Pill Strip */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {recentPills.map((pill) => (
              <span
                key={pill.id}
                className={cn(
                  "shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold tabular-nums",
                  getPillStyle(pill)
                )}
              >
                {pill.label}
              </span>
            ))}
          </div>

          {/* Dedicated Clean Level & EXP Progression Panel (Unobstructed Character View) */}
          <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-[#0B202C] px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <div className="flex items-center gap-1.5">
                <span className="text-white">
                  Level {level} · {activeLook.character}
                </span>
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase",
                    activeLook.lookType === "New Look"
                      ? "bg-[#1E9E7A]/25 text-[#35E67A] ring-1 ring-[#35E67A]/35"
                      : "bg-[#153649] text-[#9BC0D6]"
                  )}
                >
                  {activeLook.lookType}
                </span>
              </div>

              <div className="flex items-center gap-1.5 tabular-nums">
                {floatingExpId > 0 && (
                  <span
                    key={floatingExpId}
                    className="animate-in fade-in zoom-in-95 rounded-md bg-[#1E9E7A]/25 px-1.5 py-0.5 text-[10px] font-black text-[#35E67A]"
                  >
                    +20 EXP
                  </span>
                )}
                <span className="text-[#8EA8B8]">{exp} / 100 EXP</span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#122E3D]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1E9E7A] via-[#27C986] to-[#35E67A] shadow-[0_0_10px_rgba(53,230,122,0.5)] transition-all duration-500"
                style={{ width: `${Math.max(4, Math.min(100, exp))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[10.5px] font-bold">
              {newLookBanner ? (
                <span className="inline-flex items-center gap-1 text-[#35E67A]">
                  <Sparkles className="h-3 w-3" />
                  {newLookBanner}
                </span>
              ) : (
                <span className="text-[#6F95AA]">{activeLook.name}</span>
              )}
              <span className="inline-flex items-center gap-1 text-[#7CE6FF]">
                <ArrowRight className="h-3 w-3" />
                {activeLook.nextLabel}
              </span>
            </div>
          </div>

          {/* CENTRAL STAGE: Unobstructed Character Showcase + Live Ticker + Curved 3D Wheel */}
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0B222E] shadow-2xl">
            {/* Soft Studio Radial Spotlight */}
            <div
              className={cn(
                "pointer-events-none absolute inset-0 bg-radial from-cyan-400/15 via-transparent to-transparent transition-all duration-700",
                activeLook.accent
              )}
            />

            {/* Floating Win! Toast */}
            {winToast && (
              <div
                key={winToast.id}
                className="absolute inset-x-3 top-3 z-30 animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <div className="rounded-2xl bg-white px-4 py-3 text-[#0B1E2B] shadow-2xl">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 shrink-0 fill-[#22C55E] text-white" />
                      <span className="text-sm font-black text-[#0B1E2B]">Win!</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWinToast(null)}
                      className="rounded-lg p-0.5 text-slate-400 hover:text-slate-700"
                      aria-label="Close"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 pl-7 text-xs font-semibold text-[#1B3344]">
                    <CoinBadge badge={currencyBadge} className="h-4 w-4" />
                    <span>
                      <strong className="font-black tabular-nums">
                        {formatMoney(winToast.payout)}
                      </strong>{" "}
                      has been credited to your account
                    </span>
                  </div>
                  <div className="mt-1 pl-7 text-xs font-semibold text-[#5E7485]">
                    Payout multiplier{" "}
                    <span className="font-black text-[#12A16C]">
                      x{winToast.multiplier.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Character Showcase Area */}
            <div className="relative flex h-[320px] items-end justify-center overflow-hidden sm:h-[360px]">
              {/* Left Fading Live Wins Ticker — tight compact spacing between name & odds */}
              <div
                className="pointer-events-none absolute bottom-[100px] left-3 z-10 flex w-fit flex-col gap-1 text-[11px] font-bold"
                style={{
                  maskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.7) 35%, black 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.7) 35%, black 100%)",
                }}
              >
                {tickerEntries.map((item, idx) => (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-center gap-2 transition-opacity duration-500",
                      idx === 0
                        ? "text-[#8EA8B8]/55"
                        : idx === 1
                        ? "text-[#B5D0E0]/85"
                        : "text-white"
                    )}
                  >
                    <span className="max-w-[92px] truncate">{item.player}</span>
                    <span className="shrink-0 font-black text-[#7CE6FF] tabular-nums">
                      x{item.multiplier.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Crisp Transparent PNG Character Portrait (Unobstructed + Smooth Look Transition) */}
              <img
                key={activeLook.image}
                src={activeLook.image}
                alt={`Cash Girls - ${activeLook.name}`}
                className={cn(
                  "animate-in fade-in zoom-in-95 relative z-[5] mb-[32px] h-[278px] w-auto max-w-none select-none object-contain transition-transform duration-500 sm:h-[312px]",
                  isSpinning && "scale-[1.02]"
                )}
              />

              {/* TRUE ROTATING CIRCULAR 3D CURVED WHEEL WITH CENTER POINTER */}
              <div className="absolute inset-x-0 bottom-0 z-20 h-[98px] overflow-hidden">
                {/* Glowing Top-Center Pointer Arrow (▼) pointing directly at the winning reward */}
                <div className="pointer-events-none absolute top-0 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
                  <div className="h-0 w-0 border-x-[8px] border-t-[11px] border-x-transparent border-t-[#7CE6FF] drop-shadow-[0_0_10px_rgba(124,230,255,0.95)]" />
                </div>

                {/* Left & Right Curved Depth Vignettes */}
                <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-16 bg-gradient-to-r from-[#091F2B] via-[#091F2B]/75 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 bg-gradient-to-l from-[#091F2B] via-[#091F2B]/75 to-transparent" />

                {/* Large Circular Rotating Wheel Disc (740px diameter — dead-center under pointer!) */}
                <div className="absolute top-[7px] left-1/2 -ml-[370px] h-[740px] w-[740px]">
                  <div
                    className="relative h-full w-full rounded-full border-2 border-[#6BE0FF]/65 bg-gradient-to-b from-[#2A627E]/90 via-[#153C52]/95 to-[#0B2433] shadow-[0_-12px_36px_rgba(56,214,255,0.28)] will-change-transform"
                    style={{
                      transform: `rotate(${wheelRotationDeg}deg)`,
                      transition: "transform 1.52s cubic-bezier(0.12, 0.88, 0.18, 1)",
                    }}
                  >
                    {/* Subtle inner glass rim ring */}
                    <div className="pointer-events-none absolute inset-[68px] rounded-full border border-white/10" />

                    {/* 16 Radially Arranged Wheel Segments */}
                    {wheelSlots.map((slot, i) => {
                      const angle = i * SEGMENT_DEG;
                      const isPointedWinner = !isSpinning && rewardHighlighted && i === pointedSlotIdx;
                      return (
                        <div
                          key={`seg-${i}`}
                          className="pointer-events-none absolute top-0 left-1/2 -ml-[56px] flex h-[76px] w-[112px] flex-col items-center justify-center select-none"
                          style={{
                            transformOrigin: "56px 370px",
                            transform: `rotate(${angle}deg)`,
                          }}
                        >
                          {/* Radial spoke divider between wedges */}
                          <span
                            aria-hidden="true"
                            className="absolute top-0 -left-[1px] h-[68px] w-[1px] bg-gradient-to-b from-white/25 via-white/10 to-transparent"
                          />

                          {/* Reward Label (illuminated cleanly when pointed!) */}
                          <span
                            className={cn(
                              "rounded-xl px-2.5 py-0.5 font-black tracking-tight tabular-nums transition-all duration-300",
                              isPointedWinner
                                ? "scale-110 bg-white/15 text-[24px] ring-1 ring-[#7CE6FF]/70 shadow-[0_0_16px_rgba(124,230,255,0.45)]"
                                : "text-[21px] opacity-90",
                              slot.kind === "exp"
                                ? "text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]"
                                : getMultiplierColorClass(slot.multiplier)
                            )}
                          >
                            {slot.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (Mobile stacked below stage): Bet Button + Bet Amount + Difficulty + Bet Type + Utility + Bet History */}
        <div className="mt-3 space-y-3 lg:mt-0">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Primary Full-Width Blue Bet Button */}
          <button
            type="button"
            onClick={() => void handleBetClick()}
            disabled={betType === "manual" && isSpinning}
            className={cn(
              "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-black tracking-wide text-white shadow-lg transition active:scale-[0.99]",
              autoRunning
                ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C] shadow-rose-600/25"
                : "bg-gradient-to-r from-[#1D8EFF] to-[#1477E0] shadow-[#0075FF]/30 hover:brightness-110",
              betType === "manual" && isSpinning && "cursor-wait opacity-85"
            )}
          >
            {autoRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Stop Auto
              </>
            ) : isSpinning ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : betType === "auto" ? (
              "Start Auto"
            ) : (
              "Bet"
            )}
          </button>

          {/* Bet Amount Control */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#7CA0B5]">
              Bet amount
            </label>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#0D2432] p-1.5">
              <div className="flex flex-1 items-center gap-2 px-1.5">
                <CoinBadge badge={currencyBadge} className="h-5 w-5" />
                <input
                  type="number"
                  step="any"
                  value={stakeInput}
                  disabled={isSpinning || autoRunning}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full bg-transparent text-sm font-black text-white outline-none tabular-nums"
                />
              </div>
              <button
                type="button"
                disabled={isSpinning || autoRunning}
                onClick={() => handleStakeAdjust("half")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-50"
              >
                1/2
              </button>
              <button
                type="button"
                disabled={isSpinning || autoRunning}
                onClick={() => handleStakeAdjust("double")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-50"
              >
                X2
              </button>
              <button
                type="button"
                disabled={isSpinning || autoRunning}
                onClick={() => handleStakeAdjust("max")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-50"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Difficulty Dropdown (Easy / Medium / Hard) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#7CA0B5]">
              Difficulty
            </label>
            <div className="relative">
              <select
                value={difficulty}
                disabled={isSpinning || autoRunning}
                onChange={(e) => handleDifficultyChange(e.target.value as Difficulty)}
                className="w-full appearance-none rounded-xl border border-white/[0.07] bg-[#0D2432] py-3 pr-10 pl-3.5 text-sm font-bold text-white outline-none focus:border-[#1D8EFF] disabled:opacity-60"
              >
                <option value="easy" className="bg-[#0D2432] text-white">
                  Easy
                </option>
                <option value="medium" className="bg-[#0D2432] text-white">
                  Medium
                </option>
                <option value="hard" className="bg-[#0D2432] text-white">
                  Hard
                </option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#8EA8B8]" />
            </div>
          </div>

          {/* Bet Type (Manual mode | Auto) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#7CA0B5]">
              Bet Type
            </label>
            <div className="grid grid-cols-2 rounded-xl border border-white/[0.07] bg-[#0B202C] p-1">
              <button
                type="button"
                onClick={() => {
                  stopAuto();
                  setBetType("manual");
                }}
                className={cn(
                  "rounded-lg py-2.5 text-xs font-bold transition",
                  betType === "manual"
                    ? "bg-[#183D52] text-white shadow-sm"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                Manual mode
              </button>
              <button
                type="button"
                onClick={() => setBetType("auto")}
                className={cn(
                  "rounded-lg py-2.5 text-xs font-bold transition",
                  betType === "auto"
                    ? "bg-[#183D52] text-white shadow-sm"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                Auto
              </button>
            </div>

            {betType === "auto" && (
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {[
                  { label: "10", val: 10 },
                  { label: "25", val: 25 },
                  { label: "50", val: 50 },
                  { label: "∞", val: 9999 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={autoRunning}
                    onClick={() => setAutoRounds(opt.val)}
                    className={cn(
                      "rounded-lg py-1.5 text-xs font-bold transition",
                      autoRounds === opt.val
                        ? "bg-[#0075FF] text-white"
                        : "bg-[#0D2432] text-[#8EA8B8] hover:text-white"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Utility Bar ([Gear] [Speaker] | Provably Fair protected) */}
          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0D2432] px-2.5 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#163648] text-white hover:bg-[#1D465E]"
                aria-label="Settings and rules"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#163648] text-white hover:bg-[#1D465E]"
                aria-label="Toggle sound"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CFE2EC]"
            >
              <ShieldCheck className="h-4 w-4 text-white" />
              <span>
                <strong className="font-bold text-white">Provably Fair</strong>{" "}
                <span className="text-[#7CA0B5]">protected</span>
              </span>
            </button>
          </div>

          {/* Collapsible Bet History Card (Exact match to screenshot) */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0D2432]">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-3 text-left"
            >
              <span className="text-sm font-bold text-white">Bet history</span>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5EA8FF]">
                <span className="h-2 w-2 rounded-full bg-[#3898FF] shadow-[0_0_8px_#3898FF]" />
                <span>Online</span>
                <span className="font-bold text-white tabular-nums">{onlineCount}</span>
                {historyOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#CFE2EC]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#CFE2EC]" />
                )}
              </div>
            </button>

            {historyOpen && (
              <div className="px-3 pb-3">
                {/* Tabs: Live | My | Top */}
                <div className="grid grid-cols-3 rounded-xl bg-[#081A24] p-1">
                  {(
                    [
                      { key: "live", label: "Live" },
                      { key: "my", label: "My" },
                      { key: "top", label: "Top" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setHistoryTab(t.key)}
                      className={cn(
                        "rounded-lg py-2 text-xs font-bold transition",
                        historyTab === t.key
                          ? "bg-[#183D52] text-white"
                          : "text-[#8EA8B8] hover:text-white"
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Table Header */}
                <div className="mt-3 grid grid-cols-[1.1fr_0.85fr_0.85fr] items-center px-1 pb-2 text-[11px] font-semibold text-[#7CA0B5]">
                  <span className="inline-flex items-center gap-1">
                    Name/Bet
                    <CoinBadge badge={currencyBadge} className="h-3.5 w-3.5 text-[7px]" />
                  </span>
                  <span>Multiplier</span>
                  <span className="inline-flex items-center justify-end gap-1">
                    Win
                    <CoinBadge badge={currencyBadge} className="h-3.5 w-3.5 text-[7px]" />
                  </span>
                </div>

                {/* Rows */}
                <div className="max-h-72 space-y-2.5 overflow-y-auto px-1">
                  {historyRows.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#7CA0B5]">
                      No bets yet. Place your first spin!
                    </div>
                  ) : (
                    historyRows.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-[1.1fr_0.85fr_0.85fr] items-center text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold text-[#7CA0B5]">
                            {row.player}
                          </div>
                          <div className="font-bold text-[#DCEBF4] tabular-nums">
                            {formatMoney(row.bet)}
                          </div>
                        </div>

                        <div className="font-bold tabular-nums">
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
                              {formatMoney(row.win)}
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

      {/* Rules / Provably Fair Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D2432] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">How to play Cash Girls</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="rounded-lg bg-[#163648] p-1 text-[#CFE2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#B5D0E0]">
              <li>
                1. Set your <strong>Bet amount</strong> and choose a{" "}
                <strong>Difficulty</strong> (Easy, Medium, or Hard).
              </li>
              <li>
                2. Tap <strong>Bet</strong> to spin the curved multiplier wheel.
              </li>
              <li>
                3. Land on any <strong>multiplier</strong> (e.g. x1.15, x5.81, x71.1)
                for an instant payout credited straight to your wallet.
              </li>
              <li>
                4. Land on <strong>20exp</strong> to fill your level progress bar and
                unlock a <strong>New look</strong> every 100 EXP.
              </li>
              <li>
                5. Every real-money round is settled atomically on the server with
                cryptographic RNG (~96% RTP).
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="mt-4 w-full rounded-xl bg-[#0075FF] py-2.5 text-xs font-black text-white"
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
