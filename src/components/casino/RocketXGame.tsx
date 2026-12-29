"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Music,
  Plus,
  Send,
  Share2,
  Smile,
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

interface RocketXGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RoundPhase = "countdown" | "flying" | "exploded";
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

interface LiveFeedBet {
  id: string;
  name: string;
  initial: string;
  color: string;
  stake: number;
  multiplier: number | null;
  win: number | null;
  isUser?: boolean;
}

const GROWTH_RATE = 0.088;
const COUNTDOWN_MS = 5000;
const EXPLODED_MS = 2600;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; step: number; demoStart: number }
> = {
  TZS: { min: 500, max: 25_000_000, defaultStake: 500, step: 500, demoStart: 100_000 },
  KES: { min: 25, max: 1_000_000, defaultStake: 50, step: 25, demoStart: 5_000 },
  UGX: { min: 1000, max: 35_000_000, defaultStake: 1000, step: 1000, demoStart: 150_000 },
};

const INITIAL_HISTORY = [1.65, 1.75, 1.69, 5.83, 2.04, 1.18, 3.42, 8.91, 1.44, 2.67];

function formatAmount(amount: number, currency: SupportedCurrency): string {
  return `${currency} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function generateClientCrash(): number {
  const r = Math.random();
  if (r < 0.04) return 1.01;
  const raw = 0.97 / (1 - r);
  return Math.min(120, Math.max(1.01, Math.floor(raw * 100) / 100));
}

function generateLiveFeed(currency: SupportedCurrency, userStake?: number, userName?: string): LiveFeedBet[] {
  const names = ["V**5", "R**9", "T**7", "P**7", "C**2", "K**4", "M**8", "S**1"];
  const colors = [
    "bg-[#6D28D9]",
    "bg-[#3B82F6]",
    "bg-[#EC4899]",
    "bg-[#8B5CF6]",
    "bg-[#0EA5E9]",
    "bg-[#10B981]",
  ];
  const base = currency === "KES" ? 50 : currency === "UGX" ? 1000 : 500;
  const rows: LiveFeedBet[] = [];
  if (userStake && userStake > 0) {
    rows.push({
      id: `rx-u-${Date.now()}`,
      name: userName || "You",
      initial: (userName || "Y").slice(0, 2).toUpperCase(),
      color: "bg-[#6366F1]",
      stake: userStake,
      multiplier: null,
      win: null,
      isUser: true,
    });
  }
  for (let i = 0; i < 6; i++) {
    const n = names[i % names.length];
    rows.push({
      id: `rx-b-${Date.now()}-${i}`,
      name: n,
      initial: n[0],
      color: colors[i % colors.length],
      stake: base * [1, 1, 2, 5, 10][i % 5],
      multiplier: null,
      win: null,
    });
  }
  return rows;
}

/** Animated Custom Rocket X Rider PNG with Roaring Thruster Glow & Downward Exhaust Sparks */
function RocketXShipSvg({ flying, className }: { flying: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center select-none",
        flying ? "rx-rocket-ascent" : "rx-rocket-idle",
        className
      )}
    >
      {/* Dynamic Glowing Thruster Aura Behind Exhaust Plume */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute bottom-[2%] left-1/2 h-[52%] w-[78%] rounded-full blur-2xl transition-opacity duration-300",
          flying ? "rx-engine-glow opacity-100" : "opacity-35 -translate-x-1/2"
        )}
        style={{
          background:
            "radial-gradient(ellipse at 50% 25%, rgba(254,240,138,0.85) 0%, rgba(249,115,22,0.72) 40%, rgba(56,189,248,0.58) 72%, transparent 100%)",
        }}
      />

      {/* Downward-Shooting Exhaust Embers during Ascent */}
      {flying && (
        <>
          <span
            aria-hidden="true"
            className="rx-spark-1 pointer-events-none absolute bottom-[22%] left-[44%] h-2 w-1 rounded-full bg-[#FDE047] shadow-[0_0_8px_#F97316]"
          />
          <span
            aria-hidden="true"
            className="rx-spark-2 pointer-events-none absolute bottom-[18%] left-[53%] h-2.5 w-1 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]"
          />
          <span
            aria-hidden="true"
            className="rx-spark-3 pointer-events-none absolute bottom-[24%] left-[48%] h-2 w-1 rounded-full bg-[#FB923C] shadow-[0_0_8px_#FB923C]"
          />
        </>
      )}

      {/* User's Custom Rocket X PNG Sprite */}
      <img
        src="/games/rocket-x-rider.png"
        alt="Rocket X"
        draggable={false}
        className={cn(
          "relative z-10 h-full w-auto max-w-none object-contain transition-all duration-300",
          flying
            ? "brightness-105 drop-shadow-[0_10px_28px_rgba(249,115,22,0.45)]"
            : "brightness-95 drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]"
        )}
      />
    </div>
  );
}

export function RocketXGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: RocketXGameProps) {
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
  const [feedTab, setFeedTab] = useState<"all" | "my" | "top">("all");
  const [musicOn, setMusicOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; user: string; text: string; color: string }>
  >([
    { id: "rx-c1", user: "b**A", text: "Cc", color: "#FB7185" },
    { id: "rx-c2", user: "M**2", text: "Rocket going straight to the moon 🚀", color: "#94A3B8" },
    { id: "rx-c3", user: "L**1", text: "aaa", color: "#FACC15" },
    { id: "rx-c4", user: "J**3", text: "Good luck everyone!", color: "#34D399" },
    { id: "rx-c5", user: "G**8", text: "Big x10 coming soon", color: "#A78BFA" },
    { id: "rx-c6", user: "E**7", text: "Slt 🔥", color: "#F472B6" },
  ]);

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

  // Round engine state
  const [phase, setPhase] = useState<RoundPhase>("countdown");
  const [countdownNum, setCountdownNum] = useState(5);
  const [multiplier, setMultiplier] = useState(1.0);
  const [flightElapsed, setFlightElapsed] = useState(0);
  const [explosionFlash, setExplosionFlash] = useState(false);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [feedRows, setFeedRows] = useState<LiveFeedBet[]>(() => generateLiveFeed(currency));
  const [totalBetsCount, setTotalBetsCount] = useState(21);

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
  const crashPointRef = useRef(3.2);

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

  // Web Audio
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
    async (panelNum: 1 | 2) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "idle") return;

      const stakeVal = Math.max(cfg.min, Math.min(cfg.max, Math.round(cur.stake)));
      setErrorBanner(null);

      if (playModeRef.current === "demo") {
        if (demoBalanceRef.current < stakeVal) {
          setErrorBanner("Demo credits topped up — tap BET again.");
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
        playTone(440, 0.08);
        return;
      }

      try {
        const res = await fetch("/api/casino/rocket-x", {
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
        if (typeof data.crashPoint === "number") crashPointRef.current = data.crashPoint;
        setPanel((p) => ({
          ...p,
          stake: stakeVal,
          status: "queued",
          ticketId: data.ticketId,
          pendingStake: stakeVal,
          cashedAt: null,
          cashedPayout: null,
        }));
        playTone(440, 0.08);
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
        const res = await fetch("/api/casino/rocket-x", {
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
    async (panelNum: 1 | 2, atMult: number) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "flying" || phaseRef.current !== "flying") return;

      const mult = Math.max(1.01, Math.floor(atMult * 100) / 100);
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
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3000);
        playTone(880, 0.16, "triangle");
        return;
      }

      if (!cur.ticketId) return;
      try {
        const res = await fetch("/api/casino/rocket-x", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", ticketId: cur.ticketId, multiplier: mult }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Rocket exploded before withdrawal.");
          setPanel((p) => ({ ...p, status: "idle", ticketId: null, cashedAt: null, cashedPayout: null }));
          return;
        }
        setRealBalance(data.balance);
        const toastId = Date.now();
        setWinToast({ id: toastId, multiplier: data.multiplier, payout: data.payout });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3000);
        playTone(880, 0.16, "triangle");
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

  // Continuous 3-Phase Rocket X Round Engine (Countdown 5..0 -> Vertical Space Ascent -> ROCKET EXPLODED!)
  useEffect(() => {
    if (stage !== "playing") return;

    let cancelled = false;
    let rafId = 0;
    let autobetTimer: ReturnType<typeof setTimeout> | null = null;
    let nextRoundTimer: ReturnType<typeof setTimeout> | null = null;
    let flashTimer: ReturnType<typeof setTimeout> | null = null;

    const runCountdownPhase = () => {
      if (cancelled) return;
      setPhase("countdown");
      phaseRef.current = "countdown";
      setMultiplier(1.0);
      setFlightElapsed(0);
      setExplosionFlash(false);
      setCountdownNum(5);

      crashPointRef.current = generateClientCrash();
      const targetBets = 14 + Math.floor(Math.random() * 24);
      setTotalBetsCount(0);

      autobetTimer = setTimeout(() => {
        if (cancelled) return;
        if (panel1Ref.current.autoBet && panel1Ref.current.status === "idle") {
          void placeBetRef.current(1);
        }
        if (panel2Ref.current.autoBet && panel2Ref.current.status === "idle") {
          void placeBetRef.current(2);
        }
      }, 350);

      const start = performance.now();
      const tickCount = (now: number) => {
        if (cancelled) return;
        const elapsed = now - start;
        const remaining = Math.max(0, Math.ceil((COUNTDOWN_MS - elapsed) / 1000));
        setCountdownNum(remaining);
        setTotalBetsCount(Math.floor(Math.min(1, elapsed / COUNTDOWN_MS) * targetBets));
        if (elapsed < COUNTDOWN_MS) {
          rafId = requestAnimationFrame(tickCount);
        } else {
          setCountdownNum(0);
          setTotalBetsCount(targetBets);
          void startFlightPhase();
        }
      };
      rafId = requestAnimationFrame(tickCount);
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
          const res = await fetch("/api/casino/rocket-x", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "start", ticketIds: queuedIds }),
          });
          if (res.ok) {
            const d = await res.json();
            if (typeof d.crashPoint === "number") crashPointRef.current = d.crashPoint;
          }
        } catch {
          // non-blocking
        }
      }

      const userStake =
        (panel1Ref.current.status === "queued" || panel1Ref.current.status === "flying"
          ? panel1Ref.current.pendingStake
          : 0) +
        (panel2Ref.current.status === "queued" || panel2Ref.current.status === "flying"
          ? panel2Ref.current.pendingStake
          : 0);
      setFeedRows(generateLiveFeed(currency, userStake, user?.username));

      setPhase("flying");
      phaseRef.current = "flying";
      playToneRef.current(260, 0.18, "sawtooth");

      const flightStart = performance.now();
      const targetCrash = crashPointRef.current;

      const tickFly = (now: number) => {
        if (cancelled) return;
        const sec = (now - flightStart) / 1000;
        const liveMult = Math.floor(Math.exp(GROWTH_RATE * sec) * 100) / 100;

        if (liveMult >= targetCrash) {
          setMultiplier(targetCrash);
          setFlightElapsed(sec);
          void handleExploded(targetCrash);
          return;
        }

        setMultiplier(liveMult);
        setFlightElapsed(sec);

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

    const handleExploded = async (finalCrash: number) => {
      if (cancelled) return;
      setPhase("exploded");
      phaseRef.current = "exploded";
      setExplosionFlash(true);
      flashTimer = setTimeout(() => setExplosionFlash(false), 620);
      playToneRef.current(110, 0.35, "sawtooth");
      setHistory((prev) => [finalCrash, ...prev.slice(0, 19)]);

      const lostIds: string[] = [];
      if (panel1Ref.current.status === "flying" && panel1Ref.current.ticketId) {
        lostIds.push(panel1Ref.current.ticketId);
      }
      if (panel2Ref.current.status === "flying" && panel2Ref.current.ticketId) {
        lostIds.push(panel2Ref.current.ticketId);
      }
      if (playModeRef.current === "real" && lostIds.length > 0) {
        void fetch("/api/casino/rocket-x", {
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
        if (!cancelled) runCountdownPhase();
      }, EXPLODED_MS);
    };

    runCountdownPhase();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (autobetTimer) clearTimeout(autobetTimer);
      if (nextRoundTimer) clearTimeout(nextRoundTimer);
      if (flashTimer) clearTimeout(flashTimer);
    };
  }, [stage, currency, user?.username]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-rocket-x`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Rocket X · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  // Sky-to-space altitude transition (0 = launchpad twilight, 1 = deep black cosmos)
  const spaceBlend = phase === "countdown" ? 0 : Math.min(1, flightElapsed / 5.5);
  const topTicks = useMemo(() => {
    const base = Math.max(1, Math.floor(multiplier));
    return [base + 3, base + 2, base + 1, base];
  }, [multiplier]);

  const renderSciFiBetPanel = (
    panelNum: 1 | 2,
    state: PanelState,
    setState: React.Dispatch<React.SetStateAction<PanelState>>
  ) => {
    const isQueued = state.status === "queued";
    const isFlying = state.status === "flying";
    const locked = isQueued || isFlying;
    const livePayout = +(state.pendingStake * multiplier).toFixed(2);

    return (
      <div className="flex flex-col gap-2 rounded-[14px] border border-[#3B82F6]/35 bg-[#091326]/82 p-2.5 backdrop-blur-xs">
        {/* Row 1: Auto withdrawal toggle + x 2.00 */}
        <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#B6CAE0]">
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, autoWithdraw: !p.autoWithdraw }))}
            className="inline-flex items-center gap-1.5 text-left"
          >
            <span
              className={cn(
                "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition",
                state.autoWithdraw ? "bg-[#38BDF8]" : "bg-[#1C2F4E]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3 w-3 rounded-full bg-white transition-transform",
                  state.autoWithdraw ? "translate-x-3.5" : "translate-x-0.5"
                )}
              />
            </span>
            <span className="leading-[1.1] font-medium">Auto withdrawal</span>
          </button>

          <div className="flex items-center rounded-md bg-[#0E1E3A] px-1.5 py-0.5 ring-1 ring-white/10">
            <span className="text-[10px] text-[#7D9BB0]">×</span>
            <input
              type="number"
              step="0.1"
              min="1.1"
              max="200"
              value={state.autoTarget}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  setState((p) => ({ ...p, autoTarget: Math.max(1.05, Math.min(200, v)) }));
                }
              }}
              className="w-9 bg-transparent text-right text-[11.5px] font-bold text-white tabular-nums outline-none"
            />
          </div>
        </div>

        {/* Row 2: [ Bet | Auto bet ] */}
        <div className="grid grid-cols-2 rounded-lg bg-[#0E1E3A] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, autoBet: false }))}
            className={cn(
              "rounded-md py-1 transition",
              !state.autoBet ? "bg-[#1F3A66] text-white" : "text-[#7D9BB0] hover:text-white"
            )}
          >
            Bet
          </button>
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, autoBet: true }))}
            className={cn(
              "rounded-md py-1 transition",
              state.autoBet ? "bg-[#1F3A66] text-white" : "text-[#7D9BB0] hover:text-white"
            )}
          >
            Auto bet
          </button>
        </div>

        {/* Row 3: [-] TZS 500.00 [+] */}
        <div
          className={cn(
            "flex h-[34px] items-center justify-between rounded-lg bg-[#0E1E3A] px-1.5 ring-1 ring-white/10",
            locked && "opacity-60"
          )}
        >
          <button
            type="button"
            disabled={locked}
            onClick={() =>
              setState((p) => ({ ...p, stake: Math.max(cfg.min, p.stake - cfg.step) }))
            }
            aria-label="Decrease stake"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#60A5FA] hover:bg-white/10 disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <span className="truncate px-1 text-[12px] font-bold text-white tabular-nums">
            {currency} {state.stake.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>

          <button
            type="button"
            disabled={locked}
            onClick={() =>
              setState((p) => ({ ...p, stake: Math.min(cfg.max, p.stake + cfg.step) }))
            }
            aria-label="Increase stake"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#60A5FA] hover:bg-white/10 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Row 4: Sci-Fi Action Button (BET / WAITING / CANCEL / WITHDRAW) */}
        {isFlying ? (
          <button
            type="button"
            onClick={() => void cashoutPanel(panelNum, multiplier)}
            className="flex h-[50px] w-full flex-col items-center justify-center rounded-[10px] border border-[#FFB347] bg-gradient-to-b from-[#B45309] to-[#78350F] px-1.5 text-white shadow-[0_0_16px_rgba(249,115,22,0.45)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <span className="text-[12.5px] leading-tight font-extrabold tabular-nums">
              {formatAmount(livePayout, currency)}
            </span>
            <span className="text-[10.5px] font-bold tracking-wider text-[#FDE68A] uppercase">
              WITHDRAW
            </span>
          </button>
        ) : isQueued ? (
          <button
            type="button"
            onClick={() => void cancelPanelBet(panelNum)}
            className={cn(
              "flex h-[50px] w-full items-center justify-center rounded-[10px] border px-2 text-[14px] font-extrabold tracking-wider uppercase transition active:scale-[0.98]",
              phase === "countdown"
                ? "border-[#38BDF8]/50 bg-[#142742] text-[#CBE0EC]"
                : "border-[#FF4D6D] bg-[#66192B]/90 text-white shadow-[0_0_14px_rgba(255,77,109,0.4)] hover:brightness-110"
            )}
          >
            {phase === "countdown" ? "WAITING" : "CANCEL"}
          </button>
        ) : (
          <button
            type="button"
            disabled={state.status === "cashed_out"}
            onClick={() => void placePanelBet(panelNum)}
            className="flex h-[50px] w-full items-center justify-center rounded-[10px] border border-[#38BDF8]/75 bg-gradient-to-b from-[#163B63] to-[#0E2442] px-2 text-[15px] font-extrabold tracking-wider text-white uppercase shadow-[inset_0_0_14px_rgba(56,189,248,0.22)] transition hover:brightness-115 active:scale-[0.98] disabled:opacity-50"
          >
            {state.status === "cashed_out" ? "WON!" : "BET"}
          </button>
        )}
      </div>
    );
  };

  /* Desktop Utility Bar (Exact match to screenshot: < Back | Demo mode | Share / Bookmark / Fullscreen) */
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
          aria-label="Share Rocket X"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#D5E4EE] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Rocket X"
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

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (00:02–00:05) ================= */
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
              aria-label="Share Rocket X"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Rocket X"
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
                <img src="/games/rocket-x.jpg" alt="Rocket X" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">RocketX</h2>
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
          title="Rocket X"
          description="Rocket X — blast off from the twilight launchpad into deep space and withdraw before the rocket explodes."
          coverSrc="/games/rocket-x.jpg"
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

  /* ================= STAGE 2: LIVE ROCKET X SPACE ARENA (00:13–00:59) ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#060914] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#060914] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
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
            aria-label="Bookmark Rocket X"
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

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#060914] lg:overflow-hidden",
          !fullscreen
            ? "lg:h-[645px] lg:rounded-2xl lg:border lg:border-white/[0.08] lg:shadow-2xl xl:h-[680px]"
            : "lg:h-[calc(100vh-64px)]"
        )}
      >
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 pb-6 lg:h-full lg:max-w-none lg:flex-row lg:gap-0 lg:p-0">
          {/* Full-Bleed Cobalt Space + Launchpad Arena (On Desktop wraps Left Live Bets + Center Flanking Rocket Stage + Right Live Chat!) */}
          <div className="relative overflow-hidden bg-[#060A18] lg:flex lg:h-full lg:w-full">
            {/* Twilight Launchpad Sky (fades out into black space as altitude climbs!) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-700"
              style={{
                opacity: 1 - spaceBlend * 0.65,
                background:
                  "linear-gradient(180deg, #0D296E 0%, #143B8F 48%, #1C4FA8 82%, #13357A 100%)",
              }}
            />

            {/* Deep Black Cosmos Starfield — Far Layer Scrolling Downward to Convey Upward Ascent */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 h-[200%] rx-stars-slow",
                phase !== "flying" && "rx-bg-paused"
              )}
              style={{
                opacity: 0.45 + spaceBlend * 0.55,
                backgroundImage:
                  "radial-gradient(1.5px 1.5px at 14% 10%, #fff 60%, transparent 100%), radial-gradient(1px 1px at 38% 6%, #93C5FD 60%, transparent 100%), radial-gradient(1.5px 1.5px at 78% 12%, #fff 60%, transparent 100%), radial-gradient(1.2px 1.2px at 62% 20%, #FDE68A 60%, transparent 100%), radial-gradient(1.5px 1.5px at 24% 28%, #fff 60%, transparent 100%), radial-gradient(1.2px 1.2px at 88% 34%, #C4B5FD 60%, transparent 100%), radial-gradient(1.5px 1.5px at 14% 60%, #fff 60%, transparent 100%), radial-gradient(1px 1px at 38% 56%, #93C5FD 60%, transparent 100%), radial-gradient(1.5px 1.5px at 78% 62%, #fff 60%, transparent 100%), radial-gradient(1.2px 1.2px at 62% 70%, #FDE68A 60%, transparent 100%), radial-gradient(1.5px 1.5px at 24% 78%, #fff 60%, transparent 100%), radial-gradient(1.2px 1.2px at 88% 84%, #C4B5FD 60%, transparent 100%)",
              }}
            />

            {/* Fast Vertical Motion Speed Streaks Rushing Straight Downward During Flight */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 h-[200%] rx-stars-fast transition-opacity duration-300",
                phase === "flying" ? "opacity-80" : "rx-bg-paused opacity-0"
              )}
              style={{
                backgroundImage:
                  "linear-gradient(180deg, transparent 0%, rgba(147,197,253,0.45) 50%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.5) 50%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(56,189,248,0.45) 50%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(253,224,71,0.35) 50%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(147,197,253,0.45) 50%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)",
                backgroundSize: "2px 46px, 1.5px 58px, 2px 40px, 1.5px 52px, 2px 44px, 1.5px 54px",
                backgroundPosition: "12% 10%, 26% 35%, 82% 18%, 71% 42%, 91% 65%, 18% 78%",
                backgroundRepeat: "repeat-y",
              }}
            />

            {/* Atmospheric Twilight Clouds Rushing Downward During Early Launch */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 top-0 h-[200%] rx-clouds-down transition-opacity duration-700",
                phase !== "flying" && "rx-bg-paused"
              )}
              style={{
                opacity: phase === "flying" ? Math.max(0, 0.55 - spaceBlend * 0.55) : 0.25,
                backgroundImage:
                  "radial-gradient(ellipse 38% 10% at 18% 18%, rgba(148,197,255,0.22) 0%, transparent 72%), radial-gradient(ellipse 42% 11% at 84% 34%, rgba(191,219,254,0.18) 0%, transparent 72%), radial-gradient(ellipse 38% 10% at 18% 68%, rgba(148,197,255,0.22) 0%, transparent 72%), radial-gradient(ellipse 42% 11% at 84% 84%, rgba(191,219,254,0.18) 0%, transparent 72%)",
              }}
            />

            {/* Launchpad Horizon Glow (drops rapidly downward out of frame on liftoff!) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-[132px] h-24 transition-all duration-1000 ease-in"
              style={{
                opacity: phase === "countdown" ? 0.75 : 0,
                transform: phase === "countdown" ? "translateY(0px)" : "translateY(140px)",
                background:
                  "radial-gradient(ellipse 65% 55% at 50% 100%, rgba(56,189,248,0.28) 0%, rgba(30,58,138,0.18) 55%, transparent 100%)",
              }}
            />

            {/* Passing Glowing Planet in Upper Space (drifts downward past the ascending rocket!) */}
            {phase === "flying" && spaceBlend > 0.25 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full opacity-75 blur-[1px] transition-transform duration-700"
                style={{
                  background:
                    "radial-gradient(circle at 35% 35%, #5EEAD4 0%, #2563EB 55%, #0F172A 100%)",
                  transform: `translateY(${Math.min(340, (flightElapsed - 1.2) * 44)}px)`,
                }}
              />
            )}

            {/* Fiery Screen-Wide Explosion Flash (Exact 00:32!) */}
            {explosionFlash && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 animate-pulse"
                style={{
                  background:
                    "radial-gradient(circle at 50% 45%, rgba(254,240,138,0.92) 0%, rgba(249,115,22,0.85) 35%, rgba(220,38,38,0.7) 68%, rgba(127,29,29,0.25) 100%)",
                }}
              />
            )}

            {/* DESKTOP COLUMN 1: Left Translucent Live Bets Sidebar (Exact match to screenshot) */}
            <div className="relative z-20 hidden w-[228px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0B1C45]/55 p-3 backdrop-blur-xs lg:flex xl:w-[244px]">
              <div className="mb-3 flex items-center justify-center py-1 select-none">
                <span className="text-[18px] font-black tracking-tight text-white italic">
                  ROCKET
                </span>
                <span className="ml-0.5 text-[20px] font-black text-[#FF7A18] italic">
                  X
                </span>
              </div>

              <div className="grid shrink-0 grid-cols-3 rounded-xl bg-[#09132B]/90 p-1 text-[11.5px] font-semibold">
                {(["all", "my", "top"] as const).map((t) => (
                  <button
                    key={`rxd-${t}`}
                    type="button"
                    onClick={() => setFeedTab(t)}
                    className={cn(
                      "rounded-lg py-1.5 capitalize transition",
                      feedTab === t
                        ? "bg-[#1A2D57] text-white"
                        : "text-[#8BA3C7] hover:text-white"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 mb-2 flex shrink-0 items-center justify-between px-1">
                <div className="leading-tight">
                  <p className="text-[10px] text-[#8BA3C7]">Total bets:</p>
                  <p className="text-[13.5px] font-bold text-white tabular-nums">
                    {totalBetsCount}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#102148]/90 px-2.5 py-1 text-[10.5px] font-medium text-[#C3D4EC] ring-1 ring-white/[0.06]">
                  <Clock className="h-3 w-3" />
                  Pre-round
                </span>
              </div>

              <div className="grid shrink-0 grid-cols-[1.3fr_0.7fr_0.8fr] px-2 pb-1 text-[10px] text-[#8BA3C7]">
                <span>Name / Bet {currency}</span>
                <span className="text-center">Multiplier</span>
                <span className="text-right">Win {currency}</span>
              </div>

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                {(feedTab === "my" ? feedRows.filter((r) => r.isUser) : feedRows).map(
                  (row) => (
                    <div
                      key={`rxd-row-${row.id}`}
                      className={cn(
                        "grid grid-cols-[1.3fr_0.7fr_0.8fr] items-center rounded-xl px-2 py-1.5 text-[11px]",
                        row.isUser
                          ? "bg-[#1D3264]/95 ring-1 ring-[#60A5FA]/50"
                          : "bg-[#0D1C40]/85 ring-1 ring-white/[0.04]"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white",
                            row.color
                          )}
                        >
                          {row.initial}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <p className="truncate font-semibold text-white">
                            {row.name}
                          </p>
                          <p className="text-[10px] text-[#9FB4D1] tabular-nums">
                            {row.stake.toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                        </div>
                      </div>
                      <span className="text-center text-[#8BA3C7] tabular-nums">
                        {row.multiplier ? `x${row.multiplier.toFixed(2)}` : "-"}
                      </span>
                      <span className="text-right font-semibold text-[#FACC15] tabular-nums">
                        {row.win ? row.win.toFixed(2) : "-"}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* COLUMN 2 (Shared Mobile Stack + Desktop Center Full-Height Rocket Stage) */}
            <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between">
            {/* Top In-Game HUD: Mobile [ROCKET X | ? | Balance | Sound], Desktop [Right-aligned Sound/Music | ? How to play? | Balance | Grid] */}
            <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-3 lg:justify-end lg:px-4">
              <div className="inline-flex items-baseline text-[16px] font-black tracking-tight italic select-none lg:hidden">
                <span className="text-white">ROCKET</span>
                <span className="ml-0.5 text-[18px] text-[#FF7A18]">X</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="hidden items-center gap-1 rounded-lg bg-[#0A1633]/85 p-1 ring-1 ring-white/10 lg:flex">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label="Toggle sound"
                    className="flex h-6 w-6 items-center justify-center rounded text-[#9FB4D1] hover:text-white"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMusicOn((m) => !m)}
                    aria-label="Toggle music"
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded transition",
                      musicOn ? "text-[#FF7A18]" : "text-[#9FB4D1] hover:text-white"
                    )}
                  >
                    <Music className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="How to play Rocket X"
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#16223C]/90 px-2.5 text-[11px] font-semibold text-[#D6E2F5] ring-1 ring-white/10 hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#9FB4D1]" />
                  <span className="hidden lg:inline">How to play?</span>
                </button>
                <div className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#16223C]/90 px-2.5 text-[11.5px] font-bold text-white tabular-nums ring-1 ring-white/10">
                  <Wallet className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>{formatAmount(activeBalance, currency)}</span>
                  {playMode === "demo" && (
                    <button
                      type="button"
                      onClick={() => setDemoBalance(cfg.demoStart)}
                      className="hidden rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-bold text-amber-300 lg:inline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute" : "Mute"}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#16223C]/90 text-[#9FB4D1] ring-1 ring-white/10 hover:text-white lg:hidden"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen((o) => !o)}
                  aria-label="Toggle chat"
                  className="hidden h-7 w-7 items-center justify-center rounded-lg bg-[#16223C]/90 text-[#9FB4D1] ring-1 ring-white/10 hover:text-white lg:flex"
                >
                  {chatOpen ? <LayoutGrid className="h-3.5 w-3.5" /> : <MessageSquare className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {errorBanner && (
              <div className="relative z-30 mx-3 mt-2 flex items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/20 px-3 py-1.5 text-xs font-medium text-rose-100">
                <span>{errorBanner}</span>
                <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Floating Win Toast */}
            {winToast && (
              <div className="absolute top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#0B162C]/95 px-3.5 py-2 shadow-2xl ring-1 ring-[#FFB347]/60 backdrop-blur-xs">
                <div className="leading-tight">
                  <p className="text-[10px] text-[#9FB4D1]">Withdrawn at</p>
                  <p className="text-[14px] font-extrabold text-white tabular-nums">
                    x{winToast.multiplier.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] px-3 py-1 text-center leading-tight">
                  <p className="text-[13px] font-bold text-white tabular-nums">
                    {formatAmount(winToast.payout, currency)}
                  </p>
                  <p className="text-[9.5px] font-semibold text-white/90">You Win!</p>
                </div>
              </div>
            )}

            {/* Upper Flight Viewport: Altitude Scale + Orange Multiplier Badge + Vertical Rocket X + Desktop Flanking Panels */}
            <div className="relative z-10 h-[250px] w-full lg:flex-1 lg:min-h-[480px]">
              {/* Mobile Left Altitude Scale Ticks */}
              <div className="pointer-events-none absolute top-4 bottom-4 left-2.5 flex flex-col justify-between text-[10px] font-semibold text-[#7D9BB0]/80 tabular-nums lg:hidden">
                {topTicks.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1">
                    <span>{t}</span>
                    <span className="h-[1px] w-2 bg-[#7D9BB0]/50" />
                  </span>
                ))}
              </div>

              {/* Desktop Right Altitude Scale Ticks */}
              <div className="pointer-events-none absolute top-10 bottom-20 right-3 hidden flex-col justify-between text-[10px] font-semibold text-[#8EAAD4]/80 tabular-nums lg:flex">
                {topTicks.map((t) => (
                  <span key={`rt-${t}`} className="inline-flex items-center justify-end gap-1.5">
                    <span>{t}</span>
                    <span className="h-[1px] w-3 bg-[#8EAAD4]/55" />
                  </span>
                ))}
              </div>

              {/* Sci-Fi Orange-Bordered Multiplier Badge (Mobile Top-Left, Desktop Right-Middle pointing to altitude scale!) */}
              <div className="absolute top-3 left-8 z-20 rounded-[12px] border border-[#F59E0B]/75 bg-[#2A1B12]/70 px-4 py-2 shadow-[0_0_24px_rgba(245,158,11,0.3)] backdrop-blur-xs lg:top-16 lg:left-auto lg:right-12 lg:px-5 lg:py-2.5">
                <p className="text-[26px] leading-none font-extrabold tracking-tight text-[#FDBA74] tabular-nums lg:text-[34px]">
                  x{multiplier.toFixed(2)}
                </p>
              </div>

              {/* Center Rocket Ship (Visible during Countdown & Flying, gone on Exploded!) */}
              {phase !== "exploded" && (
                <div className="pointer-events-none absolute top-[52%] left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 lg:top-[50%]">
                  <RocketXShipSvg
                    flying={phase === "flying"}
                    className="h-[240px] w-[110px] lg:h-[380px] lg:w-[175px]"
                  />
                </div>
              )}

              {/* Desktop Flanking Left & Right Sci-Fi Bet Panels (Exact match to screenshot!) */}
              <div className="pointer-events-auto absolute inset-x-4 bottom-4 z-20 hidden items-end justify-between gap-4 lg:flex">
                <div className="w-[210px] xl:w-[228px]">
                  {renderSciFiBetPanel(1, panel1, setPanel1)}
                </div>
                <div className="w-[210px] xl:w-[228px]">
                  {renderSciFiBetPanel(2, panel2, setPanel2)}
                </div>
              </div>

              {/* Countdown Overlay: BEFORE THE START / 5..0 */}
              {phase === "countdown" && (
                <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center text-center">
                  <p className="text-[14px] font-bold tracking-[0.14em] text-white uppercase drop-shadow-md">
                    BEFORE THE START
                  </p>
                  <p className="text-[11px] font-medium text-[#CBD5E1]">place a bet!</p>
                  <p className="mt-1 text-[78px] leading-none font-black text-white tabular-nums drop-shadow-[0_6px_22px_rgba(0,0,0,0.75)]">
                    {countdownNum}
                  </p>
                </div>
              )}

              {/* Exploded Overlay: ROCKET EXPLODED */}
              {phase === "exploded" && (
                <div className="crash-ended-pop pointer-events-none absolute inset-0 z-20 flex items-center justify-center text-center">
                  <p className="text-[20px] font-black tracking-[0.14em] text-white uppercase drop-shadow-[0_4px_18px_rgba(239,68,68,0.8)] lg:text-[26px]">
                    ROCKET EXPLODED
                  </p>
                </div>
              )}
            </div>

            {/* Mobile Dual Side-by-Side Sci-Fi Glass Bet Panels */}
            <div className="relative z-20 grid grid-cols-2 gap-2 px-2.5 pb-3 lg:hidden">
              {renderSciFiBetPanel(1, panel1, setPanel1)}
              {renderSciFiBetPanel(2, panel2, setPanel2)}
            </div>

            {/* Desktop Bottom Cockpit Dashboard History Dock (Exact match to screenshot) */}
            <div className="relative z-20 mx-auto hidden w-[92%] items-center justify-center gap-1.5 rounded-t-2xl border-x border-t border-white/[0.08] bg-[#091229]/90 px-4 py-2.5 backdrop-blur-md lg:flex">
              {history.slice(0, 7).map((val, idx) => (
                <span
                  key={`rxd-h-${idx}-${val}`}
                  className={cn(
                    "shrink-0 rounded-[6px] border px-3 py-1 text-[11px] font-bold tabular-nums",
                    val >= 5
                      ? "border-[#A855F7]/60 bg-[#3B1766]/65 text-[#E9D5FF]"
                      : val >= 2
                      ? "border-[#3B82F6]/60 bg-[#13294B]/85 text-[#93C5FD]"
                      : "border-[#38BDF8]/40 bg-[#0D1E38] text-[#CFE0EA]"
                  )}
                >
                  {val.toFixed(2)}x
                </span>
              ))}
              {[1, 2, 3].map((q) => (
                <span
                  key={`q-${q}`}
                  className="flex h-6 w-11 items-center justify-center rounded-[6px] border border-white/[0.08] bg-[#101C3A]/70 text-[11px] font-bold text-[#6279A3]"
                >
                  ?
                </span>
              ))}
              <span className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#15244A] text-[#CFE0EA]">
                <Clock className="h-3.5 w-3.5" />
              </span>
            </div>
            </div>

            {/* DESKTOP COLUMN 3: Right Docked Collapsible Live Chat */}
            {chatOpen && (
              <div className="relative z-20 hidden w-[218px] shrink-0 flex-col border-l border-white/[0.08] bg-[#0B1B42]/80 backdrop-blur-xs lg:flex xl:w-[236px]">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
                  <div className="leading-tight">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-white tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#EF4444] shadow-[0_0_8px_#EF4444]" />
                      <span>1999</span>
                    </div>
                    <p className="text-[10px] font-medium text-[#8BA3C7]">
                      Players Online
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatOpen(false)}
                    aria-label="Collapse chat"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#142754] text-[#9FB4D1] hover:text-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 flex flex-col justify-end space-y-2 overflow-y-auto px-2.5 py-3">
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className="flex items-start gap-2 text-[11px]">
                      <span
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{ backgroundColor: msg.color }}
                      >
                        {msg.user.slice(0, 2)}
                      </span>
                      <p className="min-w-0 leading-snug text-[#D6E2F5]">
                        <span className="mr-1 font-bold text-[#8BA3C7]">
                          {msg.user}:
                        </span>
                        <span>{msg.text}</span>
                      </p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = chatInput.trim().slice(0, 160);
                    if (!trimmed) return;
                    setChatMessages((prev) => [
                      ...prev.slice(-24),
                      {
                        id: `rx-u-${Date.now()}`,
                        user: user?.username?.slice(0, 4) ?? "You",
                        text: trimmed,
                        color: "#38BDF8",
                      },
                    ]);
                    setChatInput("");
                  }}
                  className="shrink-0 border-t border-white/[0.08] bg-[#081330]/90 p-2.5"
                >
                  <div className="flex items-center gap-1.5 rounded-lg bg-[#11224B] px-2.5 py-1.5 ring-1 ring-white/[0.08]">
                    <input
                      type="text"
                      maxLength={160}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Enter a message"
                      className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder-[#6D85B0] outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="text-[#60A5FA] hover:text-white"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between px-0.5 text-[10px] text-[#6D85B0]">
                    <span className="inline-flex items-center gap-1.5">
                      <Smile className="h-3.5 w-3.5" />
                      <span className="rounded bg-[#142754] px-1 py-0.5 font-bold text-[#9FB4D1]">
                        GIF
                      </span>
                    </span>
                    <span>max 160 characters</span>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Mobile Horizontal Multiplier History Strip */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-2.5 lg:hidden">
            {history.slice(0, 12).map((val, idx) => (
              <span
                key={`rx-h-${idx}-${val}`}
                className={cn(
                  "shrink-0 rounded-[6px] border px-3 py-1 text-[11.5px] font-bold tabular-nums",
                  val >= 5
                    ? "border-[#A855F7]/60 bg-[#3B1766]/60 text-[#E9D5FF]"
                    : val >= 2
                    ? "border-[#3B82F6]/60 bg-[#13294B]/80 text-[#93C5FD]"
                    : "border-[#38BDF8]/40 bg-[#0D1E38] text-[#CFE0EA]"
                )}
              >
                {val.toFixed(2)}x
              </span>
            ))}
          </div>

          {/* Mobile Live Bets Feed (All | My | Top) */}
          <div className="mx-2.5 rounded-xl bg-[#0B1226] p-3 ring-1 ring-white/[0.06] lg:hidden">
            <div className="grid grid-cols-3 rounded-lg bg-[#070C1A] p-1 text-[12px] font-semibold">
              {(["all", "my", "top"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFeedTab(t)}
                  className={cn(
                    "rounded-md py-1.5 capitalize transition",
                    feedTab === t ? "bg-[#1A294B] text-white" : "text-[#7D9BB0] hover:text-white"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-center justify-between px-1">
              <div className="leading-tight">
                <p className="text-[10.5px] text-[#7D9BB0]">Total bets:</p>
                <p className="text-[14px] font-bold text-white tabular-nums">{totalBetsCount}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#131E3A] px-2.5 py-1 text-[11px] font-medium text-[#B6CAE0]">
                <Clock className="h-3 w-3" />
                Pre-round
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-[1.3fr_0.8fr_0.9fr] px-2 pb-1 text-[10.5px] text-[#7D9BB0]">
              <span>Name / Bet {currency}</span>
              <span className="text-center">Multiplier</span>
              <span className="text-right">Win {currency}</span>
            </div>

            <div className="space-y-1">
              {(feedTab === "my" ? feedRows.filter((r) => r.isUser) : feedRows).map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    "grid grid-cols-[1.3fr_0.8fr_0.9fr] items-center rounded-lg px-2.5 py-2 text-[11.5px]",
                    row.isUser ? "bg-[#1D2B53] ring-1 ring-[#6366F1]/50" : "bg-[#101933]"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
                        row.color
                      )}
                    >
                      {row.initial}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="truncate font-semibold text-white">{row.name}</p>
                      <p className="text-[10.5px] text-[#9FB4D1] tabular-nums">
                        {row.stake.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>
                  <span className="text-center text-[#7D9BB0] tabular-nums">
                    {row.multiplier ? `x${row.multiplier.toFixed(2)}` : "-"}
                  </span>
                  <span className="text-right font-semibold text-[#FACC15] tabular-nums">
                    {row.win ? row.win.toFixed(2) : "-"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Game Info Row below theater */}
      {!fullscreen && (
        <div className="mt-4 hidden items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4 lg:flex">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/rocket-x.jpg"
              alt="RocketX"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">RocketX</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Rocket X Crash Game by 1win Games: Play Online at 1win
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
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0B162C] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Rocket X</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="text-[#8FA9B9] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#CFE0EA]">
              <li>1. Place one or two bets before the <strong>5-second countdown</strong> hits zero.</li>
              <li>2. Watch <strong>Rocket X</strong> launch into deep space as the multiplier climbs.</li>
              <li>3. Tap <strong>WITHDRAW</strong> before <strong>ROCKET EXPLODED</strong> to lock in your winnings.</li>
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
