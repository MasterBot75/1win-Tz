"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Dices,
  Keyboard,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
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
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";

interface DiceGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type Direction = "over" | "under";
type LiveTab = "live" | "my" | "top";

interface RollPill {
  id: string;
  roll: number;
  won: boolean;
}

interface WinToastState {
  id: number;
  payout: number;
  multiplier: number;
}

interface LiveBetRow {
  id: string;
  player: string;
  roll: number;
  condition: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const RTP_PERCENT = 94;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 100, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 10, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 200, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const LIVE_NAMES = [
  "DarDice255",
  "Kirill990",
  "S14c14",
  "MoshiRoll",
  "ZanzibarPro",
  "SimbaLuck",
  "ArushaKing",
  "Poovi",
];

function computeMultiplier(target: number, direction: Direction): {
  winChance: number;
  multiplier: number;
} {
  const winChance = direction === "over" ? 100 - target : target - 1;
  const safeChance = Math.max(1, Math.min(98, winChance));
  const multiplier = Math.max(
    1.01,
    Math.floor((RTP_PERCENT / safeChance) * 100) / 100
  );
  return { winChance: safeChance, multiplier };
}

function formatMoney(val: number): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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

export function DiceGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: DiceGameProps) {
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
  const [target, setTarget] = useState<number>(50);
  const [direction, setDirection] = useState<Direction>("over");
  const [isRolling, setIsRolling] = useState<boolean>(false);

  const [lastRoll, setLastRoll] = useState<number>(50);
  const [lastWon, setLastWon] = useState<boolean | null>(null);
  const [isDraggingSlider, setIsDraggingSlider] = useState<boolean>(false);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [gameMode, setGameMode] = useState<"manual" | "auto" | "strategy">("manual");
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [strategyOnLoss, setStrategyOnLoss] = useState<"same" | "double">("same");
  const [recentRolls, setRecentRolls] = useState<RollPill[]>([
    { id: "init-1", roll: 55, won: true },
    { id: "init-2", roll: 74, won: true },
    { id: "init-3", roll: 46, won: true },
    { id: "init-4", roll: 53, won: true },
    { id: "init-5", roll: 60, won: true },
    { id: "init-6", roll: 1, won: false },
    { id: "init-7", roll: 28, won: true },
    { id: "init-8", roll: 7, won: false },
    { id: "init-9", roll: 89, won: true },
    { id: "init-10", roll: 88, won: true },
  ]);
  const [winToast, setWinToast] = useState<WinToastState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets bottom section
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [onlineCount, setOnlineCount] = useState<number>(48);
  const [liveBets, setLiveBets] = useState<LiveBetRow[]>(() => [
    { id: "dc-1", player: "DarDice255", roll: 88, condition: "Over 50", bet: 500, multiplier: 1.88, win: 940 },
    { id: "dc-2", player: "Kirill990", roll: 33, condition: "Over 50", bet: 1000, multiplier: null, win: null },
    { id: "dc-3", player: "S14c14", roll: 14, condition: "Under 30", bet: 2000, multiplier: 3.24, win: 6480 },
    { id: "dc-4", player: "MoshiRoll", roll: 74, condition: "Over 60", bet: 500, multiplier: 2.35, win: 1175 },
    { id: "dc-5", player: "ZanzibarPro", roll: 18, condition: "Over 50", bet: 500, multiplier: null, win: null },
  ]);
  const [myBets, setMyBets] = useState<LiveBetRow[]>([]);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (user) setLiveBalance(Number(user.wallet.balance));
  }, [user]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStakeInput(cfg.defaultStake.toFixed(2));
  }, [cfg.demoStart, cfg.defaultStake]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Ambient Live Bets feed
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      setOnlineCount((c) => Math.max(26, Math.min(82, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const dir: Direction = Math.random() < 0.6 ? "over" : "under";
      const tgt = [25, 40, 50, 60, 75][Math.floor(Math.random() * 5)];
      const roll = 1 + Math.floor(Math.random() * 100);
      const won = dir === "over" ? roll > tgt : roll < tgt;
      const { multiplier } = computeMultiplier(tgt, dir);
      const bet = [500, 1000, 2000, 5000][Math.floor(Math.random() * 4)];
      setLiveBets((prev) => [
        {
          id: `dc-${Date.now()}-${Math.random()}`,
          player,
          roll,
          condition: `${dir === "over" ? "Over" : "Under"} ${tgt}`,
          bet,
          multiplier: won ? multiplier : null,
          win: won ? Number((bet * multiplier).toFixed(2)) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3100);
    return () => clearInterval(interval);
  }, [stage]);

  const playTone = useCallback(
    (kind: "roll" | "win" | "loss") => {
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

        if (kind === "win") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.08);
          gain.gain.setValueAtTime(0.07, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
          osc.start();
          osc.stop(ctx.currentTime + 0.26);
        } else if (kind === "loss") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(240, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.12);
          gain.gain.setValueAtTime(0.045, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
          osc.start();
          osc.stop(ctx.currentTime + 0.15);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(480, ctx.currentTime);
          gain.gain.setValueAtTime(0.03, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
          osc.start();
          osc.stop(ctx.currentTime + 0.06);
        }
      } catch {
        // ignore
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const { winChance, multiplier } = computeMultiplier(target, direction);
  const parsedStake = parseFloat(stakeInput);
  const safeStake = Number.isFinite(parsedStake) && parsedStake > 0 ? parsedStake : cfg.defaultStake;
  const possiblePayout = Number((safeStake * multiplier).toFixed(2));

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((r) => r.win !== null)
      .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
      .slice(0, 15);
  }, [myBets, liveBets]);

  const handleStakeAdjust = (action: "half" | "double" | "max") => {
    if (isRolling) return;
    let next = safeStake;
    if (action === "half") next = Math.max(cfg.min, safeStake / 2);
    if (action === "double") next = Math.min(cfg.max, safeStake * 2);
    if (action === "max") next = Math.max(cfg.min, Math.min(cfg.max, displayedBalance));
    setStakeInput(next.toFixed(2));
  };

  const handleRoll = async () => {
    if (isRolling) return;
    setErrorMsg(null);
    setWinToast(null);

    if (!Number.isFinite(parsedStake) || parsedStake < cfg.min || parsedStake > cfg.max) {
      setErrorMsg(
        `Stake must be between ${currency} ${cfg.min.toLocaleString()} and ${currency} ${cfg.max.toLocaleString()}.`
      );
      return;
    }

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return;
      }
      if (liveBalance < parsedStake) {
        setErrorMsg("Insufficient balance. Please deposit or switch to Demo mode.");
        return;
      }
    } else if (demoBalance < parsedStake) {
      setErrorMsg("Insufficient demo balance. Resetting demo credits...");
      setDemoBalance(cfg.demoStart);
      return;
    }

    setIsRolling(true);
    playTone("roll");

    let roll = 50;
    let won = false;
    let payout = 0;
    let finalMult = multiplier;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/dice", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stake: parsedStake, target, direction }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Roll failed. Please try again.");
          setIsRolling(false);
          return;
        }
        roll = Number(data.roll);
        won = Boolean(data.won);
        payout = Number(data.payout ?? 0);
        finalMult = Number(data.multiplier ?? multiplier);
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();
      } catch {
        setErrorMsg("Network error. Please try again.");
        setIsRolling(false);
        return;
      }
    } else {
      await new Promise((r) => setTimeout(r, 200));
      roll = 1 + Math.floor(Math.random() * 100);
      won = direction === "over" ? roll > target : roll < target;
      payout = won ? Number((parsedStake * multiplier).toFixed(2)) : 0;
      setDemoBalance((b) => Number(Math.max(0, b - parsedStake + payout).toFixed(2)));
    }

    setLastRoll(roll);
    setLastWon(won);
    setRecentRolls((prev) => [
      { id: `r-${Date.now()}-${Math.random()}`, roll, won },
      ...prev.slice(0, 11),
    ]);

    const playerLabel = user?.email?.split("@")[0] || "You";
    const row: LiveBetRow = {
      id: `my-${Date.now()}-${Math.random()}`,
      player: playerLabel,
      roll,
      condition: `${direction === "over" ? "Over" : "Under"} ${target}`,
      bet: parsedStake,
      multiplier: won ? finalMult : null,
      win: won ? payout : null,
    };
    setMyBets((prev) => [row, ...prev.slice(0, 29)]);
    setLiveBets((prev) => [row, ...prev.slice(0, 24)]);

    if (won) {
      playTone("win");
      setWinToast({ id: Date.now(), payout, multiplier: finalMult });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setWinToast(null), 2600);
    } else {
      playTone("loss");
      if (gameMode === "strategy" && strategyOnLoss === "double") {
        const nextStake = Math.min(cfg.max, Number((parsedStake * 2).toFixed(2)));
        setStakeInput(nextStake.toFixed(2));
      }
    }

    setIsRolling(false);
  };

  useEffect(() => {
    if (!autoRunning || stage !== "playing" || isRolling) return;
    const tid = window.setTimeout(() => {
      void handleRoll();
    }, turboMode ? 320 : 680);
    return () => window.clearTimeout(tid);
  }, [autoRunning, stage, isRolling, turboMode]);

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

  // =========================================================================
  // STAGE 1: PRELAUNCH (Unified Mobile + Desktop Blurred Theater)
  // =========================================================================
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Dice"
          description="1win Games · Slide your target, pick Over or Under, and roll 1–100 for instant payouts up to x94"
          coverSrc="/games/dice.jpg"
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
          title="Dice"
          coverSrc="/games/dice.jpg"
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
  // STAGE 2: LIVE GAMEPLAY (Deep Petrol #06131B Theme matching video 100%)
  // =========================================================================
  const displayedLiveRows =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

  const sliderPct = ((target - 1) / 99) * 100;
  const rollPct = ((lastRoll - 1) / 99) * 100;

  return (
    <div
      className={cn(
        "w-full bg-[#06131B] text-white",
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto"
          : "fixed inset-0 z-50 overflow-y-auto lg:static lg:z-auto lg:overflow-visible lg:rounded-2xl lg:border lg:border-white/10"
      )}
    >
      {/* Mobile Outer App Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-[#06131B]/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={onClose}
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
                if (!user) openAuthModal("login");
                else setPlayMode("real");
              } else {
                setPlayMode("demo");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D2330] px-2.5 py-1.5 text-xs font-bold text-white ring-1 ring-white/10"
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
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0D2330] text-[#CFE2EC] ring-1 ring-white/10"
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

      {/* Desktop Top Utility Bar (Exact match to desktop screenshot) */}
      <div className="hidden items-center justify-between bg-[#07161F] px-1 pb-3 pt-1 lg:flex">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102533] px-3.5 py-2 text-xs font-bold text-[#DCEBF4] ring-1 ring-white/[0.06] transition hover:bg-[#173446]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back
          </button>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#CFE2EC]">
            <span>Demo mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={playMode === "demo"}
              onClick={() => {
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
                  playMode === "demo" ? "translate-x-4.5" : "translate-x-1"
                )}
              />
            </button>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            aria-label="Share"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
              aria-label="Bookmark"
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
            onClick={() => setFullscreen((f) => !f)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            aria-label="Fullscreen"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* DESKTOP TWO-COLUMN THEATER (Exact match to screenshot) */}
      <div className="hidden lg:block">
        <div className="relative grid grid-cols-[340px_1fr] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#07161F] shadow-2xl xl:grid-cols-[360px_1fr]">
          {/* LEFT CONTROL PANEL */}
          <div className="flex min-h-[540px] flex-col justify-between border-r border-white/[0.06] bg-[#102430] p-4">
            <div className="space-y-4">
              {/* Balance + 3 Utility Icons */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7DA1B6]">
                    <Wallet className="h-3 w-3" />
                    <span>Your Balance</span>
                    {playMode === "demo" && (
                      <button
                        type="button"
                        onClick={() => setDemoBalance(cfg.demoStart)}
                        className="ml-1 rounded bg-[#18384A] px-1.5 py-0.5 text-[10px] font-bold text-[#60A5FA] hover:bg-[#1F4860]"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-black text-white tabular-nums">
                    <span className="font-bold text-[#7DA1B6]">{currency}</span>{" "}
                    {formatMoney(displayedBalance)}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label="Toggle Sound"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#183344] text-[#9BB7C8] hover:bg-[#204257] hover:text-white"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTurboMode((t) => !t)}
                    aria-label="Turbo Mode"
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg transition",
                      turboMode
                        ? "bg-[#0075FF] text-white"
                        : "bg-[#183344] text-[#9BB7C8] hover:bg-[#204257] hover:text-white"
                    )}
                  >
                    <Zap className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRulesOpen(true)}
                    aria-label="Settings"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#183344] text-[#9BB7C8] hover:bg-[#204257] hover:text-white"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 3-Column Row: Multiplier | Over/Under | Win chance */}
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#7DA1B6]">
                    Multiplier
                  </span>
                  <div className="flex h-10 items-center rounded-lg border border-white/[0.06] bg-[#081923] px-2.5 text-xs font-extrabold text-white tabular-nums">
                    x{multiplier.toFixed(2)}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#7DA1B6]">
                    {direction === "over" ? "Over" : "Under"}
                  </span>
                  <div className="flex h-10 items-center justify-between rounded-lg border border-white/[0.06] bg-[#081923] pl-2.5 pr-1">
                    <span className="text-xs font-extrabold text-white tabular-nums">
                      {target}
                    </span>
                    <button
                      type="button"
                      disabled={isRolling}
                      onClick={() =>
                        setDirection((d) => (d === "over" ? "under" : "over"))
                      }
                      aria-label="Flip Over/Under"
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-[#163445] text-[#DCEBF4] hover:bg-[#1E455C]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#7DA1B6]">
                    Win chance
                  </span>
                  <div className="flex h-10 items-center justify-between rounded-lg border border-white/[0.06] bg-[#081923] px-2.5 text-xs font-extrabold text-white tabular-nums">
                    <span>{winChance}</span>
                    <span className="text-[#7DA1B6]">%</span>
                  </div>
                </div>
              </div>

              {/* Bet Amount Box with inline 1/2, x2, MAX */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#7DA1B6]">
                  Bet amount
                </label>
                <div className="flex items-center gap-1 rounded-lg border border-white/[0.06] bg-[#081923] p-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2">
                    <span className="text-xs font-bold text-[#7DA1B6]">{currency}</span>
                    <input
                      type="number"
                      step="any"
                      disabled={isRolling}
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full bg-transparent text-xs font-extrabold text-white outline-none tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isRolling}
                    onClick={() => handleStakeAdjust("half")}
                    className="rounded-md bg-[#173445] px-2.5 py-1.5 text-[11px] font-bold text-[#DCEBF4] hover:bg-[#20455B]"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    disabled={isRolling}
                    onClick={() => handleStakeAdjust("double")}
                    className="rounded-md bg-[#173445] px-2.5 py-1.5 text-[11px] font-bold text-[#DCEBF4] hover:bg-[#20455B]"
                  >
                    x2
                  </button>
                  <button
                    type="button"
                    disabled={isRolling}
                    onClick={() => handleStakeAdjust("max")}
                    className="rounded-md bg-[#173445] px-2.5 py-1.5 text-[11px] font-bold text-[#DCEBF4] hover:bg-[#20455B]"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-2 text-[11px] font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Primary Action Row: [Dice random target] + [Blue Bet Button] */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={() => setTarget(Math.floor(15 + Math.random() * 70))}
                  title="Randomize target"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1A3546] text-white transition hover:bg-[#22455B]"
                >
                  <Dices className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={() => {
                    if (gameMode === "auto") {
                      setAutoRunning((r) => !r);
                      if (!autoRunning) void handleRoll();
                    } else {
                      void handleRoll();
                    }
                  }}
                  className={cn(
                    "flex h-11 flex-1 items-center justify-center rounded-lg text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70",
                    autoRunning
                      ? "bg-rose-600 shadow-rose-600/30"
                      : "bg-[#0075FF] shadow-[#0075FF]/30"
                  )}
                >
                  {isRolling ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  ) : autoRunning ? (
                    "Stop Auto"
                  ) : (
                    "Bet"
                  )}
                </button>
              </div>

              {/* Possible Payout */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#7DA1B6]">
                  Possible payout x{multiplier.toFixed(2)}
                </label>
                <div className="flex h-10 items-center rounded-lg border border-white/[0.06] bg-[#0B1E2A] px-3 text-xs font-extrabold text-white tabular-nums">
                  <span className="mr-1.5 font-bold text-[#7DA1B6]">{currency}</span>
                  {formatMoney(possiblePayout)}
                </div>
              </div>

              {/* Game Mode Segmented Control: Manual | Auto | Strategy */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-[#7DA1B6]">
                  Game mode
                </span>
                <div className="grid grid-cols-3 rounded-lg bg-[#081923] p-1">
                  {(
                    [
                      { id: "manual", label: "Manual" },
                      { id: "auto", label: "Auto" },
                      { id: "strategy", label: "Strategy" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setGameMode(m.id);
                        if (m.id !== "auto") setAutoRunning(false);
                      }}
                      className={cn(
                        "rounded-md py-2 text-xs font-bold transition",
                        gameMode === m.id
                          ? "bg-[#1C3B4D] text-white shadow-sm"
                          : "text-[#7DA1B6] hover:text-white"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {gameMode === "strategy" && (
                  <div className="mt-2 flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#081923] px-3 py-2 text-[11px]">
                    <span className="text-[#7DA1B6]">On loss:</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStrategyOnLoss("same")}
                        className={cn(
                          "rounded px-2 py-0.5 font-bold",
                          strategyOnLoss === "same"
                            ? "bg-[#1C3B4D] text-white"
                            : "text-[#7DA1B6]"
                        )}
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        onClick={() => setStrategyOnLoss("double")}
                        className={cn(
                          "rounded px-2 py-0.5 font-bold",
                          strategyOnLoss === "double"
                            ? "bg-[#0075FF] text-white"
                            : "text-[#7DA1B6]"
                        )}
                      >
                        Martingale x2
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Left Panel Footer: DICE + PF protected */}
            <div className="mt-6 flex items-center justify-between border-t border-white/[0.05] pt-3">
              <span className="text-lg font-black tracking-[0.16em] text-[#5B7A8C]">
                DICE
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7DA1B6]">
                <span>PF protected</span>
                <ShieldCheck className="h-3.5 w-3.5 text-[#9BB7C8]" />
                <Keyboard className="ml-1 h-3.5 w-3.5 text-[#7DA1B6]" />
              </div>
            </div>
          </div>

          {/* RIGHT STAGE ARENA */}
          <div className="relative flex flex-col justify-between bg-[#07161F] p-5">
            {/* Win Toast Overlay */}
            {winToast && (
              <div
                key={winToast.id}
                className="pointer-events-none absolute right-5 top-14 z-30 w-72 animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <div className="flex items-start gap-2.5 rounded-xl border border-[#22C55E]/35 bg-[#0D2533]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
                  <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 fill-[#22C55E] text-[#052E16]" />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-black text-white">You Win!</div>
                    <div className="mt-0.5 text-[#CFE2EC]">
                      <strong className="font-black text-[#35E67A] tabular-nums">
                        {currency} {formatMoney(winToast.payout)}
                      </strong>{" "}
                      credited
                    </div>
                    <div className="text-[11px] text-[#8EA8B8]">
                      Multiplier{" "}
                      <strong className="font-black text-[#35E67A]">
                        x{winToast.multiplier.toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Top Recent Roll History Pills */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2">
              {recentRolls.slice(0, 14).map((pill) => (
                <span
                  key={pill.id}
                  className={cn(
                    "shrink-0 rounded-md px-2.5 py-1 text-xs font-extrabold tabular-nums",
                    pill.won
                      ? "bg-[#0D6E3D] text-[#D1FAE5]"
                      : "bg-[#223542] text-[#9CB4C4]"
                  )}
                >
                  {pill.roll}
                </span>
              ))}
            </div>

            {/* Center Split-Glow Stage + Floating Hexagon + Wide Slider */}
            <div className="relative my-auto flex flex-1 flex-col items-center justify-center px-6 py-8">
              {/* Wide Slider Container with Full-Height Aligned Split Glow & Hairline */}
              <div className="relative z-10 w-full max-w-[680px] py-16">
                {/* Vertical Split Red / Green Ambient Glow Backdrop aligned exactly to track */}
                <div className="pointer-events-none absolute inset-x-6 inset-y-0 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0"
                    style={{
                      width: `${sliderPct}%`,
                      background:
                        direction === "over"
                          ? "linear-gradient(180deg, rgba(225,29,72,0) 0%, rgba(225,29,72,0.28) 45%, rgba(225,29,72,0.28) 58%, rgba(225,29,72,0) 100%)"
                          : "linear-gradient(180deg, rgba(16,185,129,0) 0%, rgba(16,185,129,0.28) 45%, rgba(16,185,129,0.28) 58%, rgba(16,185,129,0) 100%)",
                    }}
                  />
                  <div
                    className="absolute inset-y-0 right-0"
                    style={{
                      width: `${100 - sliderPct}%`,
                      background:
                        direction === "over"
                          ? "linear-gradient(180deg, rgba(16,185,129,0) 0%, rgba(16,185,129,0.28) 45%, rgba(16,185,129,0.28) 58%, rgba(16,185,129,0) 100%)"
                          : "linear-gradient(180deg, rgba(225,29,72,0) 0%, rgba(225,29,72,0.28) 45%, rgba(225,29,72,0.28) 58%, rgba(225,29,72,0) 100%)",
                    }}
                  />
                  {/* Crisp Target Vertical Hairline passing directly through slider thumb */}
                  <div
                    className="absolute inset-y-2 w-[1px] bg-white/30"
                    style={{ left: `${sliderPct}%` }}
                  />
                </div>

                {/* Floating Markers Row Above Slider: Reactive Hexagon + Dragging Target Tooltip */}
                <div className="relative z-20 mx-6 mb-3 h-20">
                  {/* Reactive Hexagon Result Marker (switches green/white live as slider crosses it!) */}
                  {(() => {
                    const rollInWinZone =
                      direction === "over" ? lastRoll > target : lastRoll < target;
                    return (
                      <div
                        className="pointer-events-none absolute bottom-1 -translate-x-1/2 transition-all duration-300 ease-out"
                        style={{ left: `${Math.max(2, Math.min(98, rollPct))}%` }}
                      >
                        <div className="flex flex-col items-center">
                          <div
                            className={cn(
                              "flex h-12 w-11 items-center justify-center text-base font-black tabular-nums shadow-xl transition-colors duration-150",
                              rollInWinZone
                                ? "bg-[#12C457] text-[#052E16]"
                                : "bg-white text-[#E11D48]"
                            )}
                            style={{
                              clipPath:
                                "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
                            }}
                          >
                            {lastRoll}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* White Floating Tooltip Card Above Slider Thumb while Dragging */}
                  {isDraggingSlider && (
                    <div
                      className="pointer-events-none absolute bottom-0 z-30 -translate-x-1/2"
                      style={{ left: `${sliderPct}%` }}
                    >
                      <div className="flex flex-col items-center">
                        <div className="min-w-[68px] rounded-xl bg-white px-3 py-2 text-center shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
                          <div className="text-[10px] font-semibold text-slate-500">
                            {direction === "over" ? "Over" : "Under"}
                          </div>
                          <div className="text-base font-black leading-tight text-slate-900 tabular-nums">
                            {target}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                            x{multiplier.toFixed(2)}
                          </div>
                        </div>
                        <div className="h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent border-t-white" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Dark Petrol Slider Bar Card */}
                <div className="relative z-10 rounded-xl border border-white/[0.06] bg-[#102430]/95 px-6 pb-5 pt-4 shadow-2xl">
                  <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#9CB4C4] tabular-nums">
                    <span>1</span>
                    <span>50</span>
                    <span>100</span>
                  </div>

                  {/* Tick Marks */}
                  <div className="mb-2.5 flex justify-between px-1">
                    {Array.from({ length: 21 }).map((_, idx) => (
                      <span
                        key={idx}
                        className={cn(
                          "w-[1px] bg-white/15",
                          idx % 5 === 0 ? "h-2.5 bg-white/30" : "h-1.5"
                        )}
                      />
                    ))}
                  </div>

                  {/* Dual-Color Track + Silver Circular Thumb */}
                  <div className="relative flex h-8 items-center">
                    <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#091821]">
                      <div
                        className="absolute inset-y-0 left-0"
                        style={{
                          width: `${sliderPct}%`,
                          backgroundColor:
                            direction === "over" ? "#F41E3C" : "#12E05D",
                        }}
                      />
                      <div
                        className="absolute inset-y-0 right-0"
                        style={{
                          width: `${100 - sliderPct}%`,
                          backgroundColor:
                            direction === "over" ? "#12E05D" : "#F41E3C",
                        }}
                      />
                    </div>

                    <div
                      className="pointer-events-none absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#D8E2EA] text-[10px] font-black text-[#0F172A] shadow-lg"
                      style={{ left: `${sliderPct}%` }}
                    >
                      ◂▸
                    </div>

                    <input
                      type="range"
                      min={7}
                      max={99}
                      step={1}
                      disabled={isRolling}
                      value={target}
                      onPointerDown={() => setIsDraggingSlider(true)}
                      onPointerUp={() => setIsDraggingSlider(false)}
                      onPointerCancel={() => setIsDraggingSlider(false)}
                      onBlur={() => setIsDraggingSlider(false)}
                      onChange={(e) => setTarget(Number(e.target.value))}
                      aria-label="Target number"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="h-2" />
          </div>
        </div>

        {/* Desktop Game Info Row below theater (exact match to bottom of screenshot) */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/dice.jpg"
              alt="Dice"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Dice</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Dice Game — Play Online at 1win Casino
            </p>
          </div>
        </div>
      </div>

      {/* Main Content (Mobile Full Layout + Shared Live Bets) */}
      <div className="relative mx-auto max-w-4xl px-3 pt-3 pb-24 lg:max-w-none lg:px-0 lg:pt-4 lg:pb-6">
        <div className="lg:hidden">
        {/* Floating You Win! Toast (exact match to video 00:54 & 00:59) */}
        {winToast && (
          <div
            key={winToast.id}
            className="fixed inset-x-3 top-14 z-40 mx-auto max-w-md animate-in fade-in slide-in-from-top-2 duration-200 lg:absolute lg:top-3"
          >
            <div className="flex items-start gap-3 rounded-2xl border border-[#22C55E]/30 bg-[#0D2533]/95 px-4 py-3 shadow-2xl backdrop-blur-md">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 fill-[#22C55E] text-[#052E16]" />
              <div className="min-w-0 flex-1 text-xs">
                <div className="text-sm font-black text-white">You Win!</div>
                <div className="mt-0.5 text-[#CFE2EC]">
                  <strong className="font-black text-[#35E67A] tabular-nums">
                    {currency} {formatMoney(winToast.payout)}
                  </strong>{" "}
                  has been credited to your account
                </div>
                <div className="mt-0.5 text-[#8EA8B8]">
                  Multiplier{" "}
                  <strong className="font-black text-[#35E67A] tabular-nums">
                    x{winToast.multiplier.toFixed(2)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Balance + DICE Title Header */}
        <div className="relative flex items-center justify-between px-1 pb-2">
          <div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#6F95AA]">
              <Wallet className="h-3 w-3" />
              <span>Your Balance</span>
            </div>
            <div className="mt-0.5 text-sm font-black text-white tabular-nums">
              {currency} {formatMoney(displayedBalance)}
            </div>
          </div>

          <div className="text-lg font-black tracking-[0.2em] text-[#6E8B9E]">
            DICE
          </div>

          <div className="w-20 text-right">
            {playMode === "demo" && (
              <button
                type="button"
                onClick={() => setDemoBalance(cfg.demoStart)}
                className="rounded-lg bg-[#0F2736] px-2 py-1 text-[10px] font-bold text-[#7CE6FF]"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Recent Roll History Pills */}
        <div className="no-scrollbar mb-2 flex min-h-[28px] items-center gap-1.5 overflow-x-auto px-0.5">
          {recentRolls.map((pill) => (
            <span
              key={pill.id}
              className={cn(
                "shrink-0 rounded-lg px-2.5 py-1 text-xs font-black tabular-nums",
                pill.won
                  ? "bg-[#0E3D2F] text-[#35E67A]"
                  : "bg-[#162C3B] text-[#8EA8B8]"
              )}
            >
              {pill.roll}
            </span>
          ))}
        </div>

        {/* MAIN SPLIT RED/GREEN DICE STAGE + INTERACTIVE SLIDER */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0A1D28] shadow-2xl">
          {/* Split Red/Green Gradient Zone + Sliding Hexagonal Roll Marker */}
          <div className="relative h-[190px] w-full overflow-hidden sm:h-[220px]">
            {/* Left Zone */}
            <div
              className="absolute inset-y-0 left-0 transition-all duration-100"
              style={{
                width: `${sliderPct}%`,
                background:
                  direction === "over"
                    ? "linear-gradient(180deg, rgba(190,18,60,0.06) 0%, rgba(190,18,60,0.28) 100%)"
                    : "linear-gradient(180deg, rgba(16,185,129,0.06) 0%, rgba(16,185,129,0.28) 100%)",
              }}
            />
            {/* Right Zone */}
            <div
              className="absolute inset-y-0 right-0 transition-all duration-100"
              style={{
                width: `${100 - sliderPct}%`,
                background:
                  direction === "over"
                    ? "linear-gradient(180deg, rgba(16,185,129,0.06) 0%, rgba(16,185,129,0.28) 100%)"
                    : "linear-gradient(180deg, rgba(190,18,60,0.06) 0%, rgba(190,18,60,0.28) 100%)",
              }}
            />

            {/* Vertical Divider Line at Target */}
            <div
              className="pointer-events-none absolute inset-y-0 w-[1px] bg-white/15"
              style={{ left: `${sliderPct}%` }}
            />

            {/* Sliding Hexagonal Roll Result Marker (50, 33, 30, 18, 88, 89) */}
            <div
              className="pointer-events-none absolute bottom-4 z-20 -translate-x-1/2 transition-all duration-300 ease-out"
              style={{ left: `${Math.max(7, Math.min(93, rollPct))}%` }}
            >
              <div className="relative flex flex-col items-center">
                <div
                  className={cn(
                    "flex h-12 w-12 items-center justify-center text-lg font-black tabular-nums shadow-xl transition-colors duration-200",
                    lastWon === true
                      ? "bg-[#22C55E] text-[#052E16]"
                      : "bg-white text-[#9F1239]"
                  )}
                  style={{
                    clipPath:
                      "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
                  }}
                >
                  {lastRoll}
                </div>
                <div
                  className={cn(
                    "mt-0.5 h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent",
                    lastWon === true ? "border-t-[#22C55E]" : "border-t-white"
                  )}
                />
              </div>
            </div>
          </div>

          {/* Interactive Range Slider Track (1 — 50 — 100) */}
          <div className="border-t border-white/[0.06] bg-[#0B202D] px-4 pt-3 pb-4">
            <div className="mb-1 flex items-center justify-between text-xs font-bold text-[#8EA8B8] tabular-nums">
              <span>1</span>
              <span>50</span>
              <span>100</span>
            </div>

            {/* Subtle tick marks */}
            <div className="mb-2 flex justify-between px-1">
              {Array.from({ length: 21 }).map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "w-[1px] bg-white/15",
                    idx % 5 === 0 ? "h-2.5 bg-white/30" : "h-1.5"
                  )}
                />
              ))}
            </div>

            {/* Custom Dual-Color Slider Bar */}
            <div className="relative flex h-8 items-center">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#122C3B]">
                <div
                  className="absolute inset-y-0 left-0"
                  style={{
                    width: `${sliderPct}%`,
                    backgroundColor: direction === "over" ? "#E11D48" : "#22C55E",
                  }}
                />
                <div
                  className="absolute inset-y-0 right-0"
                  style={{
                    width: `${100 - sliderPct}%`,
                    backgroundColor: direction === "over" ? "#22C55E" : "#E11D48",
                  }}
                />
              </div>

              {/* Visual Metallic Thumb */}
              <div
                className="pointer-events-none absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#CBD5E1] text-[10px] font-black text-[#0F172A] shadow-lg"
                style={{ left: `${sliderPct}%` }}
              >
                ◂▸
              </div>

              {/* Native Accessible Range Input Overlay */}
              <input
                type="range"
                min={7}
                max={99}
                step={1}
                disabled={isRolling}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                aria-label="Target number"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>

            {/* 3-Column Info Row: Multiplier | Over/Under + Swap | Win chance */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-[#7CA0B5]">
                  Multiplier
                </span>
                <div className="flex h-10 items-center rounded-xl border border-white/[0.07] bg-[#071822] px-3 text-xs font-black text-white tabular-nums">
                  x{multiplier.toFixed(2)}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-[#7CA0B5]">
                  {direction === "over" ? "Over" : "Under"}
                </span>
                <div className="flex h-10 items-center justify-between rounded-xl border border-white/[0.07] bg-[#071822] pr-1.5 pl-3">
                  <span className="text-xs font-black text-white tabular-nums">
                    {target}
                  </span>
                  <button
                    type="button"
                    disabled={isRolling}
                    onClick={() =>
                      setDirection((d) => (d === "over" ? "under" : "over"))
                    }
                    aria-label="Toggle Over or Under"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#163648] text-white transition hover:bg-[#1E4A62]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-[#7CA0B5]">
                  Win chance
                </span>
                <div className="flex h-10 items-center justify-between rounded-xl border border-white/[0.07] bg-[#071822] px-3 text-xs font-black text-white tabular-nums">
                  <span>{winChance}</span>
                  <span className="text-[#7CA0B5]">%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ERROR MESSAGE */}
        {errorMsg && (
          <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* ACTION ROW: [Settings] + Full-Width Blue [Bet] */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            aria-label="Dice settings and rules"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0D2330] text-[#CFE2EC] hover:bg-[#143347]"
          >
            <Settings className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={isRolling}
            onClick={() => void handleRoll()}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-[#1D8EFF] to-[#1477E0] text-sm font-black text-white shadow-lg shadow-[#0075FF]/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70"
          >
            {isRolling ? <Loader2 className="h-5 w-5 animate-spin" /> : "Bet"}
          </button>
        </div>

        {/* BET AMOUNT ROW */}
        <div className="mt-3 space-y-1.5">
          <label className="block text-xs font-semibold text-[#7CA0B5]">
            Bet amount
          </label>
          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#0B1E2B] p-1.5">
            <div className="flex flex-1 items-center gap-2 px-2">
              <span className="text-xs font-bold text-[#7CA0B5]">{currency}</span>
              <input
                type="number"
                step="any"
                disabled={isRolling}
                value={stakeInput}
                onChange={(e) => setStakeInput(e.target.value)}
                className="w-full bg-transparent text-sm font-black text-white outline-none tabular-nums"
              />
            </div>
            <button
              type="button"
              disabled={isRolling}
              onClick={() => handleStakeAdjust("half")}
              className="rounded-lg bg-[#163648] px-3 py-2 text-xs font-extrabold text-[#DCEBF4] hover:bg-[#1D465E]"
            >
              1/2
            </button>
            <button
              type="button"
              disabled={isRolling}
              onClick={() => handleStakeAdjust("double")}
              className="rounded-lg bg-[#163648] px-3 py-2 text-xs font-extrabold text-[#DCEBF4] hover:bg-[#1D465E]"
            >
              x2
            </button>
            <button
              type="button"
              disabled={isRolling}
              onClick={() => handleStakeAdjust("max")}
              className="rounded-lg bg-[#163648] px-3 py-2 text-xs font-extrabold text-[#DCEBF4] hover:bg-[#1D465E]"
            >
              MAX
            </button>
          </div>
        </div>

        {/* POSSIBLE PAYOUT ROW */}
        <div className="mt-3 space-y-1.5">
          <label className="block text-xs font-semibold text-[#7CA0B5]">
            Possible payout x{multiplier.toFixed(2)}
          </label>
          <div className="flex h-11 items-center rounded-xl border border-white/[0.07] bg-[#0B1E2B] px-3.5 text-sm font-black text-white tabular-nums">
            {currency} {formatMoney(possiblePayout)}
          </div>
        </div>
        </div>

        {/* LIVE BETS SECTION AT THE BOTTOM */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0B1E2B]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: "live", label: "Live Bets" },
                  { key: "my", label: "My Bets" },
                  { key: "top", label: "Top" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLiveTab(tab.key)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                    liveTab === tab.key
                      ? "bg-[#183D52] text-white"
                      : "text-[#7CA0B5] hover:text-white"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-[#CFE2EC]">
              <span className="h-2 w-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
              <span className="tabular-nums">{onlineCount}</span>
              <span className="text-[#6F95AA]">online</span>
            </div>
          </div>

          <div className="grid grid-cols-[1.15fr_0.8fr_0.85fr_0.65fr_0.9fr] px-3.5 py-2 text-[11px] font-bold text-[#6F95AA]">
            <span>Player</span>
            <span>Roll</span>
            <span>Bet</span>
            <span className="text-center">Coeff</span>
            <span className="text-right">Win</span>
          </div>

          <div className="max-h-72 divide-y divide-white/[0.04] overflow-y-auto px-3.5 pb-2">
            {displayedLiveRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6F95AA]">
                No rolls yet. Slide your target and tap Bet!
              </div>
            ) : (
              displayedLiveRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.15fr_0.8fr_0.85fr_0.65fr_0.9fr] items-center py-2 text-xs"
                >
                  <span className="truncate pr-1 font-semibold text-[#CFE2EC]">
                    {row.player}
                  </span>
                  <div className="leading-tight">
                    <span className="font-black text-white tabular-nums">{row.roll}</span>
                    <span className="block text-[10px] text-[#6F95AA]">{row.condition}</span>
                  </div>
                  <div className="font-bold text-[#DCEBF4] tabular-nums">
                    {formatMoney(row.bet)}
                  </div>
                  <div className="text-center font-black tabular-nums">
                    {row.multiplier !== null ? (
                      <span className="rounded-md bg-[#1E7BFF]/20 px-1.5 py-0.5 text-[11px] text-[#60A5FA]">
                        x{row.multiplier.toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-[#567487]">--</span>
                    )}
                  </div>
                  <div className="text-right font-extrabold tabular-nums">
                    {row.win !== null ? (
                      <span className="text-[#35E67A]">{formatMoney(row.win)}</span>
                    ) : (
                      <span className="text-[#567487]">--</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D2432] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">How to play Dice</h3>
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
                1. Drag the slider between <strong>7 and 99</strong> and toggle{" "}
                <strong>Over</strong> or <strong>Under</strong> using the swap button.
              </li>
              <li>
                2. Enter your <strong>Bet amount</strong> and tap <strong>Bet</strong>{" "}
                to roll a fair random number from <strong>1 to 100</strong>.
              </li>
              <li>
                3. If the roll lands in the green zone, you instantly win{" "}
                <strong>Bet × Multiplier</strong>.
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
