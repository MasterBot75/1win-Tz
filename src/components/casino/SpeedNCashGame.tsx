"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  Maximize2,
  MessageSquare,
  Minimize2,
  Send,
  Settings,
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

interface SpeedNCashGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type RoundPhase = "waiting" | "racing" | "drove_away";
type CarSide = "blue" | "orange";
type SupportedCurrency = "TZS" | "KES" | "UGX";

interface CarPanelState {
  stake: number;
  autoBet: boolean;
  autoWithdraw: boolean;
  autoTarget: number;
  status: "idle" | "queued" | "racing" | "cashed_out";
  ticketId: string | null;
  pendingStake: number;
  cashedAt: number | null;
  cashedPayout: number | null;
}

interface HistoryEntry {
  id: string;
  mult: number;
  car: CarSide;
}

interface WinToast {
  id: number;
  car: CarSide;
  multiplier: number;
  payout: number;
}

const WAIT_DURATION_MS = 5000;
const DROVE_AWAY_DURATION_MS = 2400;
const BLUE_GROWTH = 0.088;
const ORANGE_GROWTH = 0.079;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; step: number; demoStart: number }
> = {
  TZS: { min: 500, max: 25_000_000, defaultStake: 500, step: 250, demoStart: 100_000 },
  KES: { min: 25, max: 1_000_000, defaultStake: 50, step: 25, demoStart: 5_000 },
  UGX: { min: 1000, max: 35_000_000, defaultStake: 1000, step: 500, demoStart: 150_000 },
};

const INITIAL_HISTORY: HistoryEntry[] = [
  { id: "h1", mult: 4.67, car: "blue" },
  { id: "h2", mult: 1.52, car: "orange" },
  { id: "h3", mult: 3.97, car: "blue" },
  { id: "h4", mult: 1.25, car: "orange" },
  { id: "h5", mult: 4.44, car: "blue" },
  { id: "h6", mult: 13.08, car: "orange" },
  { id: "h7", mult: 2.52, car: "blue" },
  { id: "h8", mult: 1.84, car: "orange" },
];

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
  if (r < 0.04) return 1.02;
  const raw = 0.97 / (1 - r);
  return Math.min(250, Math.max(1.03, Math.floor(raw * 100) / 100));
}

/** Stylized Orange Nitro Bottle SVG for Stage 2 Splash Loader (00:07-00:11) */
function NitroBottleSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sncNitroBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF9A3C" />
          <stop offset="55%" stopColor="#F26812" />
          <stop offset="100%" stopColor="#A63604" />
        </linearGradient>
        <linearGradient id="sncNitroGauge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="62" r="46" fill="#2B84F6" opacity="0.92" />
      <g transform="rotate(14 60 62)">
        {/* Valve & hose */}
        <path d="M54 20 L66 20 L68 30 L52 30 Z" fill="#CBD5E1" />
        <circle cx="52" cy="18" r="6" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2.5" />
        <path
          d="M66 24 C86 26 90 48 84 62"
          fill="none"
          stroke="#0F172A"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Tank */}
        <rect x="38" y="30" width="44" height="68" rx="16" fill="url(#sncNitroBody)" />
        {/* Dark metallic straps */}
        <rect x="38" y="42" width="44" height="6" fill="#1E293B" />
        <rect x="38" y="76" width="44" height="6" fill="#1E293B" />
        {/* Cyan nitro level window */}
        <rect x="44" y="54" width="32" height="14" rx="4" fill="#082F49" />
        <rect x="47" y="57" width="8" height="8" rx="1.5" fill="url(#sncNitroGauge)" />
        <rect x="57" y="57" width="8" height="8" rx="1.5" fill="url(#sncNitroGauge)" />
        <rect x="67" y="57" width="6" height="8" rx="1.5" fill="url(#sncNitroGauge)" />
      </g>
    </svg>
  );
}

/** Stylized SPEED & CASH Dual-Color Italic Logo */
function SpeedNCashLogo({ size = "sm" }: { size?: "sm" | "lg" }) {
  return (
    <div
      className={cn(
        "inline-flex items-baseline font-black tracking-tight italic select-none",
        size === "lg" ? "text-[34px]" : "text-[16px]"
      )}
    >
      <span className="bg-gradient-to-b from-[#FFB347] to-[#FF5E1A] bg-clip-text text-transparent">
        SPEED
      </span>
      <span className={cn("mx-0.5 text-white", size === "lg" ? "text-[24px]" : "text-[12px]")}>
        &amp;
      </span>
      <span className="bg-gradient-to-b from-[#60A5FA] to-[#1D6BFF] bg-clip-text text-transparent">
        CASH
      </span>
    </div>
  );
}

/** Handcuffs SVG for BUSTED! lane indicator (exact 00:12-00:47) */
function HandcuffsSvg({ car, className }: { car: CarSide; className?: string }) {
  const stroke = car === "orange" ? "#FF7A2F" : "#3B82F6";
  return (
    <svg viewBox="0 0 64 44" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="24" r="11" stroke={stroke} strokeWidth="3.5" />
      <circle cx="18" cy="24" r="6" stroke={stroke} strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="46" cy="20" r="11" stroke={stroke} strokeWidth="3.5" />
      <circle cx="46" cy="20" r="6" stroke={stroke} strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M28 20 L36 18" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
      <rect x="25" y="13" width="5" height="6" rx="1.5" fill={stroke} />
      <rect x="34" y="11" width="5" height="6" rx="1.5" fill={stroke} />
    </svg>
  );
}

/** Detailed Top-Down Supercar SVG (Blue left lane or Orange right lane) with Headlights & Roaring Twin Exhaust Flames */
function TopDownSupercarSvg({
  car,
  racing,
  className,
}: {
  car: CarSide;
  racing: boolean;
  className?: string;
}) {
  const isBlue = car === "blue";
  const bodyTop = isBlue ? "#3B82F6" : "#FF9233";
  const bodyMid = isBlue ? "#1D4ED8" : "#F26419";
  const bodyDark = isBlue ? "#1E3A8A" : "#9A3412";
  const highlight = isBlue ? "#93C5FD" : "#FDBA74";
  const idPrefix = isBlue ? "sncBlue" : "sncOrange";

  return (
    <div className={cn("relative select-none", racing && "snc-car-rumble", className)}>
      {/* Forward Headlight Glow Cones */}
      {racing && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 left-1/2 flex w-[84%] -translate-x-1/2 justify-between opacity-70"
        >
          <span
            className="h-12 w-7 rounded-full blur-[6px]"
            style={{
              background: "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(224,242,254,0.85) 100%)",
            }}
          />
          <span
            className="h-12 w-7 rounded-full blur-[6px]"
            style={{
              background: "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(224,242,254,0.85) 100%)",
            }}
          />
        </div>
      )}

      <svg viewBox="0 0 110 210" className="relative z-10 h-full w-full drop-shadow-[0_14px_20px_rgba(0,0,0,0.75)]" aria-hidden="true">
        <defs>
          <linearGradient id={`${idPrefix}Hull`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={bodyDark} />
            <stop offset="28%" stopColor={bodyTop} />
            <stop offset="50%" stopColor={highlight} />
            <stop offset="72%" stopColor={bodyMid} />
            <stop offset="100%" stopColor={bodyDark} />
          </linearGradient>
          <linearGradient id={`${idPrefix}Glass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="50%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#020617" />
          </linearGradient>
          <linearGradient id={`${idPrefix}Flame`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="35%" stopColor="#F97316" />
            <stop offset="75%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Twin Roaring Exhaust Flames */}
        {racing && (
          <g className="snc-exhaust-flicker">
            <path d="M34 176 L45 176 L42 208 L37 208 Z" fill={`url(#${idPrefix}Flame)`} />
            <path d="M65 176 L76 176 L73 208 L68 208 Z" fill={`url(#${idPrefix}Flame)`} />
          </g>
        )}

        {/* Wheels */}
        <rect x="8" y="34" width="11" height="32" rx="4" fill="#090D16" />
        <rect x="91" y="34" width="11" height="32" rx="4" fill="#090D16" />
        <rect x="7" y="128" width="12" height="36" rx="4" fill="#090D16" />
        <rect x="91" y="128" width="12" height="36" rx="4" fill="#090D16" />

        {/* Side mirrors */}
        <path d="M16 66 L7 72 L16 74 Z" fill={bodyTop} />
        <path d="M94 66 L103 72 L94 74 Z" fill={bodyTop} />

        {/* Sleek Supercar Chassis */}
        <path
          d="M28 12 C40 4 70 4 82 12 C92 22 96 42 95 66 L96 146 C96 164 89 175 78 178 L32 178 C21 175 14 164 14 146 L15 66 C14 42 18 22 28 12 Z"
          fill={`url(#${idPrefix}Hull)`}
          stroke={highlight}
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />

        {/* Hood vents / contours */}
        <path d="M36 22 L43 52 M74 22 L67 52" stroke={bodyDark} strokeWidth="2" opacity="0.55" />
        <path d="M22 18 L34 14 L32 24 Z" fill="#F8FAFC" opacity="0.92" />
        <path d="M88 18 L76 14 L78 24 Z" fill="#F8FAFC" opacity="0.92" />

        {/* Windshield + Cabin Roof + Rear Engine Louvers */}
        <path
          d="M27 64 C38 52 72 52 83 64 L78 88 C68 83 42 83 32 88 Z"
          fill={`url(#${idPrefix}Glass)`}
        />
        <rect x="33" y="86" width="44" height="36" rx="10" fill={bodyMid} stroke={bodyDark} strokeWidth="1.5" />
        <path
          d="M35 124 L75 124 L79 156 L31 156 Z"
          fill="#0B1120"
          stroke={bodyDark}
          strokeWidth="1.5"
        />
        {/* Engine slats */}
        <line x1="39" y1="132" x2="71" y2="132" stroke="#334155" strokeWidth="2" />
        <line x1="38" y1="139" x2="72" y2="139" stroke="#334155" strokeWidth="2" />
        <line x1="37" y1="146" x2="73" y2="146" stroke="#334155" strokeWidth="2" />

        {/* Rear Wing Spoiler & Glowing Red Taillights */}
        <rect x="18" y="164" width="74" height="8" rx="3" fill="#0F172A" stroke={bodyDark} strokeWidth="1" />
        <rect x="22" y="173" width="18" height="3.5" rx="1.5" fill="#EF4444" />
        <rect x="70" y="173" width="18" height="3.5" rx="1.5" fill="#EF4444" />
      </svg>
    </div>
  );
}

export function SpeedNCashGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: SpeedNCashGameProps) {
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [feedTab, setFeedTab] = useState<"all" | "my" | "top">("all");
  const [winnerPick, setWinnerPick] = useState<CarSide>("blue");
  const [winnerStake, setWinnerStake] = useState<number>(cfg.defaultStake);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; user: string; text: string; color: string }>
  >([
    { id: "sc-1", user: "S**n", text: "Hi", color: "#64748B" },
    { id: "sc-2", user: "B**m", text: "Hola", color: "#8B5CF6" },
    { id: "sc-3", user: "B**m", text: "Blue car flying today!", color: "#8B5CF6" },
    { id: "sc-4", user: "M**8", text: "Orange x4.07 nice 🔥", color: "#22C55E" },
  ]);

  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);

  useEffect(() => {
    setDemoBalance(CURRENCY_CONFIG[currency].demoStart);
    setBluePanel((p) => ({ ...p, stake: CURRENCY_CONFIG[currency].defaultStake }));
    setOrangePanel((p) => ({ ...p, stake: CURRENCY_CONFIG[currency].defaultStake }));
  }, [currency]);

  useEffect(() => {
    if (user && typeof user.wallet.balance === "number") {
      setRealBalance(user.wallet.balance);
    }
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;
  const balanceParts = splitMoney(activeBalance);

  // Dual-car race state
  const [phase, setPhase] = useState<RoundPhase>("waiting");
  const [roundTick, setRoundTick] = useState(0);
  const [blueMult, setBlueMult] = useState(1.0);
  const [orangeMult, setOrangeMult] = useState(1.0);
  const [blueBusted, setBlueBusted] = useState(false);
  const [orangeBusted, setOrangeBusted] = useState(false);
  const [survivorCar, setSurvivorCar] = useState<CarSide | null>(null);
  const [raceElapsed, setRaceElapsed] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>(INITIAL_HISTORY);
  const [betsCount, setBetsCount] = useState(6);
  const [winToast, setWinToast] = useState<WinToast | null>(null);

  const [bluePanel, setBluePanel] = useState<CarPanelState>(() => ({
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
  const [orangePanel, setOrangePanel] = useState<CarPanelState>(() => ({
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

  const bluePanelRef = useRef(bluePanel);
  const orangePanelRef = useRef(orangePanel);
  const phaseRef = useRef(phase);
  const playModeRef = useRef(playMode);
  const demoBalanceRef = useRef(demoBalance);
  const crashBlueRef = useRef(3.2);
  const crashOrangeRef = useRef(1.52);

  useEffect(() => {
    bluePanelRef.current = bluePanel;
  }, [bluePanel]);
  useEffect(() => {
    orangePanelRef.current = orangePanel;
  }, [orangePanel]);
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

  // Stage 2 Splash Loader (0% -> 100%)
  useEffect(() => {
    if (stage !== "loading") return;
    setLoadPct(0);
    const start = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / 1350) * 100));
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

  const placeCarBet = useCallback(
    async (car: CarSide) => {
      const cur = car === "blue" ? bluePanelRef.current : orangePanelRef.current;
      const setPanel = car === "blue" ? setBluePanel : setOrangePanel;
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
          ticketId: `demo_${car}_${Date.now()}`,
          pendingStake: stakeVal,
          cashedAt: null,
          cashedPayout: null,
        }));
        playTone(car === "blue" ? 440 : 494, 0.08);
        return;
      }

      try {
        const res = await fetch("/api/casino/speed-n-cash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bet", stake: stakeVal, car }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Could not place bet.");
          return;
        }
        setRealBalance(data.balance);
        if (typeof data.crashPoint === "number") {
          if (car === "blue") crashBlueRef.current = data.crashPoint;
          else crashOrangeRef.current = data.crashPoint;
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
        playTone(car === "blue" ? 440 : 494, 0.08);
        void refreshUser();
      } catch {
        setErrorBanner("Network error placing bet.");
      }
    },
    [cfg.min, cfg.max, cfg.demoStart, playTone, refreshUser]
  );

  const cancelCarBet = useCallback(
    async (car: CarSide) => {
      const cur = car === "blue" ? bluePanelRef.current : orangePanelRef.current;
      const setPanel = car === "blue" ? setBluePanel : setOrangePanel;
      if (cur.status !== "queued") return;

      if (playModeRef.current === "demo") {
        setDemoBalance((b) => +(b + cur.pendingStake).toFixed(2));
        setPanel((p) => ({ ...p, status: "idle", ticketId: null, pendingStake: 0 }));
        return;
      }

      if (!cur.ticketId) return;
      try {
        const res = await fetch("/api/casino/speed-n-cash", {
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

  const cashoutCar = useCallback(
    async (car: CarSide, atMult: number) => {
      const cur = car === "blue" ? bluePanelRef.current : orangePanelRef.current;
      const setPanel = car === "blue" ? setBluePanel : setOrangePanel;
      if (cur.status !== "racing" || phaseRef.current !== "racing") return;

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
        setWinToast({ id: toastId, car, multiplier: mult, payout });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3000);
        playTone(880, 0.16, "triangle");
        return;
      }

      if (!cur.ticketId) return;
      try {
        const res = await fetch("/api/casino/speed-n-cash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", ticketId: cur.ticketId, multiplier: mult }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || "Car stopped before withdrawal.");
          setPanel((p) => ({ ...p, status: "idle", ticketId: null, cashedAt: null, cashedPayout: null }));
          return;
        }
        setRealBalance(data.balance);
        const toastId = Date.now();
        setWinToast({ id: toastId, car, multiplier: data.multiplier, payout: data.payout });
        window.setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3000);
        playTone(880, 0.16, "triangle");
        void refreshUser();
      } catch {
        setErrorBanner("Network error during withdrawal.");
      }
    },
    [playTone, refreshUser]
  );

  const placeCarBetRef = useRef(placeCarBet);
  const cashoutCarRef = useRef(cashoutCar);
  const playToneRef = useRef(playTone);
  useEffect(() => {
    placeCarBetRef.current = placeCarBet;
  }, [placeCarBet]);
  useEffect(() => {
    cashoutCarRef.current = cashoutCar;
  }, [cashoutCar]);
  useEffect(() => {
    playToneRef.current = playTone;
  }, [playTone]);

  // Continuous Dual-Car Race Loop (Waiting -> Racing [Independent Blue & Orange Crash Points] -> Drove Away)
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
      setRoundTick((t) => t + 1);
      setBlueMult(1.0);
      setOrangeMult(1.0);
      setBlueBusted(false);
      setOrangeBusted(false);
      setSurvivorCar(null);
      setRaceElapsed(0);

      // Generate independent crash points for both lanes
      const cBlue = generateClientCrash();
      let cOrange = generateClientCrash();
      if (Math.abs(cBlue - cOrange) < 0.15) {
        cOrange = Math.max(1.03, +(cOrange + 0.42).toFixed(2));
      }
      crashBlueRef.current = cBlue;
      crashOrangeRef.current = cOrange;
      setBetsCount(3 + Math.floor(Math.random() * 8));

      autobetTimer = setTimeout(() => {
        if (cancelled) return;
        if (bluePanelRef.current.autoBet && bluePanelRef.current.status === "idle") {
          void placeCarBetRef.current("blue");
        }
        if (orangePanelRef.current.autoBet && orangePanelRef.current.status === "idle") {
          void placeCarBetRef.current("orange");
        }
      }, 350);

      const waitStart = performance.now();
      const tickWait = (now: number) => {
        if (cancelled) return;
        if (now - waitStart < WAIT_DURATION_MS) {
          rafId = requestAnimationFrame(tickWait);
        } else {
          void startRacePhase();
        }
      };
      rafId = requestAnimationFrame(tickWait);
    };

    const startRacePhase = async () => {
      if (cancelled) return;

      const queuedIds: string[] = [];
      if (bluePanelRef.current.status === "queued") {
        if (bluePanelRef.current.ticketId) queuedIds.push(bluePanelRef.current.ticketId);
        setBluePanel((p) => ({ ...p, status: "racing" }));
      }
      if (orangePanelRef.current.status === "queued") {
        if (orangePanelRef.current.ticketId) queuedIds.push(orangePanelRef.current.ticketId);
        setOrangePanel((p) => ({ ...p, status: "racing" }));
      }

      if (playModeRef.current === "real" && queuedIds.length > 0) {
        try {
          const res = await fetch("/api/casino/speed-n-cash", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "start", ticketIds: queuedIds }),
          });
          if (res.ok) {
            const d = await res.json();
            if (typeof d.crashByCar?.blue === "number") crashBlueRef.current = d.crashByCar.blue;
            if (typeof d.crashByCar?.orange === "number") crashOrangeRef.current = d.crashByCar.orange;
          }
        } catch {
          // non-blocking
        }
      }

      setPhase("racing");
      phaseRef.current = "racing";
      playToneRef.current(290, 0.16, "sawtooth");

      const raceStart = performance.now();
      const targetBlue = crashBlueRef.current;
      const targetOrange = crashOrangeRef.current;
      let blueStopped = false;
      let orangeStopped = false;

      const tickRace = (now: number) => {
        if (cancelled) return;
        const sec = (now - raceStart) / 1000;
        setRaceElapsed(sec);

        if (!blueStopped) {
          const liveB = Math.floor(Math.exp(BLUE_GROWTH * sec) * 100) / 100;
          if (liveB >= targetBlue) {
            blueStopped = true;
            setBlueMult(targetBlue);
            if (!orangeStopped) {
              // First car stopped -> BUSTED!
              setBlueBusted(true);
              playToneRef.current(175, 0.2, "sawtooth");
              if (bluePanelRef.current.status === "racing") {
                const tid = bluePanelRef.current.ticketId;
                setBluePanel((p) => ({ ...p, status: "idle", ticketId: null, pendingStake: 0 }));
                if (playModeRef.current === "real" && tid) {
                  void fetch("/api/casino/speed-n-cash", {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "round_end", ticketIds: [tid] }),
                  }).catch(() => {});
                }
              }
            } else {
              // Second/surviving car finished -> DROVE AWAY!
              void handleRoundFinish("blue", targetBlue, targetOrange);
              return;
            }
          } else {
            setBlueMult(liveB);
            if (
              bluePanelRef.current.status === "racing" &&
              bluePanelRef.current.autoWithdraw &&
              liveB >= bluePanelRef.current.autoTarget
            ) {
              void cashoutCarRef.current("blue", bluePanelRef.current.autoTarget);
            }
          }
        }

        if (!orangeStopped) {
          const liveO = Math.floor(Math.exp(ORANGE_GROWTH * sec) * 100) / 100;
          if (liveO >= targetOrange) {
            orangeStopped = true;
            setOrangeMult(targetOrange);
            if (!blueStopped) {
              // First car stopped -> BUSTED!
              setOrangeBusted(true);
              playToneRef.current(175, 0.2, "sawtooth");
              if (orangePanelRef.current.status === "racing") {
                const tid = orangePanelRef.current.ticketId;
                setOrangePanel((p) => ({ ...p, status: "idle", ticketId: null, pendingStake: 0 }));
                if (playModeRef.current === "real" && tid) {
                  void fetch("/api/casino/speed-n-cash", {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "round_end", ticketIds: [tid] }),
                  }).catch(() => {});
                }
              }
            } else {
              // Second/surviving car finished -> DROVE AWAY!
              void handleRoundFinish("orange", targetBlue, targetOrange);
              return;
            }
          } else {
            setOrangeMult(liveO);
            if (
              orangePanelRef.current.status === "racing" &&
              orangePanelRef.current.autoWithdraw &&
              liveO >= orangePanelRef.current.autoTarget
            ) {
              void cashoutCarRef.current("orange", orangePanelRef.current.autoTarget);
            }
          }
        }

        rafId = requestAnimationFrame(tickRace);
      };
      rafId = requestAnimationFrame(tickRace);
    };

    const handleRoundFinish = async (winnerCar: CarSide, finalBlue: number, finalOrange: number) => {
      if (cancelled) return;
      setSurvivorCar(winnerCar);
      setPhase("drove_away");
      phaseRef.current = "drove_away";
      playToneRef.current(210, 0.26, "sawtooth");

      const winnerMult = winnerCar === "blue" ? finalBlue : finalOrange;
      setHistory((prev) => [
        { id: `snc-${Date.now()}`, mult: winnerMult, car: winnerCar },
        ...prev.slice(0, 19),
      ]);

      const lostIds: string[] = [];
      if (bluePanelRef.current.status === "racing" && bluePanelRef.current.ticketId) {
        lostIds.push(bluePanelRef.current.ticketId);
      }
      if (orangePanelRef.current.status === "racing" && orangePanelRef.current.ticketId) {
        lostIds.push(orangePanelRef.current.ticketId);
      }
      if (playModeRef.current === "real" && lostIds.length > 0) {
        void fetch("/api/casino/speed-n-cash", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "round_end", ticketIds: lostIds }),
        }).catch(() => {});
      }

      setBluePanel((p) =>
        p.status === "racing" || p.status === "cashed_out"
          ? { ...p, status: "idle", ticketId: null, pendingStake: 0, cashedAt: null, cashedPayout: null }
          : p
      );
      setOrangePanel((p) =>
        p.status === "racing" || p.status === "cashed_out"
          ? { ...p, status: "idle", ticketId: null, pendingStake: 0, cashedAt: null, cashedPayout: null }
          : p
      );

      nextRoundTimer = setTimeout(() => {
        if (!cancelled) runWaitingPhase();
      }, DROVE_AWAY_DURATION_MS);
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
    const url = `${window.location.origin}/casino?game=1wintz-speed-n-cash`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Speed & Cash · 1win", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // cancelled
    }
  };

  // Car vertical entrance & subtle lead/lag racing offsets
  const entryP = Math.min(1, raceElapsed / 0.85);
  const entryEase = 1 - Math.pow(1 - entryP, 3);
  const blueTopPct = 78 - entryEase * 32 + Math.sin(raceElapsed * 2.4) * 2.2;
  const orangeTopPct = 78 - entryEase * 31 + Math.cos(raceElapsed * 2.7) * 2.2;

  const renderCarBetPanel = (
    car: CarSide,
    state: CarPanelState,
    setState: React.Dispatch<React.SetStateAction<CarPanelState>>,
    liveMult: number,
    isBusted: boolean
  ) => {
    const isBlue = car === "blue";
    const isQueued = state.status === "queued";
    const isRacing = state.status === "racing" && !isBusted;
    const locked = isQueued || isRacing;
    const livePayout = +(state.pendingStake * liveMult).toFixed(2);
    const stakeParts = splitMoney(state.stake);

    const activeGradient = isBlue
      ? "linear-gradient(180deg, #2589FF 0%, #0D6EFD 100%)"
      : "linear-gradient(180deg, #FF8A2B 0%, #F2650C 100%)";

    return (
      <div className="flex flex-col gap-2 rounded-[12px] bg-[#14151C] p-2 ring-1 ring-white/[0.06]">
        {/* Row 1: Auto-withdraw clock toggle + x2.00 input */}
        <div className="flex items-center justify-between gap-1.5 rounded-[8px] bg-[#1B1D26] px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, autoWithdraw: !p.autoWithdraw }))}
            aria-label="Toggle auto-withdraw"
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full transition",
              state.autoWithdraw
                ? isBlue
                  ? "bg-[#1D7BFF] text-white"
                  : "bg-[#FF7A18] text-white"
                : "text-[#6F7588] hover:text-white"
            )}
          >
            <Clock className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-0.5 text-[12.5px] font-bold">
            <span className="text-[#8B92A3]">x</span>
            <input
              type="number"
              step="0.1"
              min="1.1"
              max="500"
              value={state.autoTarget}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  setState((p) => ({ ...p, autoTarget: Math.max(1.05, Math.min(500, v)) }));
                }
              }}
              className="w-11 bg-transparent text-right text-white tabular-nums outline-none"
            />
          </div>
        </div>

        {/* Row 2: Stake display + -250 / +250 steppers */}
        <div className={cn("rounded-[8px] bg-[#1B1D26] p-2", locked && "opacity-60")}>
          <p className="truncate text-center text-[13px] font-bold tabular-nums">
            <span className="mr-1 font-medium text-[#8B92A3]">{currency}</span>
            <span className="text-white">{stakeParts.whole}</span>
            <span className="text-[#8B92A3]">{stakeParts.frac}</span>
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={locked}
              onClick={() =>
                setState((p) => ({ ...p, stake: Math.max(cfg.min, p.stake - cfg.step) }))
              }
              className="h-[26px] rounded-[6px] bg-[#252834] text-[11px] font-semibold text-[#C8CDD8] tabular-nums transition hover:bg-[#2F3342] hover:text-white disabled:opacity-40"
            >
              -{cfg.step}
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() =>
                setState((p) => ({ ...p, stake: Math.min(cfg.max, p.stake + cfg.step) }))
              }
              className="h-[26px] rounded-[6px] bg-[#252834] text-[11px] font-semibold text-[#C8CDD8] tabular-nums transition hover:bg-[#2F3342] hover:text-white disabled:opacity-40"
            >
              +{cfg.step}
            </button>
          </div>
        </div>

        {/* Row 3: Big Blue/Orange BET/WAITING/CANCEL/Withdraw CTA + Auto toggle */}
        <div className="flex items-stretch gap-1.5">
          {isRacing ? (
            <button
              type="button"
              onClick={() => void cashoutCar(car, liveMult)}
              className="flex h-[54px] flex-1 flex-col items-center justify-center rounded-[10px] px-1.5 text-white transition hover:brightness-110 active:scale-[0.98]"
              style={{ background: activeGradient }}
            >
              <span className="text-[11px] font-semibold opacity-95">Withdraw</span>
              <span className="text-[13px] leading-tight font-extrabold tabular-nums">
                {formatAmount(livePayout, currency)}
              </span>
            </button>
          ) : isQueued ? (
            <button
              type="button"
              onClick={() => void cancelCarBet(car)}
              className={cn(
                "flex h-[54px] flex-1 flex-col items-center justify-center rounded-[10px] px-2 text-white transition active:scale-[0.98]",
                phase === "waiting"
                  ? "opacity-90"
                  : "bg-gradient-to-b from-[#FF3B6B] to-[#D91B4B] hover:brightness-110"
              )}
              style={phase === "waiting" ? { background: activeGradient } : undefined}
            >
              <span className="text-[13.5px] font-extrabold tracking-wide uppercase">
                {phase === "waiting" ? "WAITING" : "CANCEL"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={state.status === "cashed_out"}
              onClick={() => void placeCarBet(car)}
              className="flex h-[54px] flex-1 flex-col items-center justify-center rounded-[10px] px-2 text-white transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              style={{ background: activeGradient }}
            >
              <span className="text-[15px] font-extrabold tracking-wide uppercase">
                {state.status === "cashed_out" ? "WON!" : "BET"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, autoBet: !p.autoBet }))}
            className={cn(
              "flex w-[38px] shrink-0 items-center justify-center rounded-[8px] text-[10.5px] font-bold transition",
              state.autoBet
                ? isBlue
                  ? "bg-[#1D7BFF]/25 text-[#60A5FA] ring-1 ring-[#1D7BFF]/60"
                  : "bg-[#FF7A18]/25 text-[#FDBA74] ring-1 ring-[#FF7A18]/60"
                : "text-[#8B92A3] hover:bg-white/[0.04] hover:text-white"
            )}
          >
            Auto
          </button>
        </div>
      </div>
    );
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
          aria-label="Share Speed & Cash"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#C8CDD8] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Speed & Cash"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#C8CDD8] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          <Bookmark className={cn("h-3.5 w-3.5", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label="Toggle fullscreen"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#C8CDD8] ring-1 ring-white/[0.06] hover:bg-[#173446]"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (00:04) ================= */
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
              aria-label="Share Speed-n-Cash"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Speed-n-Cash"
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
                <img src="/games/speed-n-cash.jpg" alt="Speed-n-Cash" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Speed-n-Cash</h2>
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
          title="Speed-n-Cash"
          description="Speed-n-Cash — pick the Blue or Orange supercar (or both), watch their multipliers race down the night highway, and withdraw before getting busted."
          coverSrc="/games/speed-n-cash.jpg"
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

  /* ================= STAGE 2: NITRO BOTTLE SPLASH LOADER (00:07–00:11) ================= */
  if (stage === "loading") {
    return (
      <div
        className={cn(
          fullscreen
            ? "fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#0D0A14] text-white"
            : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col bg-[#0D0A14] text-white lg:static lg:z-auto lg:block lg:h-auto lg:bg-transparent"
        )}
      >
        <div
          className={cn(
            "flex flex-1 flex-col",
            !fullscreen && "lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.07] lg:bg-[#0D0A14]"
          )}
        >
          {renderDesktopUtilityBar()}

          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-between bg-[#0D0A14] px-6 py-12 text-white",
              !fullscreen && "lg:h-[580px] lg:flex-none lg:justify-center lg:gap-10"
            )}
          >
            <img src="/brand/1win-logo.png" alt="1win" className="h-7 w-auto opacity-85" />

            <div className="flex flex-col items-center">
              <NitroBottleSvg className="h-40 w-40 drop-shadow-[0_12px_32px_rgba(37,99,235,0.45)]" />
              <div className="-mt-3">
                <SpeedNCashLogo size="lg" />
              </div>
            </div>

            <div className="w-full max-w-[300px] space-y-2 text-center">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="block h-full w-full origin-left rounded-full bg-[#1D85FF]"
                  style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, loadPct / 100))})` }}
                />
              </div>
              <p className="text-[13px] font-semibold text-[#C8CDD8] tabular-nums">{loadPct}%</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ================= STAGE 3: LIVE DUAL-LANE SPEED & CASH SCREEN (00:12–00:55) ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#0D0E13] text-white"
          : "fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden bg-[#0D0E13] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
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
                if (bluePanel.status === "racing" || orangePanel.status === "racing") return;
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
            aria-label="Bookmark Speed-n-Cash"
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

      {/* Main Dark Highway Canvas (Mobile stacked + Desktop 3-column theater matching screenshot!) */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-[#0D0E13] lg:flex lg:overflow-hidden",
          !fullscreen
            ? "lg:h-[645px] lg:rounded-2xl lg:border lg:border-white/[0.07] lg:shadow-2xl xl:h-[680px]"
            : "lg:h-[calc(100vh-64px)]"
        )}
      >
        {/* LEFT + CENTER WRAPPER */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Desktop In-Game Top Header Bar */}
          <div className="hidden h-12 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#10121B] px-4 lg:flex">
            <SpeedNCashLogo size="sm" />

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#171A26] px-3 py-1.5 text-xs font-bold text-white tabular-nums ring-1 ring-white/[0.06]">
                <Wallet className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>
                  {currency} {balanceParts.whole}
                  <span className="text-[#8B92A3]">{balanceParts.frac}</span>
                </span>
                {playMode === "demo" && (
                  <button
                    type="button"
                    onClick={() => setDemoBalance(cfg.demoStart)}
                    className="ml-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300"
                  >
                    Reset
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="Settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171A26] text-[#9EA4B3] hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </button>

              {!chatOpen && (
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  aria-label="Open chat"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171A26] text-[#9EA4B3] hover:text-white"
                >
                  <MessageSquare className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* 2-Column Desktop Game Body: Left Live Bets + Center Highway & 3-Panel Bet Row */}
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 px-3 py-2.5 pb-5 lg:grid lg:min-h-0 lg:max-w-none lg:flex-1 lg:grid-cols-[240px_1fr] lg:gap-2.5 lg:p-2.5 xl:grid-cols-[256px_1fr]">
            {/* DESKTOP COLUMN 1: Left Live Bets Sidebar */}
            <div className="hidden min-h-0 flex-col rounded-2xl bg-[#11131D] p-3 ring-1 ring-white/[0.06] lg:flex">
              <div className="grid shrink-0 grid-cols-3 rounded-xl bg-[#0B0C12] p-1">
                {(["all", "my", "top"] as const).map((t) => (
                  <button
                    key={`sc-ft-${t}`}
                    type="button"
                    onClick={() => setFeedTab(t)}
                    className={cn(
                      "rounded-lg py-1.5 text-[12px] font-semibold capitalize transition",
                      feedTab === t
                        ? "bg-[#222638] text-white"
                        : "text-[#7A8090] hover:text-white"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 mb-2 flex shrink-0 items-center justify-between px-1">
                <div>
                  <p className="text-[10.5px] text-[#7A8090]">Total bets:</p>
                  <p className="text-[14px] leading-tight font-bold text-white tabular-nums">
                    {betsCount}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#1A1D2B] px-2.5 py-1 text-[11px] font-medium text-[#A8AEBE]">
                  <Clock className="h-3 w-3 text-[#60A5FA]" />
                  Pre-round
                </span>
              </div>

              <div className="grid shrink-0 grid-cols-[1.2fr_0.7fr_0.9fr] px-2 pb-1.5 text-[10.5px] text-[#7A8090]">
                <span>Name / Bet {currency}</span>
                <span className="text-center">Multiplier</span>
                <span className="text-right">Win {currency}</span>
              </div>

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                {[
                  { id: "r1", init: "R*", name: "R**7", bet: "16.9K", mult: "--", win: "--", bg: "#E11D48" },
                  { id: "r2", init: "S*", name: "S**6", bet: "5.77K", mult: "--", win: "--", bg: "#7C3AED" },
                  { id: "r3", init: "M*", name: "M**8", bet: "530.18", mult: "x1.88", win: "996.74", bg: "#64748B" },
                  { id: "r4", init: "J*", name: "J**L", bet: "306.94", mult: "x2.12", win: "650.71", bg: "#22C55E" },
                  { id: "r5", init: "D*", name: "D**5", bet: "1.50K", mult: "x3.54", win: "5.31K", bg: "#2563EB" },
                  { id: "r6", init: "K*", name: "K**9", bet: "2.00K", mult: "--", win: "--", bg: "#F59E0B" },
                ].map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[1.2fr_0.7fr_0.9fr] items-center rounded-xl bg-[#181B29] px-2 py-2 text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                        style={{ backgroundColor: row.bg }}
                      >
                        {row.init}
                      </span>
                      <div className="min-w-0 leading-tight">
                        <p className="truncate font-semibold text-white">{row.name}</p>
                        <p className="text-[10px] text-[#9EA4B3] tabular-nums">{row.bet}</p>
                      </div>
                    </div>
                    <span className="text-center font-bold text-[#9EA4B3] tabular-nums">
                      {row.mult}
                    </span>
                    <span className="text-right font-bold text-[#34D399] tabular-nums">
                      {row.win}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* COLUMN 2 (Shared Mobile Stack + Desktop Center Highway) */}
            <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
              {/* Mobile In-Game Top Header: Wallet Balance | SPEED & CASH | ? & Gear */}
              <div className="flex items-center justify-between gap-2 lg:hidden">
                <div className="inline-flex min-w-0 items-center gap-1.5">
                  <Wallet className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                  <span className="truncate text-[13px] font-bold tabular-nums">
                    <span className="mr-1 font-medium text-[#8B92A3]">{currency}</span>
                    <span className="text-white">{balanceParts.whole}</span>
                    <span className="text-[#8B92A3]">{balanceParts.frac}</span>
                  </span>
                </div>

                <SpeedNCashLogo size="sm" />

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRulesOpen(true)}
                    aria-label="How to play Speed & Cash"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A1C26] text-[#9EA4B3] transition hover:text-white"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Unmute sound" : "Mute sound"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A1C26] text-[#9EA4B3] transition hover:text-white"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Desktop Top Multiplier History Strip (above Highway, exact match to screenshot) */}
              <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
                <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
                  {history.slice(0, 14).map((item) => (
                    <span
                      key={`sc-dh-${item.id}`}
                      className={cn(
                        "shrink-0 rounded-[7px] px-2.5 py-1 text-[11px] font-bold tabular-nums",
                        item.car === "blue"
                          ? "bg-[#173566] text-[#60A5FA]"
                          : "bg-[#4A2511] text-[#FFA654]"
                      )}
                    >
                      {item.mult.toFixed(2)}x
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-label="Toggle round history"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1A1D2B] text-[#FFA654] hover:text-white"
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

          {/* TWO-LANE NIGHT HIGHWAY RACING ARENA (00:12–00:55) */}
          <div className="relative h-[265px] w-full overflow-hidden rounded-[16px] bg-[#0B0C11] ring-1 ring-white/[0.06] lg:min-h-[290px] lg:flex-1">
            {/* Left Blue Aura & Right Orange Aura */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
              style={{
                background:
                  "radial-gradient(ellipse 85% 75% at 32% 52%, rgba(29, 123, 255, 0.22) 0%, rgba(11, 12, 17, 0) 75%)",
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-1/2"
              style={{
                background:
                  "radial-gradient(ellipse 85% 75% at 68% 52%, rgba(255, 122, 24, 0.22) 0%, rgba(11, 12, 17, 0) 75%)",
              }}
            />

            {/* Scrolling Vertical Dashed Highway Center Line */}
            <div
              aria-hidden="true"
              className={cn(
                "snc-road-scroll pointer-events-none absolute top-0 left-1/2 h-[calc(100%+48px)] w-[3px] -translate-x-1/2",
                phase !== "racing" && "snc-road-paused"
              )}
              style={{
                backgroundImage:
                  "repeating-linear-gradient(180deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 22px, transparent 22px, transparent 48px)",
              }}
            />

            {/* Subtle 1W road watermark */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-[32px] font-black tracking-tight text-white/[0.045] italic select-none"
            >
              1W
            </span>

            {/* Floating Win Toast */}
            {winToast && (
              <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#181A24]/95 px-3.5 py-2 shadow-2xl ring-1 ring-white/15 backdrop-blur-xs">
                <div className="leading-tight">
                  <p className="text-[10px] font-medium text-[#9EA4B3]">
                    {winToast.car === "blue" ? "Blue Car" : "Orange Car"} · Cashout
                  </p>
                  <p className="text-[14px] font-extrabold text-white tabular-nums">
                    x{winToast.multiplier.toFixed(2)}
                  </p>
                </div>
                <div
                  className="rounded-xl px-3 py-1 text-center leading-tight"
                  style={{
                    background:
                      winToast.car === "blue"
                        ? "linear-gradient(135deg, #2589FF 0%, #0D6EFD 100%)"
                        : "linear-gradient(135deg, #FF8A2B 0%, #F2650C 100%)",
                  }}
                >
                  <p className="text-[13px] font-bold text-white tabular-nums">
                    {formatAmount(winToast.payout, currency)}
                  </p>
                  <p className="text-[9.5px] font-semibold text-white/90">You Win!</p>
                </div>
              </div>
            )}

            {/* Top Dual Multiplier Readout Row: Blue (Left) | Orange (Right) */}
            <div className="relative z-20 grid grid-cols-2 pt-3.5 text-center">
              <p className="text-[28px] leading-none font-extrabold tracking-tight text-[#2482FF] tabular-nums drop-shadow-[0_2px_12px_rgba(36,130,255,0.45)] lg:text-[36px]">
                x{blueMult.toFixed(2)}
              </p>
              <p className="text-[28px] leading-none font-extrabold tracking-tight text-[#FF7A18] tabular-nums drop-shadow-[0_2px_12px_rgba(255,122,24,0.45)] lg:text-[36px]">
                x{orangeMult.toFixed(2)}
              </p>
            </div>

            {/* Phase A: WAITING FOR THE NEXT ROUND */}
            {phase === "waiting" && (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
                <div className="relative flex h-24 w-24 items-center justify-center">
                  <span
                    className="animate-spin absolute inset-0 rounded-full border-2 border-transparent"
                    style={{
                      borderTopColor: "#2589FF",
                      borderRightColor: "#FF7A18",
                      opacity: 0.75,
                    }}
                  />
                  <p className="w-44 text-[14px] leading-snug font-extrabold tracking-wider text-white uppercase lg:text-[16px]">
                    WAITING FOR THE NEXT ROUND
                  </p>
                </div>
              </div>
            )}

            {/* Phase B & C: RACING / DROVE AWAY */}
            {phase !== "waiting" && (
              <>
                <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-2">
                  {/* LEFT LANE: BLUE SUPERCAR OR BUSTED! */}
                  <div className="relative h-full">
                    {blueBusted ? (
                      <div className="crash-ended-pop flex h-full flex-col items-center justify-center pt-6">
                        <HandcuffsSvg car="blue" className="h-11 w-14 drop-shadow-[0_0_12px_rgba(59,130,246,0.5)]" />
                        <span className="mt-1.5 text-[13px] font-black tracking-widest text-[#3B82F6] uppercase">
                          BUSTED!
                        </span>
                      </div>
                    ) : (
                      <div
                        key={phase === "drove_away" && survivorCar === "blue" ? `blue-away-${roundTick}` : "blue-race"}
                        className={cn(
                          "absolute left-1/2 -translate-x-1/2",
                          phase === "drove_away" && survivorCar === "blue" && "snc-drive-away"
                        )}
                        style={{ top: `${blueTopPct}%` }}
                      >
                        <TopDownSupercarSvg
                          car="blue"
                          racing
                          className="h-[138px] w-[74px] lg:h-[168px] lg:w-[90px]"
                        />
                      </div>
                    )}
                  </div>

                  {/* RIGHT LANE: ORANGE SUPERCAR OR BUSTED! */}
                  <div className="relative h-full">
                    {orangeBusted ? (
                      <div className="crash-ended-pop flex h-full flex-col items-center justify-center pt-6">
                        <HandcuffsSvg car="orange" className="h-11 w-14 drop-shadow-[0_0_12px_rgba(255,122,24,0.5)]" />
                        <span className="mt-1.5 text-[13px] font-black tracking-widest text-[#FF7A18] uppercase">
                          BUSTED!
                        </span>
                      </div>
                    ) : (
                      <div
                        key={phase === "drove_away" && survivorCar === "orange" ? `orange-away-${roundTick}` : "orange-race"}
                        className={cn(
                          "absolute left-1/2 -translate-x-1/2",
                          phase === "drove_away" && survivorCar === "orange" && "snc-drive-away"
                        )}
                        style={{ top: `${orangeTopPct}%` }}
                      >
                        <TopDownSupercarSvg
                          car="orange"
                          racing
                          className="h-[138px] w-[74px] lg:h-[168px] lg:w-[90px]"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Centered DROVE AWAY banner when both cars finish */}
                {phase === "drove_away" && (
                  <div className="crash-ended-pop pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                    <span className="rounded-xl bg-[#0D0E13]/85 px-5 py-2 text-[17px] font-black tracking-[0.14em] text-white uppercase shadow-2xl ring-1 ring-white/10">
                      DROVE AWAY
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mode Toggle Pill (Mobile only) */}
          <div className="flex justify-center lg:hidden">
            <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#14151C] p-1 ring-1 ring-white/[0.06]">
              <span className="rounded-[7px] bg-[#1E2A44] px-4 py-1 text-[12px] font-black tracking-wider text-[#60A5FA] italic">
                CRASH
              </span>
              <span className="px-3 py-1 text-[11px] font-semibold text-[#6F7588]">2-LANE</span>
            </div>
          </div>

          {/* Bet Panels: Mobile 2-col (Blue | Orange), Desktop 3-col (Blue | Orange | Who is going to win? x1.88) */}
          <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-[1fr_1fr_1.45fr]">
            {renderCarBetPanel("blue", bluePanel, setBluePanel, blueMult, blueBusted)}
            {renderCarBetPanel("orange", orangePanel, setOrangePanel, orangeMult, orangeBusted)}

            {/* Desktop 3rd Panel: Who is going to win? x1.88 */}
            <div className="hidden flex-col justify-between rounded-[14px] bg-[#14151C] p-2.5 ring-1 ring-white/[0.06] lg:flex">
              <div className="text-center text-xs font-bold text-white">
                Who is going to win?{" "}
                <span className="text-[#3B82F6]">x1.88</span>
              </div>

              <div className="mt-2 grid grid-cols-2 rounded-lg bg-[#0D0E14] p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setWinnerPick("blue")}
                  className={cn(
                    "rounded-md py-1.5 transition",
                    winnerPick === "blue"
                      ? "bg-[#1A2D52] text-[#60A5FA]"
                      : "text-[#7A8090] hover:text-white"
                  )}
                >
                  Blue
                </button>
                <button
                  type="button"
                  onClick={() => setWinnerPick("orange")}
                  className={cn(
                    "rounded-md py-1.5 transition",
                    winnerPick === "orange"
                      ? "bg-[#4A2511] text-[#FFA654]"
                      : "text-[#7A8090] hover:text-white"
                  )}
                >
                  Orange
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between rounded-lg bg-[#0D0E14] px-2 py-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setWinnerStake((s) => Math.max(cfg.min, s - cfg.step))}
                  className="rounded bg-[#1B1E2B] px-2 py-1 text-[11px] text-[#60A5FA] hover:bg-[#252A3D]"
                >
                  -{cfg.step}
                </button>
                <span className="text-white tabular-nums">
                  {currency} {winnerStake.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => setWinnerStake((s) => Math.min(cfg.max, s + cfg.step))}
                  className="rounded bg-[#1B1E2B] px-2 py-1 text-[11px] text-[#60A5FA] hover:bg-[#252A3D]"
                >
                  +{cfg.step}
                </button>
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (winnerPick === "blue") {
                      setBluePanel((p) => ({ ...p, stake: winnerStake }));
                      void placeCarBet("blue");
                    } else {
                      setOrangePanel((p) => ({ ...p, stake: winnerStake }));
                      void placeCarBet("orange");
                    }
                  }}
                  className={cn(
                    "flex h-11 flex-1 items-center justify-center rounded-xl text-sm font-black text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]",
                    winnerPick === "blue"
                      ? "bg-[#0075FF] shadow-[#0075FF]/30"
                      : "bg-gradient-to-r from-[#FF7A18] to-[#FF9F2E] shadow-orange-500/30"
                  )}
                >
                  BET
                </button>
                <span className="flex h-11 items-center justify-center rounded-xl bg-[#1A1D2B] px-2.5 text-[11px] font-bold text-[#60A5FA]">
                  Auto
                </span>
              </div>
            </div>
          </div>

          {/* Bottom History Strip (Mobile only — Desktop shows strip at top) */}
          <div className="flex items-center gap-2 rounded-[12px] bg-[#14151C] px-3 py-2 ring-1 ring-white/[0.06] lg:hidden">
            <div className="shrink-0 leading-tight">
              <p className="text-[10px] font-medium text-[#7A8090]">Bets</p>
              <p className="text-[13px] font-bold text-white tabular-nums">{betsCount}</p>
            </div>

            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
              {history.slice(0, 14).map((item) => (
                <span
                  key={item.id}
                  className={cn(
                    "shrink-0 rounded-[7px] px-2.5 py-1 text-[11.5px] font-bold tabular-nums",
                    item.car === "blue"
                      ? "bg-[#173566] text-[#60A5FA]"
                      : "bg-[#4A2511] text-[#FFA654]"
                  )}
                >
                  {item.mult.toFixed(2)}x
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle round history"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E202B] text-[#9EA4B3] transition hover:text-white"
            >
              <Clock className="h-4 w-4" />
            </button>
          </div>

          {historyOpen && (
            <div className="rounded-[12px] bg-[#14151C] p-3 ring-1 ring-white/[0.06]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-white">Recent Rounds</span>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="text-[#8B92A3] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {history.map((item) => (
                  <span
                    key={`exp-${item.id}`}
                    className={cn(
                      "rounded-[7px] px-2.5 py-1 text-[11.5px] font-bold tabular-nums",
                      item.car === "blue"
                        ? "bg-[#173566] text-[#60A5FA]"
                        : "bg-[#4A2511] text-[#FFA654]"
                    )}
                  >
                    {item.car === "blue" ? "Blue" : "Orange"} {item.mult.toFixed(2)}x
                  </span>
                ))}
              </div>
            </div>
          )}
            </div>
          </div>
        </div>

        {/* DESKTOP COLUMN 3: Right Docked Collapsible Live Chat Panel */}
        {chatOpen && (
          <div className="hidden w-[228px] shrink-0 flex-col border-l border-white/[0.06] bg-[#0E111B] lg:flex xl:w-[244px]">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-[#FF7A18] shadow-[0_0_8px_#FF7A18]" />
                  <span>61</span>
                </div>
                <p className="text-[10px] font-medium text-[#7A8090]">Players Online</p>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Collapse chat"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1A1D2B] text-[#60A5FA] hover:bg-[#23273A]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Bottom-anchored chat feed */}
            <div className="min-h-0 flex-1 flex flex-col justify-end space-y-2 overflow-y-auto px-2.5 py-3">
              {chatMessages.map((msg) => (
                <div key={msg.id} className="flex items-center gap-2 text-[11px]">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                    style={{ backgroundColor: msg.color }}
                  >
                    {msg.user.slice(0, 2)}
                  </span>
                  <p className="min-w-0 truncate text-[#C8CDD8]">
                    <span className="mr-1 font-bold text-[#8B92A3]">{msg.user}:</span>
                    <span className="text-white">{msg.text}</span>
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
                    id: `sc-u-${Date.now()}`,
                    user: user?.username?.slice(0, 4) ?? "You",
                    text: trimmed,
                    color: "#0075FF",
                  },
                ]);
                setChatInput("");
              }}
              className="shrink-0 border-t border-white/[0.06] bg-[#0B0D14] p-2.5"
            >
              <div className="flex items-center gap-1.5 rounded-lg bg-[#151824] px-2.5 py-1.5 ring-1 ring-white/[0.06]">
                <input
                  type="text"
                  maxLength={160}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Enter a message"
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder-[#686E80] outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="text-[#60A5FA] hover:text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-0.5 text-[10px] text-[#686E80]">
                <span className="inline-flex items-center gap-1.5">
                  <Smile className="h-3.5 w-3.5" />
                  <span className="rounded bg-[#1A1D2B] px-1 py-0.5 font-bold text-[#8B92A3]">
                    GIF
                  </span>
                </span>
                <span>160 characters</span>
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
              src="/games/speed-n-cash.jpg"
              alt="Speed-n-Cash"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Speed-n-Cash</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Speed&apos;n Cash by 1win Games: Play Online at 1win
            </p>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#14151C] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">How to play Speed &amp; Cash</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="text-[#8B92A3] hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#C8CDD8]">
              <li>1. Place a bet on the <strong className="text-[#60A5FA]">Blue Car</strong>, the <strong className="text-[#FFA654]">Orange Car</strong>, or both before the round starts.</li>
              <li>2. Both supercars race independently with their own live multipliers.</li>
              <li>3. Tap <strong>Withdraw</strong> on your car before it gets <strong>BUSTED!</strong> or drives away to lock in your winnings.</li>
              <li>4. Use <strong>Auto</strong> and the target multiplier (e.g. <strong>x2.00</strong>) for automatic betting and cashouts.</li>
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
