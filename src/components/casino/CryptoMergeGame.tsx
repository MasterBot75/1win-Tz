"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Flame,
  HelpCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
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

interface CryptoMergeGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type MergeRisk = "low" | "medium" | "high";
type BetType = "manual" | "auto";
type HistoryTab = "live" | "my" | "top";

interface MergeCell {
  level: number; // 0 = empty, 1..11 = crypto coin level, -1 = burn/crash flame
  boost?: number;
}

interface StepEntry {
  step: number;
  multiplier: number;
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
  multiplier: number | null;
  win: number | null;
}

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 1300, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 100, demoStart: 50_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 2000, demoStart: 1_200_000 },
};

const DEMO_RISK_PARAMS: Record<
  MergeRisk,
  { crashProb: number; stepFactor: number; mergeBonusBase: number }
> = {
  low: { crashProb: 0.085, stepFactor: 1.06, mergeBonusBase: 0.03 },
  medium: { crashProb: 0.165, stepFactor: 1.155, mergeBonusBase: 0.06 },
  high: { crashProb: 0.27, stepFactor: 1.32, mergeBonusBase: 0.12 },
};

const CRYPTO_LEVELS: Record<
  number,
  { symbol: string; name: string; bg: string; border: string; text: string; glyph: string }
> = {
  1: { symbol: "XLM", name: "Stellar", bg: "bg-[#1A2933]", border: "border-slate-500/30", text: "text-slate-300", glyph: "🪐" },
  2: { symbol: "TRX", name: "TRON", bg: "bg-[#381B25]", border: "border-rose-500/35", text: "text-rose-400", glyph: "❖" },
  3: { symbol: "USDC", name: "USD Coin", bg: "bg-[#123254]", border: "border-sky-400/35", text: "text-sky-300", glyph: "($)" },
  4: { symbol: "USDT", name: "Tether", bg: "bg-[#0E3936]", border: "border-emerald-400/35", text: "text-emerald-300", glyph: "₮" },
  5: { symbol: "DOT", name: "Polkadot", bg: "bg-[#3B1934]", border: "border-pink-400/35", text: "text-pink-300", glyph: "✿" },
  6: { symbol: "TON", name: "Toncoin", bg: "bg-[#103B54]", border: "border-cyan-400/40", text: "text-cyan-300", glyph: "▽" },
  7: { symbol: "XRP", name: "XRP", bg: "bg-[#2A2054]", border: "border-indigo-400/40", text: "text-indigo-200", glyph: "✕" },
  8: { symbol: "AVAX", name: "Avalanche", bg: "bg-[#4A1A2C]", border: "border-red-400/40", text: "text-red-300", glyph: "▲" },
  9: { symbol: "SOL", name: "Solana", bg: "bg-[#1C3356]", border: "border-teal-300/40", text: "text-teal-200", glyph: "≡" },
  10: { symbol: "ETH", name: "Ethereum", bg: "bg-[#232A5C]", border: "border-violet-300/45", text: "text-violet-200", glyph: "◆" },
  11: { symbol: "BTC", name: "Bitcoin", bg: "bg-[#4D3410]", border: "border-amber-400/50", text: "text-amber-300", glyph: "₿" },
};

const LIVE_NAMES = [
  "CryptoKing255",
  "NaturalDalim1766",
  "Kirill990",
  "S14c14",
  "MoshiMerge",
  "ZanzibarPro",
  "ArushaBTC",
  "Poovi",
];

function emptyBoard(): MergeCell[] {
  return Array.from({ length: 9 }, () => ({ level: 0 }));
}

function advanceDemoBoard(prevBoard: MergeCell[], step: number): {
  board: MergeCell[];
  mergedCount: number;
} {
  const board: MergeCell[] = prevBoard.map((c) => ({ level: c.level > 0 ? c.level : 0 }));
  const empties: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i].level === 0) empties.push(i);
  }
  const spawnCount = Math.min(empties.length, step === 1 ? 3 : 2 + (Math.random() < 0.5 ? 1 : 0));
  const existing = board.filter((c) => c.level > 0).map((c) => c.level);

  for (let s = 0; s < spawnCount; s++) {
    const idxPos = Math.floor(Math.random() * empties.length);
    const cellIdx = empties.splice(idxPos, 1)[0];
    let lvl = 1 + Math.floor(Math.random() * (step <= 2 ? 4 : 5));
    if (existing.length > 0 && Math.random() < 0.44) {
      lvl = existing[Math.floor(Math.random() * existing.length)];
    }
    board[cellIdx] = { level: Math.min(11, lvl) };
    existing.push(lvl);
  }

  let mergedCount = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (let lvl = 1; lvl <= 10; lvl++) {
      const idxs: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (board[i].level === lvl) idxs.push(i);
      }
      if (idxs.length >= 3) {
        board[idxs[0]] = { level: Math.min(11, lvl + 1), boost: Number((0.02 * lvl).toFixed(2)) };
        board[idxs[1]] = { level: 0 };
        board[idxs[2]] = { level: 0 };
        mergedCount += 1;
        changed = true;
        break;
      }
    }
  }

  if (board.filter((c) => c.level === 0).length < 2) {
    const occ = board
      .map((c, idx) => ({ idx, lvl: c.level }))
      .filter((x) => x.lvl > 0)
      .sort((a, b) => a.lvl - b.lvl);
    if (occ.length >= 2) {
      board[occ[0].idx] = { level: Math.min(11, occ[0].lvl + 1), boost: 0.03 };
      board[occ[1].idx] = { level: 0 };
      mergedCount += 1;
    }
  }

  return { board, mergedCount };
}

function buildDemoCrashBoard(prevBoard: MergeCell[]): MergeCell[] {
  const board: MergeCell[] = prevBoard.map((c) => ({ level: c.level > 0 ? c.level : 0 }));
  const empties = board.map((c, i) => (c.level === 0 ? i : -1)).filter((i) => i >= 0);
  const idx =
    empties.length > 0
      ? empties[Math.floor(Math.random() * empties.length)]
      : Math.floor(Math.random() * 9);
  board[idx] = { level: -1 };
  return board;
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

export function CryptoMergeGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: CryptoMergeGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const currencyBadge = getCurrencyShortBadge(currency);
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">(user ? "real" : "demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState<number>(10);
  const [desktopHistoryExpanded, setDesktopHistoryExpanded] = useState<boolean>(false);

  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user ? Number(user.wallet.balance) : 0
  );

  const [stakeInput, setStakeInput] = useState<string>(cfg.defaultStake.toFixed(2));
  const [risk, setRisk] = useState<MergeRisk>("low");
  const [betType, setBetType] = useState<BetType>("manual");
  const [autoTargetSteps, setAutoTargetSteps] = useState<number>(5);
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const autoRunningRef = useRef<boolean>(false);

  // Round state
  const [roundId, setRoundId] = useState<string | null>(null);
  const [roundStatus, setRoundStatus] = useState<"idle" | "active" | "crashed">("idle");
  const [activeStake, setActiveStake] = useState<number>(cfg.defaultStake);
  const [step, setStep] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(0);
  const [board, setBoard] = useState<MergeCell[]>(() => emptyBoard());
  const [stepHistory, setStepHistory] = useState<StepEntry[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [winToast, setWinToast] = useState<WinToastState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Collapsible Bet history
  const [historyOpen, setHistoryOpen] = useState(true);
  const [historyTab, setHistoryTab] = useState<HistoryTab>("live");
  const [onlineCount, setOnlineCount] = useState(41);
  const [liveHistory, setLiveHistory] = useState<HistoryRow[]>(() => [
    { id: "cm-1", player: "CryptoKing255", bet: 1300, multiplier: 1.71, win: 2223 },
    { id: "cm-2", player: "Kirill990", bet: 2600, multiplier: null, win: null },
    { id: "cm-3", player: "S14c14", bet: 1300, multiplier: 2.12, win: 2756 },
    { id: "cm-4", player: "MoshiMerge", bet: 5000, multiplier: 1.39, win: 6950 },
    { id: "cm-5", player: "ZanzibarPro", bet: 1300, multiplier: null, win: null },
  ]);
  const [myHistory, setMyHistory] = useState<HistoryRow[]>([]);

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
      autoRunningRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Ambient live bets feed
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      setOnlineCount((c) => Math.max(25, Math.min(70, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const bet = [500, 1300, 2600, 5000][Math.floor(Math.random() * 4)];
      const won = Math.random() < 0.55;
      const mult = won ? [1.14, 1.31, 1.53, 1.84, 2.12, 3.4][Math.floor(Math.random() * 6)] : null;
      setLiveHistory((prev) => [
        {
          id: `cm-${Date.now()}-${Math.random()}`,
          player,
          bet,
          multiplier: mult,
          win: mult ? Number((bet * mult).toFixed(2)) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3400);
    return () => clearInterval(interval);
  }, [stage]);

  const playTone = useCallback(
    (kind: "step" | "merge" | "cashout" | "crash") => {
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

        if (kind === "step") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(420, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(560, ctx.currentTime + 0.08);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
        } else if (kind === "merge" || kind === "cashout") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.07);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
          gain.gain.setValueAtTime(0.07, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
          osc.start();
          osc.stop(ctx.currentTime + 0.3);
        } else {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(190, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(75, ctx.currentTime + 0.22);
          gain.gain.setValueAtTime(0.06, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
          osc.start();
          osc.stop(ctx.currentTime + 0.25);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const potentialPayout =
    roundStatus === "active" && multiplier > 0
      ? Number((activeStake * multiplier).toFixed(2))
      : 0;

  const topHistory = useMemo(() => {
    return [...myHistory, ...liveHistory]
      .filter((r) => r.win !== null)
      .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
      .slice(0, 15);
  }, [myHistory, liveHistory]);

  const recordRow = useCallback(
    (bet: number, mult: number | null, win: number | null) => {
      const playerLabel = user?.email?.split("@")[0] || "You";
      const row: HistoryRow = {
        id: `my-${Date.now()}-${Math.random()}`,
        player: playerLabel,
        bet,
        multiplier: mult,
        win,
      };
      setMyHistory((prev) => [row, ...prev.slice(0, 29)]);
      setLiveHistory((prev) => [row, ...prev.slice(0, 24)]);
    },
    [user?.email]
  );

  const handleStakeAdjust = (action: "half" | "double" | "max") => {
    if (roundStatus === "active" || busy) return;
    const parsed = parseFloat(stakeInput);
    const current = Number.isFinite(parsed) && parsed > 0 ? parsed : cfg.defaultStake;
    let next = current;
    if (action === "half") next = Math.max(cfg.min, current / 2);
    if (action === "double") next = Math.min(cfg.max, current * 2);
    if (action === "max") next = Math.max(cfg.min, Math.min(cfg.max, displayedBalance));
    setStakeInput(next.toFixed(2));
  };

  const startNewRound = async (): Promise<{
    active: boolean;
    id: string | null;
    step: number;
    mult: number;
    board: MergeCell[];
  }> => {
    setErrorMsg(null);
    setWinToast(null);
    const stake = parseFloat(stakeInput);
    if (!Number.isFinite(stake) || stake < cfg.min || stake > cfg.max) {
      setErrorMsg(
        `Stake must be between ${currency} ${cfg.min.toLocaleString()} and ${currency} ${cfg.max.toLocaleString()}.`
      );
      return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
    }

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
      }
      if (liveBalance < stake) {
        setErrorMsg("Insufficient balance. Please deposit or switch to Demo mode.");
        return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
      }
    } else if (demoBalance < stake) {
      setErrorMsg("Insufficient demo balance. Resetting demo credits...");
      setDemoBalance(cfg.demoStart);
      return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
    }

    setBusy(true);
    setActiveStake(stake);

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/crypto-merge", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start", stake, risk }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Could not start round.");
          setBusy(false);
          return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
        }
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();

        const nextBoard = (data.board as MergeCell[]) ?? emptyBoard();
        setBoard(nextBoard);
        setStep(Number(data.step ?? 1));

        if (data.status === "crashed") {
          playTone("crash");
          setRoundId(null);
          setRoundStatus("crashed");
          setMultiplier(0);
          setStepHistory([]);
          recordRow(stake, null, null);
          setBusy(false);
          return { active: false, id: null, step: 1, mult: 0, board: nextBoard };
        }

        const m = Number(data.multiplier ?? 1.03);
        playTone(Number(data.mergedCount ?? 0) > 0 ? "merge" : "step");
        setRoundId(data.roundId);
        setRoundStatus("active");
        setMultiplier(m);
        setStepHistory((data.stepHistory as StepEntry[]) ?? [{ step: 1, multiplier: m }]);
        setBusy(false);
        return { active: true, id: data.roundId, step: 1, mult: m, board: nextBoard };
      } catch {
        setErrorMsg("Network error. Please try again.");
        setBusy(false);
        return { active: false, id: null, step: 0, mult: 0, board: emptyBoard() };
      }
    }

    // Demo mode
    setDemoBalance((b) => Math.max(0, Number((b - stake).toFixed(2))));
    const riskCfg = DEMO_RISK_PARAMS[risk];
    const crashed = Math.random() < riskCfg.crashProb;
    await new Promise((r) => setTimeout(r, 220));

    if (crashed) {
      const crashedBoard = buildDemoCrashBoard(emptyBoard());
      playTone("crash");
      setBoard(crashedBoard);
      setStep(1);
      setRoundId(null);
      setRoundStatus("crashed");
      setMultiplier(0);
      setStepHistory([]);
      recordRow(stake, null, null);
      setBusy(false);
      return { active: false, id: null, step: 1, mult: 0, board: crashedBoard };
    }

    const { board: nextBoard, mergedCount } = advanceDemoBoard(emptyBoard(), 1);
    const m = Number((riskCfg.stepFactor + mergedCount * riskCfg.mergeBonusBase * 0.5).toFixed(2));
    const demoId = `demo_${Date.now()}`;
    playTone(mergedCount > 0 ? "merge" : "step");
    setBoard(nextBoard);
    setStep(1);
    setRoundId(demoId);
    setRoundStatus("active");
    setMultiplier(m);
    setStepHistory([{ step: 1, multiplier: m }]);
    setBusy(false);
    return { active: true, id: demoId, step: 1, mult: m, board: nextBoard };
  };

  const runNextStep = async (
    currentId: string | null,
    currentBoard: MergeCell[],
    currentStepNum: number,
    currentMult: number
  ): Promise<{ active: boolean; step: number; mult: number; board: MergeCell[] }> => {
    if (!currentId) return { active: false, step: currentStepNum, mult: 0, board: currentBoard };
    setBusy(true);
    setErrorMsg(null);

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/crypto-merge", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "next_step", roundId: currentId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Step failed.");
          setBusy(false);
          return { active: false, step: currentStepNum, mult: 0, board: currentBoard };
        }
        const nextBoard = (data.board as MergeCell[]) ?? currentBoard;
        const nextStepNum = Number(data.step ?? currentStepNum + 1);
        setBoard(nextBoard);
        setStep(nextStepNum);

        if (data.status === "crashed") {
          playTone("crash");
          setRoundId(null);
          setRoundStatus("crashed");
          setMultiplier(0);
          recordRow(activeStake, null, null);
          setBusy(false);
          return { active: false, step: nextStepNum, mult: 0, board: nextBoard };
        }

        const nextMult = Number(data.multiplier ?? currentMult);
        playTone(Number(data.mergedCount ?? 0) > 0 ? "merge" : "step");
        setMultiplier(nextMult);
        setStepHistory((data.stepHistory as StepEntry[]) ?? []);
        setBusy(false);
        return { active: true, step: nextStepNum, mult: nextMult, board: nextBoard };
      } catch {
        setErrorMsg("Network error.");
        setBusy(false);
        return { active: false, step: currentStepNum, mult: 0, board: currentBoard };
      }
    }

    // Demo mode
    const riskCfg = DEMO_RISK_PARAMS[risk];
    await new Promise((r) => setTimeout(r, 240));
    const nextStepNum = currentStepNum + 1;
    const crashed = Math.random() < riskCfg.crashProb;

    if (crashed) {
      const crashedBoard = buildDemoCrashBoard(currentBoard);
      playTone("crash");
      setBoard(crashedBoard);
      setStep(nextStepNum);
      setRoundId(null);
      setRoundStatus("crashed");
      setMultiplier(0);
      recordRow(activeStake, null, null);
      setBusy(false);
      return { active: false, step: nextStepNum, mult: 0, board: crashedBoard };
    }

    const { board: nextBoard, mergedCount } = advanceDemoBoard(currentBoard, nextStepNum);
    const nextMult = Math.min(
      500,
      Number((currentMult * riskCfg.stepFactor + mergedCount * riskCfg.mergeBonusBase).toFixed(2))
    );
    playTone(mergedCount > 0 ? "merge" : "step");
    setBoard(nextBoard);
    setStep(nextStepNum);
    setMultiplier(nextMult);
    setStepHistory((prev) => [...prev, { step: nextStepNum, multiplier: nextMult }]);
    setBusy(false);
    return { active: true, step: nextStepNum, mult: nextMult, board: nextBoard };
  };

  const executeCashout = async (currentId: string | null, currentMult: number) => {
    if (!currentId || currentMult <= 0) return;
    setBusy(true);
    setErrorMsg(null);
    let payout = Number((activeStake * currentMult).toFixed(2));

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/crypto-merge", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", roundId: currentId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Cashout failed.");
          setBusy(false);
          return;
        }
        payout = Number(data.payout ?? payout);
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();
      } catch {
        setErrorMsg("Network error during cashout.");
        setBusy(false);
        return;
      }
    } else {
      setDemoBalance((b) => Number((b + payout).toFixed(2)));
    }

    playTone("cashout");
    setRoundId(null);
    setRoundStatus("idle");
    setWinToast({ id: Date.now(), payout, multiplier: currentMult });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setWinToast(null), 2800);
    recordRow(activeStake, currentMult, payout);
    setBusy(false);
  };

  const handleBetOrAuto = async () => {
    if (betType === "auto") {
      if (autoRunningRef.current) {
        autoRunningRef.current = false;
        setAutoRunning(false);
        return;
      }
      autoRunningRef.current = true;
      setAutoRunning(true);

      const started = await startNewRound();
      if (!started.active || !autoRunningRef.current) {
        autoRunningRef.current = false;
        setAutoRunning(false);
        return;
      }

      let curStep = started.step;
      let curMult = started.mult;
      let curBoard = started.board;

      while (autoRunningRef.current && curStep < autoTargetSteps) {
        await new Promise((r) => setTimeout(r, 340));
        if (!autoRunningRef.current) break;
        const res = await runNextStep(started.id, curBoard, curStep, curMult);
        if (!res.active) {
          autoRunningRef.current = false;
          setAutoRunning(false);
          return;
        }
        curStep = res.step;
        curMult = res.mult;
        curBoard = res.board;
      }

      if (autoRunningRef.current && curMult > 0) {
        await executeCashout(started.id, curMult);
      }
      autoRunningRef.current = false;
      setAutoRunning(false);
      return;
    }

    if (busy) return;
    await startNewRound();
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

  // =========================================================================
  // STAGE 1: PRELAUNCH (Unified Mobile + Desktop Blurred Theater)
  // =========================================================================
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Crypto Merge"
          description="1win Games · Merge 3 matching crypto coins on the 3×3 grid to level up your multiplier and cash out before CRASH"
          coverSrc="/games/crypto-merge.jpg"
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
          title="Crypto Merge"
          coverSrc="/games/crypto-merge.jpg"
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
      {/* Mobile Outer App Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-[#081A24]/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => {
            autoRunningRef.current = false;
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
            disabled={roundStatus === "active"}
            onClick={() => {
              if (playMode === "demo") {
                if (!user) openAuthModal("login");
                else setPlayMode("real");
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

      {/* ==================== DESKTOP THEATER LAYOUT (Exact match to screenshot) ==================== */}
      <div className="hidden lg:block lg:bg-transparent">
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
              onClick={() => void handleShare()}
              aria-label="Share Crypto Merge"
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
              aria-label="Bookmark Crypto Merge"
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

        {/* Main 2-Column Petrol-Teal Crypto Merge Theater */}
        <div
          className={cn(
            "grid grid-cols-[318px_1fr] overflow-hidden bg-[#081A24] xl:grid-cols-[336px_1fr]",
            !fullscreen &&
              "min-h-[580px] rounded-2xl border border-white/[0.07] shadow-2xl"
          )}
        >
          {/* DESKTOP LEFT CONTROL PANEL */}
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
                    <span>{formatMoney(displayedBalance)}</span>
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
                    onClick={() => setRulesOpen(true)}
                    aria-label="Crypto Merge rules"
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
                      disabled={roundStatus === "active" || busy}
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-extrabold text-white tabular-nums outline-none disabled:opacity-65"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={roundStatus === "active" || busy}
                    onClick={() => handleStakeAdjust("half")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    1/2
                  </button>
                  <button
                    type="button"
                    disabled={roundStatus === "active" || busy}
                    onClick={() => handleStakeAdjust("double")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    X2
                  </button>
                  <button
                    type="button"
                    disabled={roundStatus === "active" || busy}
                    onClick={() => handleStakeAdjust("max")}
                    className="h-8 rounded-md bg-[#18384A] px-2 text-[11px] font-bold text-[#CBE0EC] hover:bg-[#204B62] disabled:opacity-40"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Risk Selector: Low | Medium | High */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-[11px] font-medium text-[#7D9BB0]">Risk</p>
                  <button
                    type="button"
                    onClick={() => setRulesOpen(true)}
                    aria-label="Risk info"
                    className="text-[#7D9BB0] hover:text-white"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0A202C] p-1">
                  {(["low", "medium", "high"] as const).map((r) => (
                    <button
                      key={`dt-risk-${r}`}
                      type="button"
                      disabled={roundStatus === "active" || busy}
                      onClick={() => setRisk(r)}
                      className={cn(
                        "h-9 rounded-md text-xs font-semibold capitalize transition disabled:opacity-50",
                        risk === r
                          ? "bg-[#1C3D50] text-white"
                          : "text-[#7D9BB0] hover:text-white"
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto target steps when Auto selected */}
              {betType === "auto" && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#7D9BB0]">
                    Auto cashout after steps
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[3, 5, 8, 12].map((n) => (
                      <button
                        key={`dt-auto-${n}`}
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

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-1">
                {roundStatus === "active" && !autoRunning ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runNextStep(roundId, board, step, multiplier)
                      }
                      className="flex h-10 w-full items-center justify-center rounded-lg bg-[#1C4D6A] text-xs font-bold text-white transition hover:bg-[#235F82] active:scale-[0.99] disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Next Step"
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void executeCashout(roundId, multiplier)}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0075FF] text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-45"
                    >
                      <span>Cashout</span>
                      <CoinBadge
                        badge={currencyBadge}
                        className="h-4 w-4 text-[6.5px]"
                      />
                      <span className="tabular-nums">
                        {formatMoney(potentialPayout)}
                      </span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy && !autoRunning}
                    onClick={() => void handleBetOrAuto()}
                    className={cn(
                      "flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition active:scale-[0.99]",
                      autoRunning
                        ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C]"
                        : "bg-[#0075FF] hover:bg-[#1A88FF]"
                    )}
                  >
                    {autoRunning ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Stop Auto
                      </>
                    ) : busy ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : betType === "auto" ? (
                      "Start Auto"
                    ) : (
                      "Bet"
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Left Panel Footer: CRYPTO MERGE + Provably Fair protected */}
            <div className="mt-6 flex items-end justify-between border-t border-white/[0.05] pt-3">
              <div className="text-[12px] font-black leading-[1.05] tracking-[0.08em] text-[#7D9BB0]">
                CRYPTO
                <br />
                MERGE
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

          {/* DESKTOP RIGHT STAGE */}
          <div className="relative flex min-w-0 flex-col justify-between gap-4 p-5">
            {/* Top Header Row: Risk Low | Place your bet | Step - */}
            <div className="relative flex min-h-[42px] items-start justify-between">
              <div className="leading-tight">
                <p className="text-[10.5px] font-medium text-[#7D9BB0]">Risk</p>
                <p className="mt-0.5 text-xs font-extrabold capitalize text-white">
                  {risk}
                </p>
              </div>

              <div className="absolute left-1/2 -translate-x-1/2 pt-1 text-center">
                {roundStatus === "crashed" ? (
                  <p className="text-3xl font-black tracking-[0.14em] text-[#EF4444] uppercase">
                    CRASH
                  </p>
                ) : roundStatus === "active" && multiplier > 0 ? (
                  <p className="text-4xl leading-none font-extrabold text-white tabular-nums">
                    <span className="mr-1 text-2xl font-semibold text-[#7D9BB0]">
                      x
                    </span>
                    {multiplier.toFixed(2)}
                  </p>
                ) : (
                  <p className="text-sm font-bold text-white">Place your bet</p>
                )}
              </div>

              <div className="text-right leading-tight">
                <p className="text-[10.5px] font-medium text-[#7D9BB0]">Step</p>
                <p className="mt-0.5 text-xs font-extrabold text-white tabular-nums">
                  {step > 0 ? step : "-"}
                </p>
              </div>
            </div>

            {/* Step History Strip ABOVE 3×3 Grid (exact match to desktop screenshot) */}
            <div className="flex flex-1 flex-col items-center justify-center gap-3.5 py-2">
              <div className="flex w-full max-w-[392px] items-center gap-2 overflow-hidden">
                <span className="shrink-0 text-[10px] leading-tight font-semibold text-[#6F95AA]">
                  Step
                  <br />
                  history
                </span>
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
                  {stepHistory.length === 0 ? (
                    [1, 2, 3].map((n) => (
                      <div
                        key={`dt-sh-${n}`}
                        className="flex shrink-0 items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0F2C3D] px-3 py-1.5 text-[11px] text-[#6F95AA]"
                      >
                        <span>Step {n}</span>
                        <span className="border-l border-white/[0.06] pl-2">
                          x ...
                        </span>
                      </div>
                    ))
                  ) : (
                    <>
                      {stepHistory.slice(-4).map((item) => (
                        <div
                          key={`dt-sh-${item.step}`}
                          className="flex shrink-0 items-center gap-2 rounded-lg border border-white/[0.06] bg-[#0F2C3D] px-3 py-1.5 text-[11px]"
                        >
                          <span className="text-[#7CA0B5]">
                            Step {item.step}
                          </span>
                          <span className="border-l border-white/[0.06] pl-2 font-black text-white tabular-nums">
                            x{item.multiplier.toFixed(2)}
                          </span>
                        </div>
                      ))}
                      {roundStatus === "active" && (
                        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-[#38BDF8]/35 bg-[#15394D] px-3 py-1.5 text-[11px] font-bold text-white">
                          <span>Step {step + 1}</span>
                          <span className="border-l border-white/10 pl-2 text-[#7CE6FF]">
                            x ...
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* 3×3 Grid (clean solid petrol-teal rounded tiles matching screenshot) */}
              <div className="relative w-full max-w-[392px]">
                {winToast && (
                  <div
                    key={`dt-wt-${winToast.id}`}
                    className="absolute inset-x-0 top-2 z-30 rounded-[14px] bg-white p-3.5 text-[#081922] shadow-2xl"
                  >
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
                        className="text-[#64748B] hover:text-[#081922]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
                      <CoinBadge
                        badge={currencyBadge}
                        className="h-4 w-4 text-[6.5px]"
                      />
                      <span className="font-extrabold text-[#16A34A] tabular-nums">
                        {formatMoney(winToast.payout)}
                      </span>
                      <span className="font-normal text-[#64748B]">
                        has been credited to your account
                      </span>
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  {board.map((cell, idx) => {
                    const isCrashFlame = cell.level === -1;
                    const coinMeta =
                      cell.level > 0 ? CRYPTO_LEVELS[cell.level] : null;
                    const isDimmed = roundStatus === "crashed" && !isCrashFlame;

                    return (
                      <div
                        key={`dt-cell-${idx}`}
                        className={cn(
                          "relative flex aspect-square flex-col items-center justify-center rounded-xl border transition-all duration-300",
                          isCrashFlame
                            ? "border-rose-500/60 bg-gradient-to-b from-[#451722] to-[#260D14] shadow-[0_0_24px_rgba(244,63,94,0.35)]"
                            : coinMeta
                            ? cn(coinMeta.bg, coinMeta.border, "shadow-lg")
                            : "border-transparent bg-[#10364A]",
                          isDimmed && "opacity-40"
                        )}
                      >
                        {isCrashFlame ? (
                          <Flame className="h-12 w-12 fill-rose-500/40 text-rose-400 drop-shadow-[0_0_12px_rgba(244,63,94,0.65)]" />
                        ) : coinMeta ? (
                          <>
                            {cell.boost && (
                              <span className="absolute top-1.5 right-2 text-[10px] font-extrabold text-[#7CE6FF] tabular-nums">
                                x{cell.boost.toFixed(2)}
                              </span>
                            )}
                            <div
                              className={cn(
                                "flex h-12 w-12 items-center justify-center rounded-full bg-black/25 text-2xl font-black",
                                coinMeta.text
                              )}
                            >
                              {coinMeta.glyph}
                            </div>
                            <span className="mt-1.5 text-[11px] font-bold text-white/80">
                              {cell.level} lvl
                            </span>
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Horizontal Bet history Bar (Exact match to screenshot) */}
            <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#0F2A3A]">
              <div className="flex items-center justify-between px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setDesktopHistoryExpanded((v) => !v)}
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
                        setDesktopHistoryExpanded(true);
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
                        setDesktopHistoryExpanded(true);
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
                        setDesktopHistoryExpanded(true);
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

              {desktopHistoryExpanded && (
                <div className="border-t border-white/[0.06] px-4 pb-3 pt-2">
                  <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr] pb-1.5 text-[11px] font-semibold text-[#7CA0B5]">
                    <span>Name / Bet {currency}</span>
                    <span className="text-center">Multiplier</span>
                    <span className="text-right">Win {currency}</span>
                  </div>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto">
                    {historyRows.slice(0, historyLimit).map((row) => (
                      <div
                        key={`dt-row-${row.id}`}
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
                    ))}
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
              src="/games/crypto-merge.jpg"
              alt="Crypto Merge"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Crypto Merge</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Crypto Merge by 1win Games: merge identical coins to climb multipliers and cash out before CRASH.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content (Mobile Only) */}
      <div className="mx-auto max-w-5xl px-3 pt-3 pb-24 lg:hidden">
        {/* LEFT COLUMN: Balance + CRYPTO MERGE Header + Multiplier + 3×3 Grid + Step History */}
        <div className="space-y-3">
          {/* Balance & CRYPTO MERGE Title Row */}
          <div className="relative flex items-center justify-between px-1">
            <div>
              <div className="flex items-center gap-1 text-[10px] font-semibold text-[#7CA0B5]">
                <Wallet className="h-3 w-3" />
                <span>Balance</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <CoinBadge badge={currencyBadge} className="h-4 w-4" />
                <span className="text-sm font-black text-white tabular-nums">
                  {formatMoney(displayedBalance)}
                </span>
              </div>
            </div>

            <div className="text-center leading-none">
              <div className="text-[11px] font-black tracking-widest text-[#CFE2EC]">
                CRYPTO
              </div>
              <div className="text-[12px] font-black tracking-widest text-white">
                MERGE
              </div>
            </div>

            <div className="w-20 text-right">
              {playMode === "demo" && (
                <button
                  type="button"
                  onClick={() => setDemoBalance(cfg.demoStart)}
                  className="rounded-lg bg-[#102B3B] px-2 py-1 text-[10px] font-bold text-[#7CE6FF] hover:bg-[#16384C]"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Step + Live Multiplier / CRASH Header */}
          <div className="relative flex min-h-[48px] items-center justify-center">
            <div className="absolute left-1 leading-tight">
              <div className="text-[11px] font-semibold text-[#6F95AA]">Step</div>
              <div className="text-xs font-black text-white tabular-nums">
                {step > 0 ? step : "-"}
              </div>
            </div>

            {roundStatus === "crashed" ? (
              <div className="text-3xl font-black tracking-wider text-[#F43F5E] drop-shadow-[0_0_16px_rgba(244,63,94,0.45)]">
                CRASH
              </div>
            ) : roundStatus === "active" && multiplier > 0 ? (
              <div className="flex items-baseline gap-1 font-black tabular-nums">
                <span className="text-lg text-[#7CA0B5]">x</span>
                <span className="text-3xl tracking-tight text-white">
                  {multiplier.toFixed(2)}
                </span>
              </div>
            ) : (
              <div className="text-sm font-bold text-[#CFE2EC]">
                Place your bet
              </div>
            )}
          </div>

          {/* 3×3 CRYPTO MERGE BOARD */}
          <div className="relative mx-auto max-w-[360px]">
            {/* Floating Win! Toast */}
            {winToast && (
              <div
                key={winToast.id}
                className="absolute inset-x-0 top-2 z-30 animate-in fade-in slide-in-from-top-2 duration-200"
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
                    Cashout multiplier{" "}
                    <span className="font-black text-[#12A16C]">
                      x{winToast.multiplier.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              {board.map((cell, idx) => {
                const isCrashFlame = cell.level === -1;
                const coinMeta = cell.level > 0 ? CRYPTO_LEVELS[cell.level] : null;
                const isDimmed = roundStatus === "crashed" && !isCrashFlame;

                return (
                  <div
                    key={idx}
                    className={cn(
                      "relative flex aspect-square flex-col items-center justify-center rounded-2xl border transition-all duration-300",
                      isCrashFlame
                        ? "border-rose-500/60 bg-gradient-to-b from-[#451722] to-[#260D14] shadow-[0_0_24px_rgba(244,63,94,0.35)]"
                        : coinMeta
                        ? cn(coinMeta.bg, coinMeta.border, "shadow-lg")
                        : "border-white/[0.04] bg-[#0C2432]",
                      isDimmed && "opacity-40"
                    )}
                  >
                    {isCrashFlame ? (
                      <Flame className="h-11 w-11 fill-rose-500/40 text-rose-400 drop-shadow-[0_0_12px_rgba(244,63,94,0.65)]" />
                    ) : coinMeta ? (
                      <>
                        {cell.boost && (
                          <span className="absolute top-1.5 right-2 text-[10px] font-extrabold text-[#7CE6FF] tabular-nums">
                            x{cell.boost.toFixed(2)}
                          </span>
                        )}
                        <div
                          className={cn(
                            "flex h-11 w-11 items-center justify-center rounded-full bg-black/25 text-2xl font-black",
                            coinMeta.text
                          )}
                        >
                          {coinMeta.glyph}
                        </div>
                        <span className="mt-1.5 text-[11px] font-bold text-white/80">
                          {cell.level} lvl
                        </span>
                      </>
                    ) : (
                      <Plus className="h-4 w-4 text-[#1E4459]" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step History Strip */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5">
            <span className="shrink-0 pr-1 text-[10px] leading-tight font-semibold text-[#6F95AA]">
              Step
              <br />
              history
            </span>
            {stepHistory.length === 0 ? (
              [1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0C222F] px-3 py-2 text-xs text-[#6F95AA]"
                >
                  <span>Step {n}</span>
                  <span>x ...</span>
                </div>
              ))
            ) : (
              <>
                {stepHistory.slice(-4).map((item) => (
                  <div
                    key={item.step}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0C222F] px-3 py-2 text-xs"
                  >
                    <span className="text-[#7CA0B5]">Step {item.step}</span>
                    <span className="font-black text-white tabular-nums">
                      x{item.multiplier.toFixed(2)}
                    </span>
                  </div>
                ))}
                {roundStatus === "active" && (
                  <div className="flex shrink-0 items-center gap-2 rounded-xl border border-[#38BDF8]/35 bg-[#15394D] px-3 py-2 text-xs font-bold text-white">
                    <span>Step {step + 1}</span>
                    <span className="text-[#7CE6FF]">x ...</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Controls + Collapsible Bet History */}
        <div className="mt-3 space-y-3 lg:mt-0">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Primary Action Buttons: Bet OR (Next Step + Cashout) */}
          {roundStatus === "active" && !autoRunning ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runNextStep(roundId, board, step, multiplier)}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#183D52] text-sm font-black text-white ring-1 ring-white/10 transition hover:bg-[#1F4E68] active:scale-[0.99] disabled:opacity-65"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "Next Step"}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void executeCashout(roundId, multiplier)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D8EFF] to-[#1477E0] text-sm font-black text-white shadow-lg shadow-[#0075FF]/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-65"
              >
                <span>Cashout</span>
                <CoinBadge badge={currencyBadge} className="h-4 w-4" />
                <span className="tabular-nums">{formatMoney(potentialPayout)}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy && !autoRunning}
              onClick={() => void handleBetOrAuto()}
              className={cn(
                "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-black text-white shadow-lg transition active:scale-[0.99]",
                autoRunning
                  ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C]"
                  : "bg-gradient-to-r from-[#1D8EFF] to-[#1477E0] shadow-[#0075FF]/30 hover:brightness-110"
              )}
            >
              {autoRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Stop Auto
                </>
              ) : busy ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : betType === "auto" ? (
                "Start Auto"
              ) : (
                "Bet"
              )}
            </button>
          )}

          {/* Bet Amount */}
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
                  disabled={roundStatus === "active" || busy}
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full bg-transparent text-sm font-black text-white outline-none tabular-nums disabled:opacity-55"
                />
              </div>
              <button
                type="button"
                disabled={roundStatus === "active" || busy}
                onClick={() => handleStakeAdjust("half")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-45"
              >
                1/2
              </button>
              <button
                type="button"
                disabled={roundStatus === "active" || busy}
                onClick={() => handleStakeAdjust("double")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-45"
              >
                X2
              </button>
              <button
                type="button"
                disabled={roundStatus === "active" || busy}
                onClick={() => handleStakeAdjust("max")}
                className="rounded-lg bg-[#163648] px-2.5 py-2 text-[11px] font-extrabold text-[#DCEBF4] hover:bg-[#1D465E] disabled:opacity-45"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Risk Selector (Low | Medium | High) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#7CA0B5]">
              <span>Risk</span>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Risk info"
                className="text-[#7CA0B5] hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 rounded-xl border border-white/[0.07] bg-[#0B202C] p-1">
              {(["low", "medium", "high"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={roundStatus === "active" || busy}
                  onClick={() => setRisk(r)}
                  className={cn(
                    "rounded-lg py-2.5 text-xs font-bold capitalize transition disabled:opacity-55",
                    risk === r
                      ? "bg-[#183D52] text-white shadow-sm"
                      : "text-[#8EA8B8] hover:text-white"
                  )}
                >
                  {r}
                </button>
              ))}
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
                  autoRunningRef.current = false;
                  setAutoRunning(false);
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
              <div className="space-y-1 pt-1">
                <div className="text-[11px] font-semibold text-[#7CA0B5]">
                  Auto cashout after steps
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[3, 5, 8, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={autoRunning}
                      onClick={() => setAutoTargetSteps(n)}
                      className={cn(
                        "rounded-lg py-1.5 text-xs font-bold transition",
                        autoTargetSteps === n
                          ? "bg-[#0075FF] text-white"
                          : "bg-[#0D2432] text-[#8EA8B8] hover:text-white"
                      )}
                    >
                      {n} steps
                    </button>
                  ))}
                </div>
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

          {/* Collapsible Bet History Card at the Bottom */}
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

                <div className="max-h-72 space-y-2.5 overflow-y-auto px-1">
                  {historyRows.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#7CA0B5]">
                      No bets yet. Place your first bet!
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
              <h3 className="text-base font-black">How to play Crypto Merge</h3>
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
                <strong>Risk</strong> level (Low, Medium, or High).
              </li>
              <li>
                2. Tap <strong>Bet</strong> and then <strong>Next Step</strong> to drop
                crypto coins onto the 3×3 grid.
              </li>
              <li>
                3. Every <strong>3 identical-level coins</strong> automatically merge
                into the next level coin and boost your multiplier.
              </li>
              <li>
                4. Tap <strong>Cashout</strong> anytime to collect your winnings before
                a red flame triggers <strong>CRASH</strong>.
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
