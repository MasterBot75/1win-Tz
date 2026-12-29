"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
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

interface LimboGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";

interface TargetSlot {
  id: number;
  target: number;
  lastWon: boolean | null;
}

interface HistoryPill {
  id: string;
  mult: number;
  won: boolean;
}

interface WinToastState {
  id: number;
  wins: Array<{ index: number; target: number; payout: number }>;
}

interface HistoryRow {
  id: string;
  player: string;
  bet: number;
  result: number;
  win: number;
}

const RTP_PERCENT = 96; // Exact 48.00000000% win chance at x2.00

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 1300, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 100, demoStart: 5_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 2000, demoStart: 150_000 },
};

function targetToWinChance(target: number): string {
  const safe = Math.max(1.01, Math.min(1_000_000, target));
  const chance = Math.min(95.04, Math.max(0.000096, RTP_PERCENT / safe));
  return chance.toFixed(8);
}

function winChanceToTarget(chance: number): number {
  const safe = Math.min(95.04, Math.max(0.01, chance));
  return Math.max(1.01, Math.min(1_000_000, Math.round((RTP_PERCENT / safe) * 100) / 100));
}

function generateClientLimboRoll(): number {
  const r = Math.random();
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(1_000_000, Math.max(1.0, Math.floor(raw * 100) / 100));
}

function CoinBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922]",
        className
      )}
    >
      TSh
    </span>
  );
}

export function LimboGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: LimboGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<"live" | "my" | "top">("live");
  const [historyLimit, setHistoryLimit] = useState<number>(10);
  const [desktopHistoryOpen, setDesktopHistoryOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  useEffect(() => {
    setDemoBalance(CURRENCY_CONFIG[currency].demoStart);
    setStake(CURRENCY_CONFIG[currency].defaultStake);
    setStakeInput(CURRENCY_CONFIG[currency].defaultStake.toFixed(2));
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;

  // Limbo core state
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(cfg.defaultStake.toFixed(2));
  const [slots, setSlots] = useState<TargetSlot[]>([{ id: 1, target: 2.0, lastWon: null }]);
  const [betType, setBetType] = useState<"manual" | "auto">("manual");
  const [autoRunning, setAutoRunning] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [displayMult, setDisplayMult] = useState<number>(1.0);
  const [lastOutcome, setLastOutcome] = useState<"idle" | "win" | "loss">("idle");
  const [recentPills, setRecentPills] = useState<HistoryPill[]>([]);
  const [winToast, setWinToast] = useState<WinToastState | null>(null);
  const [onlineCount, setOnlineCount] = useState(70);
  const [betHistory, setBetHistory] = useState<HistoryRow[]>([]);
  const [liveHistory, setLiveHistory] = useState<HistoryRow[]>([
    { id: "lmb-1", player: "DarLimbo255", bet: 1300, result: 2.84, win: 2600 },
    { id: "lmb-2", player: "MwanzaX", bet: 5000, result: 1.12, win: 0 },
    { id: "lmb-3", player: "ZanzibarRoll", bet: 2500, result: 4.19, win: 7500 },
    { id: "lmb-4", player: "ArushaBet", bet: 1000, result: 1.45, win: 0 },
    { id: "lmb-5", player: "Simba21", bet: 10000, result: 2.15, win: 20000 },
  ]);

  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRunningRef = useRef(autoRunning);
  const rollingRef = useRef(rolling);
  const playModeRef = useRef(playMode);
  const demoBalanceRef = useRef(demoBalance);

  useEffect(() => {
    autoRunningRef.current = autoRunning;
  }, [autoRunning]);
  useEffect(() => {
    rollingRef.current = rolling;
  }, [rolling]);
  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);
  useEffect(() => {
    demoBalanceRef.current = demoBalance;
  }, [demoBalance]);

  useEffect(() => {
    const names = ["DarLimbo255", "MwanzaX", "ZanzibarRoll", "ArushaBet", "Simba21", "KiliPro", "BongoLuck"];
    const iv = setInterval(() => {
      setOnlineCount((c) => Math.max(48, Math.min(128, c + Math.floor(Math.random() * 5) - 2)));
      const player = names[Math.floor(Math.random() * names.length)];
      const bet = [500, 1000, 1300, 2500, 5000][Math.floor(Math.random() * 5)];
      const result = generateClientLimboRoll();
      const won = result >= 2;
      setLiveHistory((prev) => [
        { id: `lmb-${Date.now()}-${Math.random()}`, player, bet, result, win: won ? +(bet * 2).toFixed(2) : 0 },
        ...prev.slice(0, 24),
      ]);
    }, 4200);
    return () => clearInterval(iv);
  }, []);

  // Web Audio
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playTone = useCallback(
    (freq: number, dur = 0.1, type: OscillatorType = "sine") => {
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
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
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

  const totalStake = +(stake * slots.length).toFixed(2);
  const totalProfitPreview = +slots.reduce((acc, s) => acc + stake * s.target, 0).toFixed(2);

  const addSlot = () => {
    if (rolling || slots.length >= 3) return;
    const nextId = Math.max(...slots.map((s) => s.id)) + 1;
    setSlots((prev) => [...prev, { id: nextId, target: 2.0, lastWon: null }]);
  };

  const removeSlot = (id: number) => {
    if (rolling || slots.length <= 1) return;
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const updateSlotTarget = (id: number, rawTarget: number) => {
    const safe = Math.max(1.01, Math.min(1_000_000, Math.round(rawTarget * 100) / 100));
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, target: safe, lastWon: null } : s)));
  };

  const handlePlayRound = useCallback(async () => {
    if (rollingRef.current) return;
    setErrorBanner(null);

    const safeStake = Math.max(cfg.min, Math.min(cfg.max, Math.round(stake * 100) / 100));
    const roundTotalStake = +(safeStake * slots.length).toFixed(2);

    if (playModeRef.current === "demo" && demoBalanceRef.current < roundTotalStake) {
      setDemoBalance(cfg.demoStart);
      setErrorBanner("Demo credits topped up — tap Bet again.");
      setAutoRunning(false);
      return;
    }

    setRolling(true);
    rollingRef.current = true;
    setWinToast(null);
    setSlots((prev) => prev.map((s) => ({ ...s, lastWon: null })));
    playTone(360, 0.06, "triangle");

    // Fast blurred digit roll animation (matches 00:16)
    const rollStart = performance.now();
    const rollInterval = window.setInterval(() => {
      const fake = +(1.01 + Math.random() * 14.5).toFixed(2);
      setDisplayMult(fake);
    }, 45);

    try {
      let resultMult = 1.0;
      let betResults: Array<{ index: number; target: number; won: boolean; payout: number }> = [];
      let totalPayout = 0;

      if (playModeRef.current === "demo") {
        resultMult = generateClientLimboRoll();
        betResults = slots.map((s, i) => {
          const won = resultMult >= s.target;
          return { index: i + 1, target: s.target, won, payout: won ? +(safeStake * s.target).toFixed(2) : 0 };
        });
        totalPayout = +betResults.reduce((acc, r) => acc + r.payout, 0).toFixed(2);

        const elapsed = performance.now() - rollStart;
        if (elapsed < 420) {
          await new Promise((r) => window.setTimeout(r, 420 - elapsed));
        }

        setDemoBalance((b) => Math.max(0, +(b - roundTotalStake + totalPayout).toFixed(2)));
      } else {
        const res = await fetch("/api/casino/limbo", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stake: safeStake,
            targets: slots.map((s) => s.target),
          }),
        });
        const data = await res.json();

        const elapsed = performance.now() - rollStart;
        if (elapsed < 420) {
          await new Promise((r) => window.setTimeout(r, 420 - elapsed));
        }

        if (!res.ok) {
          window.clearInterval(rollInterval);
          setRolling(false);
          rollingRef.current = false;
          setAutoRunning(false);
          setErrorBanner(data.error || "Could not place Limbo bet.");
          return;
        }
        resultMult = data.resultMultiplier;
        betResults = data.betResults;
        totalPayout = data.totalPayout;
        setRealBalance(data.balance);
        void refreshUser();
      }

      window.clearInterval(rollInterval);
      setDisplayMult(resultMult);

      const anyWon = betResults.some((r) => r.won);
      setLastOutcome(anyWon ? "win" : "loss");
      setSlots((prev) =>
        prev.map((s, idx) => ({
          ...s,
          lastWon: betResults[idx]?.won ?? false,
        }))
      );

      setRecentPills((prev) => [
        { id: `p-${Date.now()}`, mult: resultMult, won: anyWon },
        ...prev.slice(0, 15),
      ]);

      setBetHistory((prev) => [
        {
          id: `bh-${Date.now()}`,
          player: user?.username || "You",
          bet: roundTotalStake,
          result: resultMult,
          win: totalPayout,
        },
        ...prev.slice(0, 14),
      ]);

      if (anyWon) {
        const wins = betResults.filter((r) => r.won);
        const toastId = Date.now();
        setWinToast({ id: toastId, wins });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 2800);
        playTone(880, 0.15, "triangle");
      } else {
        playTone(210, 0.14, "sine");
      }
    } catch {
      window.clearInterval(rollInterval);
      setAutoRunning(false);
      setErrorBanner("Network error during Limbo round.");
    } finally {
      setRolling(false);
      rollingRef.current = false;
    }
  }, [cfg.min, cfg.max, cfg.demoStart, stake, slots, playTone, refreshUser, user?.username]);

  // Auto mode loop
  useEffect(() => {
    if (!autoRunning) {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      return;
    }
    const tick = () => {
      if (!autoRunningRef.current) return;
      if (!rollingRef.current) {
        void handlePlayRound();
      }
      autoTimerRef.current = setTimeout(tick, 1100);
    };
    autoTimerRef.current = setTimeout(tick, 250);
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [autoRunning, handlePlayRound]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-limbo`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Limbo · 1win", url });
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
    <div className="hidden items-center justify-between border-b border-white/[0.06] bg-[#0B212E] px-4 py-2.5 lg:flex">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-xl bg-[#133245] px-3 py-1.5 text-xs font-semibold text-[#D5E4EE] transition hover:bg-[#1B4259] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="flex items-center gap-2">
          <img src="/games/limbo.jpg" alt="Limbo" className="h-7 w-7 rounded-lg object-cover" />
          <div className="leading-tight">
            <p className="text-[13px] font-bold text-white">Limbo</p>
            <p className="text-[10.5px] font-medium text-[#8FA9B9]">1win Games</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label="Toggle sound"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#133245] text-[#D5E4EE] hover:bg-[#1B4259]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={handleShareGame}
          aria-label="Share Limbo"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#133245] text-[#D5E4EE] hover:bg-[#1B4259]"
        >
          {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Limbo"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#133245] text-[#D5E4EE] hover:bg-[#1B4259]"
        >
          <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#133245] text-[#D5E4EE] hover:bg-[#1B4259]"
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
              aria-label="Share Limbo"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Limbo"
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
                <img src="/games/limbo.jpg" alt="Limbo" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Limbo</h2>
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

        <DesktopGamePrelaunch
          title="Limbo"
          description="Limbo — set up to 3 target multipliers simultaneously, watch the instant roll, and win whenever the result meets or beats your targets."
          coverSrc="/games/limbo.jpg"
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

  const desktopRows =
    historyTab === "live"
      ? liveHistory
      : historyTab === "my"
      ? betHistory
      : [...betHistory, ...liveHistory]
          .filter((r) => r.win > 0)
          .sort((a, b) => b.win - a.win);

  /* ================= STAGE 2: LIVE 1WIN LIMBO SCREEN (00:11–00:59) ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#081A24] text-white lg:overflow-y-auto lg:p-4"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#081A24] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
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
                setAutoRunning(false);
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
                  if (rolling || autoRunning) return;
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
              aria-label="Share Limbo"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              {copiedShare ? (
                <Check className="h-3.5 w-3.5 text-[#1ED760]" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Limbo"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              <Bookmark
                className={cn(
                  "h-3.5 w-3.5",
                  isFavorite && "fill-[#0075FF] text-[#0075FF]"
                )}
              />
            </button>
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

        {/* Main 2-Column Petrol-Teal Limbo Theater */}
        <div
          className={cn(
            "grid grid-cols-[318px_1fr] overflow-hidden bg-[#081A24] xl:grid-cols-[336px_1fr]",
            !fullscreen &&
              "min-h-[580px] rounded-2xl border border-white/[0.07] shadow-2xl"
          )}
        >
          {/* LEFT CONTROL PANEL */}
          <div className="flex flex-col justify-between border-r border-white/[0.06] bg-[#112A38] p-4">
            <div className="space-y-4">
              {/* Balance (left) + LIMBO (right) */}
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
                    <CoinBadge className="h-4 w-4 text-[6.5px]" />
                    <span>
                      {activeBalance.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </p>
                </div>

                <span className="text-sm font-black tracking-[0.06em] text-[#9CB8C9] uppercase">
                  LIMBO
                </span>
              </div>

              {/* Manual mode | Auto Toggle */}
              <div className="grid grid-cols-2 rounded-lg bg-[#0A202C] p-1">
                {(
                  [
                    { id: "manual", label: "Manual mode" },
                    { id: "auto", label: "Auto" },
                  ] as const
                ).map((m) => (
                  <button
                    key={`dt-mode-${m.id}`}
                    type="button"
                    onClick={() => {
                      if (m.id === "manual") setAutoRunning(false);
                      setBetType(m.id);
                    }}
                    className={cn(
                      "h-9 rounded-md text-xs font-semibold transition",
                      betType === m.id
                        ? "bg-[#1C3D50] text-white"
                        : "text-[#7D9BB0] hover:text-white"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Bet Amount */}
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">
                  Bet amount
                </p>
                <div className="flex h-11 items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0A202C] p-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5">
                    <CoinBadge className="h-4.5 w-4.5 text-[6.5px]" />
                    <input
                      type="number"
                      inputMode="decimal"
                      disabled={rolling || autoRunning}
                      value={stakeInput}
                      onChange={(e) => {
                        setStakeInput(e.target.value);
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n) && n > 0) setStake(n);
                      }}
                      onBlur={() => {
                        const clamped = Math.max(
                          cfg.min,
                          Math.min(cfg.max, stake || cfg.min)
                        );
                        setStake(clamped);
                        setStakeInput(clamped.toFixed(2));
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-extrabold text-white tabular-nums outline-none disabled:opacity-65"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={rolling || autoRunning}
                    onClick={() => {
                      const next = Math.max(
                        cfg.min,
                        Math.round((stake / 2) * 100) / 100
                      );
                      setStake(next);
                      setStakeInput(next.toFixed(2));
                    }}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    disabled={rolling || autoRunning}
                    onClick={() => {
                      const next = Math.min(
                        cfg.max,
                        Math.round(stake * 2 * 100) / 100
                      );
                      setStake(next);
                      setStakeInput(next.toFixed(2));
                    }}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    X2
                  </button>
                  <button
                    type="button"
                    disabled={rolling || autoRunning}
                    onClick={() => {
                      const maxPerSlot = Math.max(
                        cfg.min,
                        Math.min(
                          cfg.max,
                          Math.floor(activeBalance / Math.max(1, slots.length))
                        )
                      );
                      setStake(maxPerSlot);
                      setStakeInput(maxPerSlot.toFixed(2));
                    }}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    MAX
                  </button>
                </div>
              </div>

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

              {/* Primary Blue Bet / Auto Button */}
              {betType === "auto" ? (
                <button
                  type="button"
                  onClick={() => setAutoRunning((v) => !v)}
                  className={cn(
                    "flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-bold text-white transition active:scale-[0.99]",
                    autoRunning
                      ? "bg-[#E11D48] hover:bg-[#F43F5E]"
                      : "bg-[#0075FF] hover:bg-[#1A88FF]"
                  )}
                >
                  {autoRunning ? "Stop Autobet" : "Start Autobet"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={rolling}
                  onClick={() => void handlePlayRound()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0075FF] text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-75"
                >
                  {rolling ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : slots.length > 1 ? (
                    <>
                      <span>Bet</span>
                      <CoinBadge className="h-4 w-4 text-[6.5px]" />
                      <span className="tabular-nums">
                        {stake.toFixed(2)} × {slots.length}
                      </span>
                    </>
                  ) : (
                    <span>Bet</span>
                  )}
                </button>
              )}
            </div>

            {/* Bottom Left Panel Footer: [Gear] [Speaker] | Provably Fair protected */}
            <div className="mt-6 flex items-center justify-between pt-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Limbo rules"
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

          {/* RIGHT STAGE */}
          <div className="relative flex min-w-0 flex-col justify-between p-5">
            {/* Recent Roll Pills Strip */}
            <div className="no-scrollbar flex min-h-[28px] items-center gap-1.5 overflow-x-auto">
              {recentPills.map((p) => (
                <span
                  key={`dt-p-${p.id}`}
                  className={cn(
                    "shrink-0 rounded-[7px] px-2.5 py-1 text-[12px] font-bold tabular-nums",
                    p.won
                      ? "bg-[#114B3C] text-[#35E67A]"
                      : "bg-[#143041] text-[#8FA9B9]"
                  )}
                >
                  {p.mult.toFixed(2)}
                </span>
              ))}
            </div>

            {/* Win Toast */}
            {winToast && (
              <div className="absolute top-12 left-1/2 z-30 w-full max-w-sm -translate-x-1/2 rounded-[14px] bg-white p-3.5 text-[#081922] shadow-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 fill-[#22C55E] text-white" />
                    <span className="text-[15px] font-extrabold text-[#081922]">
                      Win!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWinToast(null)}
                    aria-label="Dismiss win toast"
                    className="text-[#64748B] hover:text-[#081922]"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
                <div className="mt-2 space-y-1.5">
                  {winToast.wins.map((w) => (
                    <div key={`dt-w-${w.index}`} className="text-[12.5px] leading-snug">
                      <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                        <span>Bet {w.index}</span>
                        <span className="font-normal text-[#64748B]">
                          Winnings
                        </span>
                        <CoinBadge className="h-4 w-4 text-[6.5px]" />
                        <span className="font-extrabold text-[#16A34A] tabular-nums">
                          {w.payout.toFixed(2)}
                        </span>
                      </p>
                      <p className="text-[12px] text-[#64748B]">
                        Payout multiplier{" "}
                        <span className="font-bold text-[#16A34A] tabular-nums">
                          x{w.target.toFixed(2)}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Center Massive 1.00x Multiplier + Profit */}
            <div className="my-auto flex flex-col items-center justify-center py-8 text-center">
              <p
                className={cn(
                  "text-[88px] leading-none font-bold tracking-tight tabular-nums transition-all duration-150 xl:text-[104px]",
                  rolling && "scale-105 opacity-80 blur-[1.5px]",
                  lastOutcome === "win" ? "text-white" : "text-[#8CA0AC]"
                )}
              >
                {displayMult.toFixed(2)}x
              </p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-[#7D9BB0] tabular-nums">
                <span>Profit</span>
                <CoinBadge className="h-4 w-4 text-[6.5px]" />
                <span className="font-semibold text-[#CFE2EC]">
                  {totalProfitPreview.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Bottom Controls Cluster: Target multiplier / Win Chance + Bet history */}
            <div className="space-y-4">
              <div className="mx-auto w-full max-w-[680px] space-y-2">
                <div className="grid grid-cols-[1fr_1fr_42px] gap-2 px-1 text-[11.5px] font-medium text-[#7D9BB0]">
                  <span>Target multiplier</span>
                  <span>Win Chance</span>
                  <span />
                </div>

                {slots.map((slot, idx) => {
                  const isLast = idx === slots.length - 1;
                  return (
                    <div
                      key={`dt-slot-${slot.id}`}
                      className="grid grid-cols-[1fr_1fr_42px] items-center gap-2"
                    >
                      <div
                        className={cn(
                          "flex h-[42px] items-center overflow-hidden rounded-[10px] border bg-[#0E2431] transition",
                          slot.lastWon === true
                            ? "border-[#1ED760]"
                            : "border-white/[0.06] focus-within:border-[#0075FF]"
                        )}
                      >
                        <span className="flex h-full w-9 shrink-0 items-center justify-center bg-[#153548] text-xs font-bold text-[#9CB8C9]">
                          {idx + 1}
                        </span>
                        <span
                          className={cn(
                            "pl-2.5 text-xs font-semibold",
                            slot.lastWon === true
                              ? "text-[#1ED760]"
                              : "text-[#7D9BB0]"
                          )}
                        >
                          x
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="1.01"
                          max="1000000"
                          disabled={rolling || autoRunning}
                          value={slot.target}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (Number.isFinite(v)) updateSlotTarget(slot.id, v);
                          }}
                          className={cn(
                            "w-full bg-transparent px-1.5 text-xs font-bold tabular-nums outline-none disabled:opacity-70",
                            slot.lastWon === true
                              ? "text-[#1ED760]"
                              : "text-white"
                          )}
                        />
                      </div>

                      <div className="flex h-[42px] items-center justify-between rounded-[10px] border border-white/[0.06] bg-[#0E2431] px-3 focus-within:border-[#0075FF]">
                        <input
                          type="number"
                          step="0.5"
                          min="0.01"
                          max="95.04"
                          disabled={rolling || autoRunning}
                          value={targetToWinChance(slot.target)}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            if (Number.isFinite(v) && v > 0) {
                              updateSlotTarget(slot.id, winChanceToTarget(v));
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-semibold text-white tabular-nums outline-none disabled:opacity-70"
                        />
                        <span className="ml-1 shrink-0 text-xs font-semibold text-[#7D9BB0]">
                          %
                        </span>
                      </div>

                      {isLast && slots.length < 3 ? (
                        <button
                          type="button"
                          disabled={rolling || autoRunning}
                          onClick={addSlot}
                          title="You can place several bets at once"
                          aria-label="Add bet slot"
                          className="flex h-[42px] w-[42px] items-center justify-center rounded-[10px] bg-[#153548] text-white transition hover:bg-[#1C4760] disabled:opacity-40"
                        >
                          <Plus className="h-4.5 w-4.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={rolling || autoRunning || slots.length <= 1}
                          onClick={() => removeSlot(slot.id)}
                          aria-label="Remove bet slot"
                          className="flex h-[42px] w-[42px] items-center justify-center rounded-[10px] bg-[#153548] text-white transition hover:bg-[#1C4760] disabled:opacity-40"
                        >
                          <Minus className="h-4.5 w-4.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Horizontal Bet history Bar (Exact match to screenshot) */}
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
                      <span className="text-center">Result</span>
                      <span className="text-right">Win {currency}</span>
                    </div>
                    <div className="max-h-44 space-y-1.5 overflow-y-auto">
                      {desktopRows.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#7D9BB0]">
                          Place a bet to see your Limbo rounds here.
                        </p>
                      ) : (
                        desktopRows.slice(0, historyLimit).map((row) => (
                          <div
                            key={`dt-row-${row.id}`}
                            className="grid grid-cols-[1.2fr_0.8fr_0.8fr] items-center text-xs tabular-nums"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-semibold text-[#8EA8B8]">
                                {row.player}
                              </span>
                              <span className="ml-2 font-bold text-[#DCEBF4]">
                                {row.bet.toFixed(2)}
                              </span>
                            </div>
                            <div
                              className={cn(
                                "text-center font-bold",
                                row.win > 0
                                  ? "text-[#1ED760]"
                                  : "text-[#7D9BB0]"
                              )}
                            >
                              {row.result.toFixed(2)}x
                            </div>
                            <div
                              className={cn(
                                "text-right font-extrabold",
                                row.win > 0
                                  ? "text-[#35E67A]"
                                  : "text-[#7CA0B5]"
                              )}
                            >
                              {row.win > 0 ? row.win.toFixed(2) : "--"}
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
        </div>

        {/* Desktop Game Info Card */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/limbo.jpg"
              alt="Limbo"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Limbo</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Limbo by 1win Games: Play the Quick Game Online at 1win.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Outer App Bar */}
      <div className="flex h-[54px] shrink-0 items-center justify-between bg-[#081922] px-3.5 lg:hidden">
        <button
          type="button"
          onClick={() => {
            setAutoRunning(false);
            onClose();
          }}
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
                if (rolling || autoRunning) return;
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
            aria-label="Bookmark Limbo"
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

      {/* Main Petrol-Navy Limbo Canvas (Mobile Only) */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#081A24] lg:hidden"
        )}
      >
        <div className="relative mx-auto flex w-full max-w-[440px] flex-col gap-3 px-3.5 py-3 pb-6">
          {/* Top In-Game Bar: Balance (Left) | LIMBO (Center) */}
          <div className="grid grid-cols-3 items-center">
            <div className="leading-tight">
              <p className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#7D9BB0]">
                <Wallet className="h-3 w-3" />
                <span>Balance</span>
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13.5px] font-bold text-white tabular-nums">
                <CoinBadge className="h-4 w-4 text-[6.5px]" />
                <span>
                  {activeBalance.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </p>
            </div>

            <h2 className="text-center text-[17px] font-extrabold tracking-[0.16em] text-white uppercase">
              LIMBO
            </h2>

            <div />
          </div>

          {/* Recent Roll Multiplier Pills Strip (00:17–00:59) */}
          <div className="no-scrollbar flex min-h-[28px] items-center gap-1.5 overflow-x-auto">
            {recentPills.map((p) => (
              <span
                key={p.id}
                className={cn(
                  "shrink-0 rounded-[7px] px-2.5 py-1 text-[12px] font-bold tabular-nums",
                  p.won
                    ? "bg-[#114B3C] text-[#35E67A]"
                    : "bg-[#143041] text-[#8FA9B9]"
                )}
              >
                {p.mult.toFixed(2)}
              </span>
            ))}
          </div>

          {/* Floating Crisp White Win Toast (Exact 00:23, 00:30, 00:55) */}
          {winToast && (
            <div className="absolute top-[74px] right-3.5 left-3.5 z-30 rounded-[14px] bg-white p-3.5 text-[#081922] shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 fill-[#22C55E] text-white" />
                  <span className="text-[15px] font-extrabold text-[#081922]">Win!</span>
                </div>
                <button
                  type="button"
                  onClick={() => setWinToast(null)}
                  aria-label="Dismiss win toast"
                  className="text-[#64748B] hover:text-[#081922]"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
              <div className="mt-2.5 space-y-2">
                {winToast.wins.map((w) => (
                  <div key={w.index} className="text-[12.5px] leading-snug">
                    <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                      <span>Bet {w.index}</span>
                      <span className="font-normal text-[#64748B]">Winnings</span>
                      <CoinBadge className="h-4 w-4 text-[6.5px]" />
                      <span className="font-extrabold text-[#16A34A] tabular-nums">
                        {w.payout.toFixed(2)}
                      </span>
                    </p>
                    <p className="text-[12px] text-[#64748B]">
                      Payout multiplier{" "}
                      <span className="font-bold text-[#16A34A] tabular-nums">
                        x{w.target.toFixed(2)}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorBanner && (
            <div className="flex items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Hero Multiplier Display + Profit Preview (00:11–00:59) */}
          <div className="flex flex-col items-center justify-center py-9 text-center lg:py-12">
            <p
              className={cn(
                "text-[56px] leading-none font-bold tracking-tight tabular-nums transition-all duration-150 lg:text-[72px]",
                rolling && "scale-105 opacity-80 blur-[1.5px]",
                lastOutcome === "win"
                  ? "text-white"
                  : lastOutcome === "loss"
                  ? "text-[#8FA9B9]"
                  : "text-[#8FA9B9]"
              )}
            >
              {displayMult.toFixed(2)}x
            </p>
            <div className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-[#7D9BB0] tabular-nums">
              <span>Profit</span>
              <CoinBadge className="h-4 w-4 text-[6.5px]" />
              <span className="font-semibold text-[#CBE0EC]">
                {totalProfitPreview.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Multi-Bet Target Multiplier & Win Chance Rows (Up to 3 simultaneous bets, exact 00:48 & 00:52) */}
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_1fr_42px] gap-2 px-1 text-[11.5px] font-medium text-[#7D9BB0]">
              <span>Target multiplier</span>
              <span>Win Chance</span>
              <span />
            </div>

            {slots.map((slot, idx) => {
              const isLast = idx === slots.length - 1;
              return (
                <div key={slot.id} className="grid grid-cols-[1fr_1fr_42px] items-center gap-2">
                  {/* Target Multiplier Box */}
                  <div
                    className={cn(
                      "flex h-[44px] items-center overflow-hidden rounded-[10px] border bg-[#0E2431] transition",
                      slot.lastWon === true
                        ? "border-[#1ED760]"
                        : "border-white/[0.06] focus-within:border-[#0075FF]"
                    )}
                  >
                    <span className="flex h-full w-9 shrink-0 items-center justify-center bg-[#153548] text-[12.5px] font-bold text-[#9CB8C9]">
                      {idx + 1}
                    </span>
                    <span
                      className={cn(
                        "pl-2.5 text-[13px] font-semibold",
                        slot.lastWon === true ? "text-[#1ED760]" : "text-[#7D9BB0]"
                      )}
                    >
                      x
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="1.01"
                      max="1000000"
                      disabled={rolling || autoRunning}
                      value={slot.target}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) updateSlotTarget(slot.id, v);
                      }}
                      className={cn(
                        "w-full bg-transparent px-1.5 text-[14px] font-bold tabular-nums outline-none disabled:opacity-70",
                        slot.lastWon === true ? "text-[#1ED760]" : "text-white"
                      )}
                    />
                  </div>

                  {/* Win Chance Box (Synced 96% RTP) */}
                  <div className="flex h-[44px] items-center justify-between rounded-[10px] border border-white/[0.06] bg-[#0E2431] px-2.5 focus-within:border-[#0075FF]">
                    <input
                      type="number"
                      step="0.5"
                      min="0.01"
                      max="95.04"
                      disabled={rolling || autoRunning}
                      value={targetToWinChance(slot.target)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v) && v > 0) {
                          updateSlotTarget(slot.id, winChanceToTarget(v));
                        }
                      }}
                      className="w-full min-w-0 bg-transparent text-[12.5px] font-semibold text-white tabular-nums outline-none disabled:opacity-70"
                    />
                    <span className="ml-1 shrink-0 text-[12px] font-semibold text-[#7D9BB0]">%</span>
                  </div>

                  {/* Add / Remove Multi-Bet Slot Button (+ / -) */}
                  {isLast && slots.length < 3 ? (
                    <button
                      type="button"
                      disabled={rolling || autoRunning}
                      onClick={addSlot}
                      title="You can place several bets at once"
                      aria-label="Add bet slot"
                      className="flex h-[44px] w-[42px] items-center justify-center rounded-[10px] bg-[#153548] text-white transition hover:bg-[#1C4760] disabled:opacity-40"
                    >
                      <Plus className="h-4.5 w-4.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={rolling || autoRunning || slots.length <= 1}
                      onClick={() => removeSlot(slot.id)}
                      aria-label="Remove bet slot"
                      className="flex h-[44px] w-[42px] items-center justify-center rounded-[10px] bg-[#153548] text-white transition hover:bg-[#1C4760] disabled:opacity-40"
                    >
                      <Minus className="h-4.5 w-4.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Main Royal Blue Bet / Auto-Bet Button */}
          {betType === "auto" ? (
            <button
              type="button"
              onClick={() => setAutoRunning((v) => !v)}
              className={cn(
                "flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] text-[15px] font-bold text-white transition active:scale-[0.99]",
                autoRunning
                  ? "bg-[#E11D48] hover:bg-[#F43F5E]"
                  : "bg-[#0075FF] hover:bg-[#1A88FF]"
              )}
            >
              {autoRunning ? "Stop Autobet" : "Start Autobet"}
            </button>
          ) : (
            <button
              type="button"
              disabled={rolling}
              onClick={() => void handlePlayRound()}
              className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-75"
            >
              {rolling ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : slots.length > 1 ? (
                <>
                  <span>Bet</span>
                  <CoinBadge className="h-4.5 w-4.5 text-[7px]" />
                  <span className="tabular-nums">
                    {stake.toFixed(2)} × {slots.length}
                  </span>
                </>
              ) : (
                <span>Bet</span>
              )}
            </button>
          )}

          {/* Bet Amount Row: [Coin 1300.00] [1/2] [X2] [MAX] */}
          <div>
            <p className="mb-1.5 text-[11.5px] font-medium text-[#7D9BB0]">Bet amount</p>
            <div className="flex h-[44px] items-center gap-1.5 rounded-[10px] border border-white/[0.06] bg-[#0E2431] p-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-2 pl-1.5">
                <CoinBadge className="h-5 w-5 text-[7px]" />
                <input
                  type="number"
                  inputMode="decimal"
                  disabled={rolling || autoRunning}
                  value={stakeInput}
                  onChange={(e) => {
                    setStakeInput(e.target.value);
                    const n = parseFloat(e.target.value);
                    if (Number.isFinite(n) && n > 0) setStake(n);
                  }}
                  onBlur={() => {
                    const clamped = Math.max(cfg.min, Math.min(cfg.max, stake || cfg.min));
                    setStake(clamped);
                    setStakeInput(clamped.toFixed(2));
                  }}
                  className="w-full min-w-0 bg-transparent text-[14.5px] font-bold text-white tabular-nums outline-none disabled:opacity-70"
                />
              </div>

              <button
                type="button"
                disabled={rolling || autoRunning}
                onClick={() => {
                  const next = Math.max(cfg.min, Math.round((stake / 2) * 100) / 100);
                  setStake(next);
                  setStakeInput(next.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] transition hover:bg-[#1E4A63] hover:text-white disabled:opacity-40"
              >
                1/2
              </button>
              <button
                type="button"
                disabled={rolling || autoRunning}
                onClick={() => {
                  const next = Math.min(cfg.max, Math.round(stake * 2 * 100) / 100);
                  setStake(next);
                  setStakeInput(next.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] transition hover:bg-[#1E4A63] hover:text-white disabled:opacity-40"
              >
                X2
              </button>
              <button
                type="button"
                disabled={rolling || autoRunning}
                onClick={() => {
                  const maxPerSlot = Math.max(
                    cfg.min,
                    Math.min(cfg.max, Math.floor(activeBalance / Math.max(1, slots.length)))
                  );
                  setStake(maxPerSlot);
                  setStakeInput(maxPerSlot.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] transition hover:bg-[#1E4A63] hover:text-white disabled:opacity-40"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Bet Type Segmented Tabs: Manual mode | Auto */}
          <div>
            <p className="mb-1.5 text-[11.5px] font-medium text-[#7D9BB0]">Bet Type</p>
            <div className="grid grid-cols-2 rounded-[10px] bg-[#0D212E] p-1">
              {(
                [
                  { id: "manual", label: "Manual mode" },
                  { id: "auto", label: "Auto" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === "manual") setAutoRunning(false);
                    setBetType(m.id);
                  }}
                  className={cn(
                    "h-[36px] rounded-[8px] text-[13px] font-semibold transition",
                    betType === m.id
                      ? "bg-[#153548] text-white"
                      : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Bar: Settings + Volume | Provably Fair protected */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Limbo rules"
                className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#112A3A] text-[#9CB8C9] transition hover:text-white"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#112A3A] text-[#9CB8C9] transition hover:text-white"
              >
                {muted ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7D9BB0]">
              <ShieldCheck className="h-4 w-4 text-white" />
              <span>
                <strong className="font-semibold text-white">Provably Fair</strong> protected
              </span>
            </div>
          </div>

          {/* Collapsible Bet History Section (00:43) */}
          <div className="overflow-hidden rounded-[10px] bg-[#0E2431] ring-1 ring-white/[0.05]">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-3 text-left"
            >
              <span className="text-[13.5px] font-bold text-white">Bet history</span>
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[#8FA9B9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                  <span>Online {onlineCount}</span>
                </span>
                {historyOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </div>
            </button>

            {historyOpen && (
              <div className="border-t border-white/[0.06] px-3.5 py-2.5">
                {betHistory.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#7D9BB0]">
                    Place a bet to see your Limbo rounds here.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.04] text-xs tabular-nums">
                    {betHistory.map((row) => (
                      <div key={row.id} className="flex items-center justify-between py-2">
                        <span className="font-semibold text-white">{row.player}</span>
                        <span className="text-[#8FA9B9]">
                          {currency} {row.bet.toFixed(2)}
                        </span>
                        <span
                          className={cn(
                            "font-bold",
                            row.win > 0 ? "text-[#1ED760]" : "text-[#7D9BB0]"
                          )}
                        >
                          {row.result.toFixed(2)}x
                        </span>
                        <span
                          className={cn(
                            "font-bold",
                            row.win > 0 ? "text-[#1ED760]" : "text-[#7D9BB0]"
                          )}
                        >
                          {row.win > 0 ? `+${row.win.toFixed(2)}` : "--"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0E2431] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Limbo</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="text-[#8FA9B9] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#CFE0EA]">
              <li>1. Choose your <strong>Target multiplier</strong> (e.g. <strong>x2.00</strong> = 48% win chance).</li>
              <li>2. Tap <strong>+</strong> to place up to <strong>3 simultaneous bets</strong> on the same roll.</li>
              <li>3. Press <strong>Bet</strong> — if the rolled multiplier is equal to or higher than your target, you win <strong>Stake × Target</strong> instantly.</li>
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
