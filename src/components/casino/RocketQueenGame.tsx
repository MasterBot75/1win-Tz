"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  HelpCircle,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Music,
  Plus,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Smile,
  ThumbsUp,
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

interface RocketQueenGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type RoundPhase = "waiting" | "flying" | "flew_away";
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

interface MyRoundRecord {
  id: string;
  time: string;
  stake: number;
  multiplier: number | null;
  win: number;
  crashPoint: number;
}

const GROWTH_RATE = 0.086;
const WAIT_DURATION_MS = 5000;
const FLEW_DURATION_MS = 2200;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  {
    min: number;
    max: number;
    defaultStake: number;
    step: number;
    demoStart: number;
    presets: Array<{ label: string; value: number }>;
  }
> = {
  TZS: {
    min: 500,
    max: 25_000_000,
    defaultStake: 500,
    step: 500,
    demoStart: 100_000,
    presets: [
      { label: "2K", value: 2_000 },
      { label: "75K", value: 75_000 },
      { label: "1.5M", value: 1_500_000 },
      { label: "25M", value: 25_000_000 },
    ],
  },
  KES: {
    min: 25,
    max: 1_000_000,
    defaultStake: 50,
    step: 25,
    demoStart: 5_000,
    presets: [
      { label: "100", value: 100 },
      { label: "1K", value: 1_000 },
      { label: "10K", value: 10_000 },
      { label: "100K", value: 100_000 },
    ],
  },
  UGX: {
    min: 1_000,
    max: 35_000_000,
    defaultStake: 1_000,
    step: 1_000,
    demoStart: 150_000,
    presets: [
      { label: "5K", value: 5_000 },
      { label: "50K", value: 50_000 },
      { label: "1M", value: 1_000_000 },
      { label: "10M", value: 10_000_000 },
    ],
  },
};

const INITIAL_HISTORY = [1.18, 1.19, 7.84, 2.97, 3.54, 1.42, 4.16, 1.08, 12.64, 2.31, 1.75, 5.42];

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
  return Math.min(85, Math.max(1.01, Math.floor(raw * 100) / 100));
}

function historyPillClass(val: number): string {
  if (val >= 10) return "bg-[#C026D3]/35 text-[#F5D0FE] ring-1 ring-[#E879F9]/40";
  if (val >= 2) return "bg-[#6D28D9]/45 text-[#DDD6FE] ring-1 ring-[#8B5CF6]/35";
  return "bg-[#1E40AF]/55 text-[#93C5FD] ring-1 ring-[#3B82F6]/35";
}

function generateRoundFeed(currency: SupportedCurrency, userEntry?: LiveFeedBet | null): LiveFeedBet[] {
  const names = [
    "AminaK", "Baraka99", "JumaTZ", "NeemaM", "Hassan77", "ZainaB",
    "KelvinK", "Salim255", "GraceO", "MusaX", "Tausi01", "DavidR",
  ];
  const colors = [
    "bg-[#9333EA]", "bg-[#2563EB]", "bg-[#EA580C]", "bg-[#059669]", "bg-[#DB2777]", "bg-[#7C3AED]",
  ];
  const base = currency === "KES" ? 100 : currency === "UGX" ? 2000 : 1000;
  const rows: LiveFeedBet[] = [];
  if (userEntry) rows.push(userEntry);
  for (let i = 0; i < 10; i++) {
    const name = names[(i + Math.floor(Math.random() * names.length)) % names.length];
    const stake = base * [1, 2, 3, 5, 10, 20][Math.floor(Math.random() * 6)];
    const won = Math.random() < 0.45;
    const mult = won ? Math.floor((1.15 + Math.random() * 4.5) * 100) / 100 : null;
    rows.push({
      id: `rq-f-${Date.now()}-${i}`,
      name,
      initial: name[0].toUpperCase(),
      color: colors[i % colors.length],
      stake,
      multiplier: mult,
      win: mult ? Math.round(stake * mult * 100) / 100 : null,
    });
  }
  return rows;
}

/** Animated Rocket Queen rider using custom transparent PNG + live thruster glow, embers & speed streaks */
function RocketQueenRiderSprite({
  className,
  flying = true,
  bursting = false,
}: {
  className?: string;
  flying?: boolean;
  bursting?: boolean;
}) {
  return (
    <div className={cn("relative select-none", flying && !bursting && "rq-rider-hover", className)}>
      {/* Animated wind/speed streaks streaming past the rocket during flight */}
      {flying && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
          <span className="rq-speed-streak absolute top-[18%] left-[58%] h-[1.5px] w-10 rounded-full bg-gradient-to-l from-white/80 to-transparent" />
          <span
            className="rq-speed-streak absolute top-[62%] left-[72%] h-[1.5px] w-8 rounded-full bg-gradient-to-l from-[#FEF08A]/80 to-transparent"
            style={{ animationDelay: "220ms" }}
          />
          <span
            className="rq-speed-streak absolute top-[34%] left-[82%] h-[1px] w-9 rounded-full bg-gradient-to-l from-white/70 to-transparent"
            style={{ animationDelay: "380ms" }}
          />
        </div>
      )}

      {/* Roaring plasma glow & shooting embers behind the rocket exhaust nozzle (bottom-left of PNG) */}
      {flying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[12%] left-[19%] h-12 w-12"
        >
          <span
            className="rq-engine-flicker absolute top-1/2 left-1/2 h-11 w-16 rounded-full blur-[7px]"
            style={{
              background:
                "radial-gradient(ellipse at 70% 50%, rgba(255,250,205,0.95) 0%, rgba(251,191,36,0.85) 38%, rgba(249,115,22,0.55) 70%, rgba(234,88,12,0) 100%)",
            }}
          />
          <span className="rq-spark-1 absolute top-[32%] left-[36%] h-1.5 w-1.5 rounded-full bg-[#FEF08A] shadow-[0_0_6px_#FACC15]" />
          <span className="rq-spark-2 absolute top-[50%] left-[22%] h-1 w-1 rounded-full bg-[#FDBA74] shadow-[0_0_5px_#F97316]" />
          <span className="rq-spark-3 absolute top-[22%] left-[44%] h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_6px_#FEF08A]" />
          <span className="rq-spark-4 absolute top-[58%] left-[38%] h-1 w-1 rounded-full bg-[#FDE047] shadow-[0_0_5px_#FB923C]" />
        </div>
      )}

      {/* Custom high-res transparent Rocket Queen PNG */}
      <img
        src="/games/rocket-queen-rider.png"
        alt="Rocket Queen"
        draggable={false}
        loading="eager"
        decoding="async"
        className={cn(
          "relative z-10 h-full w-full object-contain transition-transform duration-150",
          bursting
            ? "brightness-115 drop-shadow-[0_10px_24px_rgba(251,191,36,0.75)]"
            : "drop-shadow-[0_10px_20px_rgba(124,45,18,0.5)]"
        )}
      />
    </div>
  );
}

function GoldCoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="rqCoin" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF3A8" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="17" fill="#B45309" />
      <circle cx="18" cy="17" r="16" fill="url(#rqCoin)" />
      <circle cx="18" cy="17" r="11.5" fill="none" stroke="#FEF9C3" strokeOpacity="0.5" strokeWidth="1.2" />
    </svg>
  );
}

export function RocketQueenGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: RocketQueenGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency) as SupportedCurrency;
  const cfg = CURRENCY_CONFIG[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatOnlineCount, setChatOnlineCount] = useState(842);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; user: string; text: string; color: string }>
  >([
    { id: "rq-c1", user: "DarQueen", text: "Good luck everyone! 🚀", color: "#F472B6" },
    { id: "rq-c2", user: "MwanzaAce", text: "Just cashed out at x5.58 🔥", color: "#A78BFA" },
    { id: "rq-c3", user: "ZanzibarWin", text: "Big sunset round coming!", color: "#FBBF24" },
    { id: "rq-c4", user: "SimbaBet", text: "AutoWithdrawal 2.00x is smooth", color: "#34D399" },
  ]);
  const [copiedShare, setCopiedShare] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [feedTab, setFeedTab] = useState<"all" | "my" | "top">("all");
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

  // Round engine state
  const [phase, setPhase] = useState<RoundPhase>("waiting");
  const [waitRoundId, setWaitRoundId] = useState(0);
  const [multiplier, setMultiplier] = useState(1.0);
  const [flightElapsed, setFlightElapsed] = useState(0);
  const [frozenEndPos, setFrozenEndPos] = useState<{ x: number; y: number } | null>(null);
  const [crashPoint, setCrashPoint] = useState(2.8);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [feedRows, setFeedRows] = useState<LiveFeedBet[]>([]);
  const [totalBetsCount, setTotalBetsCount] = useState(34);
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

  useEffect(() => {
    setFeedRows(generateRoundFeed(currency));
  }, [currency]);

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
        const res = await fetch("/api/casino/rocket-queen", {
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
        const res = await fetch("/api/casino/rocket-queen", {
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
        const res = await fetch("/api/casino/rocket-queen", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", ticketId: cur.ticketId, multiplier: mult }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Flew away before withdrawal.");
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

  // Keep latest callbacks in refs so the round loop never restarts mid-flight on bet/balance changes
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

  // Continuous 3-Phase Rocket Queen Round Engine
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
      setWaitRoundId((id) => id + 1);
      setMultiplier(1.0);
      setFlightElapsed(0);
      setFrozenEndPos(null);

      const nextCrash = generateClientCrash();
      setCrashPoint(nextCrash);
      crashPointRef.current = nextCrash;
      const targetBets = 56 + Math.floor(Math.random() * 34);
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

      const waitStart = performance.now();
      const tickWait = (now: number) => {
        if (cancelled) return;
        const elapsed = now - waitStart;
        const frac = Math.min(1, elapsed / WAIT_DURATION_MS);
        setTotalBetsCount(Math.floor(Math.pow(frac, 0.78) * targetBets));
        if (elapsed < WAIT_DURATION_MS) {
          rafId = requestAnimationFrame(tickWait);
        } else {
          setTotalBetsCount(targetBets);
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
          const res = await fetch("/api/casino/rocket-queen", {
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

      const p1 = panel1Ref.current;
      const p2 = panel2Ref.current;
      const userStake =
        (p1.status === "queued" || p1.status === "flying" ? p1.pendingStake : 0) +
        (p2.status === "queued" || p2.status === "flying" ? p2.pendingStake : 0);
      const userRow: LiveFeedBet | null =
        userStake > 0
          ? {
              id: `user-${Date.now()}`,
              name: user?.username || "You",
              initial: (user?.username || "Y")[0].toUpperCase(),
              color: "bg-[#9333EA]",
              stake: userStake,
              multiplier: null,
              win: null,
              isUser: true,
            }
          : null;
      setFeedRows(generateRoundFeed(currency, userRow));

      setPhase("flying");
      phaseRef.current = "flying";
      playToneRef.current(320, 0.16, "sawtooth");

      const flightStart = performance.now();
      const targetCrash = crashPointRef.current;

      const tickFly = (now: number) => {
        if (cancelled) return;
        const elapsedSec = (now - flightStart) / 1000;
        const liveMult = Math.floor(Math.exp(GROWTH_RATE * elapsedSec) * 100) / 100;

        if (liveMult >= targetCrash) {
          // Freeze golden wedge cleanly at current cruising tip (or standard ~74%, 44%)
          const lp = Math.min(1, elapsedSec / 0.85);
          const easeOut = 1 - Math.pow(1 - lp, 3);
          const endX = Math.max(70, 20 + easeOut * 54);
          const endY = Math.min(48, 76 - easeOut * 32);
          setMultiplier(targetCrash);
          setFlightElapsed(elapsedSec);
          setFrozenEndPos({ x: endX, y: endY });
          void handleFlewAway(targetCrash);
          return;
        }

        setMultiplier(liveMult);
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

    const handleFlewAway = async (finalCrash: number) => {
      if (cancelled) return;
      setPhase("flew_away");
      phaseRef.current = "flew_away";
      playToneRef.current(175, 0.28, "sawtooth");
      setHistory((prev) => [finalCrash, ...prev.slice(0, 19)]);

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
        void fetch("/api/casino/rocket-queen", {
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
      }, FLEW_DURATION_MS);
    };

    runWaitingPhase();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (autobetTimer) clearTimeout(autobetTimer);
      if (nextRoundTimer) clearTimeout(nextRoundTimer);
    };
  }, [stage, currency, user?.username]);

  const handleShareGame = async () => {
    const url = `${window.location.origin}/casino?game=1wintz-rocket-boost`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Rocket Queen · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  // Exact Rocket Queen trajectory: fast 0.85s diagonal takeoff from bottom-left -> cruising hover bob
  const launchP = Math.min(1, flightElapsed / 0.85);
  const launchEase = 1 - Math.pow(1 - launchP, 3);
  const hoverBobY = launchP >= 0.95 ? Math.sin(flightElapsed * 3.8) * 3.0 : 0;
  const hoverBobX = launchP >= 0.95 ? Math.cos(flightElapsed * 2.2) * 1.2 : 0;
  const livePilotX = 20 + launchEase * 54 + hoverBobX;
  const livePilotY = 76 - launchEase * 32 + hoverBobY;
  const pilotX = phase === "flew_away" && frozenEndPos ? frozenEndPos.x : livePilotX;
  const pilotY = phase === "flew_away" && frozenEndPos ? frozenEndPos.y : livePilotY;
  const multOpacity = Math.min(1, Math.max(0, (flightElapsed - 0.35) / 0.3));

  const displayedFeed = useMemo(() => {
    if (feedTab === "top") {
      return [...feedRows]
        .filter((r) => r.win !== null)
        .sort((a, b) => (b.win ?? 0) - (a.win ?? 0));
    }
    return feedRows;
  }, [feedRows, feedTab]);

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
      <div className="rounded-[14px] bg-[#1B142E] p-2.5 ring-1 ring-white/[0.06]">
        {/* Top Row: Autobet | Autowithdrawal | x 2.00 */}
        <div className="flex items-center justify-between gap-2 text-[12px] text-[#BEB5DB]">
          <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              checked={state.autoBet}
              onChange={(e) => setState((p) => ({ ...p, autoBet: e.target.checked }))}
              className="h-4 w-4 rounded border-white/20 bg-[#130D21] accent-[#8B46FF]"
            />
            <span className="font-medium">Autobet</span>
          </label>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={state.autoWithdraw}
                onChange={(e) => setState((p) => ({ ...p, autoWithdraw: e.target.checked }))}
                className="h-4 w-4 rounded border-white/20 bg-[#130D21] accent-[#8B46FF]"
              />
              <span className="font-medium">Autowithdrawal</span>
            </label>

            <div className="flex items-center rounded-lg bg-[#130D21] px-2 py-1 ring-1 ring-white/[0.07]">
              <span className="mr-0.5 text-[11px] font-semibold text-[#8E82B4]">x</span>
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
        </div>

        {/* Bottom Row: Stake + Presets on left, BET / CANCEL / WAITING / WITHDRAW on right */}
        <div className="mt-2.5 grid grid-cols-[1.15fr_0.95fr] gap-2.5">
          <div className="space-y-1.5">
            <div
              className={cn(
                "flex h-[40px] items-center justify-between rounded-[10px] bg-[#130D21] px-1.5 ring-1 ring-white/[0.06]",
                locked && "opacity-60"
              )}
            >
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setState((p) => ({ ...p, stake: Math.max(cfg.min, p.stake - cfg.step) }))
                }
                aria-label="Decrease bet"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#231B3C] text-white transition hover:bg-[#2F2450] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <span className="truncate px-1 text-[13px] font-bold tabular-nums">
                <span className="mr-1 font-medium text-[#8E82B4]">{currency}</span>
                <span className="text-white">{stakeParts.whole}</span>
                <span className="text-[#8E82B4]">{stakeParts.frac}</span>
              </span>

              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setState((p) => ({ ...p, stake: Math.min(cfg.max, p.stake + cfg.step) }))
                }
                aria-label="Increase bet"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#231B3C] text-white transition hover:bg-[#2F2450] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {cfg.presets.map((pr) => (
                <button
                  key={pr.label}
                  type="button"
                  disabled={locked}
                  onClick={() => setState((p) => ({ ...p, stake: pr.value }))}
                  className="h-[26px] rounded-[7px] bg-[#241C3D] text-[10.5px] font-semibold text-[#C9C0E6] transition hover:bg-[#312654] hover:text-white disabled:opacity-40"
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>

          {isFlying ? (
            <button
              type="button"
              onClick={() => void cashoutPanel(panelNum, multiplier)}
              className="flex h-full min-h-[72px] flex-col items-center justify-center rounded-[12px] px-2 text-white shadow-[0_6px_18px_rgba(249,115,22,0.3)] transition hover:brightness-110 active:scale-[0.98]"
              style={{
                background: "linear-gradient(180deg, #FBBF24 0%, #F97316 55%, #EA580C 100%)",
              }}
            >
              <span className="text-[11px] font-bold tracking-wider uppercase">WITHDRAW</span>
              <span className="mt-0.5 text-[14.5px] font-extrabold tabular-nums">
                {formatAmount(livePayout, currency)}
              </span>
            </button>
          ) : isQueued ? (
            <button
              type="button"
              onClick={() => void cancelPanelBet(panelNum)}
              className={cn(
                "flex h-full min-h-[72px] flex-col items-center justify-center rounded-[12px] px-2 text-white transition active:scale-[0.98]",
                phase === "waiting"
                  ? "bg-[#2C2545] text-[#D7D0F0] ring-1 ring-white/10 hover:bg-[#382F58]"
                  : "bg-gradient-to-b from-[#F44E6B] to-[#D62E4E] shadow-[0_6px_16px_rgba(244,78,107,0.28)] hover:brightness-110"
              )}
            >
              <span className="text-[15px] font-bold tracking-wider uppercase">
                {phase === "waiting" ? "WAITING" : "CANCEL"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={state.status === "cashed_out"}
              onClick={() => void placePanelBet(panelNum)}
              className="flex h-full min-h-[72px] flex-col items-center justify-center rounded-[12px] px-2 text-white shadow-[0_6px_18px_rgba(124,58,237,0.3)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              style={{
                background: "linear-gradient(180deg, #9353FF 0%, #6D28E8 100%)",
              }}
            >
              <span className="text-[16px] font-bold tracking-wider uppercase">
                {state.status === "cashed_out" ? "WON!" : "BET"}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  /* Desktop Utility Top Bar (Exact match to video: < Back | Demo mode | Share / Bookmark / Fullscreen) */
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
          aria-label="Share Rocket Queen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Rocket Queen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          <Bookmark className={cn("h-3.5 w-3.5", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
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
        {/* Mobile Top Bar */}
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
              aria-label="Share Rocket Queen"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Rocket Queen"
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
                    "radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.2) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/rocket-queen.jpg" alt="Rocket Queen" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Rocket Queen</h2>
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
          title="Rocket Queen"
          description="Rocket Queen — a fast-paced crash game by 1win Games. Ride the sunset rocket and cash out before she flies away."
          coverSrc="/games/rocket-queen.jpg"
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

  /* ================= STAGE 2: LIVE ROCKET QUEEN SCREEN (Exact 00:05–00:45) ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#130D21] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#130D21] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* Mobile Outer App Top Bar: < Back | [TSh In play ▾ | Blue Wallet] [Bookmark] */}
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
            aria-label="Bookmark Rocket Queen"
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

      {/* Desktop Outer Utility Bar (above rounded theater frame) */}
      {renderDesktopUtilityBar()}

      {/* Scrollable Game Content (Mobile stacked, Desktop 3-column theater matching video!) */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#130D21] lg:flex lg:overflow-hidden",
          !fullscreen
            ? "lg:h-[645px] lg:rounded-2xl lg:border lg:border-white/[0.07] lg:shadow-2xl xl:h-[680px]"
            : "lg:h-[calc(100vh-64px)]"
        )}
      >
        {/* LEFT + CENTER WRAPPER */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Desktop In-Game Top Header Bar */}
          <div className="hidden h-12 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#18112E] px-4 lg:flex">
            <div className="flex items-baseline gap-1 select-none">
              <span className="text-[18px] font-extrabold tracking-tight text-white italic">
                ROCKET
              </span>
              <span className="text-[14px] font-black tracking-wide text-[#F472B6] italic">
                QUEEN
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#251E44] px-3 py-1.5 text-xs font-semibold text-[#D6CEFA] transition hover:bg-[#312859] hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#F472B6]" />
                <span>How to play?</span>
              </button>

              <div className="inline-flex items-center gap-2 rounded-xl bg-[#221B3D] px-3 py-1.5 text-xs font-bold text-white tabular-nums ring-1 ring-white/[0.06]">
                <Wallet className="h-3.5 w-3.5 text-[#F472B6]" />
                <span>
                  {currency} {balanceParts.whole}
                  <span className="text-[#9E93C2]">{balanceParts.frac}</span>
                </span>
                {playMode === "demo" && (
                  <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                    DEMO
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMusicOn((m) => !m)}
                aria-label="Toggle music"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-xl transition",
                  musicOn
                    ? "bg-[#7C3AED] text-white"
                    : "bg-[#221B3D] text-[#B8B0DC] hover:bg-[#312859] hover:text-white"
                )}
              >
                <Music className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Toggle sound"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221B3D] text-[#B8B0DC] transition hover:bg-[#312859] hover:text-white"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Provably fair"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221B3D] text-[#B8B0DC] transition hover:bg-[#312859] hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-label="Settings"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221B3D] text-[#B8B0DC] transition hover:bg-[#312859] hover:text-white"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setChatOpen((o) => !o)}
                aria-label="Toggle live chat"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-xl transition",
                  chatOpen
                    ? "bg-[#7C3AED] text-white"
                    : "bg-[#221B3D] text-[#B8B0DC] hover:bg-[#312859] hover:text-white"
                )}
              >
                <MessageSquare className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body on Desktop: Left Live Bets Sidebar + Center Flight Arena & Dual Panels */}
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 px-3 py-2.5 pb-5 lg:grid lg:min-h-0 lg:max-w-none lg:flex-1 lg:grid-cols-[246px_1fr] lg:gap-2.5 lg:p-2.5 xl:grid-cols-[264px_1fr]">
            {/* DESKTOP COLUMN 1: Left Docked Live Bets Sidebar (All | My | Top) */}
            <div className="hidden min-h-0 flex-col rounded-2xl bg-[#1A1430] p-3 ring-1 ring-white/[0.06] lg:flex">
              <div className="grid shrink-0 grid-cols-3 rounded-xl bg-[#120D22] p-1">
                {(["all", "my", "top"] as const).map((t) => (
                  <button
                    key={`dl-${t}`}
                    type="button"
                    onClick={() => setFeedTab(t)}
                    className={cn(
                      "rounded-lg py-1.5 text-[12px] font-semibold capitalize transition",
                      feedTab === t
                        ? "bg-[#2C234D] text-white"
                        : "text-[#8E84B8] hover:text-white"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 mb-2 flex shrink-0 items-center justify-between px-1">
                <div>
                  <p className="text-[10.5px] text-[#8E84B8]">Total bets</p>
                  <p className="text-[14px] leading-tight font-bold text-white tabular-nums">
                    {totalBetsCount}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#241D42] px-2.5 py-1 text-[11px] font-medium text-[#C8C0EB]">
                  <Clock className="h-3 w-3 text-[#F472B6]" />
                  Pre-round
                </span>
              </div>

              <div className="grid shrink-0 grid-cols-[1.2fr_0.7fr_1fr] px-2 pb-1.5 text-[10.5px] text-[#8E84B8]">
                <span>Name / Bet {currency}</span>
                <span className="text-center">Multiplier</span>
                <span className="text-right">Win {currency}</span>
              </div>

              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
                {feedTab === "my" ? (
                  myHistory.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#8E84B8]">
                      Your Rocket Queen bets will appear here.
                    </p>
                  ) : (
                    myHistory.map((row) => (
                      <div
                        key={`dmy-${row.id}`}
                        className="grid grid-cols-[1.2fr_0.7fr_1fr] items-center rounded-xl bg-[#251D44] px-2 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">You</p>
                          <p className="text-[10px] text-[#9A8FD1] tabular-nums">
                            {formatAmount(row.stake, currency)}
                          </p>
                        </div>
                        <span className="text-center font-bold text-[#C084FC] tabular-nums">
                          {row.multiplier ? `x${row.multiplier.toFixed(2)}` : "--"}
                        </span>
                        <span className="text-right font-bold text-[#FBBF24] tabular-nums">
                          {row.win > 0 ? formatAmount(row.win, currency) : "--"}
                        </span>
                      </div>
                    ))
                  )
                ) : (
                  displayedFeed.map((row) => (
                    <div
                      key={`df-${row.id}`}
                      className={cn(
                        "grid grid-cols-[1.2fr_0.7fr_1fr] items-center rounded-xl px-2 py-2 text-[11px]",
                        row.isUser
                          ? "bg-[#7C3AED]/25 ring-1 ring-[#A855F7]/50"
                          : row.win
                          ? "bg-[#221A3D]"
                          : "bg-[#151028]"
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
                          <p className="truncate font-semibold text-[#E5E0F8]">
                            {row.name}
                          </p>
                          <p className="text-[10px] text-[#9A8FD1] tabular-nums">
                            {formatAmount(row.stake, currency)}
                          </p>
                        </div>
                      </div>
                      <span className="text-center font-bold text-[#C084FC] tabular-nums">
                        {row.multiplier ? `x${row.multiplier.toFixed(2)}` : "--"}
                      </span>
                      <span className="text-right font-bold text-[#FBBF24] tabular-nums">
                        {row.win ? formatAmount(row.win, currency) : "--"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* COLUMN 2 (Shared Mobile Stack + Desktop Center Stage) */}
            <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
              {/* Mobile In-Game Top Header: [Coin TZS ...] | Rocket queen | [Users] [Gear] */}
              <div className="flex items-center justify-between gap-2 lg:hidden">
                <div className="inline-flex min-w-0 items-center gap-1.5">
                  <GoldCoinIcon className="h-5 w-5 shrink-0" />
                  <span className="truncate text-[13px] font-semibold tabular-nums">
                    <span className="mr-1 text-[#9E93C2]">{currency}</span>
                    <span className="text-white">{balanceParts.whole}</span>
                    <span className="text-[#9E93C2]">{balanceParts.frac}</span>
                  </span>
                </div>

                <div className="shrink-0 text-center leading-none select-none">
                  <span className="text-[18px] font-extrabold tracking-tight text-white italic">
                    Rocket
                  </span>
                  <span className="-ml-1 block text-right text-[11px] font-bold text-[#FACC15] italic">
                    queen
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFeedOpen((v) => !v)}
                    aria-label="Toggle live bets"
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg transition",
                      feedOpen ? "bg-[#7C3AED] text-white" : "bg-[#1F1735] text-[#B8AED9] hover:text-white"
                    )}
                  >
                    <Users className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Unmute sound" : "Mute sound"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F1735] text-[#B8AED9] transition hover:text-white"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Desktop Top Multiplier History Strip (above Flight Arena, exact match to video) */}
              <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
                <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
                  {history.slice(0, 16).map((val, idx) => (
                    <span
                      key={`rq-dh-${val}-${idx}`}
                      className={cn(
                        "shrink-0 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums",
                        historyPillClass(val)
                      )}
                    >
                      {val.toFixed(2)}x
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-label="Toggle full history"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#221B3D] text-[#B8B0DC] hover:bg-[#312859] hover:text-white"
                >
                  <Clock className="h-3.5 w-3.5" />
                </button>
              </div>

          {errorBanner && (
            <div className="flex items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Sunset-Magenta Flight Arena (Exact 00:00–00:24.5 video animations!) */}
          <div className="relative h-[210px] w-full overflow-hidden rounded-[16px] ring-1 ring-white/[0.08] lg:min-h-[295px] lg:flex-1">
            {/* Twilight Purple-Sunset Sky (Visible during Waiting & Flew Away) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, #4B238A 0%, #863182 38%, #D95B43 74%, #F59E2D 100%)",
              }}
            />

            {/* Vibrant Warm Sunset-Orange Flight Sky (Smoothly fades in while flying, fades back on Flew Away!) */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-500",
                phase === "flying" ? "opacity-100" : "opacity-0"
              )}
              style={{
                background:
                  "linear-gradient(180deg, #B9484B 0%, #DF6532 30%, #F18923 66%, #F9AA23 100%)",
              }}
            />

            {/* Subtle twinkling stars in upper sky */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                backgroundImage:
                  "radial-gradient(1.5px 1.5px at 14% 20%, #FEF08A 55%, transparent 100%), radial-gradient(1.5px 1.5px at 36% 14%, #FFFFFF 55%, transparent 100%), radial-gradient(1.2px 1.2px at 72% 18%, #FDE68A 55%, transparent 100%), radial-gradient(1.5px 1.5px at 88% 24%, #FFFFFF 55%, transparent 100%), radial-gradient(1px 1px at 22% 45%, #FDE68A 55%, transparent 100%)",
              }}
            />

            {/* Parallax Scrolling Orange Sunset Dunes/Hills (Scrolls continuously during flight!) */}
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute right-0 bottom-0 left-0 flex h-20 w-[200%] opacity-40",
                phase === "flying" && "rq-dunes-scroll"
              )}
            >
              {[0, 1].map((dup) => (
                <svg
                  key={dup}
                  viewBox="0 0 400 80"
                  preserveAspectRatio="none"
                  className="h-full w-1/2 shrink-0"
                >
                  <path
                    d="M0 50 Q45 20 110 42 T230 34 T340 46 T400 50 L400 80 L0 80 Z"
                    fill="#C2410C"
                  />
                  <path
                    d="M0 64 Q75 40 165 58 T320 50 T400 64 L400 80 L0 80 Z"
                    fill="#7C2D12"
                    opacity="0.55"
                  />
                </svg>
              ))}
            </div>

            {/* Floating Win Toast (Exact 00:20, 00:25) */}
            {winToast && (
              <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#1A1330]/92 px-3 py-1.5 shadow-2xl ring-1 ring-white/15 backdrop-blur-xs">
                <div className="text-left leading-tight">
                  <p className="text-[10px] font-medium text-[#C4B8E8]">Withdrawal at</p>
                  <p className="text-[14px] font-bold text-white tabular-nums">
                    x{winToast.multiplier.toFixed(2)}
                  </p>
                </div>
                <div
                  className="rounded-xl px-3 py-1 text-center leading-tight"
                  style={{
                    background: "linear-gradient(135deg, #8B46FF 0%, #6D28D9 100%)",
                  }}
                >
                  <p className="text-[13px] font-bold text-white tabular-nums">
                    {formatAmount(winToast.payout, currency)}
                  </p>
                  <p className="text-[10px] font-medium text-white/90">You Win!</p>
                </div>
              </div>
            )}

            {/* Phase A: WAITING FOR THE NEXT ROUND */}
            {phase === "waiting" && (
              <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
                {/* Glowing golden orbit spinner + 4-point star inside */}
                <div className="relative mb-3 flex h-14 w-14 items-center justify-center">
                  <span className="animate-spin absolute inset-0 rounded-full border-2 border-[#FDE68A]/85 border-t-transparent border-r-transparent" />
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#FEF08A]" fill="currentColor" aria-hidden="true">
                    <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2z" />
                  </svg>
                </div>

                <p className="text-[14px] font-bold tracking-wider text-white uppercase drop-shadow-xs lg:text-[17px]">
                  WAITING FOR THE NEXT ROUND
                </p>

                <div className="mt-3 h-1.5 w-52 overflow-hidden rounded-full bg-white/25 lg:w-64">
                  <div
                    key={`rq-wait-${waitRoundId}`}
                    className="rocket-queen-countdown-bar rounded-full"
                    style={{ animationDuration: `${WAIT_DURATION_MS}ms` }}
                  />
                </div>
                {/* Preload rider sprite during waiting so takeoff has zero flash */}
                <img
                  src="/games/rocket-queen-rider.png"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute h-0 w-0 opacity-0"
                />
              </div>
            )}

            {/* Phase B & C: FLYING / FLEW AWAY */}
            {phase !== "waiting" && (
              <>
                {/* Golden Trajectory Curve + Warm Wedge Fill + Crisp Vertical Right Edge (Stays frozen on FLEW AWAY!) */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="rqCurveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FDE047" stopOpacity="0.48" />
                      <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#F97316" stopOpacity="0.04" />
                    </linearGradient>
                  </defs>
                  <path
                    d={`M 0 100 Q ${pilotX * 0.56} 94 ${pilotX} ${pilotY} L ${pilotX} 100 Z`}
                    fill="url(#rqCurveFill)"
                  />
                  {/* Crisp glowing vertical right edge of the trajectory wedge (exact 00:04.000 & 00:12.500!) */}
                  {phase === "flew_away" && (
                    <line
                      x1={pilotX}
                      y1={pilotY}
                      x2={pilotX}
                      y2="100"
                      stroke="rgba(254, 249, 195, 0.55)"
                      strokeWidth="0.6"
                    />
                  )}
                  <path
                    d={`M 0 100 Q ${pilotX * 0.56} 94 ${pilotX} ${pilotY}`}
                    fill="none"
                    stroke="#FEF9C3"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>

                {/* Rocket Queen Rider — Animated custom PNG with takeoff pitch, cruising hover, live thruster flames & fast diagonal fly-away burst */}
                <div
                  key={phase === "flew_away" ? `rq-burst-${waitRoundId}` : "rq-fly"}
                  className={cn(
                    "pointer-events-none absolute z-20",
                    phase === "flew_away" && "rq-fly-away-burst"
                  )}
                  style={{
                    left: `${pilotX}%`,
                    top: `${pilotY}%`,
                    transform:
                      phase === "flew_away"
                        ? undefined
                        : `translate(-52%, -54%) scale(${(0.82 + launchEase * 0.18).toFixed(3)}) rotate(${(-8 * (1 - launchEase)).toFixed(2)}deg)`,
                  }}
                >
                  <RocketQueenRiderSprite
                    className="h-[124px] w-[148px] lg:h-[168px] lg:w-[200px]"
                    flying
                    bursting={phase === "flew_away"}
                  />
                </div>

                {/* Multiplier readout: fades in on left-center during flight, pops dead-center on FLEW AWAY */}
                {phase === "flew_away" ? (
                  <div className="crash-ended-pop pointer-events-none relative z-20 flex h-full flex-col items-center justify-center text-center">
                    <p className="text-[42px] leading-none font-extrabold tracking-tight text-white tabular-nums drop-shadow-[0_4px_14px_rgba(0,0,0,0.35)] lg:text-[56px]">
                      x{multiplier.toFixed(2)}
                    </p>
                    <p className="mt-1.5 text-[15px] font-bold tracking-widest text-white/95 uppercase drop-shadow-xs">
                      FLEW AWAY
                    </p>
                  </div>
                ) : (
                  <div
                    className="pointer-events-none relative z-20 flex h-full items-center pl-6 transition-opacity duration-200 lg:pl-10"
                    style={{ opacity: multOpacity }}
                  >
                    <p className="text-[44px] leading-none font-extrabold tracking-tight text-white tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,0.28)] lg:text-[58px]">
                      x{multiplier.toFixed(2)}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Dual Bet Panels (Stacked on mobile like 00:05-00:45, side-by-side on desktop) */}
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {renderBetPanel(1, panel1, setPanel1)}
            {renderBetPanel(2, panel2, setPanel2)}
          </div>

          {/* Bottom Bets Count + Multiplier History Strip (Mobile only — Desktop shows strip at top) */}
          <div className="flex items-center gap-2 rounded-[14px] bg-[#1B142E] px-3 py-2 ring-1 ring-white/[0.06] lg:hidden">
            <div className="shrink-0 leading-tight">
              <p className="text-[11px] font-medium text-[#9A8FD1]">Bets</p>
              <p className="text-[14px] font-bold text-white tabular-nums">{totalBetsCount}</p>
            </div>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="How to play Rocket Queen"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white transition hover:bg-[#3B82F6]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
              {history.slice(0, 12).map((val, idx) => (
                <span
                  key={`rq-h-${val}-${idx}`}
                  className={cn(
                    "shrink-0 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums",
                    historyPillClass(val)
                  )}
                >
                  {val.toFixed(2)}x
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle full round history"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#271E43] text-[#BEB5DB] hover:text-white"
            >
              <Clock className="h-3.5 w-3.5" />
            </button>
          </div>

          {historyOpen && (
            <div className="rounded-2xl bg-[#1B142E] p-3 ring-1 ring-white/[0.08]">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#D6CEF0]">
                <span>Recent Multipliers</span>
                <button type="button" onClick={() => setHistoryOpen(false)} className="text-[#9A8FD1] hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {history.map((val, idx) => (
                  <span
                    key={`rq-hfull-${val}-${idx}`}
                    className={cn("rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums", historyPillClass(val))}
                  >
                    {val.toFixed(2)}x
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Optional Mobile Live Bets Feed (All | My | Top) */}
          {feedOpen && (
            <div className="rounded-2xl bg-[#1B142E] p-3 ring-1 ring-white/[0.06] lg:hidden">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-[#130D21] p-1">
                  {(["all", "my", "top"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFeedTab(t)}
                      className={cn(
                        "rounded-lg py-1.5 text-[12px] font-semibold capitalize transition",
                        feedTab === t ? "bg-[#7C3AED] text-white" : "text-[#9A8FD1] hover:text-white"
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {feedTab === "my" ? (
                myHistory.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[#9A8FD1]">
                    Your Rocket Queen bets will appear here.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {myHistory.map((row) => (
                      <div
                        key={row.id}
                        className="flex items-center justify-between rounded-xl bg-[#130D21] px-3 py-2 text-xs"
                      >
                        <span className="text-[#9A8FD1] tabular-nums">{row.time}</span>
                        <span className="font-semibold text-white tabular-nums">
                          {formatAmount(row.stake, currency)}
                        </span>
                        <span
                          className={cn(
                            "font-bold tabular-nums",
                            row.win > 0 ? "text-[#38D989]" : "text-rose-400"
                          )}
                        >
                          {row.multiplier ? `x${row.multiplier.toFixed(2)}` : `Flew ${row.crashPoint.toFixed(2)}x`}
                        </span>
                        <span className="font-bold text-white tabular-nums">
                          {row.win > 0 ? formatAmount(row.win, currency) : "--"}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-1.5">
                  {displayedFeed.map((row) => (
                    <div
                      key={row.id}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-2.5 py-2 text-xs",
                        row.isUser ? "bg-[#7C3AED]/20 ring-1 ring-[#8B5CF6]/40" : "bg-[#130D21]"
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
                        <span className="truncate font-medium text-[#E5E0F8]">{row.name}</span>
                      </div>
                      <span className="font-semibold text-[#C9C0E6] tabular-nums">
                        {formatAmount(row.stake, currency)}
                      </span>
                      <span className="font-bold text-[#A78BFA] tabular-nums">
                        {row.multiplier ? `x${row.multiplier.toFixed(2)}` : "--"}
                      </span>
                      <span className="font-bold text-[#38D989] tabular-nums">
                        {row.win ? formatAmount(row.win, currency) : "--"}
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

        {/* DESKTOP COLUMN 3: Right Docked Collapsible Live Chat Panel */}
        {chatOpen && (
          <div className="hidden w-[238px] shrink-0 flex-col border-l border-white/[0.06] bg-[#191430] lg:flex xl:w-[258px]">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
                  <span>{chatOnlineCount}</span>
                </div>
                <p className="text-[10px] font-medium text-[#8E84B8]">Online</p>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Close chat"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#231D3F] text-[#9A8FD1] hover:bg-[#2F2754] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Pinned Big Win Card */}
            <div className="mx-2.5 mt-2.5 shrink-0 rounded-xl border border-[#3B265E] bg-[#22173B] p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#D6CEFA]">
                  <ThumbsUp className="h-3 w-3 text-[#F472B6]" />
                  Like
                </span>
                <span className="rounded-md bg-[#EC4899]/25 px-1.5 py-0.5 font-extrabold text-[#F472B6] tabular-nums">
                  x5.58
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold tabular-nums">
                <span className="text-white">{currency} 6.79M</span>
                <span className="text-[#FBBF24]">{currency} 12.60M</span>
              </div>
            </div>

            {/* Chat Messages */}
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2.5 py-2.5">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl bg-[#221B3E]/85 px-2.5 py-2 text-[11px] leading-snug"
                >
                  <div className="mb-0.5 flex items-center gap-1.5">
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-black"
                      style={{ backgroundColor: msg.color }}
                    >
                      {msg.user.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="font-bold text-[#D6CEFA]">{msg.user}</span>
                  </div>
                  <p className="text-[#B8B0DC]">{msg.text}</p>
                </div>
              ))}
            </div>

            {/* Chat Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = chatInput.trim().slice(0, 150);
                if (!trimmed) return;
                setChatMessages((prev) => [
                  ...prev.slice(-24),
                  {
                    id: `rq-u-${Date.now()}`,
                    user: user?.username ?? "You",
                    text: trimmed,
                    color: "#F472B6",
                  },
                ]);
                setChatInput("");
                setChatOnlineCount((c) => c + (Math.random() > 0.5 ? 1 : 0));
              }}
              className="shrink-0 border-t border-white/[0.06] bg-[#151029] p-2.5"
            >
              <div className="flex items-center gap-1.5 rounded-xl bg-[#221B3E] px-2.5 py-1.5 ring-1 ring-white/[0.06]">
                <input
                  type="text"
                  maxLength={150}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Enter a message"
                  className="min-w-0 flex-1 bg-transparent text-[11.5px] text-white placeholder-[#7C73A8] outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-white hover:bg-[#8B5CF6]"
                >
                  <Send className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-0.5 text-[10px] text-[#7C73A8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="rounded bg-[#221B3E] px-1 py-0.5 font-bold text-[#9A8FD1]">
                    GIF
                  </span>
                  <Smile className="h-3.5 w-3.5" />
                </span>
                <span>Max 150 characters</span>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Desktop Game Info Row below theater */}
      {!fullscreen && (
        <div className="mt-4 hidden items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4 lg:flex">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/rocket-queen.jpg"
              alt="Rocket Queen"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Rocket Queen</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Rocket Queen Crash Game by 1win Games: Play Online at 1win
            </p>
          </div>
        </div>
      )}

      {/* How to Play Modal */}
      {rulesOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#1B142E] p-5 text-white shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Rocket Queen</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-[#B8AED9] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#D6CEF0]">
              <li>1. Place one or two bets before Rocket Queen takes off.</li>
              <li>2. Watch the multiplier rise as Rocket Queen climbs through the sunset sky.</li>
              <li>3. Tap <strong>WITHDRAW</strong> (or enable <strong>Autowithdrawal</strong>) before she flies away to lock in your winnings.</li>
              <li>4. If she flies away before you withdraw, the active bet is lost.</li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="mt-5 h-11 w-full rounded-xl bg-[#7C3AED] text-[14px] font-semibold text-white hover:bg-[#8B5CF6]"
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
