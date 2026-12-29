"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Coins,
  HelpCircle,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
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

interface CrashGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RoundPhase = "waiting" | "flying" | "ended";
type SupportedCurrency = "TZS" | "KES" | "UGX";

interface PanelState {
  stake: number;
  autoBet: boolean;
  autoWithdraw: boolean;
  autoTarget: number;
  status: "idle" | "queued" | "flying" | "cashed_out";
  ticketId: string | null;
  pendingStake: number;
  cashedAt: number | null;
  cashedPayout: number | null;
}

interface WinToast {
  id: number;
  multiplier: number;
  payout: number;
}

interface MyRoundRecord {
  id: string;
  time: string;
  stake: number;
  multiplier: number | null;
  win: number;
  crashPoint: number;
}

const GROWTH_RATE = 0.085;
const WAIT_DURATION_MS = 5600;
const ENDED_DURATION_MS = 2200;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; step: number; demoStart: number }
> = {
  TZS: { min: 500, max: 25_000_000, defaultStake: 500, step: 500, demoStart: 100_000 },
  KES: { min: 25, max: 1_000_000, defaultStake: 50, step: 25, demoStart: 5_000 },
  UGX: { min: 1_000, max: 35_000_000, defaultStake: 1_000, step: 1_000, demoStart: 150_000 },
};

const INITIAL_HISTORY = [2.52, 1.0, 2.44, 2.48, 1.18, 23.23, 1.0, 1.8, 3.14, 1.45, 6.82];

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

function generateClientCrash(): number {
  const r = Math.random();
  if (r < 0.03) return 1.0;
  const raw = 0.97 / (1 - r);
  return Math.min(90, Math.max(1.01, Math.floor(raw * 100) / 100));
}

export function CrashGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: CrashGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Balances
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  useEffect(() => {
    setDemoBalance(CURRENCY_CONFIG[currency].demoStart);
    setPanel1((p) => ({ ...p, stake: CURRENCY_CONFIG[currency].defaultStake }));
    setPanel2((p) => ({ ...p, stake: CURRENCY_CONFIG[currency].defaultStake }));
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const balanceParts = splitMoney(activeBalance);

  // Round state
  const [phase, setPhase] = useState<RoundPhase>("waiting");
  const [waitSecondsLeft, setWaitSecondsLeft] = useState<number>(5);
  const [waitFraction, setWaitFraction] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [flightProgress, setFlightProgress] = useState<number>(0);
  const [flightElapsed, setFlightElapsed] = useState<number>(0);
  const [crashFlyOff, setCrashFlyOff] = useState<number>(0);
  const [crashPoint, setCrashPoint] = useState<number>(2.52);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [historyTick, setHistoryTick] = useState<number>(0);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [playersCount, setPlayersCount] = useState<number>(17);
  const [betsCount, setBetsCount] = useState<number>(0);
  const [myHistory, setMyHistory] = useState<MyRoundRecord[]>([]);

  const [panel1, setPanel1] = useState<PanelState>(() => ({
    stake: cfg.defaultStake,
    autoBet: false,
    autoWithdraw: false,
    autoTarget: 2.0,
    status: "idle",
    ticketId: null,
    pendingStake: 0,
    cashedAt: null,
    cashedPayout: null,
  }));
  const [panel2, setPanel2] = useState<PanelState>(() => ({
    stake: cfg.defaultStake,
    autoBet: false,
    autoWithdraw: false,
    autoTarget: 2.0,
    status: "idle",
    ticketId: null,
    pendingStake: 0,
    cashedAt: null,
    cashedPayout: null,
  }));

  const panel1Ref = useRef(panel1);
  const panel2Ref = useRef(panel2);
  const phaseRef = useRef(phase);
  const playModeRef = useRef(playMode);
  const demoBalanceRef = useRef(demoBalance);
  const crashPointRef = useRef(crashPoint);

  useEffect(() => {
    panel1Ref.current = panel1;
  }, [panel1]);
  useEffect(() => {
    panel2Ref.current = panel2;
  }, [panel2]);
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
    crashPointRef.current = crashPoint;
  }, [crashPoint]);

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

  const placePanelBet = useCallback(
    async (panelNum: 1 | 2, customStake?: number) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "idle") return;

      const stakeVal = Math.max(cfg.min, Math.min(cfg.max, Math.round(customStake ?? cur.stake)));
      setErrorBanner(null);

      if (playModeRef.current === "demo") {
        if (demoBalanceRef.current < stakeVal) {
          setErrorBanner("Demo credits topped up — tap Bet again.");
          setDemoBalance(cfg.demoStart);
          return;
        }
        setDemoBalance((b) => Math.max(0, +(b - stakeVal).toFixed(2)));
        setPanel((p) => ({
          ...p,
          stake: stakeVal,
          status: "queued",
          ticketId: `demo_${panelNum}_${Date.now()}`,
          pendingStake: stakeVal,
          cashedAt: null,
          cashedPayout: null,
        }));
        playTone(460, 0.08);
        return;
      }

      try {
        const res = await fetch("/api/casino/crash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bet", stake: stakeVal, panel: panelNum }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Could not place bet.");
          return;
        }
        setRealBalance(data.balance);
        if (typeof data.crashPoint === "number") {
          setCrashPoint(data.crashPoint);
          crashPointRef.current = data.crashPoint;
        }
        setPanel((p) => ({
          ...p,
          stake: stakeVal,
          status: "queued",
          ticketId: data.ticketId,
          pendingStake: stakeVal,
          cashedAt: null,
          cashedPayout: null,
        }));
        playTone(460, 0.08);
        void refreshUser();
      } catch {
        setErrorBanner("Network error placing bet.");
      }
    },
    [cfg.min, cfg.max, cfg.demoStart, playTone, refreshUser]
  );

  const cancelPanelBet = useCallback(
    async (panelNum: 1 | 2) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "queued") return;

      if (playModeRef.current === "demo") {
        setDemoBalance((b) => +(b + cur.pendingStake).toFixed(2));
        setPanel((p) => ({ ...p, status: "idle", ticketId: null, pendingStake: 0 }));
        return;
      }

      if (!cur.ticketId) return;
      try {
        const res = await fetch("/api/casino/crash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cancel", ticketId: cur.ticketId }),
        });
        const data = await res.json();
        if (res.ok) {
          setRealBalance(data.balance);
          setPanel((p) => ({ ...p, status: "idle", ticketId: null, pendingStake: 0 }));
          void refreshUser();
        }
      } catch {
        setErrorBanner("Could not cancel bet.");
      }
    },
    [refreshUser]
  );

  const cashoutPanel = useCallback(
    async (panelNum: 1 | 2, atMultiplier: number) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "flying" || phaseRef.current !== "flying") return;

      const mult = Math.max(1.01, Math.floor(atMultiplier * 100) / 100);
      const payout = +(cur.pendingStake * mult).toFixed(2);

      setPanel((p) => ({
        ...p,
        status: "cashed_out",
        cashedAt: mult,
        cashedPayout: payout,
      }));

      if (playModeRef.current === "demo") {
        setDemoBalance((b) => +(b + payout).toFixed(2));
        const toastId = Date.now();
        setWinToast({ id: toastId, multiplier: mult, payout });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
        setMyHistory((prev) => [
          {
            id: `my-${toastId}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            stake: cur.pendingStake,
            multiplier: mult,
            win: payout,
            crashPoint: crashPointRef.current,
          },
          ...prev.slice(0, 24),
        ]);
        playTone(880, 0.18, "triangle");
        return;
      }

      if (!cur.ticketId) return;
      try {
        const res = await fetch("/api/casino/crash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", ticketId: cur.ticketId, multiplier: mult }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Round ended before withdrawal.");
          setPanel((p) => ({ ...p, status: "idle", ticketId: null, cashedAt: null, cashedPayout: null }));
          return;
        }
        setRealBalance(data.balance);
        const toastId = Date.now();
        setWinToast({ id: toastId, multiplier: data.multiplier, payout: data.payout });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
        setMyHistory((prev) => [
          {
            id: `my-${toastId}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            stake: cur.pendingStake,
            multiplier: data.multiplier,
            win: data.payout,
            crashPoint: crashPointRef.current,
          },
          ...prev.slice(0, 24),
        ]);
        playTone(880, 0.18, "triangle");
        void refreshUser();
      } catch {
        setErrorBanner("Network error during withdrawal.");
      }
    },
    [playTone, refreshUser]
  );

  const placeBetRef = useRef(placePanelBet);
  const cashoutRef = useRef(cashoutPanel);
  const playToneRef = useRef(playTone);
  useEffect(() => {
    placeBetRef.current = placePanelBet;
  }, [placePanelBet]);
  useEffect(() => {
    cashoutRef.current = cashoutPanel;
  }, [cashoutPanel]);
  useEffect(() => {
    playToneRef.current = playTone;
  }, [playTone]);

  // Continuous 3-Phase Crash Round Engine
  useEffect(() => {
    if (stage !== "playing") return;

    let cancelled = false;
    let rafId = 0;
    let autobetTimer: ReturnType<typeof setTimeout> | null = null;
    let nextRoundTimer: ReturnType<typeof setTimeout> | null = null;

    const runWaitingPhase = () => {
      if (cancelled) return;
      setPhase("waiting");
      phaseRef.current = "waiting";
      setWaitSecondsLeft(5);
      setWaitFraction(0);
      setMultiplier(1.0);
      setFlightProgress(0);
      setFlightElapsed(0);
      setCrashFlyOff(0);

      const nextCrash = generateClientCrash();
      setCrashPoint(nextCrash);
      crashPointRef.current = nextCrash;
      const pCount = 14 + Math.floor(Math.random() * 8);
      const targetBets = Math.max(6, Math.min(pCount - 2, 8 + Math.floor(Math.random() * 6)));
      setPlayersCount(pCount);
      setBetsCount(0);

      autobetTimer = setTimeout(() => {
        if (cancelled) return;
        if (panel1Ref.current.autoBet && panel1Ref.current.status === "idle") {
          void placeBetRef.current(1);
        }
        if (panel2Ref.current.autoBet && panel2Ref.current.status === "idle") {
          void placeBetRef.current(2);
        }
      }, 350);

      const waitStart = performance.now();
      const tickWait = (now: number) => {
        if (cancelled) return;
        const elapsed = now - waitStart;
        const frac = Math.min(1, elapsed / WAIT_DURATION_MS);
        setWaitFraction(frac);
        // Counts cleanly 5 -> 4 -> 3 -> 2 -> 1 -> 0 like the real 1win Crash ring
        const secLeft = Math.max(0, 5 - Math.floor(elapsed / 1000));
        setWaitSecondsLeft(secLeft);
        // Live bets counter ticks up from 0 to targetBets during waiting
        const liveBets = Math.min(targetBets, Math.floor(Math.pow(frac, 0.85) * (targetBets + 1)));
        setBetsCount(liveBets);

        if (elapsed < WAIT_DURATION_MS) {
          rafId = requestAnimationFrame(tickWait);
        } else {
          setBetsCount(targetBets);
          void startFlightPhase();
        }
      };
      rafId = requestAnimationFrame(tickWait);
    };

    const startFlightPhase = async () => {
      if (cancelled) return;

      const queuedIds: string[] = [];
      if (panel1Ref.current.status === "queued") {
        if (panel1Ref.current.ticketId) queuedIds.push(panel1Ref.current.ticketId);
        setPanel1((p) => ({ ...p, status: "flying" }));
      }
      if (panel2Ref.current.status === "queued") {
        if (panel2Ref.current.ticketId) queuedIds.push(panel2Ref.current.ticketId);
        setPanel2((p) => ({ ...p, status: "flying" }));
      }

      if (playModeRef.current === "real" && queuedIds.length > 0) {
        try {
          const res = await fetch("/api/casino/crash", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "start", ticketIds: queuedIds }),
          });
          if (res.ok) {
            const d = await res.json();
            if (typeof d.crashPoint === "number") {
              setCrashPoint(d.crashPoint);
              crashPointRef.current = d.crashPoint;
            }
          }
        } catch {
          // non-blocking
        }
      }

      setPhase("flying");
      phaseRef.current = "flying";
      playToneRef.current(300, 0.14, "sine");

      const flightStart = performance.now();
      const targetCrash = crashPointRef.current;

      const tickFly = (now: number) => {
        if (cancelled) return;
        const elapsedSec = (now - flightStart) / 1000;
        const liveMult = Math.floor(Math.exp(GROWTH_RATE * elapsedSec) * 100) / 100;
        const visualP = Math.min(1, 1 - Math.exp(-elapsedSec * 0.34));

        if (liveMult >= targetCrash) {
          setMultiplier(targetCrash);
          setFlightProgress(1);
          setFlightElapsed(elapsedSec);
          void handleRoundEnded(targetCrash);
          return;
        }

        setMultiplier(liveMult);
        setFlightProgress(visualP);
        setFlightElapsed(elapsedSec);

        if (
          panel1Ref.current.status === "flying" &&
          panel1Ref.current.autoWithdraw &&
          liveMult >= panel1Ref.current.autoTarget
        ) {
          void cashoutRef.current(1, panel1Ref.current.autoTarget);
        }
        if (
          panel2Ref.current.status === "flying" &&
          panel2Ref.current.autoWithdraw &&
          liveMult >= panel2Ref.current.autoTarget
        ) {
          void cashoutRef.current(2, panel2Ref.current.autoTarget);
        }

        rafId = requestAnimationFrame(tickFly);
      };
      rafId = requestAnimationFrame(tickFly);
    };

    const handleRoundEnded = async (finalCrash: number) => {
      if (cancelled) return;
      setPhase("ended");
      phaseRef.current = "ended";
      playToneRef.current(165, 0.26, "sawtooth");
      setHistory((prev) => [finalCrash, ...prev.slice(0, 19)]);
      setHistoryTick((t) => t + 1);

      // Fast-forward marker fly-off animation (~280ms)
      const flyOffStart = performance.now();
      const flyOffDur = 280;
      const tickFlyOff = (now: number) => {
        if (cancelled) return;
        const p = Math.min(1, (now - flyOffStart) / flyOffDur);
        setCrashFlyOff(p);
        if (p < 1) {
          rafId = requestAnimationFrame(tickFlyOff);
        }
      };
      rafId = requestAnimationFrame(tickFlyOff);

      const lostIds: string[] = [];
      if (panel1Ref.current.status === "flying") {
        if (panel1Ref.current.ticketId) lostIds.push(panel1Ref.current.ticketId);
        const lostStake = panel1Ref.current.pendingStake;
        setMyHistory((prev) => [
          {
            id: `loss1-${Date.now()}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            stake: lostStake,
            multiplier: null,
            win: 0,
            crashPoint: finalCrash,
          },
          ...prev.slice(0, 24),
        ]);
      }
      if (panel2Ref.current.status === "flying") {
        if (panel2Ref.current.ticketId) lostIds.push(panel2Ref.current.ticketId);
        const lostStake = panel2Ref.current.pendingStake;
        setMyHistory((prev) => [
          {
            id: `loss2-${Date.now()}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            stake: lostStake,
            multiplier: null,
            win: 0,
            crashPoint: finalCrash,
          },
          ...prev.slice(0, 24),
        ]);
      }

      if (playModeRef.current === "real" && lostIds.length > 0) {
        void fetch("/api/casino/crash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "round_end", ticketIds: lostIds }),
        }).catch(() => {});
      }

      setPanel1((p) =>
        p.status === "flying" || p.status === "cashed_out"
          ? { ...p, status: "idle", ticketId: null, pendingStake: 0, cashedAt: null, cashedPayout: null }
          : p
      );
      setPanel2((p) =>
        p.status === "flying" || p.status === "cashed_out"
          ? { ...p, status: "idle", ticketId: null, pendingStake: 0, cashedAt: null, cashedPayout: null }
          : p
      );

      nextRoundTimer = setTimeout(() => {
        if (!cancelled) runWaitingPhase();
      }, ENDED_DURATION_MS);
    };

    runWaitingPhase();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (autobetTimer) clearTimeout(autobetTimer);
      if (nextRoundTimer) clearTimeout(nextRoundTimer);
    };
  }, [stage]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-crash`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Crash · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  // Real-time financial-style Crash polyline & hanging right-edge marker orb
  // Marker hangs on x = 83% right from start, bobs up/down as multiplier rises,
  // and shoots fast-forward off to the right (83% -> 118%) on crash!
  const flyOffEase = crashFlyOff * crashFlyOff;
  const tipX = phase === "ended" ? 83 + flyOffEase * 36 : 83;
  const bobY =
    phase === "flying"
      ? Math.sin(flightElapsed * 4.2) * 2.1 + Math.cos(flightElapsed * 2.3) * 1.1
      : 0;
  const baseTipY = Math.max(18, Math.min(82, 78 - Math.pow(flightProgress, 0.82) * 52 + bobY));
  const tipY = phase === "ended" ? Math.max(6, baseTipY - flyOffEase * 16) : baseTipY;
  const flightFade =
    phase === "ended"
      ? Math.max(0, 1 - crashFlyOff)
      : Math.min(1, 0.35 + flightElapsed * 2.4);
  const showChartGraphic = phase === "flying" || (phase === "ended" && crashFlyOff < 1);

  const chartSegments = 40;
  const chartPoints: Array<[number, number]> = [];
  for (let i = 0; i <= chartSegments; i++) {
    const u = i / chartSegments;
    const x = u * tipX;
    // Tail anchored at bottom-left rest (0, 96) rising smoothly to (tipX, tipY)
    const baseY = 96 - (96 - tipY) * Math.pow(u, 1.06);
    const envelope = Math.sin(u * Math.PI) * Math.min(1, 0.35 + flightElapsed * 0.75);
    const wave =
      Math.sin(u * 20 + flightElapsed * 2.0) * 1.45 +
      Math.sin(u * 43 - flightElapsed * 3.1) * 0.9 +
      Math.cos(u * 67 + flightElapsed * 1.4) * 0.45;
    const y = Math.max(8, Math.min(97, baseY + wave * envelope));
    chartPoints.push([x, y]);
  }
  const linePath = chartPoints
    .map(([x, y], idx) => `${idx === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");
  const areaPath = `${linePath} L ${tipX.toFixed(2)} 100 L 0 100 Z`;

  // Countdown SVG ring circumference (radius = 52) — fills clockwise 5..0
  const ringR = 52;
  const ringCirc = 2 * Math.PI * ringR;
  const ringFillProgress = Math.min(1, waitFraction / 0.92);
  const ringOffset = ringCirc * (1 - ringFillProgress);
  const ringArcOpacity = waitFraction > 0.92 ? Math.max(0, 1 - (waitFraction - 0.92) / 0.08) : 1;

  /* Dual Bet Panel matching 00:05–00:45 */
  const renderBetPanel = (
    panelNum: 1 | 2,
    state: PanelState,
    setState: React.Dispatch<React.SetStateAction<PanelState>>
  ) => {
    const isQueued = state.status === "queued";
    const isFlying = state.status === "flying";
    const livePayout = +(state.pendingStake * multiplier).toFixed(2);
    const locked = isQueued || isFlying;
    const stakeParts = splitMoney(state.stake);

    return (
      <div className="rounded-[14px] bg-[#16181F] p-3 ring-1 ring-white/[0.06]">
        {/* Top Row: [ ] Autowithdrawal [x 2.00]   |   Autobet [toggle] */}
        <div className="flex items-center justify-between gap-2 text-[12px] text-[#9EA4B3]">
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={state.autoWithdraw}
                onChange={(e) => setState((p) => ({ ...p, autoWithdraw: e.target.checked }))}
                className="h-4 w-4 rounded border-white/20 bg-[#0F1015] accent-[#0075FF]"
              />
              <span className="font-medium">Autowithdrawal</span>
            </label>

            <div className="flex items-center rounded-lg bg-[#1F222C] px-2 py-0.5 ring-1 ring-white/[0.06]">
              <span className="mr-0.5 text-[11px] font-semibold text-[#7A8090]">x</span>
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="100"
                value={state.autoTarget}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) {
                    setState((p) => ({ ...p, autoTarget: Math.max(1.05, Math.min(100, v)) }));
                  }
                }}
                className="w-10 bg-transparent text-right text-[12px] font-semibold text-white tabular-nums outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={state.autoBet}
            onClick={() => setState((p) => ({ ...p, autoBet: !p.autoBet }))}
            className="inline-flex items-center gap-2 select-none"
          >
            <span className="font-medium text-[#9EA4B3]">Autobet</span>
            <span
              className={cn(
                "relative inline-flex h-5 w-9 items-center rounded-full transition",
                state.autoBet ? "bg-[#0075FF]" : "bg-[#252834]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform",
                  state.autoBet ? "translate-x-4.5" : "translate-x-1"
                )}
              />
            </span>
          </button>
        </div>

        {/* Bottom Row: Mobile 2-col [Stake | Bet], Desktop vertical stack matching 1win Crash screenshot */}
        <div className="mt-2.5 grid grid-cols-[1.25fr_0.85fr] gap-2.5 lg:grid-cols-1 lg:gap-2">
          <div className="space-y-1.5">
            <div
              className={cn(
                "flex h-[42px] items-center justify-between rounded-[10px] bg-[#1E212B] px-2.5 ring-1 ring-white/[0.06]",
                locked && "opacity-55"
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
                  disabled={locked}
                  onClick={() =>
                    setState((p) => ({ ...p, stake: Math.max(cfg.min, p.stake - cfg.step) }))
                  }
                  aria-label="Decrease bet"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#D5DAE5] transition hover:bg-white/10 disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    setState((p) => ({ ...p, stake: Math.min(cfg.max, p.stake + cfg.step) }))
                  }
                  aria-label="Increase bet"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#D5DAE5] transition hover:bg-white/10 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setState((p) => ({
                    ...p,
                    stake: Math.max(cfg.min, Math.round(p.stake / 2)),
                  }))
                }
                className="h-[32px] rounded-[9px] bg-[#1E212B] text-[12.5px] font-semibold text-[#C8CDD8] transition hover:bg-[#272B38] hover:text-white disabled:opacity-40"
              >
                /2
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setState((p) => ({
                    ...p,
                    stake: Math.min(cfg.max, Math.round(p.stake * 2)),
                  }))
                }
                className="h-[32px] rounded-[9px] bg-[#1E212B] text-[12.5px] font-semibold text-[#C8CDD8] transition hover:bg-[#272B38] hover:text-white disabled:opacity-40"
              >
                x2
              </button>
            </div>
          </div>

          {isFlying ? (
            <button
              type="button"
              onClick={() => void cashoutPanel(panelNum, multiplier)}
              className="flex h-full min-h-[80px] flex-col items-center justify-center rounded-[10px] px-2 text-white shadow-[0_6px_18px_rgba(30,126,69,0.35)] transition hover:brightness-110 active:scale-[0.98] lg:min-h-[48px]"
              style={{
                background: "linear-gradient(180deg, #259B54 0%, #1A753E 100%)",
              }}
            >
              <span className="text-[12px] font-medium text-white/90">Withdraw</span>
              <span className="mt-0.5 text-[15px] font-bold tabular-nums">
                {formatAmount(livePayout, currency)}
              </span>
            </button>
          ) : isQueued ? (
            <button
              type="button"
              onClick={() => void cancelPanelBet(panelNum)}
              className={cn(
                "flex h-full min-h-[80px] flex-col items-center justify-center rounded-[10px] px-2 text-center transition active:scale-[0.98] lg:min-h-[48px]",
                phase === "waiting"
                  ? "bg-[#242731] text-[#8E95A6] ring-1 ring-white/[0.06] hover:bg-[#2C303D]"
                  : "bg-[#E52D27] text-white shadow-[0_6px_18px_rgba(229,45,39,0.35)] hover:brightness-110"
              )}
            >
              {phase === "waiting" ? (
                <span className="text-[15px] font-semibold">Waiting</span>
              ) : (
                <>
                  <span className="text-[10px] leading-tight font-medium text-white/85">
                    Waiting for the next round
                  </span>
                  <span className="mt-0.5 text-[15.5px] font-bold">Cancel</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={state.status === "cashed_out"}
              onClick={() => void placePanelBet(panelNum)}
              className="flex h-full min-h-[80px] items-center justify-center gap-1.5 rounded-[10px] bg-[#0075FF] px-2 text-[16px] font-bold text-white shadow-[0_6px_18px_rgba(0,117,255,0.3)] transition hover:bg-[#1A88FF] active:scale-[0.98] disabled:opacity-50 lg:min-h-[48px]"
            >
              <span>{state.status === "cashed_out" ? "Won!" : "Bet"}</span>
              {state.status !== "cashed_out" && <ChevronUp className="h-4 w-4 stroke-[2.6]" />}
            </button>
          )}
        </div>
      </div>
    );
  };

  /* Desktop Top Action Bar (Exact screenshot: < Back | Demo mode toggle ... [Share] [Bookmark] [Fullscreen]) */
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
            if (panel1.status === "flying" || panel2.status === "flying") return;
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
          aria-label="Share Crash"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
        >
          {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Crash"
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

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (Exact 00:00 + Draft Grid) ================= */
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
              aria-label="Share Crash"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Crash"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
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
                    "radial-gradient(circle at 50% 50%, rgba(56, 139, 253, 0.2) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/crash.jpg" alt="Crash" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Crash</h2>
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

        {/* Desktop Pre-launch (Exact 1win Blurred Theater) */}
        <DesktopGamePrelaunch
          title="Crash"
          description="Crash — a Crash Game by 1win Games. Watch the live multiplier climb and withdraw before the round ends."
          coverSrc="/games/crash.jpg"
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

  /* ================= STAGE 2: LIVE 1WIN CRASH SCREEN (Exact 00:05–00:45) ================= */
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
          <div className="flex h-[38px] items-center overflow-hidden rounded-[12px] bg-[#162736] pl-2.5">
            <button
              type="button"
              onClick={() => {
                if (panel1.status === "flying" || panel2.status === "flying") return;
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
            aria-label="Bookmark Crash"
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

      {/* Desktop Top Utility Bar above the dark game frame */}
      {renderDesktopUtilityBar()}

      {/* Scrollable Charcoal Crash Canvas */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#0D0E12]",
          !fullscreen && "lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-white/[0.07]"
        )}
      >
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 px-3 py-2.5 pb-6 lg:max-w-none lg:gap-3 lg:p-4">
          {/* Top Header Row: Mobile stacked / Desktop single-row [Balance | 1win x CRASH | Sound + Gear] */}
          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:items-center">
            {/* Mobile Centered Title */}
            <div className="flex items-center justify-center gap-1.5 py-0.5 select-none lg:order-2">
              <span className="text-[19px] font-black tracking-tight text-white italic lg:text-[21px]">
                1win
              </span>
              <span className="text-[14px] text-[#7A8090]">×</span>
              <span className="text-[16px] font-extrabold tracking-[0.14em] text-white uppercase lg:text-[18px]">
                CRASH
              </span>
            </div>

            {/* Balance (left on desktop, left of sound row on mobile) */}
            <div className="flex items-center justify-between gap-2 lg:order-1">
              <div className="inline-flex min-w-0 items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-[#7A8090]" />
                <span className="truncate text-[14px] font-bold tabular-nums">
                  <span className="mr-1.5 font-medium text-[#8B92A3]">{currency}</span>
                  <span className="text-white">{balanceParts.whole}</span>
                  <span className="text-[#8B92A3]">{balanceParts.frac}</span>
                </span>
              </div>

              {/* Mobile-only sound + settings buttons */}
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
                  aria-label="Crash rules"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C8CDD8] transition hover:bg-white/5 hover:text-white"
                >
                  <Settings className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Desktop-only Sound Pill Toggle + Settings Gear on Right */}
            <div className="hidden items-center justify-end gap-2.5 lg:order-3 lg:flex">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-8 w-14 items-center rounded-full bg-[#1A1D26] p-1 transition hover:bg-[#232733]"
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full bg-[#2C3140] text-white transition-transform",
                    !muted && "translate-x-6 bg-[#0075FF]"
                  )}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Crash rules"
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

          {/* Main 2-Column Desktop Workspace (Left: Dual Vertical Bet Panels + Provably Fair | Right: History + Chart + My Bets) */}
          <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[276px_minmax(0,1fr)] lg:items-start lg:gap-4">
            {/* Desktop Left Column: Dual Bet Panels + Provably fair protected */}
            <div className="order-2 flex flex-col gap-2.5 lg:order-1">
              {renderBetPanel(1, panel1, setPanel1)}
              {renderBetPanel(2, panel2, setPanel2)}

              <div className="hidden items-center gap-2 pt-2 pl-1 text-[11.5px] font-medium text-[#8B92A3] lg:flex">
                <ShieldCheck className="h-4 w-4 text-white" />
                <span>
                  Provably fair <strong className="font-semibold text-white">protected</strong>
                </span>
              </div>

              {/* Mobile-only My Bets Table directly below Bet Panels */}
              <div className="rounded-[12px] bg-[#16181F] p-3.5 ring-1 ring-white/[0.06] lg:hidden">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[14.5px] font-bold text-white">My Bets</h3>
                  <span className="text-[11px] font-medium text-[#7A8090]">
                    {myHistory.length} rounds
                  </span>
                </div>

                <div className="grid grid-cols-4 border-b border-white/[0.06] pb-2 text-[11px] font-medium text-[#7A8090]">
                  <span>Date</span>
                  <span className="text-center">Bet {currency}</span>
                  <span className="text-center">Multiplier</span>
                  <span className="text-right">Win {currency}</span>
                </div>

                {myHistory.length === 0 ? (
                  <p className="py-5 text-center text-[12px] text-[#7A8090]">
                    Place a bet to see your Crash history here.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.04]">
                    {myHistory.map((row) => (
                      <div
                        key={`m-${row.id}`}
                        className="grid grid-cols-4 items-center py-2.5 text-[12.5px] tabular-nums"
                      >
                        <span className="text-[#8B92A3]">{row.time}</span>
                        <span className="text-center font-semibold text-white">
                          {row.stake.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        <span className="text-center font-medium text-[#C8CDD8]">
                          {row.multiplier ? `× ${row.multiplier.toFixed(2)}` : "--"}
                        </span>
                        <span
                          className={cn(
                            "text-right font-semibold",
                            row.win > 0 ? "text-[#3B82F6]" : "text-[#7A8090]"
                          )}
                        >
                          {row.win > 0
                            ? row.win.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : "--"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column (Top on Mobile): History Strip + Crash Chart Arena + My Bets Table */}
            <div className="order-1 flex min-w-0 flex-col gap-2.5 lg:order-2 lg:gap-3">
              {/* Dot-prefixed Multiplier History Strip */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="How to play Crash"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#8B92A3] hover:text-white"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>

                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-3 overflow-x-auto py-0.5 text-[12.5px] font-semibold tabular-nums">
                  {history.slice(0, 18).map((val, idx) => {
                    const isHigh = val >= 10;
                    const isMid = val >= 2 && val < 10;
                    return (
                      <span
                        key={idx === 0 ? `cr-h-latest-${historyTick}-${val}` : `cr-h-${val}-${idx}`}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1",
                          idx === 0 && historyTick > 0 && "crash-history-enter",
                          isHigh
                            ? "text-[#FACC15]"
                            : isMid
                            ? "text-[#A855F7]"
                            : "text-[#3B82F6]"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            isHigh
                              ? "bg-[#FACC15]"
                              : isMid
                              ? "bg-[#A855F7]"
                              : "bg-[#3B82F6]"
                          )}
                        />
                        <span>x{val.toFixed(2)}</span>
                        {isHigh && <span aria-hidden="true">🔥</span>}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Dark Crash Chart Arena with Moving Horizontal Dotted Lines, Attached Vertical Track, Hanging Orb & Fast-Forward Exit */}
              <div className="relative h-[220px] w-full overflow-hidden rounded-[12px] bg-[#0D0E12] lg:h-[310px]">
                {/* Animated Horizontal Dotted Gridlines — continuously move DOWN while sliding RIGHT -> LEFT during flight */}
                <div
                  aria-hidden="true"
                  className={cn(
                    "crash-dotted-grid pointer-events-none absolute -top-[54px] left-0 h-[calc(100%+54px)] w-[calc(100%+48px)]",
                    phase !== "flying" && "crash-dotted-grid-paused"
                  )}
                >
                  <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <pattern
                        id="crashDottedRows"
                        width="12"
                        height="54"
                        patternUnits="userSpaceOnUse"
                      >
                        <line
                          x1="0"
                          y1="27"
                          x2="4"
                          y2="27"
                          stroke="rgba(255, 255, 255, 0.085)"
                          strokeWidth="1"
                        />
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#crashDottedRows)" />
                  </svg>
                </div>

                {/* Floating Win Toast */}
                {winToast && (
                  <div className="absolute top-2 left-1/2 z-30 flex w-[92%] max-w-[360px] -translate-x-1/2 items-center justify-between gap-3 rounded-[12px] bg-[#1C1F27]/95 px-4 py-2.5 shadow-2xl ring-1 ring-white/10 backdrop-blur-xs">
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

                {/* Phase A: Waiting 5..0 Circular Countdown Ring */}
                {phase === "waiting" && (
                  <div className="relative z-10 flex h-full items-center justify-center">
                    <div className="relative flex items-center justify-center">
                      <span className="mr-5 h-[2px] w-3 rounded-full bg-[#1D4ED8]/85" />

                      <div className="relative flex h-[134px] w-[134px] items-center justify-center">
                        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                          <circle
                            cx="60"
                            cy="60"
                            r={ringR}
                            fill="none"
                            stroke="rgba(255,255,255,0.12)"
                            strokeWidth="1.6"
                          />
                          <circle
                            cx="60"
                            cy="60"
                            r={ringR}
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeDasharray={ringCirc}
                            strokeDashoffset={ringOffset}
                            style={{ opacity: ringArcOpacity }}
                          />
                        </svg>

                        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                          <span className="text-[32px] leading-none font-semibold text-white tabular-nums">
                            {waitSecondsLeft}
                          </span>
                          <span className="mt-1.5 text-[10px] leading-tight font-medium text-[#8B92A3]">
                            Waiting for the next round
                          </span>
                        </div>
                      </div>

                      <span className="ml-5 h-[2px] w-3 rounded-full bg-[#1D4ED8]/85" />
                    </div>
                  </div>
                )}

                {/* Phase B & C: Flying Live Financial Chart + Fast-Forward Fly-Off OR Round Ended */}
                {phase !== "waiting" && (
                  <>
                    {showChartGraphic && (
                      <>
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="pointer-events-none absolute inset-0 h-full w-full"
                          style={{ opacity: flightFade }}
                          aria-hidden="true"
                        >
                          <defs>
                            <linearGradient id="crBlueFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.28" />
                              <stop offset="100%" stopColor="#0D0E12" stopOpacity="0" />
                            </linearGradient>
                          </defs>
                          <path d={areaPath} fill="url(#crBlueFill)" />
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#0075FF"
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        </svg>

                        {/* Vertical Blue Line + Attached Concentric Marker Orb locked 1:1 on the exact same X coordinate */}
                        <div
                          className="pointer-events-none absolute inset-y-0 z-10 w-0"
                          style={{ left: `${tipX}%`, opacity: flightFade }}
                        >
                          {/* Crisp full-height vertical line passing straight through the marker center */}
                          <div
                            className="absolute inset-y-0 left-0 w-[1.5px] -translate-x-1/2"
                            style={{
                              background:
                                "linear-gradient(180deg, rgba(0,132,255,0.95) 0%, rgba(0,117,255,0.85) 55%, rgba(0,117,255,0.22) 86%, rgba(0,117,255,0) 100%)",
                            }}
                          />
                          {/* Concentric pulsing outer ring */}
                          <div
                            className="crash-orb-pulse absolute left-0 h-8 w-8 rounded-full border-[1.5px] border-[#0084FF]/70 bg-[#0075FF]/15"
                            style={{ top: `${tipY}%` }}
                          />
                          {/* Solid glowing blue core marker attached to the vertical line */}
                          <div
                            className="absolute left-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0084FF] shadow-[0_0_14px_#0075FF,0_0_5px_#60A5FA]"
                            style={{ top: `${tipY}%` }}
                          />
                        </div>
                      </>
                    )}

                    {/* Centered Multiplier Readout */}
                    <div
                      key={phase === "ended" ? `ended-${historyTick}` : "flying"}
                      className={cn(
                        "pointer-events-none relative z-20 flex h-full flex-col items-center justify-center text-center",
                        phase === "ended" && "crash-ended-pop"
                      )}
                      style={phase === "flying" ? { opacity: Math.min(1, 0.35 + flightElapsed * 2.4) } : undefined}
                    >
                      <p className="flex items-baseline justify-center font-extrabold tracking-tight text-white tabular-nums">
                        <span className="mr-1 text-[28px] font-semibold text-white/90 lg:text-[40px]">
                          x
                        </span>
                        <span className="text-[48px] leading-none lg:text-[72px]">
                          {multiplier.toFixed(2)}
                        </span>
                      </p>
                      {phase === "ended" && (
                        <p className="mt-2 text-[15px] font-semibold text-[#3B82F6]">Round ended</p>
                      )}
                    </div>
                  </>
                )}

                {/* Bottom-left live Players & Bets Counters */}
                <div className="pointer-events-none absolute bottom-2 left-2 z-20 flex items-center gap-3 text-[12px] font-semibold text-[#C8CDD8] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-[#3B82F6]" />
                    <span>{playersCount}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 text-[#3B82F6]" />
                    <span>{betsCount}</span>
                  </span>
                </div>
              </div>

              {/* Desktop-only My Bets Table (Exact screenshot bottom-right table) */}
              <div className="hidden rounded-[12px] bg-[#16181F] p-3.5 ring-1 ring-white/[0.06] lg:block">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[14.5px] font-bold text-white">My Bets</h3>
                  <span className="text-[11px] font-medium text-[#7A8090] lg:hidden">
                    {myHistory.length} rounds
                  </span>
                </div>

                {/* Table Column Headers */}
                <div className="grid grid-cols-4 border-b border-white/[0.06] pb-2 text-[11px] font-medium text-[#7A8090]">
                  <span>Date</span>
                  <span className="text-center">Bet {currency}</span>
                  <span className="text-center">Multiplier</span>
                  <span className="text-right">Win {currency}</span>
                </div>

                {myHistory.length === 0 ? (
                  <p className="py-5 text-center text-[12px] text-[#7A8090]">
                    Place a bet to see your Crash history here.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.04]">
                    {myHistory.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-4 items-center py-2.5 text-[12.5px] tabular-nums"
                      >
                        <span className="text-[#8B92A3]">{row.time}</span>
                        <span className="text-center font-semibold text-white">
                          {row.stake.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        <span className="text-center font-medium text-[#C8CDD8]">
                          {row.multiplier ? `× ${row.multiplier.toFixed(2)}` : "--"}
                        </span>
                        <span
                          className={cn(
                            "text-right font-semibold",
                            row.win > 0 ? "text-[#3B82F6]" : "text-[#7A8090]"
                          )}
                        >
                          {row.win > 0
                            ? row.win.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : "--"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How to Play Modal */}
      {rulesOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#16181F] p-5 text-white shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Crash</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-[#9EA4B3] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#C8CDD8]">
              <li>1. Set your stake (use <strong>/2</strong> or <strong>x2</strong> to adjust quickly) and tap <strong>Bet</strong> before the 5-second countdown ends.</li>
              <li>2. Watch the blue multiplier curve climb from <strong>x1.00</strong> upward.</li>
              <li>3. Tap the green <strong>Withdraw</strong> button (or enable <strong>Autowithdrawal</strong>) before the round ends to lock in your payout.</li>
              <li>4. If the round ends before you withdraw, the active bet is lost.</li>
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
