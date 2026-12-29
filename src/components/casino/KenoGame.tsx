"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  Info,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Star,
  Ticket,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import { cn, getCurrencyShortBadge, normalizeCurrency } from "@/lib/utils";
import {
  formatKenoMultiplier,
  formatKenoToastMultiplier,
  getKenoMultipliers,
  KENO_DRAW_COUNT,
  KENO_MAX_PICKS,
  KENO_RISK_OPTIONS,
  KENO_TOTAL_CELLS,
  type KenoRisk,
} from "@/lib/casino/keno-config";

interface KenoGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type LiveTab = "live" | "my" | "top";

interface KenoLiveBet {
  id: string;
  player: string;
  picks: number;
  hits: number;
  stake: number;
  coeff: number;
  win: number;
  isUser?: boolean;
}

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 100, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 10, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 200, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const SEED_PLAYERS = [
  "DarKing",
  "MwanzaPro",
  "KenoMaster",
  "Zanzibar7",
  "ArushaAce",
  "TangaSpin",
  "DodomaX",
  "SimbaLuck",
  "Kilimanjaro",
  "Nairobi88",
  "KampalaWin",
  "BongoStar",
];

function splitAmountParts(amount: number): { whole: string; frac: string } {
  const fixed = Math.max(0, amount).toFixed(2);
  const [w, f] = fixed.split(".");
  return { whole: Number(w).toLocaleString("en-US"), frac: `.${f}` };
}

function drawLocalUniqueNumbers(): number[] {
  const pool = Array.from({ length: KENO_TOTAL_CELLS }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, KENO_DRAW_COUNT).sort((a, b) => a - b);
}

function pickRandomCells(count: number): number[] {
  const pool = Array.from({ length: KENO_TOTAL_CELLS }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count).sort((a, b) => a - b);
}

function buildSeedLiveBets(currency: SupportedCurrency): KenoLiveBet[] {
  const baseStakes =
    currency === "KES"
      ? [50, 100, 200, 500, 1000]
      : currency === "UGX"
      ? [1000, 2000, 5000, 10000, 20000]
      : [500, 1000, 2000, 5000, 10000];
  return SEED_PLAYERS.slice(0, 8).map((player, idx) => {
    const picks = 3 + (idx % 6);
    const mults = getKenoMultipliers("low", picks);
    const hits = Math.min(picks, 2 + (idx % 4));
    const coeff = mults[hits] ?? 0;
    const stake = baseStakes[idx % baseStakes.length];
    return {
      id: `seed-${idx}-${player}`,
      player,
      picks,
      hits,
      stake,
      coeff,
      win: Number((stake * coeff).toFixed(2)),
    };
  });
}

export function KenoGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: KenoGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();
  const defaultCurrency = normalizeCurrency(
    user?.wallet?.currency ?? "TZS"
  ) as SupportedCurrency;

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">(
    user ? "real" : "demo"
  );
  const [currency, setCurrency] = useState<SupportedCurrency>(defaultCurrency);
  const [fullscreen, setFullscreen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [loadPct, setLoadPct] = useState(11);
  const [muted, setMuted] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showAutoInfo, setShowAutoInfo] = useState(false);
  const [showRiskInfo, setShowRiskInfo] = useState(false);

  const cfg = CURRENCY_CONFIG[currency];
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user?.wallet?.balance ?? 0
  );
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(
    cfg.defaultStake.toFixed(2)
  );

  // Keno game state
  const [selectedCells, setSelectedCells] = useState<number[]>([]);
  const [risk, setRisk] = useState<KenoRisk>("low");
  const [drawnCells, setDrawnCells] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [winToast, setWinToast] = useState<{
    multiplier: number;
    payout: number;
  } | null>(null);

  // Live Bets state
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [liveBets, setLiveBets] = useState<KenoLiveBet[]>(() =>
    buildSeedLiveBets(defaultCurrency)
  );
  const [myBets, setMyBets] = useState<KenoLiveBet[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(14);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const drawTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const clearDrawTimers = useCallback(() => {
    for (const id of drawTimersRef.current) {
      window.clearTimeout(id);
    }
    drawTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearDrawTimers();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [clearDrawTimers]);

  useEffect(() => {
    if (user?.wallet?.balance != null) {
      setLiveBalance(user.wallet.balance);
    }
    if (user?.wallet?.currency) {
      const nc = normalizeCurrency(user.wallet.currency) as SupportedCurrency;
      setCurrency(nc);
    }
  }, [user?.wallet?.balance, user?.wallet?.currency]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStake(cfg.defaultStake);
    setStakeInput(cfg.defaultStake.toFixed(2));
    setLiveBets(buildSeedLiveBets(currency));
  }, [cfg.demoStart, cfg.defaultStake, currency]);

  // Splash loading progression
  useEffect(() => {
    if (stage !== "loading") return;
    setLoadPct(11);
    const start = performance.now();
    const duration = 850;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setLoadPct(Math.round(11 + p * 89));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setStage("playing");
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  // Ambient Live Bets ticker while playing
  useEffect(() => {
    if (stage !== "playing") return;
    const id = window.setInterval(() => {
      const player =
        SEED_PLAYERS[Math.floor(Math.random() * SEED_PLAYERS.length)];
      const picks = 3 + Math.floor(Math.random() * 6);
      const riskPick: KenoRisk =
        Math.random() < 0.65 ? "low" : Math.random() < 0.85 ? "medium" : "high";
      const mults = getKenoMultipliers(riskPick, picks);
      const hits = Math.min(picks, Math.floor(Math.random() * Math.min(picks + 1, 6)));
      const coeff = mults[hits] ?? 0;
      const baseStakes =
        currency === "KES"
          ? [50, 100, 250, 500, 1000]
          : currency === "UGX"
          ? [1000, 2000, 5000, 10000]
          : [500, 1000, 2000, 5000, 10000];
      const betStake = baseStakes[Math.floor(Math.random() * baseStakes.length)];
      const entry: KenoLiveBet = {
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        player,
        picks,
        hits,
        stake: betStake,
        coeff,
        win: Number((betStake * coeff).toFixed(2)),
      };
      setLiveBets((prev) => [entry, ...prev].slice(0, 20));
      setOnlineCount((c) => Math.max(8, Math.min(48, c + (Math.random() > 0.5 ? 1 : -1))));
    }, 3400);
    return () => window.clearInterval(id);
  }, [stage, currency]);

  const playTone = useCallback(
    (freq: number, dur = 0.08, type: OscillatorType = "sine", vol = 0.09) => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const balParts = splitAmountParts(displayedBalance);
  const selectedSet = useMemo(() => new Set(selectedCells), [selectedCells]);
  const drawnSet = useMemo(() => new Set(drawnCells), [drawnCells]);

  const multipliers = useMemo(() => {
    if (selectedCells.length === 0) return [];
    return getKenoMultipliers(risk, selectedCells.length);
  }, [risk, selectedCells.length]);

  const currentHits = useMemo(() => {
    let h = 0;
    for (const n of drawnCells) {
      if (selectedSet.has(n)) h++;
    }
    return h;
  }, [drawnCells, selectedSet]);

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((b) => b.win > 0)
      .sort((a, b) => b.win - a.win)
      .slice(0, 15);
  }, [liveBets, myBets]);

  const handleLaunch = useCallback(
    (mode: "real" | "demo") => {
      if (mode === "real" && !user) {
        openAuthModal("login");
        return;
      }
      setPlayMode(mode);
      setErrorMsg(null);
      setStage("loading");
    },
    [user, openAuthModal]
  );

  const toggleCell = useCallback(
    (num: number) => {
      if (isDrawing) return;
      setDrawnCells([]);
      setWinToast(null);
      setErrorMsg(null);
      setSelectedCells((prev) => {
        if (prev.includes(num)) {
          playTone(320, 0.05, "triangle", 0.06);
          return prev.filter((n) => n !== num);
        }
        if (prev.length >= KENO_MAX_PICKS) {
          return prev;
        }
        playTone(480 + prev.length * 25, 0.06, "sine", 0.07);
        return [...prev, num].sort((a, b) => a - b);
      });
    },
    [isDrawing, playTone]
  );

  const handleAutoSelect = useCallback(
    (count: number) => {
      if (isDrawing) return;
      setDrawnCells([]);
      setWinToast(null);
      setErrorMsg(null);
      setSelectedCells(pickRandomCells(count));
      playTone(540, 0.07, "sine", 0.07);
    },
    [isDrawing, playTone]
  );

  const handleClearSelection = useCallback(() => {
    if (isDrawing) return;
    setSelectedCells([]);
    setDrawnCells([]);
    setWinToast(null);
    setErrorMsg(null);
    playTone(260, 0.06, "triangle", 0.05);
  }, [isDrawing, playTone]);

  const commitStake = useCallback(
    (next: number) => {
      const clamped = Math.max(cfg.min, Math.min(cfg.max, Number(next.toFixed(2))));
      setStake(clamped);
      setStakeInput(clamped.toFixed(2));
    },
    [cfg.min, cfg.max]
  );

  const handleStakeStep = useCallback(
    (delta: number) => {
      const step = currency === "KES" ? 50 : currency === "UGX" ? 500 : 500;
      commitStake(stake + delta * step);
    },
    [commitStake, currency, stake]
  );

  const handleBet = useCallback(async () => {
    if (isDrawing) return;
    if (selectedCells.length === 0) {
      setErrorMsg("Select 1 to 10 cells first.");
      return;
    }

    const stakeToUse = Math.max(cfg.min, Math.min(cfg.max, stake));
    setErrorMsg(null);
    setWinToast(null);
    clearDrawTimers();

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return;
      }
      if (liveBalance < stakeToUse) {
        setErrorMsg("Insufficient balance. Please deposit to continue.");
        return;
      }
    } else if (demoBalance < stakeToUse) {
      setDemoBalance(cfg.demoStart);
    }

    setIsDrawing(true);
    setDrawnCells([]);

    let resultDrawn: number[] = [];
    let resultHits = 0;
    let resultMult = 0;
    let resultPayout = 0;
    let finalRealBalance: number | null = null;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/keno", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stake: stakeToUse,
            risk,
            selected: selectedCells,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setIsDrawing(false);
          setErrorMsg(data?.error ?? "Could not place Keno bet.");
          return;
        }
        resultDrawn = [...(data.drawn as number[])].sort((a, b) => a - b);
        resultHits = data.hits as number;
        resultMult = data.multiplier as number;
        resultPayout = data.payout as number;
        finalRealBalance = data.balance as number;
        // Visually debit stake immediately during draw
        setLiveBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
      } catch {
        setIsDrawing(false);
        setErrorMsg("Network error placing Keno bet.");
        return;
      }
    } else {
      resultDrawn = drawLocalUniqueNumbers();
      const sSet = new Set(selectedCells);
      resultHits = resultDrawn.filter((n) => sSet.has(n)).length;
      const table = getKenoMultipliers(risk, selectedCells.length);
      resultMult = table[resultHits] ?? 0;
      resultPayout =
        resultMult > 0 ? Number((stakeToUse * resultMult).toFixed(2)) : 0;
      setDemoBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
    }

    // Sequentially reveal all 10 drawn balls
    const pickSet = new Set(selectedCells);
    let runningHits = 0;
    resultDrawn.forEach((num, idx) => {
      const tid = window.setTimeout(() => {
        setDrawnCells((prev) => [...prev, num]);
        if (pickSet.has(num)) {
          runningHits++;
          playTone(520 + runningHits * 75, 0.1, "sine", 0.1);
        } else {
          playTone(230, 0.045, "triangle", 0.04);
        }

        // Final ball revealed -> settle balance & toast
        if (idx === resultDrawn.length - 1) {
          const finishId = window.setTimeout(() => {
            if (playMode === "real") {
              if (finalRealBalance != null) setLiveBalance(finalRealBalance);
              void refreshUser();
            } else if (resultPayout > 0) {
              setDemoBalance((b) => Number((b + resultPayout).toFixed(2)));
            }

            if (resultPayout > 0) {
              playTone(784, 0.14, "sine", 0.11);
              window.setTimeout(() => playTone(1046, 0.18, "sine", 0.11), 90);
              setWinToast({ multiplier: resultMult, payout: resultPayout });
              if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
              toastTimerRef.current = window.setTimeout(() => {
                setWinToast(null);
              }, 3200);
            }

            const betRecord: KenoLiveBet = {
              id: `my-${Date.now()}`,
              player: user?.username ?? "You (Demo)",
              picks: selectedCells.length,
              hits: resultHits,
              stake: stakeToUse,
              coeff: resultMult,
              win: resultPayout,
              isUser: true,
            };
            setMyBets((prev) => [betRecord, ...prev].slice(0, 25));
            setLiveBets((prev) => [betRecord, ...prev].slice(0, 20));
            setIsDrawing(false);
          }, 120);
          drawTimersRef.current.push(finishId);
        }
      }, idx * 65);
      drawTimersRef.current.push(tid);
    });
  }, [
    isDrawing,
    selectedCells,
    cfg.min,
    cfg.max,
    cfg.demoStart,
    stake,
    clearDrawTimers,
    playMode,
    user,
    liveBalance,
    demoBalance,
    openAuthModal,
    risk,
    playTone,
    refreshUser,
  ]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) {
      setFullscreen((f) => !f);
      return;
    }
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
      setFullscreen(true);
    } else {
      void document.exitFullscreen?.().catch(() => {});
      setFullscreen(false);
    }
  }, []);

  const handleShare = useCallback(async () => {
    try {
      const shareUrl =
        typeof window !== "undefined" ? `${window.location.origin}/casino?game=1wintz-keno` : "";
      if (navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  }, []);

  // Prelaunch screen
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Keno"
          description="Keno — pick 1 to 10 lucky numbers from 1 to 40, choose your risk level, and match the 10-ball draw for up to x1000 multipliers."
          coverSrc="/games/keno.png"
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
          onPlayReal={() => handleLaunch("real")}
          onPlayDemo={() => handleLaunch("demo")}
        />
        <MobileGamePrelaunch
          title="Keno"
          coverSrc="/games/keno.png"
          currency={currency}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          onBack={onClose}
          onShare={() => void handleShare()}
          onToggleFavorite={onToggleFavorite}
          onToggleFullscreen={() => setFullscreen((f) => !f)}
          onPlayReal={() => handleLaunch("real")}
          onPlayDemo={() => handleLaunch("demo")}
        />
      </div>
    );
  }

  // Splash loading screen (exact golden-amber 1win Keno splash with 7, 8, 9 tiles)
  if (stage === "loading") {
    return (
      <div className="relative flex min-h-[78vh] w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#FFBA08] via-[#F79300] to-[#E67A00] px-6 py-12 text-white shadow-2xl">
        {/* Radial warm glow */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 44%, rgba(255,244,179,0.45) 0%, rgba(255,166,0,0) 58%)",
          }}
        />

        {/* Floating 3D Keno tiles: 7, 8, 9 */}
        <div className="relative mb-6 flex items-center justify-center">
          <div className="-mr-4 mt-6 flex h-16 w-16 -rotate-12 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-br from-[#3C3A38] via-[#262524] to-[#171615] text-2xl font-black text-white/85 shadow-xl">
            7
          </div>
          <div className="z-10 flex h-28 w-28 -rotate-3 items-center justify-center rounded-[24px] border-2 border-white/35 bg-gradient-to-br from-[#3F4248] via-[#23252A] to-[#111317] text-5xl font-black text-white shadow-[0_20px_45px_rgba(0,0,0,0.45)]">
            8
          </div>
          <div className="-ml-4 mt-8 flex h-16 w-16 rotate-12 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-br from-[#3C3A38] via-[#262524] to-[#171615] text-2xl font-black text-white/85 shadow-xl">
            9
          </div>
        </div>

        <h1 className="relative z-10 text-4xl font-black tracking-wider text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          KENO
        </h1>

        <div className="relative z-10 mt-12 text-2xl font-black italic tracking-tight text-white drop-shadow">
          1win
        </div>

        <div className="relative z-10 mt-5 w-full max-w-[260px]">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full bg-white transition-all duration-100"
              style={{ width: `${loadPct}%` }}
            />
          </div>
          <p className="mt-2 text-center text-xs font-bold text-white/95">
            {loadPct}%
          </p>
        </div>
      </div>
    );
  }

  const visibleBets =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex w-full flex-col bg-[#0F131A] text-white lg:bg-transparent",
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-[#07161F] p-4"
          : "min-h-[82vh] rounded-2xl border border-[#1E2633] lg:min-h-0 lg:border-0"
      )}
    >
      {/* Mobile Top Nav Bar */}
      <div className="flex items-center justify-between border-b border-[#1B2230] bg-[#0B111B] px-3 py-2.5 lg:hidden">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 text-sm font-semibold text-white/90 active:opacity-75"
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
            className="flex items-center gap-1.5 rounded-full border border-[#233247] bg-[#131C2B] px-2.5 py-1 text-xs font-semibold text-white"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#F5B400] text-[8px] font-black text-black">
              {getCurrencyShortBadge(currency)}
            </span>
            <span>{playMode === "demo" ? "Demo" : "In play"}</span>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => openDepositModal()}
            aria-label="Deposit"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D74FF] text-white"
          >
            <Wallet className="h-4 w-4" />
          </button>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Favorite"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#162030] text-slate-300"
            >
              <Bookmark
                className={cn(
                  "h-4 w-4",
                  isFavorite && "fill-amber-400 text-amber-400"
                )}
              />
            </button>
          )}
        </div>
      </div>

      {/* ==================== DESKTOP THEATER LAYOUT (lg+, Exact match to screenshot) ==================== */}
      <div className="hidden lg:block">
        {/* Outer Desktop Top Utility Bar */}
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
              onClick={() => void handleShare()}
              aria-label="Share Keno"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark Keno"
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
              onClick={toggleFullscreen}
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

        {/* Main Rounded Dark Keno Arena Container */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111318] shadow-2xl">
          {/* Inner Top Bar: Balance | 1win x KENO | Mute Pill + Settings */}
          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D2028] text-slate-400">
                <Wallet className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-bold text-slate-400">{currency}</span>
              <span className="text-sm font-extrabold tracking-tight text-white tabular-nums">
                {balParts.whole}
                <span className="text-slate-500">{balParts.frac}</span>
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
              <span>KENO</span>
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
                onClick={() => setShowSettings((s) => !s)}
                aria-label="Game settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body: Left Control Cards + Right Keno Grid & Bottom Live Bets */}
          <div className="grid grid-cols-[292px_1fr] gap-4 px-4 pb-4 xl:grid-cols-[312px_1fr]">
            {/* LEFT CONTROLS COLUMN */}
            <div className="flex flex-col gap-3">
              {/* Card 1: Stake + /2 x2 + Full-width Blue Bet Button */}
              <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[#23262E] px-3 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">
                      {currency}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={cfg.min}
                      max={cfg.max}
                      value={stakeInput}
                      disabled={isDrawing}
                      onChange={(e) => {
                        setStakeInput(e.target.value);
                        const parsed = parseFloat(e.target.value);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          setStake(parsed);
                        }
                      }}
                      onBlur={() => commitStake(stake)}
                      className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDrawing}
                      onClick={() => handleStakeStep(-1)}
                      aria-label="Decrease stake"
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isDrawing}
                      onClick={() => handleStakeStep(1)}
                      aria-label="Increase stake"
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mb-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => commitStake(stake / 2)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => commitStake(stake * 2)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    x2
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isDrawing || selectedCells.length === 0}
                  onClick={() => void handleBet()}
                  className={cn(
                    "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white transition active:scale-[0.99]",
                    selectedCells.length === 0 || isDrawing
                      ? "cursor-not-allowed bg-[#0075FF]/45 text-white/75"
                      : "bg-[#0075FF] shadow-[0_8px_22px_rgba(0,117,255,0.38)] hover:brightness-110"
                  )}
                >
                  <span>{isDrawing ? "Drawing..." : "Bet"}</span>
                  {!isDrawing && <Ticket className="h-4 w-4 opacity-90" />}
                </button>
              </div>

              {/* Card 2: Auto Select + Clear Table + Risk + Provably Fair */}
              <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Auto Select
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAutoInfo((v) => !v)}
                      aria-label="Auto Select info"
                      className="text-slate-400 hover:text-white"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mb-2.5 grid grid-cols-10 gap-1">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((count) => {
                      const active = selectedCells.length === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={isDrawing}
                          onClick={() => handleAutoSelect(count)}
                          className={cn(
                            "flex h-8 items-center justify-center rounded-md border text-[11px] font-bold transition",
                            active
                              ? "border-[#4B9BFF] bg-[#0075FF]/25 text-white"
                              : "border-white/[0.06] bg-[#22252D] text-slate-300 hover:bg-[#2C303A]"
                          )}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={isDrawing || selectedCells.length === 0}
                    onClick={handleClearSelection}
                    className="mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#22252D] text-xs font-semibold text-slate-300 transition hover:bg-[#2C303A] hover:text-white disabled:opacity-45"
                  >
                    <span>Clear Table</span>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Risk
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRiskInfo((v) => !v)}
                      aria-label="Risk info"
                      className="text-slate-400 hover:text-white"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="relative">
                    <select
                      value={risk}
                      disabled={isDrawing}
                      onChange={(e) => {
                        setRisk(e.target.value as KenoRisk);
                        setDrawnCells([]);
                        setWinToast(null);
                      }}
                      className="w-full appearance-none rounded-lg border border-white/[0.06] bg-[#111318] px-3 py-2.5 pr-8 text-xs font-semibold text-white outline-none focus:border-[#0075FF]"
                    >
                      {KENO_RISK_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>

                  {errorMsg && (
                    <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-rose-300">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Provably Fair Footer */}
                <div className="mt-6 flex items-center gap-1.5 pt-3 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                  <span>
                    Provably fair{" "}
                    <strong className="font-bold text-white">protected</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT STAGE COLUMN: 8x5 Board + Multiplier Strip + Live Bets */}
            <div className="flex min-w-0 flex-col justify-between gap-4">
              {/* Centered Board + Multipliers */}
              <div className="flex flex-1 flex-col items-center justify-center pt-1">
                <div className="relative w-full max-w-[540px]">
                  {winToast && (
                    <div className="pointer-events-none absolute inset-x-4 top-2 z-20 flex items-center justify-between rounded-xl border border-[#2C3E5E] bg-[#182233]/95 px-4 py-3 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md">
                      <div>
                        <p className="text-sm font-extrabold text-white">
                          You Win! 🎉
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-400">
                          Multiplier{" "}
                          <span className="font-bold text-[#3B93FF]">
                            {formatKenoToastMultiplier(winToast.multiplier)}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#243248] px-3 py-1.5 text-sm font-extrabold text-white tabular-nums">
                        {currency}{" "}
                        {winToast.payout.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-8 gap-2">
                    {Array.from({ length: KENO_TOTAL_CELLS }, (_, idx) => {
                      const num = idx + 1;
                      const isSelected = selectedSet.has(num);
                      const isDrawn = drawnSet.has(num);
                      const isHit = isSelected && isDrawn;
                      const isMissDraw = !isSelected && isDrawn;

                      return (
                        <button
                          key={`d-${num}`}
                          type="button"
                          disabled={isDrawing}
                          onClick={() => toggleCell(num)}
                          className={cn(
                            "relative flex aspect-square items-center justify-center rounded-lg border text-sm font-bold tabular-nums transition-all duration-150 select-none",
                            isHit
                              ? "scale-[1.03] border-[#60A5FA] bg-gradient-to-b from-[#2B85FF] to-[#1762E8] text-white shadow-[0_0_18px_rgba(29,116,255,0.55)]"
                              : isSelected
                              ? "border-[#9AA4B6] bg-[#3E4554] text-white shadow-inner"
                              : isMissDraw
                              ? "border-[#1C1F26] bg-[#16181F] text-[#4B5263]"
                              : "border-[#353942] bg-[#2B2E36] text-[#E2E6EE] hover:border-[#4C5260] hover:bg-[#343842]"
                          )}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Multiplier Strip */}
                <div className="mt-4 flex min-h-[54px] w-full max-w-[660px] items-center justify-center">
                  {selectedCells.length === 0 ? (
                    <p className="text-center text-xs font-medium text-slate-400">
                      Select 1 to 10 cells to view the multipliers!
                    </p>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-1.5 overflow-x-auto pb-1">
                      {multipliers.map((mult, hitsIdx) => {
                        const hasDraw = drawnCells.length > 0;
                        const isLit = hasDraw && hitsIdx <= currentHits;
                        return (
                          <div
                            key={`dm-${hitsIdx}`}
                            className={cn(
                              "flex min-w-[56px] flex-1 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center transition-all duration-150",
                              isLit
                                ? "border-[#4E9BFF] bg-[#1D74FF] text-white shadow-[0_0_12px_rgba(29,116,255,0.45)]"
                                : "border-white/[0.06] bg-[#1B1E26] text-slate-300"
                            )}
                          >
                            <span className="flex items-center gap-0.5 text-[11px] font-bold">
                              {hitsIdx}
                              <Star
                                className={cn(
                                  "h-2.5 w-2.5",
                                  isLit
                                    ? "fill-white text-white"
                                    : "fill-slate-400 text-slate-400"
                                )}
                              />
                            </span>
                            <span className="mt-0.5 text-[11px] font-bold tabular-nums">
                              {formatKenoMultiplier(mult)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Horizontal Live Bets Panel */}
              <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">Live Bets</h3>

                  <div className="flex items-center gap-1 rounded-lg bg-[#111318] p-1">
                    <button
                      type="button"
                      onClick={() => setLiveTab("live")}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition",
                        liveTab === "live"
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
                      onClick={() => setLiveTab("my")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        liveTab === "my"
                          ? "bg-[#0075FF] text-white"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => setLiveTab("top")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-bold transition",
                        liveTab === "top"
                          ? "bg-[#0075FF] text-white"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>
                </div>

                <div className="max-h-[148px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.05] text-[11px] font-semibold text-slate-500">
                        <th className="pb-1.5">Name / Bet {currency}</th>
                        <th className="pb-1.5 text-center">Multiplier</th>
                        <th className="pb-1.5 text-right">Win {currency}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {visibleBets.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-4 text-center text-xs text-slate-500"
                          >
                            No bets yet.
                          </td>
                        </tr>
                      ) : (
                        visibleBets.slice(0, 8).map((row) => (
                          <tr
                            key={`dt-${row.id}`}
                            className={cn(row.isUser && "bg-[#0075FF]/10")}
                          >
                            <td className="py-1.5">
                              <span className="font-semibold text-slate-200">
                                {row.player}
                              </span>
                              <span className="ml-2 text-[11px] text-slate-400 tabular-nums">
                                {row.stake.toLocaleString("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </span>
                            </td>
                            <td className="py-1.5 text-center">
                              {row.coeff > 0 ? (
                                <span className="inline-block rounded bg-[#0075FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
                                  {formatKenoMultiplier(row.coeff)}
                                </span>
                              ) : (
                                <span className="text-slate-500">--</span>
                              )}
                            </td>
                            <td className="py-1.5 text-right font-bold tabular-nums">
                              {row.win > 0 ? (
                                <span className="text-emerald-400">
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

        {/* Desktop Game Info Row below theater */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/keno.png"
              alt="Keno"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Keno</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Keno by 1win Games: play the lottery-style game online at 1win
            </p>
          </div>
        </div>
      </div>

      {/* Main Mobile Game Column */}
      <div className="mx-auto flex w-full max-w-[540px] flex-1 flex-col px-3 pb-6 pt-3 lg:hidden">
        {/* Centered Mobile Title */}
        <div className="mb-2.5 flex items-center justify-center md:hidden">
          <span className="text-[17px] font-black tracking-wide text-white">
            <span className="italic">1win</span>
            <span className="mx-1.5 text-slate-500">·</span>
            <span>KENO</span>
          </span>
        </div>

        {/* Balance + Audio/Settings Row */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C222D] text-[#7D8A9E]">
              <Wallet className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-bold text-slate-400">{currency}</span>
            <span className="text-base font-extrabold tracking-tight text-white tabular-nums">
              {balParts.whole}
              <span className="text-slate-500">{balParts.frac}</span>
            </span>
            {playMode === "demo" && (
              <button
                type="button"
                onClick={() => setDemoBalance(cfg.demoStart)}
                className="ml-1 rounded-md bg-[#182232] px-2 py-0.5 text-[11px] font-semibold text-[#4B9BFF] hover:bg-[#1F2D42]"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? "Unmute" : "Mute"}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300 hover:bg-[#232B3A]"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="Game settings"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300 hover:bg-[#232B3A]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 40-Cell Keno Board (8 cols x 5 rows) + Win Toast Overlay */}
        <div className="relative mb-3">
          {winToast && (
            <div className="pointer-events-none absolute inset-x-1 top-1 z-20 flex items-center justify-between rounded-xl border border-[#2C3E5E] bg-[#182233]/95 px-4 py-3 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md">
              <div>
                <p className="text-sm font-extrabold text-white">
                  You Win! 🎉
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-400">
                  Multiplier{" "}
                  <span className="font-bold text-[#3B93FF]">
                    {formatKenoToastMultiplier(winToast.multiplier)}
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-[#243248] px-3 py-1.5 text-sm font-extrabold text-white tabular-nums">
                {currency} {winToast.payout.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-8 gap-1.5">
            {Array.from({ length: KENO_TOTAL_CELLS }, (_, idx) => {
              const num = idx + 1;
              const isSelected = selectedSet.has(num);
              const isDrawn = drawnSet.has(num);
              const isHit = isSelected && isDrawn;
              const isMissDraw = !isSelected && isDrawn;

              return (
                <button
                  key={num}
                  type="button"
                  disabled={isDrawing}
                  onClick={() => toggleCell(num)}
                  className={cn(
                    "relative flex aspect-square items-center justify-center rounded-[10px] border text-[13px] font-bold tabular-nums transition-all duration-150 select-none sm:text-sm",
                    isHit
                      ? "scale-[1.03] border-[#60A5FA] bg-gradient-to-b from-[#2B85FF] to-[#1762E8] text-white shadow-[0_0_18px_rgba(29,116,255,0.55)]"
                      : isSelected
                      ? "border-[#9AA4B6] bg-[#363E4D] text-white shadow-inner"
                      : isMissDraw
                      ? "border-[#181D26] bg-[#12161E] text-[#454E60]"
                      : "border-[#272E3B] bg-[#1E232D] text-[#D7DEE9] hover:border-[#3A4457] hover:bg-[#262C39]"
                  )}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>

        {/* Multiplier Strip */}
        <div className="mb-3 min-h-[54px] flex items-center justify-center">
          {selectedCells.length === 0 ? (
            <p className="text-center text-xs font-medium text-slate-400">
              Select 1 to 10 cells to view the multipliers!
            </p>
          ) : (
            <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {multipliers.map((mult, hitsIdx) => {
                const hasDraw = drawnCells.length > 0;
                const isLit = hasDraw && hitsIdx <= currentHits;
                return (
                  <div
                    key={hitsIdx}
                    className={cn(
                      "flex min-w-[54px] flex-1 flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition-all duration-150",
                      isLit
                        ? "border-[#4E9BFF] bg-[#1D74FF] text-white shadow-[0_0_12px_rgba(29,116,255,0.45)]"
                        : "border-[#232A36] bg-[#1A202B] text-slate-300"
                    )}
                  >
                    <span className="flex items-center gap-0.5 text-[11px] font-bold">
                      {hitsIdx}
                      <Star
                        className={cn(
                          "h-2.5 w-2.5",
                          isLit
                            ? "fill-white text-white"
                            : "fill-slate-400 text-slate-400"
                        )}
                      />
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 text-[11px] font-bold tabular-nums",
                        isLit ? "text-white" : "text-slate-300"
                      )}
                    >
                      {formatKenoMultiplier(mult)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Bet Control Card */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <div className="grid grid-cols-[1.35fr_1fr] gap-2.5">
            {/* Left Stake Controls */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[#262E3D] bg-[#11151D] px-2.5 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400">
                    {currency}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={cfg.min}
                    max={cfg.max}
                    value={stakeInput}
                    disabled={isDrawing}
                    onChange={(e) => {
                      setStakeInput(e.target.value);
                      const parsed = parseFloat(e.target.value);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        setStake(parsed);
                      }
                    }}
                    onBlur={() => commitStake(stake)}
                    className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => handleStakeStep(-1)}
                    aria-label="Decrease stake"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-[#1E2634] disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => handleStakeStep(1)}
                    aria-label="Increase stake"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-[#1E2634] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isDrawing}
                  onClick={() => commitStake(stake / 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E] disabled:opacity-40"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={isDrawing}
                  onClick={() => commitStake(stake * 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E] disabled:opacity-40"
                >
                  x2
                </button>
              </div>
            </div>

            {/* Right Blue Bet Button */}
            <button
              type="button"
              disabled={isDrawing || selectedCells.length === 0}
              onClick={() => void handleBet()}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl text-base font-extrabold text-white transition active:scale-[0.98]",
                selectedCells.length === 0 || isDrawing
                  ? "cursor-not-allowed bg-[#1D74FF]/35 text-white/60"
                  : "bg-gradient-to-b from-[#2A85FF] to-[#1665EC] shadow-[0_8px_22px_rgba(29,116,255,0.4)] hover:brightness-110"
              )}
            >
              <span>{isDrawing ? "Drawing..." : "Bet"}</span>
              {!isDrawing && <Ticket className="h-4 w-4 opacity-90" />}
            </button>
          </div>
        </div>

        {/* Auto Select & Risk Card */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          {/* Auto Select */}
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Auto Select
            </span>
            <button
              type="button"
              onClick={() => setShowAutoInfo((v) => !v)}
              aria-label="Auto Select info"
              className="text-slate-400 hover:text-white"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          </div>
          {showAutoInfo && (
            <p className="mb-2 rounded-lg bg-[#111620] px-2.5 py-1.5 text-[11px] text-slate-400">
              Tap a number (1–10) to instantly auto-pick that many random cells
              on the Keno board. Tap the trash icon to clear.
            </p>
          )}

          <div className="mb-3.5 flex items-center gap-1.5">
            <div className="flex flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((count) => {
                const active = selectedCells.length === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={isDrawing}
                    onClick={() => handleAutoSelect(count)}
                    className={cn(
                      "flex h-9 min-w-[34px] flex-1 items-center justify-center rounded-lg border text-xs font-bold transition",
                      active
                        ? "border-[#4B9BFF] bg-[#1D74FF]/25 text-white"
                        : "border-[#262E3D] bg-[#1F2532] text-slate-300 hover:bg-[#283040]"
                    )}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={isDrawing || selectedCells.length === 0}
              onClick={handleClearSelection}
              aria-label="Clear selected cells"
              className="flex h-9 w-10 shrink-0 items-center justify-center rounded-lg border border-[#262E3D] bg-[#1F2532] text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {/* Risk */}
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Risk</span>
            <button
              type="button"
              onClick={() => setShowRiskInfo((v) => !v)}
              aria-label="Risk info"
              className="text-slate-400 hover:text-white"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          </div>
          {showRiskInfo && (
            <p className="mb-2 rounded-lg bg-[#111620] px-2.5 py-1.5 text-[11px] text-slate-400">
              Low risk pays more frequently on partial hits; Medium and High
              risk shift bigger payouts toward higher hit counts.
            </p>
          )}

          <div className="relative">
            <select
              value={risk}
              disabled={isDrawing}
              onChange={(e) => {
                setRisk(e.target.value as KenoRisk);
                setDrawnCells([]);
                setWinToast(null);
              }}
              className="w-full appearance-none rounded-xl border border-[#262E3D] bg-[#11151D] px-3.5 py-2.5 pr-9 text-sm font-semibold text-white outline-none focus:border-[#1D74FF]"
            >
              {KENO_RISK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {/* Live Bets Section */}
        <div className="rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white">Live Bets</h3>
          </div>

          {/* Live / My / Top Tabs */}
          <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#11151D] p-1">
            <button
              type="button"
              onClick={() => setLiveTab("live")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "live"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>Live</span>
              <span className="opacity-60">|</span>
              <span>{onlineCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setLiveTab("my")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "my"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              My
            </button>
            <button
              type="button"
              onClick={() => setLiveTab("top")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "top"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              Top
            </button>
          </div>

          {/* Bets Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#222A38] text-[11px] font-semibold text-slate-500">
                  <th className="pb-2">Player</th>
                  <th className="pb-2 text-right">Bet</th>
                  <th className="pb-2 text-right">Coeff</th>
                  <th className="pb-2 text-right">Win</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2532]">
                {visibleBets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-5 text-center text-xs text-slate-500"
                    >
                      {liveTab === "my"
                        ? "Place a Keno bet to see your history here."
                        : "No bets yet."}
                    </td>
                  </tr>
                ) : (
                  visibleBets.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "transition",
                        row.isUser && "bg-[#1D74FF]/10"
                      )}
                    >
                      <td className="py-2 font-semibold text-slate-200">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate max-w-[110px]">
                            {row.player}
                          </span>
                          <span className="rounded bg-[#222B3A] px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                            {row.hits}/{row.picks}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 text-right font-semibold text-slate-300 tabular-nums">
                        {row.stake.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2 text-right">
                        {row.coeff > 0 ? (
                          <span className="inline-block rounded-md bg-[#1D74FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
                            {formatKenoMultiplier(row.coeff)}
                          </span>
                        ) : (
                          <span className="text-slate-500">--</span>
                        )}
                      </td>
                      <td className="py-2 text-right font-bold tabular-nums">
                        {row.win > 0 ? (
                          <span className="text-emerald-400">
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

      {/* Settings Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#243044] bg-[#141A24] p-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-extrabold">How to play Keno</h4>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E2634] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>1. Select 1 to 10 numbers on the 1–40 board (or use Auto Select).</li>
              <li>2. Choose your stake and Risk level (Low, Medium, or High).</li>
              <li>3. Tap Bet — 10 lucky numbers are drawn from 1 to 40.</li>
              <li>4. Matched numbers light up blue and pay according to the multiplier bar.</li>
            </ul>
          </div>
        </div>
      )}

      <DemoModePromptModal
        active={stage === "playing" && playMode === "demo"}
        onSwitchToReal={() => {
          if (!user) {
            openAuthModal("login");
          } else {
            setPlayMode("real");
          }
        }}
      />
    </div>
  );
}
