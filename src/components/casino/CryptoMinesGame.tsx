"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Flame,
  Info,
  Maximize2,
  Minimize2,
  Settings,
  Share2,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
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

interface CryptoMinesGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RiskLevel = "low" | "medium" | "high";
type SupportedCurrency = "TZS" | "KES" | "UGX";

interface CellData {
  index: number;
  type: "pump" | "dump" | "burn";
  delta: number;
}

interface WinToastState {
  id: number;
  payout: number;
  multiplier: number;
}

interface HistoryRow {
  id: string;
  player: string;
  bet: number;
  multiplier: number;
  win: number;
}

const RISK_SPECS: Record<
  RiskLevel,
  { label: string; icon: string; pumps: number; dumps: number; burns: number; pumpRange: [number, number]; dumpRange: [number, number] }
> = {
  low: { label: "Low", icon: "Ł", pumps: 14, dumps: 5, burns: 1, pumpRange: [0.04, 0.17], dumpRange: [0.03, 0.21] },
  medium: { label: "Medium", icon: "♦", pumps: 12, dumps: 6, burns: 2, pumpRange: [0.08, 0.34], dumpRange: [0.05, 0.28] },
  high: { label: "High", icon: "₿", pumps: 9, dumps: 7, burns: 4, pumpRange: [0.16, 0.78], dumpRange: [0.08, 0.38] },
};

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 1300, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 100, demoStart: 5_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 2000, demoStart: 150_000 },
};

function generateDemoBoard(risk: RiskLevel): CellData[] {
  const cfg = RISK_SPECS[risk];
  const types: Array<"pump" | "dump" | "burn"> = [
    ...Array(cfg.pumps).fill("pump"),
    ...Array(cfg.dumps).fill("dump"),
    ...Array(cfg.burns).fill("burn"),
  ];
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = types[i];
    types[i] = types[j];
    types[j] = tmp;
  }
  return types.map((type, index) => {
    if (type === "burn") return { index, type, delta: 0 };
    if (type === "pump") {
      const val = Math.round((cfg.pumpRange[0] + Math.random() * (cfg.pumpRange[1] - cfg.pumpRange[0])) * 100) / 100;
      return { index, type, delta: val };
    }
    const val = Math.round((cfg.dumpRange[0] + Math.random() * (cfg.dumpRange[1] - cfg.dumpRange[0])) * 100) / 100;
    return { index, type, delta: -val };
  });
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

export function CryptoMinesGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: CryptoMinesGameProps) {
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

  // Game state
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(cfg.defaultStake.toFixed(2));
  const [risk, setRisk] = useState<RiskLevel>("low");
  const [betType, setBetType] = useState<"manual" | "auto">("manual");
  const [roundStatus, setRoundStatus] = useState<"idle" | "active" | "cashed_out" | "burned">("idle");
  const [roundId, setRoundId] = useState<string | null>(null);
  const [openedMap, setOpenedMap] = useState<Record<number, CellData>>({});
  const [fullBoard, setFullBoard] = useState<CellData[] | null>(null);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [sparkPoints, setSparkPoints] = useState<number[]>([1.0]);
  const [busy, setBusy] = useState(false);
  const [winToast, setWinToast] = useState<WinToastState | null>(null);

  // Auto mode state
  const [autoSelected, setAutoSelected] = useState<number[]>([1, 7, 14]);
  const [autoRunning, setAutoRunning] = useState(false);
  const [historyTab, setHistoryTab] = useState<"live" | "my" | "top">("live");
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);

  const demoBoardRef = useRef<CellData[]>([]);
  const autoRunningRef = useRef(autoRunning);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playModeRef = useRef(playMode);
  const demoBalanceRef = useRef(demoBalance);

  useEffect(() => {
    autoRunningRef.current = autoRunning;
  }, [autoRunning]);
  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);
  useEffect(() => {
    demoBalanceRef.current = demoBalance;
  }, [demoBalance]);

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

  const riskSpec = RISK_SPECS[risk];
  const openedList = Object.values(openedMap);
  const remPumps = Math.max(0, riskSpec.pumps - openedList.filter((c) => c.type === "pump").length);
  const remDumps = Math.max(0, riskSpec.dumps - openedList.filter((c) => c.type === "dump").length);
  const remBurns = Math.max(0, riskSpec.burns - openedList.filter((c) => c.type === "burn").length);

  const handleStartManual = async () => {
    if (busy || roundStatus === "active") return;
    setErrorBanner(null);
    setWinToast(null);
    const safeStake = Math.max(cfg.min, Math.min(cfg.max, stake));

    if (playMode === "demo") {
      if (demoBalance < safeStake) {
        setDemoBalance(cfg.demoStart);
        setErrorBanner("Demo credits topped up — tap Bet again.");
        return;
      }
      setDemoBalance((b) => Math.max(0, +(b - safeStake).toFixed(2)));
      demoBoardRef.current = generateDemoBoard(risk);
      setRoundId(`demo_cm_${Date.now()}`);
      setOpenedMap({});
      setFullBoard(null);
      setMultiplier(1.0);
      setSparkPoints([1.0]);
      setRoundStatus("active");
      playTone(360, 0.08);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/casino/crypto-mines", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", stake: safeStake, risk }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not start Crypto Mines.");
        return;
      }
      setRealBalance(data.balance);
      setRoundId(data.roundId);
      setOpenedMap({});
      setFullBoard(null);
      setMultiplier(1.0);
      setSparkPoints([1.0]);
      setRoundStatus("active");
      playTone(360, 0.08);
      void refreshUser();
    } catch {
      setErrorBanner("Network error starting round.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCell = async (idx: number) => {
    if (betType === "auto" && roundStatus !== "active") {
      if (autoRunning) return;
      setAutoSelected((prev) => {
        if (prev.includes(idx)) return prev.length > 1 ? prev.filter((x) => x !== idx) : prev;
        if (prev.length >= riskSpec.pumps) return prev;
        return [...prev, idx];
      });
      return;
    }

    if (roundStatus !== "active" || busy || openedMap[idx]) return;
    setErrorBanner(null);

    if (playMode === "demo") {
      const cell = demoBoardRef.current[idx];
      if (!cell) return;
      setOpenedMap((prev) => ({ ...prev, [idx]: cell }));
      if (cell.type === "burn") {
        setMultiplier(0);
        setSparkPoints((p) => [...p, 0]);
        setFullBoard(demoBoardRef.current);
        setRoundStatus("burned");
        playTone(130, 0.3, "sawtooth");
        return;
      }
      const nextMult = Math.max(0.1, Math.round((multiplier + cell.delta) * 100) / 100);
      setMultiplier(nextMult);
      setSparkPoints((p) => [...p, nextMult]);
      playTone(cell.type === "pump" ? 620 : 280, 0.1, "triangle");
      return;
    }

    if (!roundId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/casino/crypto-mines", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reveal", roundId, cellIndex: idx }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not open cell.");
        return;
      }
      const cell = data.cell as CellData;
      setOpenedMap((prev) => ({ ...prev, [idx]: cell }));
      if (data.burned) {
        setMultiplier(0);
        setSparkPoints((p) => [...p, 0]);
        setFullBoard(data.board || null);
        setRoundStatus("burned");
        playTone(130, 0.3, "sawtooth");
      } else {
        setMultiplier(data.multiplier);
        setSparkPoints((p) => [...p, data.multiplier]);
        playTone(cell.type === "pump" ? 620 : 280, 0.1, "triangle");
      }
    } catch {
      setErrorBanner("Network error opening cell.");
    } finally {
      setBusy(false);
    }
  };

  const handleRandomCell = () => {
    if (roundStatus !== "active" || busy) return;
    const closed = Array.from({ length: 20 }, (_, i) => i).filter((i) => !openedMap[i]);
    if (closed.length === 0) return;
    const pick = closed[Math.floor(Math.random() * closed.length)];
    void handleOpenCell(pick);
  };

  const handleCashout = async () => {
    if (roundStatus !== "active" || openedList.length === 0 || busy) return;
    setErrorBanner(null);

    if (playMode === "demo") {
      const payout = +(stake * multiplier).toFixed(2);
      setDemoBalance((b) => +(b + payout).toFixed(2));
      setFullBoard(demoBoardRef.current);
      setRoundStatus("cashed_out");
      const toastId = Date.now();
      setWinToast({ id: toastId, payout, multiplier });
      window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 2800);
      setHistoryRows((prev) => [
        { id: `cm-h-${toastId}`, player: user?.username || "You", bet: stake, multiplier, win: payout },
        ...prev.slice(0, 14),
      ]);
      playTone(880, 0.16, "triangle");
      return;
    }

    if (!roundId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/casino/crypto-mines", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cashout", roundId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || "Could not cash out.");
        return;
      }
      setRealBalance(data.balance);
      setFullBoard(data.board || null);
      setRoundStatus("cashed_out");
      const toastId = Date.now();
      setWinToast({ id: toastId, payout: data.payout, multiplier: data.multiplier });
      window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 2800);
      setHistoryRows((prev) => [
        { id: `cm-h-${toastId}`, player: user?.username || "You", bet: stake, multiplier: data.multiplier, win: data.payout },
        ...prev.slice(0, 14),
      ]);
      playTone(880, 0.16, "triangle");
      void refreshUser();
    } catch {
      setErrorBanner("Network error during cashout.");
    } finally {
      setBusy(false);
    }
  };

  // Auto mode execution loop (00:12–00:16)
  const runSingleAutoRound = useCallback(async () => {
    const safeStake = Math.max(cfg.min, Math.min(cfg.max, stake));
    if (autoSelected.length === 0) return;

    if (playModeRef.current === "demo") {
      if (demoBalanceRef.current < safeStake) {
        setDemoBalance(cfg.demoStart);
        setAutoRunning(false);
        return;
      }
      const board = generateDemoBoard(risk);
      let burned = false;
      let mult = 1.0;
      const opened: Record<number, CellData> = {};
      for (const idx of autoSelected) {
        const c = board[idx];
        opened[idx] = c;
        if (c.type === "burn") {
          burned = true;
          mult = 0;
          break;
        }
        mult = Math.max(0.1, Math.round((mult + c.delta) * 100) / 100);
      }
      const payout = burned ? 0 : +(safeStake * mult).toFixed(2);
      setDemoBalance((b) => Math.max(0, +(b - safeStake + payout).toFixed(2)));
      setOpenedMap(opened);
      setFullBoard(board);
      setMultiplier(mult);
      setRoundStatus(burned ? "burned" : "cashed_out");
      if (!burned && payout > 0) {
        const toastId = Date.now();
        setWinToast({ id: toastId, payout, multiplier: mult });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 1600);
        setHistoryRows((prev) => [
          { id: `cma-${toastId}`, player: user?.username || "You", bet: safeStake, multiplier: mult, win: payout },
          ...prev.slice(0, 14),
        ]);
        playTone(820, 0.12, "triangle");
      } else {
        playTone(150, 0.2, "sawtooth");
      }
      return;
    }

    try {
      const res = await fetch("/api/casino/crypto-mines", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto_round",
          stake: safeStake,
          risk,
          selectedCells: autoSelected,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAutoRunning(false);
        setErrorBanner(data.error || "Autobet stopped.");
        return;
      }
      const board = (data.board || []) as CellData[];
      const opened: Record<number, CellData> = {};
      for (const idx of autoSelected) {
        if (board[idx]) opened[idx] = board[idx];
      }
      setRealBalance(data.balance);
      setOpenedMap(opened);
      setFullBoard(board);
      setMultiplier(data.multiplier);
      setRoundStatus(data.burned ? "burned" : "cashed_out");
      if (!data.burned && data.payout > 0) {
        const toastId = Date.now();
        setWinToast({ id: toastId, payout: data.payout, multiplier: data.multiplier });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 1600);
        setHistoryRows((prev) => [
          { id: `cma-${toastId}`, player: user?.username || "You", bet: safeStake, multiplier: data.multiplier, win: data.payout },
          ...prev.slice(0, 14),
        ]);
        playTone(820, 0.12, "triangle");
      } else {
        playTone(150, 0.2, "sawtooth");
      }
      void refreshUser();
    } catch {
      setAutoRunning(false);
      setErrorBanner("Network error during Autobet.");
    }
  }, [cfg.min, cfg.max, cfg.demoStart, stake, autoSelected, risk, playTone, refreshUser, user?.username]);

  useEffect(() => {
    if (!autoRunning) {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      return;
    }
    const tick = async () => {
      if (!autoRunningRef.current) return;
      await runSingleAutoRound();
      if (autoRunningRef.current) {
        autoTimerRef.current = setTimeout(tick, 1800);
      }
    };
    autoTimerRef.current = setTimeout(tick, 200);
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [autoRunning, runSingleAutoRound]);

  // Sparkline SVG path
  const sparkPath = useMemo(() => {
    if (sparkPoints.length < 2) return "";
    const min = Math.min(0.6, ...sparkPoints);
    const max = Math.max(1.3, ...sparkPoints);
    const range = Math.max(0.2, max - min);
    return sparkPoints
      .map((v, i) => {
        const x = (i / Math.max(1, sparkPoints.length - 1)) * 100;
        const y = 90 - ((v - min) / range) * 78;
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [sparkPoints]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-crypto-mines`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Crypto Mines · 1win", url });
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
    <div className="hidden items-center justify-between pb-3 pt-1 lg:flex">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onClose}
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
              if (roundStatus === "active") return;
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
          onClick={handleShareGame}
          aria-label="Share Crypto Mines"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Crypto Mines"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          <Bookmark className={cn("h-3.5 w-3.5", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (00:01–00:03) ================= */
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
              aria-label="Share Crypto Mines"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Crypto Mines"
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
                <img src="/games/crypto-mines.jpg" alt="Crypto Mines" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Crypto Mines</h2>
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
          title="Crypto Mines"
          description="Crypto Mines — uncover green crypto pumps (+0.04 to +0.78) across a 5×4 board, survive red dumps, avoid the Burn flame, and cash out your live multiplier."
          coverSrc="/games/crypto-mines.jpg"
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

  /* ================= STAGE 2: LIVE CRYPTO MINES SCREEN (00:06–00:59) ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#081A24] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#081A24] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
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
                if (roundStatus === "active" || autoRunning) return;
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
            aria-label="Bookmark Crypto Mines"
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

      {/* Desktop Outer Utility Bar */}
      {renderDesktopUtilityBar()}

      {/* Main Petrol-Navy Crypto Mines Canvas (Mobile vertical stack + Desktop 2-column theater matching screenshot!) */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#081A24] lg:grid lg:grid-cols-[318px_1fr] lg:overflow-hidden xl:grid-cols-[336px_1fr]",
          !fullscreen && "lg:min-h-[580px] lg:rounded-2xl lg:border lg:border-white/[0.07] lg:shadow-2xl"
        )}
      >
        {/* DESKTOP LEFT CONTROL PANEL (Exact match to screenshot) */}
        <div className="hidden flex-col justify-between border-r border-white/[0.06] bg-[#112A38] p-4 lg:flex">
          <div className="space-y-4">
            {/* Balance + Mute/Settings */}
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

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A394A] text-[#CFE2EC] hover:bg-[#234A60] hover:text-white"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Crypto Mines rules"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A394A] text-[#CFE2EC] hover:bg-[#234A60] hover:text-white"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Bet Type: Manual mode | Auto */}
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">Bet Type</p>
              <div className="grid grid-cols-2 rounded-lg bg-[#0A202C] p-1">
                {(
                  [
                    { id: "manual", label: "Manual mode" },
                    { id: "auto", label: "Auto" },
                  ] as const
                ).map((m) => (
                  <button
                    key={`dt-bt-${m.id}`}
                    type="button"
                    disabled={roundStatus === "active"}
                    onClick={() => {
                      if (m.id === "manual") setAutoRunning(false);
                      setBetType(m.id);
                      setOpenedMap({});
                      setFullBoard(null);
                      setRoundStatus("idle");
                    }}
                    className={cn(
                      "h-9 rounded-md text-xs font-semibold transition disabled:opacity-50",
                      betType === m.id ? "bg-[#1C3D50] text-white" : "text-[#7D9BB0] hover:text-white"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bet Amount */}
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#7D9BB0]">Bet amount</p>
              <div className="flex h-11 items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0A202C] p-1">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5">
                  <CoinBadge className="h-4.5 w-4.5 text-[6.5px]" />
                  <input
                    type="number"
                    inputMode="decimal"
                    disabled={roundStatus === "active" || autoRunning}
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
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold text-white tabular-nums outline-none disabled:opacity-65"
                  />
                </div>
                <button
                  type="button"
                  disabled={roundStatus === "active" || autoRunning}
                  onClick={() => {
                    const next = Math.max(cfg.min, Math.round((stake / 2) * 100) / 100);
                    setStake(next);
                    setStakeInput(next.toFixed(2));
                  }}
                  className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                >
                  1/2
                </button>
                <button
                  type="button"
                  disabled={roundStatus === "active" || autoRunning}
                  onClick={() => {
                    const next = Math.min(cfg.max, Math.round(stake * 2 * 100) / 100);
                    setStake(next);
                    setStakeInput(next.toFixed(2));
                  }}
                  className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                >
                  X2
                </button>
                <button
                  type="button"
                  disabled={roundStatus === "active" || autoRunning}
                  onClick={() => {
                    const next = Math.max(cfg.min, Math.min(cfg.max, Math.floor(activeBalance)));
                    setStake(next);
                    setStakeInput(next.toFixed(2));
                  }}
                  className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                >
                  MAX
                </button>
              </div>
            </div>

            {/* Risk Selector */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[11px] font-medium text-[#7D9BB0]">Risk</p>
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Risk info"
                  className="text-[#7D9BB0] hover:text-white"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0A202C] p-1">
                {(["low", "medium", "high"] as const).map((r) => {
                  const spec = RISK_SPECS[r];
                  const active = risk === r;
                  return (
                    <button
                      key={`dt-r-${r}`}
                      type="button"
                      disabled={roundStatus === "active" || autoRunning}
                      onClick={() => {
                        setRisk(r);
                        setOpenedMap({});
                        setFullBoard(null);
                        setRoundStatus("idle");
                        setSparkPoints([1.0]);
                      }}
                      className={cn(
                        "flex h-9 items-center justify-center gap-1 rounded-md text-xs font-semibold transition disabled:opacity-50",
                        active ? "bg-[#1C3D50] text-white" : "text-[#7D9BB0] hover:text-white"
                      )}
                    >
                      <span className="text-[11px] opacity-80">{spec.icon}</span>
                      <span>{spec.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons: Random selection + Bet / Cashout */}
            <div className="space-y-2.5 pt-1">
              {betType === "auto" ? (
                <button
                  type="button"
                  onClick={() => setAutoRunning((v) => !v)}
                  className={cn(
                    "flex h-11 w-full items-center justify-center rounded-lg text-sm font-bold text-white transition active:scale-[0.99]",
                    autoRunning
                      ? "bg-[#18384A] ring-1 ring-white/15 hover:bg-[#204B62]"
                      : "bg-[#0075FF] hover:bg-[#1A88FF]"
                  )}
                >
                  {autoRunning ? "Stop Autobet" : "Start Autobet"}
                </button>
              ) : roundStatus === "active" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRandomCell}
                    className="flex h-10 w-full items-center justify-center rounded-lg bg-[#1C4D6A] text-xs font-bold text-white transition hover:bg-[#235F82] active:scale-[0.99] disabled:opacity-50"
                  >
                    Random selection
                  </button>
                  <button
                    type="button"
                    disabled={openedList.length === 0 || busy}
                    onClick={() => void handleCashout()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0075FF] text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-45"
                  >
                    <span>Cashout</span>
                    {openedList.length > 0 && (
                      <>
                        <CoinBadge className="h-4 w-4 text-[6.5px]" />
                        <span className="tabular-nums">{(stake * multiplier).toFixed(2)}</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStartManual()}
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0075FF] text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-70"
                >
                  {busy ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : (
                    "Bet"
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Bottom Left Panel Footer: CRYPTO MINES + Provably Fair protected */}
          <div className="mt-6 flex items-end justify-between border-t border-white/[0.05] pt-3">
            <div className="text-[12px] font-black leading-[1.05] tracking-[0.08em] text-[#7D9BB0]">
              CRYPTO
              <br />
              MINES
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7D9BB0]">
              <ShieldCheck className="h-3.5 w-3.5 text-white" />
              <span>
                <strong className="font-semibold text-white">Provably Fair</strong> protected
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT STAGE COLUMN (Shared Mobile Stack + Desktop Right Arena) */}
        <div className="relative mx-auto flex w-full max-w-[440px] flex-col gap-3 px-3.5 py-3 pb-6 lg:max-w-none lg:justify-between lg:gap-4 lg:p-5">
          {/* Mobile Top Bar: Balance (Left) | CRYPTO MINES (Center) */}
          <div className="grid grid-cols-3 items-start lg:hidden">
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

            <div className="text-center leading-tight">
              <h2 className="text-[13px] font-extrabold tracking-[0.14em] text-[#9BB7C7] uppercase">
                CRYPTO
                <br />
                MINES
              </h2>
            </div>

            <div />
          </div>

          {/* Status & Remaining Counters Row: [Risk: 8 2 1] | Center Multiplier / Status | [Step: 9/19] */}
          <div className="relative flex min-h-[48px] items-center justify-between">
            <div>
              <p className="hidden text-[10.5px] font-medium text-[#7D9BB0] lg:block">Risk</p>
              <div className="flex items-center gap-2.5 text-[11.5px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-0.5 text-[#35E67A]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{remPumps}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-[#F472B6]">
                  <TrendingDown className="h-3.5 w-3.5" />
                  <span>{remDumps}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-[#EF4444]">
                  <Flame className="h-3.5 w-3.5 fill-[#EF4444]" />
                  <span>{remBurns}</span>
                </span>
              </div>
            </div>

            <div className="absolute left-1/2 -translate-x-1/2 text-center">
              {roundStatus === "burned" ? (
                <p className="text-[22px] font-black tracking-[0.14em] text-[#EF4444] uppercase lg:text-[32px]">
                  BURN
                </p>
              ) : roundStatus === "active" || roundStatus === "cashed_out" ? (
                <p className="text-[26px] leading-none font-extrabold text-white tabular-nums lg:text-[42px]">
                  <span className="mr-1 text-[16px] font-semibold text-[#7D9BB0] lg:text-[26px]">x</span>
                  {multiplier.toFixed(2)}
                </p>
              ) : betType === "auto" ? (
                <div className="leading-tight">
                  <p className="text-[11px] font-medium text-[#7D9BB0]">Cells selected</p>
                  <p className="text-[13px] font-bold text-white tabular-nums">
                    {autoSelected.length} / {riskSpec.pumps}
                  </p>
                </div>
              ) : (
                <p className="text-[13px] font-semibold text-[#9CB8C9] lg:text-base">Place your bet</p>
              )}
            </div>

            <div className="hidden text-right leading-tight lg:block">
              <p className="text-[10.5px] font-medium text-[#7D9BB0]">Step</p>
              <p className="text-xs font-extrabold text-white tabular-nums">
                {openedList.length}/{20 - riskSpec.burns}
              </p>
            </div>
          </div>

          {/* Live Sparkline Trend Graph (visible during/after manual rounds, matches 00:29–00:59!) */}
          {sparkPoints.length >= 2 && (
            <div className="mx-auto h-6 w-full overflow-hidden rounded-md bg-[#0B1E29]/60 px-1 lg:max-w-[440px]">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
                <path
                  d={sparkPath}
                  fill="none"
                  stroke={
                    roundStatus === "burned"
                      ? "#EF4444"
                      : multiplier >= 1.0
                      ? "#35E67A"
                      : "#F472B6"
                  }
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>
          )}

          {/* White Win Toast (Exact 00:13, 00:16, 00:46!) */}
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
                  className="text-[#64748B] hover:text-[#081922]"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
                <CoinBadge className="h-4 w-4 text-[6.5px]" />
                <span className="font-extrabold text-[#16A34A] tabular-nums">
                  {winToast.payout.toFixed(2)}
                </span>
                <span className="font-normal text-[#64748B]">has been credited to your account</span>
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Payout multiplier{" "}
                <span className="font-bold text-[#16A34A] tabular-nums">
                  x{winToast.multiplier.toFixed(2)}
                </span>
              </p>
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

          {/* 5x4 CRYPTO MINES GRID (20 Cells) */}
          <div className="mx-auto grid w-full grid-cols-5 gap-2 lg:max-w-[440px] lg:gap-2.5">
            {Array.from({ length: 20 }, (_, idx) => {
              const opened = openedMap[idx];
              const revealedEnd = !opened && fullBoard ? fullBoard[idx] : null;
              const cell = opened || revealedEnd;
              const isDimmed = Boolean(revealedEnd && !opened);
              const isAutoPicked = betType === "auto" && autoSelected.includes(idx);

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={(betType === "manual" && (roundStatus !== "active" || Boolean(opened) || busy)) || (betType === "auto" && autoRunning)}
                  onClick={() => void handleOpenCell(idx)}
                  aria-label={`Cell ${idx + 1}`}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-center rounded-[10px] border transition-all duration-150 select-none",
                    cell
                      ? cell.type === "burn"
                        ? isDimmed
                          ? "border-[#EF4444]/20 bg-[#2C131B]/60 opacity-55"
                          : "mines-trap-hit-spin border-[#EF4444]/70 bg-gradient-to-b from-[#7F1D1D] to-[#450A0A] shadow-[0_0_16px_rgba(239,68,68,0.45)]"
                        : cell.type === "pump"
                        ? isDimmed
                          ? "border-[#22C55E]/15 bg-[#0E2F26]/55 opacity-45"
                          : "mines-tile-pop border-[#22C55E]/55 bg-gradient-to-b from-[#134E3A] to-[#0D3326]"
                        : isDimmed
                        ? "border-[#F472B6]/15 bg-[#2E1629]/55 opacity-45"
                        : "mines-tile-pop border-[#F472B6]/55 bg-gradient-to-b from-[#581C3E] to-[#3B132B]"
                      : isAutoPicked
                      ? "border-[#0075FF] bg-[#102F47] ring-1 ring-[#0075FF]/60"
                      : "border-white/[0.04] bg-[#0F2736] hover:bg-[#143347]",
                    betType === "manual" && roundStatus === "active" && !opened && "cursor-pointer active:scale-[0.95]"
                  )}
                >
                  {cell ? (
                    cell.type === "burn" ? (
                      <Flame className="h-7 w-7 fill-[#EF4444] text-[#FCA5A5]" />
                    ) : cell.type === "pump" ? (
                      <>
                        <TrendingUp className="h-6 w-6 text-[#35E67A]" />
                        {!isDimmed && (
                          <span className="mt-0.5 text-[11px] font-bold text-[#86EFAC] tabular-nums">
                            +{cell.delta.toFixed(2)}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <TrendingDown className="h-6 w-6 text-[#F472B6]" />
                        {!isDimmed && (
                          <span className="mt-0.5 text-[11px] font-bold text-[#FBCFE8] tabular-nums">
                            {cell.delta.toFixed(2)}
                          </span>
                        )}
                      </>
                    )
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Mobile Controls Stack (Hidden on Desktop where Left Panel holds them) */}
          <div className="space-y-3 lg:hidden">
          {/* Primary Action Buttons: Manual (Bet OR Random selection + Cashout) | Auto (Start/Stop Autobet) */}
          {betType === "auto" ? (
            <button
              type="button"
              onClick={() => setAutoRunning((v) => !v)}
              className={cn(
                "flex h-[48px] w-full items-center justify-center rounded-[10px] text-[15px] font-bold text-white transition active:scale-[0.99]",
                autoRunning
                  ? "bg-[#143447] ring-1 ring-white/15 hover:bg-[#1A435C]"
                  : "bg-[#0075FF] hover:bg-[#1A88FF]"
              )}
            >
              {autoRunning ? "Stop Autobet" : "Start Autobet"}
            </button>
          ) : roundStatus === "active" ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleRandomCell}
                className="flex h-[44px] w-full items-center justify-center rounded-[10px] bg-[#153548] text-[14px] font-bold text-white transition hover:bg-[#1D4862] active:scale-[0.99] disabled:opacity-50"
              >
                Random selection
              </button>
              <button
                type="button"
                disabled={openedList.length === 0 || busy}
                onClick={() => void handleCashout()}
                className="flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-45"
              >
                <span>Cashout</span>
                {openedList.length > 0 && (
                  <>
                    <CoinBadge className="h-4.5 w-4.5 text-[7px]" />
                    <span className="tabular-nums">{(stake * multiplier).toFixed(2)}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartManual()}
              className="flex h-[48px] w-full items-center justify-center rounded-[10px] bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-70"
            >
              {busy ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                "Bet"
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
                  disabled={roundStatus === "active" || autoRunning}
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
                  className="w-full min-w-0 bg-transparent text-[14.5px] font-bold text-white tabular-nums outline-none disabled:opacity-65"
                />
              </div>

              <button
                type="button"
                disabled={roundStatus === "active" || autoRunning}
                onClick={() => {
                  const next = Math.max(cfg.min, Math.round((stake / 2) * 100) / 100);
                  setStake(next);
                  setStakeInput(next.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] hover:bg-[#1E4A63] disabled:opacity-40"
              >
                1/2
              </button>
              <button
                type="button"
                disabled={roundStatus === "active" || autoRunning}
                onClick={() => {
                  const next = Math.min(cfg.max, Math.round(stake * 2 * 100) / 100);
                  setStake(next);
                  setStakeInput(next.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] hover:bg-[#1E4A63] disabled:opacity-40"
              >
                X2
              </button>
              <button
                type="button"
                disabled={roundStatus === "active" || autoRunning}
                onClick={() => {
                  const next = Math.max(cfg.min, Math.min(cfg.max, Math.floor(activeBalance)));
                  setStake(next);
                  setStakeInput(next.toFixed(2));
                }}
                className="h-[32px] rounded-[7px] bg-[#153548] px-2.5 text-[11.5px] font-bold text-[#CBE0EC] hover:bg-[#1E4A63] disabled:opacity-40"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Risk Selector: Low | Medium | High */}
          <div>
            <p className="mb-1.5 text-[11.5px] font-medium text-[#7D9BB0]">Risk</p>
            <div className="grid grid-cols-3 gap-1.5 rounded-[10px] bg-[#0D212E] p-1">
              {(["low", "medium", "high"] as const).map((r) => {
                const spec = RISK_SPECS[r];
                const active = risk === r;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={roundStatus === "active" || autoRunning}
                    onClick={() => {
                      setRisk(r);
                      setOpenedMap({});
                      setFullBoard(null);
                      setRoundStatus("idle");
                      setSparkPoints([1.0]);
                    }}
                    className={cn(
                      "flex h-[36px] items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-semibold transition disabled:opacity-50",
                      active ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
                    )}
                  >
                    <span className="text-[12px] opacity-80">{spec.icon}</span>
                    <span>{spec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bet Type: Manual mode | Auto */}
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
                  disabled={roundStatus === "active"}
                  onClick={() => {
                    if (m.id === "manual") setAutoRunning(false);
                    setBetType(m.id);
                    setOpenedMap({});
                    setFullBoard(null);
                    setRoundStatus("idle");
                  }}
                  className={cn(
                    "h-[36px] rounded-[8px] text-[13px] font-semibold transition disabled:opacity-50",
                    betType === m.id ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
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
                aria-label="Crypto Mines rules"
                className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#112A3A] text-[#9CB8C9] hover:text-white"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#112A3A] text-[#9CB8C9] hover:text-white"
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
          </div>

          {/* Bet History Table (Live | My | Top) */}
          <div className="rounded-[12px] bg-[#0E2431] p-3 ring-1 ring-white/[0.05]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-white">Bet history</h3>
              <div className="hidden items-center gap-1 rounded-lg bg-[#091A24] p-1 text-xs font-semibold lg:flex">
                <button
                  type="button"
                  onClick={() => setHistoryTab("live")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition",
                    historyTab === "live" ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
                  <span>Live 39</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab("my")}
                  className={cn(
                    "rounded-md px-3 py-1 transition",
                    historyTab === "my" ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  My
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab("top")}
                  className={cn(
                    "rounded-md px-3 py-1 transition",
                    historyTab === "top" ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  Top
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8FA9B9] lg:hidden">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                <span>Online 35</span>
              </span>
            </div>

            <div className="grid grid-cols-3 rounded-[8px] bg-[#091A24] p-1 text-[12px] font-semibold lg:hidden">
              {(["live", "my", "top"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setHistoryTab(t)}
                  className={cn(
                    "rounded-[6px] py-1.5 capitalize transition",
                    historyTab === t ? "bg-[#153548] text-white" : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-3 px-1 pb-1 text-[11px] text-[#7D9BB0]">
              <span>Name/Bet</span>
              <span className="text-center">Multiplier</span>
              <span className="text-right">Win</span>
            </div>

            {historyRows.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#7D9BB0]">
                Cash out a round to see your Crypto Mines history here.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.04] text-xs tabular-nums">
                {historyRows.map((r) => (
                  <div key={r.id} className="grid grid-cols-3 items-center px-1 py-2">
                    <div className="leading-tight">
                      <p className="font-semibold text-white">{r.player}</p>
                      <p className="text-[10.5px] text-[#7D9BB0]">{r.bet.toFixed(2)}</p>
                    </div>
                    <span className="text-center font-bold text-white">
                      x {r.multiplier.toFixed(2)}
                    </span>
                    <span className="text-right font-bold text-[#35E67A]">
                      {r.win.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Game Info Row below theater */}
      {!fullscreen && (
        <div className="mt-4 hidden items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4 lg:flex">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/crypto-mines.jpg"
              alt="Crypto Mines"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Crypto Mines</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Crypto Mines by 1win Games: play this instant game online at 1win
            </p>
          </div>
        </div>
      )}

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
              <h3 className="text-[16px] font-bold">How to play Crypto Mines</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="text-[#8FA9B9] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#CFE0EA]">
              <li>1. Choose <strong>Low</strong> (1 burn), <strong>Medium</strong> (2 burns), or <strong>High</strong> (4 burns) risk.</li>
              <li>2. Open cells on the 5×4 board: <strong className="text-[#35E67A]">Green Pumps</strong> raise your multiplier, <strong className="text-[#F472B6]">Red Dumps</strong> lower it, and <strong className="text-[#EF4444]">Burn Flames</strong> end the round.</li>
              <li>3. Tap <strong>Cashout</strong> anytime after opening a cell, or use <strong>Auto</strong> mode to replay a pre-selected cell pattern!</li>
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
