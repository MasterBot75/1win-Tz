"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Crosshair,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  Undo2,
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

interface InstantDoubleGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type RoundPhase = "betting" | "spinning" | "result";
type DoubleColor = "red" | "blue" | "green";
type SupportedCurrency = "TZS" | "KES" | "UGX";

interface HistoryDot {
  id: string;
  color: DoubleColor;
  mult: number;
}

interface LiveFeedBet {
  id: string;
  player: string;
  color: DoubleColor;
  bet: number;
  multiplier: number | null;
  win: number | null;
  isUser?: boolean;
}

interface WinToastState {
  id: number;
  mult: number;
  payout: number;
}

const WHEEL_SLOTS: DoubleColor[] = [
  "blue",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
  "red",
  "green",
];

// Repeat 15-slot sequence 6 times (90 tiles) for smooth continuous roulette spin
const STRIP_REPEATS = 6;
const TILE_PITCH_PX = 94; // 86px tile width + 8px gap
const BETTING_MS = 7000;
const SPIN_MS = 3500;
const RESULT_MS = 2600;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { chips: Array<{ label: string; value: number }>; defaultChip: number; demoStart: number }
> = {
  TZS: {
    defaultChip: 250,
    demoStart: 100_000,
    chips: [
      { label: "250", value: 250 },
      { label: "1.25K", value: 1250 },
      { label: "75K", value: 75000 },
      { label: "1.5M", value: 1500000 },
      { label: "25M", value: 25000000 },
    ],
  },
  KES: {
    defaultChip: 25,
    demoStart: 5_000,
    chips: [
      { label: "25", value: 25 },
      { label: "100", value: 100 },
      { label: "500", value: 500 },
      { label: "5K", value: 5000 },
      { label: "50K", value: 50000 },
    ],
  },
  UGX: {
    defaultChip: 500,
    demoStart: 150_000,
    chips: [
      { label: "500", value: 500 },
      { label: "2.5K", value: 2500 },
      { label: "25K", value: 25000 },
      { label: "500K", value: 500000 },
      { label: "5M", value: 5000000 },
    ],
  },
};

const INITIAL_HISTORY: HistoryDot[] = [
  { id: "d1", color: "red", mult: 2 },
  { id: "d2", color: "green", mult: 2 },
  { id: "d3", color: "red", mult: 2 },
  { id: "d4", color: "green", mult: 2 },
  { id: "d5", color: "red", mult: 2 },
  { id: "d6", color: "red", mult: 2 },
  { id: "d7", color: "green", mult: 2 },
  { id: "d8", color: "blue", mult: 14 },
  { id: "d9", color: "red", mult: 2 },
];

const BOT_NAMES = [
  "KibayaKibibi836",
  "DopeSoul0920",
  "AlphaFitness5301",
  "BoldVortex1962",
  "QuickNinja3306",
  "GoldenViper4112",
  "MambaStrike204",
  "TurboLion8821",
];

function OneWinCardEmblemSvg() {
  return (
    <svg
      viewBox="0 0 80 80"
      className="h-[62px] w-[62px] select-none"
      aria-hidden="true"
    >
      {/* Subtle outer beveled ring (stamped medallion look) */}
      <circle
        cx="40"
        cy="40"
        r="34"
        fill="rgba(0, 0, 0, 0.14)"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="1.5"
      />
      <circle
        cx="40"
        cy="40"
        r="31"
        fill="none"
        stroke="rgba(0, 0, 0, 0.12)"
        strokeWidth="1.2"
      />

      {/* Authentic 1win slanted geometric "1W" brand monogram */}
      <g fill="rgba(0, 0, 0, 0.24)">
        {/* Geometric italic "1" with angled left top flag */}
        <path d="M16.5 28.5 L24.2 25.5 L29.4 25.5 L23.0 54.5 L15.6 54.5 L20.4 32.8 L15.0 34.8 Z" />
        {/* Geometric italic bold "W" with sharp slanted strokes */}
        <path d="M31.6 25.5 L38.8 25.5 L39.8 44.8 L47.4 25.5 L53.8 25.5 L54.7 44.8 L62.6 25.5 L69.8 25.5 L58.0 54.5 L50.8 54.5 L49.8 36.2 L42.4 54.5 L35.2 54.5 Z" />
      </g>
    </svg>
  );
}

function formatCompact(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}M`;
  if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 2)}K`;
  return String(val);
}

function formatAmount(amount: number, currency: SupportedCurrency): string {
  return `${currency} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

function generateBotLiveBets(currency: SupportedCurrency): LiveFeedBet[] {
  const base = currency === "KES" ? 50 : currency === "UGX" ? 1000 : 500;
  const colors: DoubleColor[] = ["red", "green", "red", "green", "blue", "red", "green"];
  return Array.from({ length: 7 }, (_, i) => ({
    id: `dbl-bot-${Date.now()}-${i}`,
    player: BOT_NAMES[(i + Math.floor(Math.random() * BOT_NAMES.length)) % BOT_NAMES.length],
    color: colors[i % colors.length],
    bet: base * [1, 2, 3, 5, 10][Math.floor(Math.random() * 5)],
    multiplier: null,
    win: null,
  }));
}

export function InstantDoubleGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: InstantDoubleGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [muted, setMuted] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [chipPickerOpen, setChipPickerOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  useEffect(() => {
    setDemoBalance(CURRENCY_CONFIG[currency].demoStart);
    setSelectedChip(CURRENCY_CONFIG[currency].defaultChip);
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const balanceParts = splitMoney(activeBalance);

  // Roulette & Betting state
  const [phase, setPhase] = useState<RoundPhase>("betting");
  const [countdown, setCountdown] = useState(7);
  const [selectedChip, setSelectedChip] = useState<number>(cfg.defaultChip);
  const [bets, setBets] = useState<Record<DoubleColor, number>>({ red: 0, blue: 0, green: 0 });
  const [lastRoundBets, setLastRoundBets] = useState<Record<DoubleColor, number>>({ red: 0, blue: 0, green: 0 });
  const [undoStack, setUndoStack] = useState<Array<{ color: DoubleColor; amount: number }>>([]);
  const [history, setHistory] = useState<HistoryDot[]>(INITIAL_HISTORY);
  const [winningColor, setWinningColor] = useState<DoubleColor | null>(null);
  const [winningMult, setWinningMult] = useState<number>(2);
  const [trackOffsetPx, setTrackOffsetPx] = useState<number>(TILE_PITCH_PX * 16);
  const [trackAnimated, setTrackAnimated] = useState<boolean>(false);
  const [winToast, setWinToast] = useState<WinToastState | null>(null);

  // Live Bets feed
  const [feedTab, setFeedTab] = useState<"live" | "my" | "top">("live");
  const [liveFeed, setLiveFeed] = useState<LiveFeedBet[]>(() => generateBotLiveBets(currency));
  const [myFeed, setMyFeed] = useState<LiveFeedBet[]>([]);
  const [onlineCount, setOnlineCount] = useState(10);
  const [desktopHistoryOpen, setDesktopHistoryOpen] = useState(false);

  const betsRef = useRef(bets);
  const phaseRef = useRef(phase);
  const playModeRef = useRef(playMode);
  const demoBalanceRef = useRef(demoBalance);
  const realBalanceRef = useRef(realBalance);

  useEffect(() => {
    betsRef.current = bets;
  }, [bets]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);
  useEffect(() => {
    demoBalanceRef.current = demoBalance;
  }, [demoBalance]);
  useEffect(() => {
    realBalanceRef.current = realBalance;
  }, [realBalance]);

  const totalBet = +(bets.red + bets.blue + bets.green).toFixed(2);
  const prevTotalBet = +(lastRoundBets.red + lastRoundBets.blue + lastRoundBets.green).toFixed(2);

  // Web Audio
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playTone = useCallback(
    (freq: number, dur = 0.08, type: OscillatorType = "sine") => {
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
        gain.gain.setValueAtTime(0.045, ctx.currentTime);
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

  // Stage 2 Splash Loader (00:06–00:07)
  useEffect(() => {
    if (stage !== "loading") return;
    setLoadPct(0);
    const start = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / 1300) * 100));
      setLoadPct(pct);
      if (pct < 100) {
        rafId = requestAnimationFrame(step);
      } else {
        window.setTimeout(() => setStage("playing"), 120);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [stage]);

  // Tap Red / Blue / Green zone to drop chip during betting phase
  const handleAddChip = (color: DoubleColor) => {
    if (phase !== "betting") return;
    setErrorBanner(null);
    setChipPickerOpen(false);
    const avail = playMode === "real" ? realBalance : demoBalance;
    if (totalBet + selectedChip > avail) {
      setErrorBanner("Insufficient balance for that chip.");
      return;
    }
    setBets((prev) => ({ ...prev, [color]: +(prev[color] + selectedChip).toFixed(2) }));
    setUndoStack((prev) => [...prev, { color, amount: selectedChip }]);
    playTone(520, 0.06, "triangle");
  };

  const handleUndo = () => {
    if (phase !== "betting" || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setBets((prev) => ({
      ...prev,
      [last.color]: Math.max(0, +(prev[last.color] - last.amount).toFixed(2)),
    }));
    playTone(320, 0.05);
  };

  const handleDoubleOrRebet = () => {
    if (phase !== "betting") return;
    setErrorBanner(null);
    const avail = playMode === "real" ? realBalance : demoBalance;

    if (totalBet === 0 && prevTotalBet > 0) {
      if (prevTotalBet > avail) {
        setErrorBanner("Insufficient balance to rebet.");
        return;
      }
      setBets({ ...lastRoundBets });
      const stack: Array<{ color: DoubleColor; amount: number }> = [];
      (["red", "blue", "green"] as const).forEach((c) => {
        if (lastRoundBets[c] > 0) stack.push({ color: c, amount: lastRoundBets[c] });
      });
      setUndoStack(stack);
      playTone(580, 0.07, "triangle");
      return;
    }

    if (totalBet > 0) {
      if (totalBet * 2 > avail) {
        setErrorBanner("Insufficient balance to double bets.");
        return;
      }
      setBets((prev) => ({
        red: +(prev.red * 2).toFixed(2),
        blue: +(prev.blue * 2).toFixed(2),
        green: +(prev.green * 2).toFixed(2),
      }));
      playTone(620, 0.07, "triangle");
    }
  };

  const playToneRef = useRef(playTone);
  useEffect(() => {
    playToneRef.current = playTone;
  }, [playTone]);

  // Continuous 3-Phase Double Loop: Betting (7..0) -> Spinning (3.5s) -> Result Highlight (2.6s)
  useEffect(() => {
    if (stage !== "playing") return;

    let cancelled = false;
    let rafId = 0;
    let spinTimer: ReturnType<typeof setTimeout> | null = null;
    let resultTimer: ReturnType<typeof setTimeout> | null = null;

    const runBettingPhase = () => {
      if (cancelled) return;
      setPhase("betting");
      phaseRef.current = "betting";
      setCountdown(7);
      setWinningColor(null);
      setWinToast(null);
      setBets({ red: 0, blue: 0, green: 0 });
      setUndoStack([]);
      setLiveFeed(generateBotLiveBets(currency));
      setOnlineCount(46 + Math.floor(Math.random() * 34));

      // Reset carousel offset seamlessly to base cycle without transition
      setTrackAnimated(false);
      setTrackOffsetPx((prev) => {
        const mod = prev % (WHEEL_SLOTS.length * TILE_PITCH_PX);
        return WHEEL_SLOTS.length * TILE_PITCH_PX + mod;
      });

      const start = performance.now();
      const tickCount = (now: number) => {
        if (cancelled) return;
        const elapsed = now - start;
        const left = Math.max(0, Math.ceil((BETTING_MS - elapsed) / 1000));
        setCountdown(left);
        if (elapsed < BETTING_MS) {
          rafId = requestAnimationFrame(tickCount);
        } else {
          setCountdown(0);
          void runSpinPhase();
        }
      };
      rafId = requestAnimationFrame(tickCount);
    };

    const runSpinPhase = async () => {
      if (cancelled) return;
      setPhase("spinning");
      phaseRef.current = "spinning";
      setChipPickerOpen(false);
      playToneRef.current(340, 0.12, "triangle");

      const currentBets = { ...betsRef.current };
      const placedTotal = +(currentBets.red + currentBets.blue + currentBets.green).toFixed(2);
      if (placedTotal > 0) {
        setLastRoundBets(currentBets);
      }

      let slotIndex = Math.floor(Math.random() * WHEEL_SLOTS.length);
      let winColor: DoubleColor = WHEEL_SLOTS[slotIndex];
      let winMult = winColor === "blue" ? 14 : 2;
      let userPayout = 0;
      let updatedRealBal: number | null = null;

      if (placedTotal > 0 && playModeRef.current === "real") {
        try {
          const res = await fetch("/api/casino/instant-double", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bets: currentBets }),
          });
          const data = await res.json();
          if (res.ok) {
            slotIndex = data.slotIndex;
            winColor = data.winningColor;
            winMult = data.winningMultiplier;
            userPayout = data.payout;
            updatedRealBal = data.balance;
            // Optimistically debit stake during spin
            setRealBalance((b) => Math.max(0, +(b - placedTotal).toFixed(2)));
          } else {
            setErrorBanner(data.error || "Could not place bet.");
          }
        } catch {
          setErrorBanner("Network error placing bet.");
        }
      } else if (placedTotal > 0 && playModeRef.current === "demo") {
        const winStake = currentBets[winColor];
        userPayout = +(winStake * winMult).toFixed(2);
        setDemoBalance((b) => Math.max(0, +(b - placedTotal).toFixed(2)));
      }

      // Compute exact landing tile index (4th repeat cycle + slotIndex)
      const landingTileIndex = 3 * WHEEL_SLOTS.length + slotIndex;
      const targetOffset = landingTileIndex * TILE_PITCH_PX + TILE_PITCH_PX / 2;

      // Trigger smooth 3.5s deceleration spin
      requestAnimationFrame(() => {
        if (cancelled) return;
        setTrackAnimated(true);
        setTrackOffsetPx(targetOffset);
      });

      spinTimer = setTimeout(() => {
        if (cancelled) return;
        setPhase("result");
        phaseRef.current = "result";
        setWinningColor(winColor);
        setWinningMult(winMult);
        setHistory((prev) => [{ id: `h-${Date.now()}`, color: winColor, mult: winMult }, ...prev.slice(0, 14)]);

        // Settle live bots feed
        setLiveFeed((prev) =>
          prev.map((row) =>
            row.color === winColor
              ? { ...row, multiplier: winMult, win: +(row.bet * winMult).toFixed(2) }
              : { ...row, multiplier: 0, win: 0 }
          )
        );

        if (placedTotal > 0) {
          if (playModeRef.current === "real" && updatedRealBal !== null) {
            setRealBalance(updatedRealBal);
            void refreshUser();
          } else if (playModeRef.current === "demo" && userPayout > 0) {
            setDemoBalance((b) => +(b + userPayout).toFixed(2));
          }

          setMyFeed((prev) => [
            {
              id: `my-${Date.now()}`,
              player: user?.username || "You",
              color: currentBets.blue > 0 ? "blue" : currentBets.red > 0 ? "red" : "green",
              bet: placedTotal,
              multiplier: userPayout > 0 ? winMult : 0,
              win: userPayout,
              isUser: true,
            },
            ...prev.slice(0, 14),
          ]);

          if (userPayout > 0) {
            const toastId = Date.now();
            setWinToast({ id: toastId, mult: winMult, payout: userPayout });
            playToneRef.current(880, 0.2, "triangle");
          } else {
            playToneRef.current(190, 0.16, "sine");
          }
        }

        resultTimer = setTimeout(() => {
          if (!cancelled) runBettingPhase();
        }, RESULT_MS);
      }, SPIN_MS);
    };

    runBettingPhase();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (spinTimer) clearTimeout(spinTimer);
      if (resultTimer) clearTimeout(resultTimer);
    };
  }, [stage, currency, refreshUser, user?.username]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-instant-double`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Instant Double · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  /* Desktop Utility Bar */
  const renderDesktopUtilityBar = () => (
    <div className="hidden items-center justify-between border-b border-white/[0.06] bg-[#14151C] px-4 py-2.5 lg:flex">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-xl bg-[#20222D] px-3 py-1.5 text-xs font-semibold text-[#D5DAE5] transition hover:bg-[#2A2D3B] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="flex items-center gap-2">
          <img src="/games/instant-double.jpg" alt="Instant Double" className="h-7 w-7 rounded-lg object-cover" />
          <div className="leading-tight">
            <p className="text-[13px] font-bold text-white">Instant Double</p>
            <p className="text-[10.5px] font-medium text-[#8B92A3]">1win Games</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label="Toggle sound"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#20222D] text-[#D5DAE5] hover:bg-[#2A2D3B]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={handleShareGame}
          aria-label="Share Instant Double"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#20222D] text-[#D5DAE5] hover:bg-[#2A2D3B]"
        >
          {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Instant Double"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#20222D] text-[#D5DAE5] hover:bg-[#2A2D3B]"
        >
          <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#20222D] text-[#D5DAE5] hover:bg-[#2A2D3B]"
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (00:02–00:03) ================= */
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
              aria-label="Share Instant Double"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Instant Double"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col lg:hidden">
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
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/instant-double.jpg" alt="Double" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Double</h2>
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
                    setStage("loading");
                  }}
                  className="h-[46px] rounded-xl bg-white text-[14.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
                >
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode("demo");
                    setStage("loading");
                  }}
                  className="h-[46px] rounded-xl bg-[#1A3C4F] text-[14.5px] font-semibold text-white transition hover:bg-[#234E66] active:scale-[0.98]"
                >
                  Demo mode
                </button>
              </div>
            </div>
          </div>
        </div>

        <DesktopGamePrelaunch
          title="Instant Double"
          description="1win Double — drop chips on Red (x2), Green (x2), or Blue (x14), watch the 15-card roulette spin, and win instantly."
          coverSrc="/games/instant-double.jpg"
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

  /* ================= STAGE 2: BLUE 3-CARD SPLASH LOADER (00:06–00:07) ================= */
  if (stage === "loading") {
    return (
      <div
        className={cn(
          fullscreen
            ? "fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#2563EB] text-white"
            : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col bg-[#2563EB] text-white lg:static lg:z-auto lg:block lg:h-auto lg:bg-transparent"
        )}
      >
        <div
          className={cn(
            "flex flex-1 flex-col",
            !fullscreen && "lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.07]"
          )}
        >
          {renderDesktopUtilityBar()}

          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-between px-6 py-12 text-white",
              !fullscreen && "lg:h-[560px] lg:flex-none lg:justify-center lg:gap-10"
            )}
            style={{ background: "linear-gradient(180deg, #3B82F6 0%, #2563EB 55%, #1D4ED8 100%)" }}
          >
            <div />

            <div className="flex flex-col items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-24 w-16 -rotate-6 flex-col items-center justify-center rounded-xl bg-[#EF4444] shadow-xl ring-1 ring-white/25">
                  <span className="text-[20px] font-black text-white/90 italic">1W</span>
                </div>
                <div className="flex h-32 w-22 flex-col items-center justify-center rounded-2xl bg-[#1D6BFF] shadow-2xl ring-2 ring-white/40">
                  <span className="text-[26px] font-black text-white italic">1W</span>
                </div>
                <div className="flex h-22 w-15 rotate-6 flex-col items-center justify-center rounded-xl bg-[#22C55E] shadow-xl ring-1 ring-white/25">
                  <span className="text-[18px] font-black text-white/90 italic">1W</span>
                </div>
              </div>
              <p className="mt-5 text-[34px] font-black tracking-[0.14em] text-white uppercase">
                DOUBLE
              </p>
            </div>

            <div className="w-full max-w-[280px] space-y-2 text-center">
              <img src="/brand/1win-logo.png" alt="1win" className="mx-auto mb-2 h-6 w-auto" />
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="block h-full w-full origin-left rounded-full bg-white"
                  style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, loadPct / 100))})` }}
                />
              </div>
              <p className="text-[12.5px] font-bold text-white/90 tabular-nums">{loadPct}%</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ================= STAGE 3: LIVE 1win · DOUBLE SCREEN (00:08–00:59) ================= */
  const desktopRows =
    feedTab === "my"
      ? myFeed
      : feedTab === "top"
      ? [...liveFeed, ...myFeed]
          .filter((r) => (r.win ?? 0) > 0)
          .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
          .slice(0, 8)
      : [...myFeed.slice(0, 2), ...liveFeed].slice(0, 8);

  const chipRingColors = [
    "border-[#FACC15] text-white",
    "border-[#EF4444] text-rose-100",
    "border-[#3B82F6] text-sky-100",
    "border-[#F97316] text-amber-100",
    "border-[#22C55E] text-emerald-100",
    "border-[#A855F7] text-purple-100",
  ];

  const handleSplitZoneChip = (c1: DoubleColor, c2: DoubleColor) => {
    if (phase !== "betting") return;
    setErrorBanner(null);
    const half = +(selectedChip / 2).toFixed(2);
    if (half <= 0) return;
    const avail = playMode === "real" ? realBalance : demoBalance;
    if (totalBet + selectedChip > avail) {
      setErrorBanner("Insufficient balance for that split chip.");
      return;
    }
    setBets((prev) => ({
      ...prev,
      [c1]: +(prev[c1] + half).toFixed(2),
      [c2]: +(prev[c2] + half).toFixed(2),
    }));
    setUndoStack((prev) => [
      ...prev,
      { color: c1, amount: half },
      { color: c2, amount: half },
    ]);
    playTone(540, 0.06, "triangle");
  };

  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#0D0E12] text-white lg:overflow-y-auto lg:bg-[#07161F] lg:p-4"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#0D0E12] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* ==================== DESKTOP THEATER LAYOUT (Exact match to screenshot) ==================== */}
      <div className="hidden lg:block">
        {/* Outer Desktop Utility Bar */}
        <div className="flex items-center justify-between pb-3 pt-1">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#102533] px-3.5 py-2 text-xs font-bold text-[#DCEBF4] ring-1 ring-white/[0.06] transition hover:bg-[#173446]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#CFE2EC]">
              <span>Demo mode</span>
              <button
                type="button"
                role="switch"
                aria-checked={playMode === "demo"}
                onClick={() => {
                  if (phase === "spinning") return;
                  if (playMode === "demo") {
                    if (!user) openAuthModal("login");
                    else setPlayMode("real");
                  } else {
                    setPlayMode("demo");
                  }
                }}
                className={cn(
                  "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                  playMode === "demo" ? "bg-[#0075FF]" : "bg-[#1A3444]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                    playMode === "demo" ? "translate-x-[18px]" : "translate-x-[3px]"
                  )}
                />
              </button>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareGame()}
              aria-label="Share Instant Double"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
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
                aria-label="Bookmark Instant Double"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
              >
                <Bookmark
                  className={cn(
                    "h-3.5 w-3.5",
                    isFavorite && "fill-[#FACC15] text-[#FACC15]"
                  )}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              aria-label="Toggle fullscreen"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              {fullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Main Rounded Dark Double Container */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111318] shadow-2xl">
          {/* Inner Header */}
          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D2028] text-slate-400">
                <Wallet className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-bold text-slate-400">{currency}</span>
              <span className="text-sm font-extrabold tracking-tight text-white tabular-nums">
                {balanceParts.whole}
                <span className="text-slate-500">{balanceParts.frac}</span>
              </span>
              {playMode === "demo" && (
                <button
                  type="button"
                  onClick={() => setDemoBalance(cfg.demoStart)}
                  className="ml-1 rounded-md bg-[#1D2432] px-2 py-0.5 text-[10.5px] font-bold text-[#4B9BFF] hover:bg-[#253042]"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xl font-black tracking-wide text-white">
              <span className="italic">1win</span>
              <span className="text-sm font-normal text-slate-500">×</span>
              <span>DOUBLE</span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute" : "Mute"}
                className="relative flex h-7 w-13 items-center rounded-full bg-[#1C1F26] px-1.5 ring-1 ring-white/[0.06] transition"
              >
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full bg-[#2C313C] text-white transition-transform",
                    muted ? "translate-x-0" : "translate-x-5 bg-[#0075FF]"
                  )}
                >
                  {muted ? (
                    <VolumeX className="h-3 w-3" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Game chat / info"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <MessageSquare className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Double rules"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body */}
          <div className="grid grid-cols-[276px_1fr] gap-3.5 px-4 pb-4 xl:grid-cols-[296px_1fr]">
            {/* Left Column: 3 Stacked Dark Cards */}
            <div className="flex flex-col gap-3">
              {/* Top Card: Total bet + 3 Color Zones with Split Seam Buttons */}
              <div className="rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                <p className="mb-2.5 text-center text-xs font-medium text-[#8B92A3] tabular-nums">
                  Total bet{" "}
                  <strong className="font-bold text-white">
                    {formatAmount(totalBet, currency)}
                  </strong>
                </p>

                <div className="relative grid grid-cols-3 gap-1">
                  {/* Red x2 */}
                  <button
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleAddChip("red")}
                    className={cn(
                      "relative flex h-[60px] items-center justify-center overflow-hidden rounded-lg bg-gradient-to-b from-[#F04438] to-[#C8281E] transition active:scale-[0.97]",
                      phase !== "betting" &&
                        winningColor !== "red" &&
                        bets.red === 0 &&
                        "opacity-35",
                      phase === "result" &&
                        winningColor === "red" &&
                        "shadow-[0_0_24px_rgba(240,68,56,0.65)] ring-2 ring-white/75"
                    )}
                  >
                    <span className="text-[32px] font-black tracking-tight text-black/25 select-none">
                      x2
                    </span>
                    {bets.red > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-[#FACC15] bg-[#161820] text-[10px] font-extrabold text-white shadow-xl tabular-nums">
                          {formatCompact(bets.red)}
                        </span>
                      </span>
                    )}
                  </button>

                  {/* Blue x14 */}
                  <button
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleAddChip("blue")}
                    className={cn(
                      "relative flex h-[60px] items-center justify-center overflow-hidden rounded-lg bg-gradient-to-b from-[#257AF6] to-[#1353C9] transition active:scale-[0.97]",
                      phase !== "betting" &&
                        winningColor !== "blue" &&
                        bets.blue === 0 &&
                        "opacity-35",
                      phase === "result" &&
                        winningColor === "blue" &&
                        "shadow-[0_0_24px_rgba(37,122,246,0.65)] ring-2 ring-white/75"
                    )}
                  >
                    <span className="text-[32px] font-black tracking-tight text-black/25 select-none">
                      x14
                    </span>
                    {bets.blue > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-[#FACC15] bg-[#161820] text-[10px] font-extrabold text-white shadow-xl tabular-nums">
                          {formatCompact(bets.blue)}
                        </span>
                      </span>
                    )}
                  </button>

                  {/* Green x2 */}
                  <button
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleAddChip("green")}
                    className={cn(
                      "relative flex h-[60px] items-center justify-center overflow-hidden rounded-lg bg-gradient-to-b from-[#22C55E] to-[#149644] transition active:scale-[0.97]",
                      phase !== "betting" &&
                        winningColor !== "green" &&
                        bets.green === 0 &&
                        "opacity-35",
                      phase === "result" &&
                        winningColor === "green" &&
                        "shadow-[0_0_24px_rgba(34,197,94,0.65)] ring-2 ring-white/75"
                    )}
                  >
                    <span className="text-[32px] font-black tracking-tight text-black/25 select-none">
                      x2
                    </span>
                    {bets.green > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-[#FACC15] bg-[#161820] text-[10px] font-extrabold text-white shadow-xl tabular-nums">
                          {formatCompact(bets.green)}
                        </span>
                      </span>
                    )}
                  </button>

                  {/* Seam Split-Chip Target Buttons */}
                  <button
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleSplitZoneChip("red", "blue")}
                    title="Split chip: Red + Blue"
                    aria-label="Split chip Red and Blue"
                    className="absolute top-1/2 left-1/3 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#1B1D24]/95 text-white/80 shadow-lg transition hover:scale-110 hover:text-white disabled:opacity-40"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleSplitZoneChip("blue", "green")}
                    title="Split chip: Blue + Green"
                    aria-label="Split chip Blue and Green"
                    className="absolute top-1/2 left-2/3 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#1B1D24]/95 text-white/80 shadow-lg transition hover:scale-110 hover:text-white disabled:opacity-40"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Middle Card: Chip Selector Row + Undo / Double x2 */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                <div className="flex items-center justify-between gap-1">
                  {cfg.chips.map((c, idx) => {
                    const active = selectedChip === c.value;
                    return (
                      <button
                        key={`dt-chip-${c.label}`}
                        type="button"
                        disabled={phase !== "betting"}
                        onClick={() => setSelectedChip(c.value)}
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed bg-[#14161D] text-[10px] font-extrabold tabular-nums transition hover:scale-105 disabled:opacity-50",
                          chipRingColors[idx % chipRingColors.length],
                          active
                            ? "scale-110 ring-2 ring-white/80 shadow-[0_0_12px_rgba(250,204,21,0.35)]"
                            : "opacity-70 hover:opacity-100"
                        )}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                {errorBanner && (
                  <div className="flex items-center justify-between rounded-lg border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200">
                    <span>{errorBanner}</span>
                    <button
                      type="button"
                      onClick={() => setErrorBanner(null)}
                      className="ml-2 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={phase !== "betting" || undoStack.length === 0}
                    onClick={handleUndo}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#23252A] text-xs font-bold text-slate-300 transition hover:bg-[#2C2F36] hover:text-white disabled:opacity-40"
                  >
                    <span>Undo</span>
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      phase !== "betting" || (totalBet === 0 && prevTotalBet === 0)
                    }
                    onClick={handleDoubleOrRebet}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#163A70] text-xs font-bold text-sky-200 transition hover:bg-[#0075FF] hover:text-white disabled:opacity-50"
                  >
                    {totalBet === 0 && prevTotalBet > 0 ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Rebet</span>
                      </>
                    ) : (
                      <span>Double x2</span>
                    )}
                  </button>
                </div>
              </div>

              {/* Bottom Tall Card: Provably Fair protected */}
              <div className="flex flex-1 flex-col justify-end rounded-xl border border-white/[0.06] bg-[#16171A] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                  <span>
                    Provably fair{" "}
                    <strong className="font-bold text-white">protected</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: History Strip + Roulette Tape + Live Bets */}
            <div className="flex min-w-0 flex-col justify-between gap-3">
              {/* Top Stage Card (History Strip + Roulette Tape) */}
              <div className="relative flex min-h-[345px] flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.05] bg-[#0F1115]">
                {/* Compact History Strip */}
                <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
                  <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto text-[11.5px] font-black tabular-nums">
                    {phase === "spinning" && (
                      <span className="shrink-0 animate-pulse text-[#9EA4B3]">
                        ?
                      </span>
                    )}
                    {[...history, ...INITIAL_HISTORY].slice(0, 26).map((dot, i) => (
                      <span
                        key={`dt-hist-${dot.id}-${i}`}
                        className={cn(
                          "shrink-0",
                          dot.color === "red"
                            ? "text-[#FF4D3D]"
                            : dot.color === "blue"
                            ? "text-[#3B82F6]"
                            : "text-[#1ED760]"
                        )}
                      >
                        x{dot.mult}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDesktopHistoryOpen((v) => !v)}
                    aria-label="Toggle history details"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-white"
                  >
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 transition-transform",
                        desktopHistoryOpen && "rotate-180"
                      )}
                    />
                  </button>
                </div>

                {/* Roulette Carousel Area */}
                <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden">
                  {/* Subtle background vertical/horizontal guide lines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.04]"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
                      backgroundSize: "160px 100%, 100% 110px",
                    }}
                  />

                  {/* Top & Bottom Center Triangles */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[calc(50%-72px)] left-1/2 z-20 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-white/40"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-[calc(50%-72px)] left-1/2 z-20 -translate-x-1/2 border-x-[7px] border-b-[9px] border-x-transparent border-b-white/40"
                  />

                  {/* Side Vignettes */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-[#0F1115] to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-[#0F1115] to-transparent"
                  />

                  {/* Floating Win Toast */}
                  {winToast && (
                    <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-4 rounded-xl bg-[#1C1F27]/95 px-4 py-2 shadow-2xl ring-1 ring-white/10 backdrop-blur-xs">
                      <div className="leading-tight">
                        <p className="text-xs font-bold text-white">
                          You Win! 🎉
                        </p>
                        <p className="text-[11px] text-[#9EA4B3]">
                          Multiplier{" "}
                          <span className="font-bold text-[#3B82F6] tabular-nums">
                            x{winToast.mult}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#2B2F3B] px-3 py-1.5 text-xs font-bold text-white tabular-nums">
                        {formatAmount(winToast.payout, currency)}
                      </div>
                    </div>
                  )}

                  {/* Scrolling Card Track */}
                  <div
                    className={cn(
                      "relative flex items-center gap-[8px]",
                      phase === "betting" && "opacity-30"
                    )}
                    style={{
                      position: "absolute",
                      left: "50%",
                      transform: `translate3d(-${trackOffsetPx}px, 0, 0)`,
                      transition: trackAnimated
                        ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.85, 0.18, 1)`
                        : "none",
                      willChange: "transform",
                    }}
                  >
                    {Array.from({ length: STRIP_REPEATS }, (_, rep) =>
                      WHEEL_SLOTS.map((col, idx) => {
                        const key = `dt-${rep}-${idx}`;
                        const isResultWinner =
                          phase === "result" && winningColor === col;
                        const bg =
                          col === "red"
                            ? "bg-gradient-to-b from-[#FF5442] to-[#D92B1E]"
                            : col === "blue"
                            ? "bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]"
                            : "bg-gradient-to-b from-[#22C55E] to-[#159947]";
                        return (
                          <div
                            key={key}
                            className={cn(
                              "flex h-[126px] w-[86px] shrink-0 flex-col items-center justify-between rounded-[12px] p-2.5 shadow-lg transition-opacity duration-300",
                              bg,
                              phase === "result" &&
                                !isResultWinner &&
                                "opacity-25",
                              isResultWinner &&
                                "ring-2 ring-white/80 shadow-[0_0_28px_rgba(255,255,255,0.45)]"
                            )}
                          >
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-black/45 tabular-nums">
                              <Users className="h-3 w-3" />
                              <span>{col === "blue" ? 1 : 2}</span>
                            </span>
                            <div className="flex items-center justify-center">
                              <OneWinCardEmblemSvg />
                            </div>
                            <span className="h-2" />
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Center Countdown Overlay */}
                  {phase === "betting" && (
                    <div className="pointer-events-none relative z-20 text-center">
                      <p className="text-[38px] leading-none font-bold text-[#3B82F6] tabular-nums drop-shadow">
                        {countdown}
                      </p>
                      <p className="mt-1.5 text-[13px] font-semibold text-white">
                        Place your bets!
                      </p>
                    </div>
                  )}

                  {phase === "result" && winToast && (
                    <div className="pointer-events-none absolute bottom-3 z-30 text-center">
                      <p className="text-lg leading-none font-black text-[#3B82F6] drop-shadow">
                        x{winningMult} · You Win!
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Horizontal Live Bets Panel */}
              <div className="rounded-xl border border-white/[0.05] bg-[#16171A] p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">
                    Live Bets
                  </h3>
                  <div className="flex items-center gap-1 rounded-lg bg-[#111318] p-1">
                    <button
                      type="button"
                      onClick={() => setFeedTab("live")}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition",
                        feedTab === "live"
                          ? "bg-[#0075FF] text-white"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <span>Live</span>
                      <span className="opacity-60">|</span>
                      <Users className="h-3 w-3" />
                      <span>{onlineCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("my")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        feedTab === "my"
                          ? "bg-[#0075FF] text-white"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedTab("top")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        feedTab === "top"
                          ? "bg-[#0075FF] text-white"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>
                </div>

                <div className="max-h-[135px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.05] text-[11px] font-semibold text-slate-500">
                        <th className="pb-1.5">Name / Bet {currency}</th>
                        <th className="pb-1.5 text-center">Multiplier</th>
                        <th className="pb-1.5 text-right">Win {currency}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {desktopRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-4 text-center text-xs text-slate-500"
                          >
                            Place a bet on Red, Blue, or Green to see rounds here.
                          </td>
                        </tr>
                      ) : (
                        desktopRows.map((row) => (
                          <tr
                            key={`dt-lb-${row.id}`}
                            className={cn(row.isUser && "bg-[#0075FF]/10")}
                          >
                            <td className="py-1.5">
                              <span className="font-semibold text-slate-200">
                                {row.player}
                              </span>
                              <span className="ml-2 text-[11px] text-slate-400 tabular-nums">
                                {row.bet.toLocaleString("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </span>
                            </td>
                            <td className="py-1.5 text-center">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    "h-2 w-2 rounded-full",
                                    row.color === "red"
                                      ? "bg-[#FF4D3D]"
                                      : row.color === "blue"
                                      ? "bg-[#3B82F6]"
                                      : "bg-[#1ED760]"
                                  )}
                                />
                                <span className="font-bold text-slate-300">
                                  {row.multiplier && row.multiplier > 0
                                    ? `×${row.multiplier}`
                                    : row.color === "blue"
                                    ? "x14"
                                    : "x2"}
                                </span>
                              </span>
                            </td>
                            <td className="py-1.5 text-right font-bold tabular-nums">
                              {row.win && row.win > 0 ? (
                                <span className="text-[#3B82F6]">
                                  {row.win.toLocaleString("en-US", {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </span>
                              ) : (
                                <span className="text-slate-500">--</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Game Info Card */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/instant-double.jpg"
              alt="Double"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Double</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Instant Double by 1win Games: play this instant game online at 1win.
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
          <div className="flex h-[38px] items-center overflow-hidden rounded-[12px] bg-[#162736] pl-2.5">
            <button
              type="button"
              onClick={() => {
                if (phase === "spinning") return;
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
            aria-label="Bookmark Instant Double"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] bg-[#162736] text-[#D7E6F0]"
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

      {/* Main Dark Charcoal Double Canvas (Mobile Only) */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#0D0E12] lg:hidden"
        )}
      >
        <div className="relative mx-auto flex w-full max-w-[440px] flex-col gap-3 px-3 py-2.5 pb-6">
          {/* Header: 1win · DOUBLE + Balance / Sound / Settings */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-center gap-1.5 select-none">
              <span className="text-[19px] font-black tracking-tight text-white italic">1win</span>
              <span className="text-[14px] text-[#7A8090]">·</span>
              <span className="text-[16px] font-extrabold tracking-[0.14em] text-white uppercase">
                DOUBLE
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex min-w-0 items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-[#7A8090]" />
                <span className="truncate text-[14px] font-bold tabular-nums">
                  <span className="mr-1.5 font-medium text-[#8B92A3]">{currency}</span>
                  <span className="text-white">{balanceParts.whole}</span>
                  <span className="text-[#8B92A3]">{balanceParts.frac}</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute" : "Mute"}
                  className="flex h-7 w-12 items-center rounded-full bg-[#1A1D26] p-0.5 transition"
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full bg-[#2C3140] text-white transition-transform",
                      !muted && "translate-x-5 bg-[#0075FF]"
                    )}
                  >
                    {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Double rules"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C8CDD8] hover:bg-white/5 hover:text-white"
                >
                  <Settings className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Dot-Prefixed Recent History Strip (00:10–00:59) */}
          <div className="no-scrollbar flex items-center gap-3 overflow-x-auto py-0.5 text-[13px] font-bold tabular-nums">
            {phase === "spinning" && (
              <span className="shrink-0 animate-pulse text-[#9EA4B3]">?</span>
            )}
            {history.map((dot) => (
              <span
                key={dot.id}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1",
                  dot.color === "red"
                    ? "text-[#FF4D3D]"
                    : dot.color === "blue"
                    ? "text-[#3B82F6]"
                    : "text-[#1ED760]"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    dot.color === "red"
                      ? "bg-[#FF4D3D]"
                      : dot.color === "blue"
                      ? "bg-[#3B82F6]"
                      : "bg-[#1ED760]"
                  )}
                />
                <span>x{dot.mult}</span>
              </span>
            ))}
          </div>

          {errorBanner && (
            <div className="flex items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Floating Dark Win Toast (Exact 00:43–00:44!) */}
          {winToast && (
            <div className="absolute top-[64px] right-3 left-3 z-30 flex items-center justify-between gap-3 rounded-[12px] bg-[#1C1F27]/95 px-4 py-2.5 shadow-2xl ring-1 ring-white/10 backdrop-blur-xs">
              <div className="leading-tight">
                <p className="text-[13.5px] font-bold text-white">You Win! 🎉</p>
                <p className="mt-0.5 text-[12px] text-[#9EA4B3]">
                  Multiplier{" "}
                  <span className="font-bold text-[#3B82F6] tabular-nums">x{winToast.mult}</span>
                </p>
              </div>
              <div className="rounded-[8px] bg-[#2B2F3B] px-3.5 py-2 text-[14px] font-bold text-white tabular-nums">
                {formatAmount(winToast.payout, currency)}
              </div>
            </div>
          )}

          {/* HORIZONTAL 15-SLOT ROULETTE CAROUSEL ARENA (00:08–00:59) */}
          <div className="relative flex h-[178px] w-full flex-col items-center justify-center overflow-hidden rounded-[14px] bg-[#0B0C10] ring-1 ring-white/[0.05] lg:h-[210px]">
            {/* Top & Bottom Center White Pointers (▼ / ▲) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-white"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 border-x-[7px] border-b-[9px] border-x-transparent border-b-white"
            />

            {/* Side Vignette Fades */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#0B0C10] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#0B0C10] to-transparent"
            />

            {/* Scrolling Track */}
            <div
              className={cn(
                "relative flex items-center gap-[8px]",
                phase === "betting" && "opacity-30"
              )}
              style={{
                position: "absolute",
                left: "50%",
                transform: `translate3d(-${trackOffsetPx}px, 0, 0)`,
                transition: trackAnimated
                  ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.85, 0.18, 1)`
                  : "none",
                willChange: "transform",
              }}
            >
              {Array.from({ length: STRIP_REPEATS }, (_, rep) =>
                WHEEL_SLOTS.map((col, idx) => {
                  const key = `${rep}-${idx}`;
                  const isResultWinner = phase === "result" && winningColor === col;
                  const bg =
                    col === "red"
                      ? "bg-gradient-to-b from-[#FF5442] to-[#D92B1E]"
                      : col === "blue"
                      ? "bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]"
                      : "bg-gradient-to-b from-[#22C55E] to-[#159947]";
                  return (
                    <div
                      key={key}
                      className={cn(
                        "flex h-[126px] w-[86px] shrink-0 flex-col items-center justify-between rounded-[12px] p-2.5 shadow-lg transition-opacity duration-300",
                        bg,
                        phase === "result" && !isResultWinner && "opacity-25",
                        isResultWinner && "ring-2 ring-white/80 shadow-[0_0_28px_rgba(255,255,255,0.45)]"
                      )}
                    >
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-black/45 tabular-nums">
                        <Users className="h-3 w-3" />
                        <span>{col === "blue" ? 1 : 2}</span>
                      </span>
                      <div className="flex items-center justify-center">
                        <OneWinCardEmblemSvg />
                      </div>
                      <span className="h-2" />
                    </div>
                  );
                })
              )}
            </div>

            {/* Countdown Overlay: 7..0 + Place your bets! */}
            {phase === "betting" && (
              <div className="pointer-events-none relative z-20 text-center">
                <p className="text-[36px] leading-none font-bold text-[#3B82F6] tabular-nums drop-shadow">
                  {countdown}
                </p>
                <p className="mt-1.5 text-[13.5px] font-semibold text-white">Place your bets!</p>
              </div>
            )}

            {/* Winning Multiplier Overlay */}
            {phase === "result" && winToast && (
              <div className="pointer-events-none absolute top-1 z-30 text-center">
                <p className="text-[20px] leading-none font-black text-[#3B82F6] drop-shadow">
                  x{winningMult}
                </p>
                <p className="text-[11px] font-bold text-white">You Win!</p>
              </div>
            )}
          </div>

          {/* BETTING CONSOLE: Total bet + 3 Color Zones + Undo / Chip / x2 */}
          <div className="relative rounded-[14px] bg-[#14161D] p-3 ring-1 ring-white/[0.05]">
            <p className="mb-2.5 text-center text-[12.5px] font-medium text-[#8B92A3] tabular-nums">
              Total bet{" "}
              <strong className="font-bold text-white">{formatAmount(totalBet, currency)}</strong>
            </p>

            {/* 3 Side-by-Side Color Betting Zones: Red x2 | Blue x14 | Green x2 */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    color: "red" as const,
                    label: "x2",
                    bg: "bg-gradient-to-b from-[#F04438] to-[#C8281E]",
                    glow: "shadow-[0_0_24px_rgba(240,68,56,0.65)] ring-2 ring-white/75",
                  },
                  {
                    color: "blue" as const,
                    label: "x14",
                    bg: "bg-gradient-to-b from-[#257AF6] to-[#1353C9]",
                    glow: "shadow-[0_0_24px_rgba(37,122,246,0.65)] ring-2 ring-white/75",
                  },
                  {
                    color: "green" as const,
                    label: "x2",
                    bg: "bg-gradient-to-b from-[#22C55E] to-[#149644]",
                    glow: "shadow-[0_0_24px_rgba(34,197,94,0.65)] ring-2 ring-white/75",
                  },
                ] as const
              ).map((zone) => {
                const stakeOnZone = bets[zone.color];
                const isWinner = phase === "result" && winningColor === zone.color;
                return (
                  <button
                    key={zone.color}
                    type="button"
                    disabled={phase !== "betting"}
                    onClick={() => handleAddChip(zone.color)}
                    className={cn(
                      "relative flex h-[62px] items-center justify-center overflow-hidden rounded-[10px] transition active:scale-[0.97]",
                      zone.bg,
                      phase !== "betting" && !isWinner && stakeOnZone === 0 && "opacity-35",
                      isWinner && zone.glow
                    )}
                  >
                    <span className="text-[32px] font-black tracking-tight text-white/30 select-none">
                      {zone.label}
                    </span>

                    {stakeOnZone > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-[#FACC15] bg-[#161820] text-[11px] font-extrabold text-white shadow-xl tabular-nums">
                          {formatCompact(stakeOnZone)}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Radial Chip Picker Popover (Exact 00:18!) */}
            {chipPickerOpen && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-[#0D0E12] p-2.5 ring-1 ring-white/10">
                {cfg.chips.map((c) => {
                  const active = selectedChip === c.value;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => {
                        setSelectedChip(c.value);
                        setChipPickerOpen(false);
                      }}
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed text-[11px] font-extrabold tabular-nums transition",
                        active
                          ? "border-[#FACC15] bg-[#262936] text-white scale-105"
                          : "border-[#64748B] bg-[#171922] text-[#CBD5E1] hover:border-white"
                      )}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Bottom Controls Row: Undo | Center Chip | x2 / Rebet */}
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <button
                type="button"
                disabled={phase !== "betting" || undoStack.length === 0}
                onClick={handleUndo}
                aria-label="Undo last chip"
                className="flex h-[46px] items-center justify-center rounded-[10px] bg-[#1E212B] text-[#C8CDD8] transition hover:bg-[#282C38] hover:text-white disabled:opacity-35"
              >
                <Undo2 className="h-5 w-5" />
              </button>

              <button
                type="button"
                disabled={phase !== "betting"}
                onClick={() => setChipPickerOpen((v) => !v)}
                aria-label="Select chip denomination"
                className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-dashed border-[#FACC15] bg-[#161820] text-[13px] font-extrabold text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                {formatCompact(selectedChip)}
              </button>

              <button
                type="button"
                disabled={phase !== "betting" || (totalBet === 0 && prevTotalBet === 0)}
                onClick={handleDoubleOrRebet}
                className="flex h-[46px] items-center justify-center rounded-[10px] bg-[#0075FF] text-[14px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.98] disabled:bg-[#173257] disabled:text-white/40"
              >
                {totalBet === 0 && prevTotalBet > 0 ? (
                  <RotateCcw className="h-5 w-5" />
                ) : (
                  "x2"
                )}
              </button>
            </div>
          </div>

          {/* LIVE BETS SECTION ("also it has live bets") */}
          <div className="rounded-[12px] bg-[#14161D] p-3.5 ring-1 ring-white/[0.05]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[14.5px] font-bold text-white">Live Bets</h3>

              <div className="flex items-center gap-1 rounded-[8px] bg-[#0D0E12] p-1">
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
                  <span className="tabular-nums">{onlineCount}</span>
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
              <span className="text-center">Color / Mult</span>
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
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2C303D] text-[#A0A7B8]">
                      <User className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[12.5px] font-semibold text-white">
                        {row.player}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#8B92A3]">
                        {row.bet.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-1.5">
                    <span
                      className={cn(
                        "h-2.5 w-2.5 rounded-full",
                        row.color === "red"
                          ? "bg-[#FF4D3D]"
                          : row.color === "blue"
                          ? "bg-[#3B82F6]"
                          : "bg-[#1ED760]"
                      )}
                    />
                    <span className="text-[12px] font-semibold text-[#D5DAE5]">
                      {row.multiplier && row.multiplier > 0
                        ? `×${row.multiplier}`
                        : row.color === "blue"
                        ? "x14"
                        : "x2"}
                    </span>
                  </div>

                  <span
                    className={cn(
                      "text-right text-[12.5px] font-bold",
                      row.win && row.win > 0 ? "text-[#3B82F6]" : "text-[#7A8090]"
                    )}
                  >
                    {row.win && row.win > 0
                      ? row.win.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : "--"}
                  </span>
                </div>
              ))}
              {feedTab === "my" && myFeed.length === 0 && (
                <p className="py-5 text-center text-[12px] text-[#7A8090]">
                  Drop chips on Red, Blue, or Green to see your rounds here.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {rulesOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#14161D] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Instant Double</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="text-[#8B92A3] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#C8CDD8]">
              <li>1. During the <strong>7-second countdown</strong>, tap <strong className="text-[#FF4D3D]">Red (x2)</strong>, <strong className="text-[#3B82F6]">Blue (x14)</strong>, or <strong className="text-[#1ED760]">Green (x2)</strong> to place chips.</li>
              <li>2. Tap the center chip to change denomination, <strong>Undo</strong> to remove your last chip, or <strong>x2 / Rebet</strong> to double or repeat.</li>
              <li>3. When the 15-card roulette stops under the white pointer, winning bets pay out instantly!</li>
            </ul>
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
