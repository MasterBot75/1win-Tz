"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  HelpCircle,
  Info,
  LayoutGrid,
  Maximize2,
  Menu,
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
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import {
  cn,
  getCurrencyPrefix,
  getCurrencyShortBadge,
  normalizeCurrency,
  type SupportedCurrency,
} from "@/lib/utils";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";

interface LuckyJetGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type RoundPhase = "waiting" | "flying" | "flew_away";

interface PanelState {
  stake: number;
  autoBet: boolean;
  autoWithdraw: boolean;
  autoTarget: number;
  status: "idle" | "queued" | "flying" | "cashed_out";
  ticketId: string | null;
  cashedAt: number | null;
  cashedPayout: number | null;
  pendingStake: number;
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

const GROWTH_RATE = 0.068;
const WAIT_DURATION_MS = 5000;
const FLEW_DURATION_MS = 2600;

const CURRENCY_STAKES: Record<
  SupportedCurrency,
  { min: number; max: number; step: number; defaultStake: number; chips: Array<{ label: string; add: number }> }
> = {
  TZS: {
    min: 500,
    max: 5_000_000,
    step: 500,
    defaultStake: 500,
    chips: [
      { label: "+2K", add: 2000 },
      { label: "+10K", add: 10000 },
      { label: "+50K", add: 50000 },
      { label: "+100K", add: 100000 },
    ],
  },
  KES: {
    min: 25,
    max: 250_000,
    step: 25,
    defaultStake: 50,
    chips: [
      { label: "+50", add: 50 },
      { label: "+200", add: 200 },
      { label: "+1K", add: 1000 },
      { label: "+5K", add: 5000 },
    ],
  },
  UGX: {
    min: 1000,
    max: 7_000_000,
    step: 1000,
    defaultStake: 1000,
    chips: [
      { label: "+2K", add: 2000 },
      { label: "+10K", add: 10000 },
      { label: "+50K", add: 50000 },
      { label: "+100K", add: 100000 },
    ],
  },
};

const FEED_COLORS = [
  "bg-[#9B4DCA]",
  "bg-[#D97706]",
  "bg-[#2563EB]",
  "bg-[#059669]",
  "bg-[#E11D48]",
  "bg-[#0891B2]",
  "bg-[#7C3AED]",
];

const INITIAL_HISTORY = [2.8, 1.22, 2.11, 1.16, 1.45, 12.67, 1.94, 3.42, 1.08, 4.15, 2.35, 1.62];

function generateClientCrash(): number {
  const r = Math.random();
  if (r < 0.03) return 1.0;
  return Math.min(80, Math.max(1.01, Math.floor((0.97 / (1 - r)) * 100) / 100));
}

function formatAmount(amount: number, currency: SupportedCurrency): string {
  return `${getCurrencyPrefix(currency)} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function formatCompactStake(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}K`;
  return val.toFixed(0);
}

function historyPillClass(val: number): string {
  if (val >= 10) return "bg-[#E29F0D] text-white";
  if (val >= 2) return "bg-[#7A3FE6] text-white";
  return "bg-[#2C68E5] text-white";
}

/** Animated Lucky Joe sprite using custom transparent PNG + live jetpack plasma, embers & speed streaks */
function LuckyJetPilotSprite({
  className,
  flying = true,
  bursting = false,
  splash = false,
}: {
  className?: string;
  flying?: boolean;
  bursting?: boolean;
  splash?: boolean;
}) {
  return (
    <div className={cn("relative select-none", flying && !bursting && "lj-joe-hover", className)}>
      {/* Speed streaks during active flight */}
      {flying && !splash && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
          <span className="rq-speed-streak absolute top-[18%] left-[64%] h-[1.5px] w-9 rounded-full bg-gradient-to-l from-[#C4B5FD]/85 to-transparent" />
          <span
            className="rq-speed-streak absolute top-[62%] left-[76%] h-[1.5px] w-7 rounded-full bg-gradient-to-l from-[#FDE047]/80 to-transparent"
            style={{ animationDelay: "210ms" }}
          />
          <span
            className="rq-speed-streak absolute top-[38%] left-[84%] h-[1px] w-8 rounded-full bg-gradient-to-l from-white/75 to-transparent"
            style={{ animationDelay: "360ms" }}
          />
        </div>
      )}

      {/* Roaring jetpack plasma glow & shooting embers behind bottom-left exhaust */}
      {flying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[12%] left-[16%] h-12 w-12"
        >
          <span
            className="rq-engine-flicker absolute top-1/2 left-1/2 h-10 w-14 rounded-full blur-[7px]"
            style={{
              background:
                "radial-gradient(ellipse at 68% 50%, rgba(255,250,205,0.95) 0%, rgba(251,191,36,0.88) 38%, rgba(249,115,22,0.58) 70%, rgba(124,58,237,0) 100%)",
            }}
          />
          {!splash && (
            <>
              <span className="rq-spark-1 absolute top-[34%] left-[38%] h-1.5 w-1.5 rounded-full bg-[#FEF08A] shadow-[0_0_6px_#FACC15]" />
              <span className="rq-spark-2 absolute top-[52%] left-[22%] h-1 w-1 rounded-full bg-[#FDBA74] shadow-[0_0_5px_#F97316]" />
              <span className="rq-spark-3 absolute top-[24%] left-[44%] h-1.5 w-1.5 rounded-full bg-[#DDD6FE] shadow-[0_0_6px_#A78BFA]" />
              <span className="rq-spark-4 absolute top-[58%] left-[36%] h-1 w-1 rounded-full bg-[#FDE047] shadow-[0_0_5px_#FB923C]" />
            </>
          )}
        </div>
      )}

      {/* Custom high-res transparent Lucky Joe PNG */}
      <img
        src="/games/lucky-jet-joe.png"
        alt="Lucky Joe"
        draggable={false}
        loading="eager"
        decoding="async"
        className={cn(
          "relative z-10 h-full w-full object-contain transition-transform duration-150",
          bursting
            ? "brightness-115 drop-shadow-[0_10px_24px_rgba(167,139,250,0.8)]"
            : "drop-shadow-[0_10px_20px_rgba(109,40,217,0.55)]"
        )}
      />
    </div>
  );
}

function generateRoundFeed(currency: SupportedCurrency, userEntry?: LiveFeedBet | null): LiveFeedBet[] {
  const letters = ["O", "T", "R", "S", "C", "P", "A", "M", "F", "G", "H", "D", "K", "L"];
  const mult = currency === "KES" ? 1 : currency === "UGX" ? 30 : 20;
  const rows: LiveFeedBet[] = [];
  if (userEntry) rows.push(userEntry);
  for (let i = 0; i < 12; i++) {
    const ch = letters[(i * 3 + Math.floor(Math.random() * 5)) % letters.length];
    const tail = Math.floor(Math.random() * 9);
    const base = [150, 250, 500, 1000, 2500, 5000, 12000][i % 7] * mult;
    rows.push({
      id: `bot-${i}-${Date.now()}`,
      name: `${ch}**${tail}`,
      initial: ch,
      color: FEED_COLORS[i % FEED_COLORS.length],
      stake: base,
      multiplier: null,
      win: null,
    });
  }
  return rows;
}

export function LuckyJetGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: LuckyJetGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();

  const currency = normalizeCurrency(user?.wallet.currency);
  const cfg = CURRENCY_STAKES[currency];

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [playMode, setPlayMode] = useState<"real" | "demo">("demo");
  const [fullscreen, setFullscreen] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [muted, setMuted] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [chatOnlineCount, setChatOnlineCount] = useState(2070);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; user: string; text: string; color: string }>
  >([
    { id: "c1", user: "User481", text: "Good luck everyone! 🚀", color: "#38BDF8" },
    { id: "c2", user: "Kamil", text: "Just hit x4.87 on panel 2 🔥", color: "#A78BFA" },
    { id: "c3", user: "DarJet255", text: "Waiting for a big purple round", color: "#34D399" },
    { id: "c4", user: "SimbaWin", text: "AutoWithdrawal 2.00x working clean", color: "#FBBF24" },
    { id: "c5", user: "MwanzaPro", text: "Click on the screen and you will see a big win coming next round!", color: "#F472B6" },
  ]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Live balances (real comes from server API; demo uses virtual balance)
  const [realBalance, setRealBalance] = useState<number>(user?.wallet.balance ?? 0);
  const [demoBalance, setDemoBalance] = useState<number>(
    currency === "KES" ? 5000 : currency === "UGX" ? 150000 : 100000
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (user) setRealBalance(user.wallet.balance);
  }, [user]);

  const activeBalance = playMode === "real" ? realBalance : demoBalance;

  // Game round loop state
  const [phase, setPhase] = useState<RoundPhase>("waiting");
  const [waitRoundId, setWaitRoundId] = useState(0);
  const [multiplier, setMultiplier] = useState(1.0);
  const [flightProgress, setFlightProgress] = useState(0); // 0..1 visual pilot X/Y
  const [crashPoint, setCrashPoint] = useState<number>(2.8);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [feedTab, setFeedTab] = useState<"all" | "my" | "top">("all");
  const [feedRows, setFeedRows] = useState<LiveFeedBet[]>(() => generateRoundFeed(currency));
  const [totalBetsCount, setTotalBetsCount] = useState(124);
  const [myHistory, setMyHistory] = useState<MyRoundRecord[]>([]);

  const makeInitialPanel = useCallback(
    (): PanelState => ({
      stake: cfg.defaultStake,
      autoBet: false,
      autoWithdraw: false,
      autoTarget: 2.0,
      status: "idle",
      ticketId: null,
      cashedAt: null,
      cashedPayout: null,
      pendingStake: 0,
    }),
    [cfg.defaultStake]
  );

  const [panel1, setPanel1] = useState<PanelState>(makeInitialPanel);
  const [panel2, setPanel2] = useState<PanelState>(makeInitialPanel);

  // Refs for fresh values inside 60fps animation frame
  const panel1Ref = useRef(panel1);
  const panel2Ref = useRef(panel2);
  const phaseRef = useRef(phase);
  const crashPointRef = useRef(crashPoint);
  const playModeRef = useRef(playMode);
  const mutedRef = useRef(muted);
  const audioCtxRef = useRef<AudioContext | null>(null);

  panel1Ref.current = panel1;
  panel2Ref.current = panel2;
  phaseRef.current = phase;
  crashPointRef.current = crashPoint;
  playModeRef.current = playMode;
  mutedRef.current = muted;

  const playTone = useCallback((freq: number, dur = 0.12, type: OscillatorType = "sine") => {
    if (mutedRef.current || typeof window === "undefined") return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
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
      // Audio blocked
    }
  }, []);

  // Stage 2 Splash Loader Animation (0% -> 100%)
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
        setTimeout(() => setStage("playing"), 120);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [stage]);

  // Place bet handler (works for Panel 1 or Panel 2)
  const placePanelBet = useCallback(
    async (panelNum: 1 | 2, customStake?: number) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "idle") return;

      const stakeVal = Math.max(cfg.min, Math.min(cfg.max, Math.round(customStake ?? cur.stake)));
      setErrorBanner(null);

      if (playModeRef.current === "demo") {
        if (demoBalance < stakeVal) {
          setErrorBanner("Insufficient demo balance — switching to fresh credits.");
          setDemoBalance(currency === "KES" ? 5000 : currency === "UGX" ? 150000 : 100000);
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

      // Real mode -> atomic PostgreSQL wallet debit via /api/casino/lucky-jet
      try {
        const res = await fetch("/api/casino/lucky-jet", {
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
    [cfg.min, cfg.max, currency, demoBalance, playTone, refreshUser]
  );

  // Cancel queued bet before takeoff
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
        const res = await fetch("/api/casino/lucky-jet", {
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

  // Cashout active flying bet immediately
  const cashoutPanel = useCallback(
    async (panelNum: 1 | 2, atMultiplier: number) => {
      const cur = panelNum === 1 ? panel1Ref.current : panel2Ref.current;
      const setPanel = panelNum === 1 ? setPanel1 : setPanel2;
      if (cur.status !== "flying" || phaseRef.current !== "flying") return;

      const mult = Math.max(1.01, Math.floor(atMultiplier * 100) / 100);
      const payout = +(cur.pendingStake * mult).toFixed(2);

      // Optimistically mark cashed_out to prevent double clicks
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
        setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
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
        const res = await fetch("/api/casino/lucky-jet", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "cashout",
            ticketId: cur.ticketId,
            multiplier: mult,
          }),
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
        setTimeout(() => setWinToast((t) => (t?.id === toastId ? null : t)), 3200);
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
        setErrorBanner("Network error during cashout.");
      }
    },
    [playTone, refreshUser]
  );

  // Continuous 3-Phase Lucky Jet Round Engine (Waiting -> Flying -> Flew Away)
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
      setFlightProgress(0);

      // Prepare fresh crash point for this round (overridden by server if a real bet is placed)
      const nextCrash = generateClientCrash();
      setCrashPoint(nextCrash);
      crashPointRef.current = nextCrash;
      setTotalBetsCount(110 + Math.floor(Math.random() * 95));

      // Trigger Autobet on panels where Autobet is enabled
      autobetTimer = setTimeout(() => {
        if (cancelled) return;
        if (panel1Ref.current.autoBet && panel1Ref.current.status === "idle") {
          void placePanelBet(1);
        }
        if (panel2Ref.current.autoBet && panel2Ref.current.status === "idle") {
          void placePanelBet(2);
        }
      }, 350);

      const waitStart = performance.now();
      const tickWait = (now: number) => {
        if (cancelled) return;
        const elapsed = now - waitStart;
        if (elapsed < WAIT_DURATION_MS) {
          rafId = requestAnimationFrame(tickWait);
        } else {
          void startFlightPhase();
        }
      };
      rafId = requestAnimationFrame(tickWait);
    };

    const startFlightPhase = async () => {
      if (cancelled) return;

      // Transition any queued tickets into flying
      const queuedIds: string[] = [];
      if (panel1Ref.current.status === "queued") {
        if (panel1Ref.current.ticketId) queuedIds.push(panel1Ref.current.ticketId);
        setPanel1((p) => ({ ...p, status: "flying" }));
      }
      if (panel2Ref.current.status === "queued") {
        if (panel2Ref.current.ticketId) queuedIds.push(panel2Ref.current.ticketId);
        setPanel2((p) => ({ ...p, status: "flying" }));
      }

      // Notify server of exact takeoff timestamp for real-money tickets
      if (playModeRef.current === "real" && queuedIds.length > 0) {
        try {
          const res = await fetch("/api/casino/lucky-jet", {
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

      // Populate live feed with user's active bet on top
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
              color: "bg-[#9B4DCA]",
              stake: userStake,
              multiplier: null,
              win: null,
              isUser: true,
            }
          : null;
      setFeedRows(generateRoundFeed(currency, userRow));

      setPhase("flying");
      phaseRef.current = "flying";
      playTone(320, 0.16, "sawtooth");

      const flightStart = performance.now();
      const targetCrash = crashPointRef.current;

      const tickFly = (now: number) => {
        if (cancelled) return;
        const elapsedSec = (now - flightStart) / 1000;
        const liveMult = Math.floor(Math.exp(GROWTH_RATE * elapsedSec) * 100) / 100;
        const visualP = Math.min(1, 1 - Math.exp(-elapsedSec * 0.22));

        if (liveMult >= targetCrash) {
          setMultiplier(targetCrash);
          setFlightProgress(1);
          void handleFlewAway(targetCrash);
          return;
        }

        setMultiplier(liveMult);
        setFlightProgress(visualP);

        // Auto-withdrawal check for Panel 1 & Panel 2
        if (
          panel1Ref.current.status === "flying" &&
          panel1Ref.current.autoWithdraw &&
          liveMult >= panel1Ref.current.autoTarget
        ) {
          void cashoutPanel(1, panel1Ref.current.autoTarget);
        }
        if (
          panel2Ref.current.status === "flying" &&
          panel2Ref.current.autoWithdraw &&
          liveMult >= panel2Ref.current.autoTarget
        ) {
          void cashoutPanel(2, panel2Ref.current.autoTarget);
        }

        rafId = requestAnimationFrame(tickFly);
      };
      rafId = requestAnimationFrame(tickFly);
    };

    const handleFlewAway = async (finalCrash: number) => {
      if (cancelled) return;
      setPhase("flew_away");
      phaseRef.current = "flew_away";
      playTone(180, 0.28, "sawtooth");
      setHistory((prev) => [finalCrash, ...prev.slice(0, 19)]);

      // Record any uncrashed losing tickets & mark idle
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
        void fetch("/api/casino/lucky-jet", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "round_end", ticketIds: lostIds }),
        }).catch(() => {});
      }

      // Reset flying/cashed_out panels to idle (preserve queued bets for next round)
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
  }, [stage, currency, user?.username, placePanelBet, cashoutPanel, playTone]);

  // SVG parabolic curve coordinates for pilot & beam
  const pilotX = 14 + flightProgress * 66; // 14% -> 80%
  const pilotY = 82 - Math.pow(flightProgress, 1.35) * 56; // 82% -> 26%

  const topMultipliers = useMemo(
    () =>
      [...history]
        .sort((a, b) => b - a)
        .slice(0, 10)
        .map((m, idx) => ({
          id: `top-${idx}`,
          name: `Player_${104 + idx * 17}`,
          multiplier: m,
          win: Math.round(cfg.defaultStake * 25 * m),
        })),
    [history, cfg.defaultStake]
  );

  const renderBetPanel = (panelNum: 1 | 2, state: PanelState, setState: React.Dispatch<React.SetStateAction<PanelState>>) => {
    const isQueued = state.status === "queued";
    const isFlying = state.status === "flying";
    const liveCashoutVal = +(state.pendingStake * multiplier).toFixed(2);

    return (
      <div className="rounded-2xl bg-[#1F1A38] p-3 ring-1 ring-white/[0.06]">
        {/* Top Row: Autobet + Autowithdrawal x2.00 */}
        <div className="flex items-center justify-between gap-2 text-[12px] text-[#C8C0EB]">
          <label className="inline-flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={state.autoBet}
              onChange={(e) => setState((p) => ({ ...p, autoBet: e.target.checked }))}
              className="h-4 w-4 rounded border-white/20 bg-[#141026] accent-[#7B3FE4]"
            />
            <span className="font-medium">Autobet</span>
          </label>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={state.autoWithdraw}
                onChange={(e) => setState((p) => ({ ...p, autoWithdraw: e.target.checked }))}
                className="h-4 w-4 rounded border-white/20 bg-[#141026] accent-[#7B3FE4]"
              />
              <span className="font-medium">Autowithdrawal</span>
            </label>

            <div className="flex h-7 w-[68px] items-center rounded-lg bg-[#141026] px-2 ring-1 ring-white/[0.08]">
              <span className="mr-0.5 text-[11px] text-[#9A8FD1]">x</span>
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="100"
                value={state.autoTarget}
                onChange={(e) =>
                  setState((p) => ({
                    ...p,
                    autoTarget: Math.max(1.1, Math.min(100, Number(e.target.value) || 1.1)),
                  }))
                }
                className="w-full bg-transparent text-[12px] font-semibold text-white tabular-nums outline-none"
              />
            </div>
          </div>
        </div>

        {/* Bottom Row: Amount Stepper + Quick Chips | Big Action Button */}
        <div className="mt-2.5 grid grid-cols-[1.08fr_0.92fr] gap-2.5">
          <div className="space-y-1.5">
            <div className="flex h-[42px] items-center justify-between rounded-xl bg-[#141026] px-2 ring-1 ring-white/[0.07]">
              <button
                type="button"
                disabled={state.status !== "idle"}
                onClick={() =>
                  setState((p) => ({ ...p, stake: Math.max(cfg.min, p.stake - cfg.step) }))
                }
                aria-label="Decrease bet"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#241E42] text-white transition hover:bg-[#312959] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <div className="flex min-w-0 items-center justify-center gap-1 px-1">
                <span className="text-[11px] font-medium text-[#9A8FD1]">
                  {getCurrencyPrefix(currency)}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  disabled={state.status !== "idle"}
                  value={state.stake || ""}
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      stake: Math.max(0, Math.min(cfg.max, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-[74px] bg-transparent text-center text-[13.5px] font-bold text-white tabular-nums outline-none disabled:opacity-70"
                />
              </div>

              <button
                type="button"
                disabled={state.status !== "idle"}
                onClick={() =>
                  setState((p) => ({ ...p, stake: Math.min(cfg.max, p.stake + cfg.step) }))
                }
                aria-label="Increase bet"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#241E42] text-white transition hover:bg-[#312959] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 4 Quick Chips */}
            <div className="grid grid-cols-4 gap-1">
              {cfg.chips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={state.status !== "idle"}
                  onClick={() =>
                    setState((p) => ({
                      ...p,
                      stake: Math.min(cfg.max, p.stake + chip.add),
                    }))
                  }
                  className="rounded-lg bg-[#2A2449] py-1 text-[10.5px] font-medium text-[#C8C0EB] tabular-nums transition hover:bg-[#393163] hover:text-white disabled:opacity-40"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Dynamic Action Button: BET (purple) / CANCEL (red) / WAITING (slate) / WITHDRAW (orange) */}
          {isFlying ? (
            <button
              type="button"
              onClick={() => void cashoutPanel(panelNum, multiplier)}
              className="flex h-full min-h-[70px] flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#F59E0B] to-[#D97706] px-2 text-white transition hover:brightness-110 active:scale-[0.98]"
            >
              <span className="text-[13px] font-bold leading-tight tabular-nums">
                {formatAmount(liveCashoutVal, currency)}
              </span>
              <span className="mt-0.5 text-[14px] font-bold tracking-wider uppercase">
                WITHDRAW
              </span>
            </button>
          ) : isQueued ? (
            <button
              type="button"
              onClick={() => void cancelPanelBet(panelNum)}
              className={cn(
                "flex h-full min-h-[70px] flex-col items-center justify-center rounded-xl px-2 text-white transition active:scale-[0.98]",
                phase === "waiting"
                  ? "bg-[#2D274D] text-[#DCD6FA] ring-1 ring-white/10 hover:bg-[#3A3361]"
                  : "bg-gradient-to-b from-[#F44E6B] to-[#D83453] hover:brightness-110"
              )}
            >
              <span className="text-[14px] font-bold tracking-wider uppercase">
                {phase === "waiting" ? "WAITING" : "CANCEL"}
              </span>
              {phase !== "waiting" && (
                <span className="mt-0.5 text-[10px] font-medium text-white/85">
                  Next round
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={state.status === "cashed_out"}
              onClick={() => void placePanelBet(panelNum)}
              className="flex h-full min-h-[70px] flex-col items-center justify-center rounded-xl bg-gradient-to-b from-[#9461FF] to-[#6B35E8] px-2 text-white transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              <span className="text-[17px] font-bold tracking-wider uppercase">
                {state.status === "cashed_out" ? "WON!" : "BET"}
              </span>
              {phase === "flying" && state.status === "idle" && (
                <span className="mt-0.5 text-[10px] font-medium text-white/80">Next round</span>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  const handleShareGame = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/casino?launch=1wintz-jet-xpress`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleDemoSwitch = () => {
    if (playMode === "demo") {
      if (!user) {
        onClose();
        openAuthModal("login");
        return;
      }
      setPlayMode("real");
    } else {
      setPlayMode("demo");
    }
  };

  /** Desktop Top Theater Utility Bar (< Back | Demo mode toggle | Share / Bookmark / Fullscreen) */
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
            onClick={handleToggleDemoSwitch}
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
          aria-label="Share Lucky Jet"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] transition hover:bg-[#173446] hover:text-white"
        >
          {copiedShare ? <Check className="h-3.5 w-3.5 text-[#1ED760]" /> : <Share2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label="Bookmark Lucky Jet"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] transition hover:bg-[#173446] hover:text-white"
        >
          <Bookmark className={cn("h-3.5 w-3.5", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#CBE0EC] ring-1 ring-white/[0.06] transition hover:bg-[#173446] hover:text-white"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  /** Desktop Bottom Game Info Footer (Exact Lucky Jet thumbnail + title + 1win Games) */
  const renderDesktopFooter = () =>
    !fullscreen ? (
      <div className="mt-3.5 hidden items-center gap-3.5 px-1 lg:flex">
        <div className="h-[62px] w-[50px] shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
          <img src="/games/lucky-jet.jpg" alt="Lucky Jet" className="h-full w-full object-cover" />
        </div>
        <div>
          <h2 className="text-[22px] leading-tight font-bold tracking-tight text-white">
            Lucky Jet
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[#8BA7B8]">
            <span className="inline-flex items-center justify-center rounded bg-[#143040] px-1 py-0.5 text-[9px] font-bold text-white italic">
              1w
            </span>
            <span>1win Games</span>
          </p>
        </div>
      </div>
    ) : null;

  /** Shared Flight Arena Canvas (used in both desktop right stage & mobile top stage) */
  const renderFlightArena = (isDesktop: boolean) => (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#16112B] via-[#1C1638] to-[#17122D] ring-1 ring-white/[0.07]",
        isDesktop ? "min-h-[295px] flex-1" : "h-[230px] min-h-[230px] shrink-0"
      )}
    >
      {/* Subtle starry backdrop & cloud horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "radial-gradient(1.5px 1.5px at 14% 22%, #fff 50%, transparent 100%), radial-gradient(1.5px 1.5px at 38% 18%, #C4B5FD 50%, transparent 100%), radial-gradient(1px 1px at 66% 28%, #fff 50%, transparent 100%), radial-gradient(1.5px 1.5px at 84% 16%, #A78BFA 50%, transparent 100%), radial-gradient(1px 1px at 26% 52%, #fff 50%, transparent 100%), radial-gradient(1px 1px at 78% 58%, #C4B5FD 50%, transparent 100%)",
        }}
      />
      {/* Parallax scrolling dark violet clouds during flight */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute right-0 bottom-0 left-0 flex w-[200%] opacity-45",
          isDesktop ? "h-20" : "h-12",
          phase === "flying" && "lj-clouds-scroll"
        )}
      >
        {[0, 1].map((dup) => (
          <svg
            key={dup}
            viewBox="0 0 400 60"
            preserveAspectRatio="none"
            className="h-full w-1/2 shrink-0"
          >
            <path
              d="M0 40 Q30 15 65 32 T135 28 T210 34 T285 22 T355 30 T400 24 L400 60 L0 60 Z"
              fill="#2B2252"
            />
          </svg>
        ))}
      </div>

      {/* Floating Win Toast */}
      {winToast && (
        <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#1A1533]/95 px-3.5 py-2 ring-1 ring-[#7B3FE4]/60 backdrop-blur-xs">
          <div className="text-left leading-tight">
            <p className="text-[10.5px] text-[#B8B0DC]">Withdrawal at</p>
            <p className="text-[14px] font-bold text-white tabular-nums">
              x{winToast.multiplier.toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl bg-gradient-to-r from-[#5B35D5] to-[#7B3FE4] px-3 py-1 text-center leading-tight">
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
          <div
            className={cn(
              "mb-3 flex items-center justify-center rounded-full border-2 border-[#7B3FE4]/50 bg-[#7B3FE4]/15",
              isDesktop ? "h-16 w-16" : "h-14 w-14"
            )}
          >
            <span
              className={cn(
                "animate-spin rounded-full border-2 border-[#A78BFA] border-t-transparent",
                isDesktop ? "h-8 w-8" : "h-7 w-7"
              )}
            />
          </div>
          <p
            className={cn(
              "font-bold tracking-wider text-white uppercase",
              isDesktop ? "text-[18px]" : "text-[14px]"
            )}
          >
            WAITING FOR THE NEXT ROUND
          </p>
          <div
            className={cn(
              "mt-3.5 h-1.5 overflow-hidden rounded-full bg-white/15",
              isDesktop ? "w-64" : "w-48"
            )}
          >
            <div
              key={`${isDesktop ? "d" : "m"}-wait-${waitRoundId}`}
              className="lucky-jet-countdown-bar rounded-full"
              style={{ animationDuration: `${WAIT_DURATION_MS}ms` }}
            />
          </div>
          {/* Preload Lucky Joe PNG during waiting so takeoff has zero flash */}
          <img
            src="/games/lucky-jet-joe.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute h-0 w-0 opacity-0"
          />
        </div>
      )}

      {/* Phase B & C: FLYING / FLEW AWAY */}
      {phase !== "waiting" && (
        <>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id={isDesktop ? "ljCurveFillDesktop" : "ljCurveFillMobile"} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7B3FE4" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#7B3FE4" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path
              d={`M 0 98 Q ${pilotX * 0.55} 96 ${pilotX} ${pilotY} L ${pilotX} 100 L 0 100 Z`}
              fill={`url(#${isDesktop ? "ljCurveFillDesktop" : "ljCurveFillMobile"})`}
            />
            <path
              d={`M 0 98 Q ${pilotX * 0.55} 96 ${pilotX} ${pilotY}`}
              fill="none"
              stroke="#9D7BFF"
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Animated Lucky Joe Pilot — Custom PNG with takeoff pitch, cruising hover, live jetpack glow & diagonal fly-away burst */}
          <div
            key={phase === "flew_away" ? `lj-burst-${waitRoundId}` : "lj-fly"}
            style={{
              left: `${pilotX}%`,
              top: `${pilotY}%`,
              transform:
                phase === "flew_away"
                  ? undefined
                  : `translate(-50%, -52%) scale(${(0.82 + Math.min(1, flightProgress / 0.35) * 0.18).toFixed(3)}) rotate(${(-9 * (1 - Math.min(1, flightProgress / 0.35))).toFixed(2)}deg)`,
            }}
            className={cn(
              "pointer-events-none absolute z-10",
              isDesktop ? "h-[126px] w-[114px] xl:h-[144px] xl:w-[130px]" : "h-[88px] w-[80px]",
              phase === "flew_away" && "lj-fly-away-burst"
            )}
          >
            <LuckyJetPilotSprite className="h-full w-full" flying bursting={phase === "flew_away"} />
          </div>

          {/* Huge Centered Multiplier */}
          <div className="relative z-20 flex h-full flex-col items-center justify-center text-center">
            <p
              className={cn(
                "leading-none font-bold tracking-tight tabular-nums",
                isDesktop ? "text-[62px] xl:text-[72px]" : "text-[44px]",
                phase === "flew_away" ? "text-[#9D7BFF]" : "text-white"
              )}
            >
              x{multiplier.toFixed(2)}
            </p>
            {phase === "flew_away" && (
              <p
                className={cn(
                  "mt-2 font-bold tracking-widest text-[#C4B5FD] uppercase",
                  isDesktop ? "text-[18px]" : "text-[14px]"
                )}
              >
                FLEW AWAY
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );

  /** Shared Live Bets Feed (All | My | Top) — fills left sidebar on desktop, sits at bottom on mobile */
  const renderLiveFeed = (isDesktop: boolean) => (
    <div
      className={cn(
        "rounded-2xl bg-[#1A1530] p-3 ring-1 ring-white/[0.06]",
        isDesktop ? "flex min-h-0 flex-col" : "shrink-0"
      )}
    >
      <div className="grid shrink-0 grid-cols-3 rounded-xl bg-[#120E24] p-1">
        {(
          [
            { id: "all", label: "All" },
            { id: "my", label: "My" },
            { id: "top", label: "Top" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFeedTab(t.id)}
            className={cn(
              "rounded-lg py-1.5 text-[12px] font-semibold transition",
              feedTab === t.id
                ? "bg-[#2A2449] text-white"
                : "text-[#8E84B8] hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedTab === "all" && (
        <div className={cn("mt-2.5", isDesktop && "flex min-h-0 flex-1 flex-col")}>
          <div className="mb-2 flex shrink-0 items-center justify-between px-1">
            <div>
              <p className="text-[10.5px] text-[#8E84B8]">Total bets</p>
              <p className="text-[14px] leading-tight font-bold text-white tabular-nums">
                {totalBetsCount}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#241E42] px-2.5 py-1 text-[11px] font-medium text-[#C8C0EB]">
              <Clock className="h-3 w-3 text-[#9A8FD1]" />
              Pre-round
            </span>
          </div>
          <div className="grid shrink-0 grid-cols-[1.2fr_0.8fr_1fr] px-2 pb-1.5 text-[10.5px] text-[#8E84B8]">
            <span>Name / Bet {currency}</span>
            <span className="text-center">Multiplier</span>
            <span className="text-right">Win {currency}</span>
          </div>
          <div
            className={cn(
              "space-y-1 overflow-y-auto pr-0.5",
              isDesktop ? "min-h-0 flex-1" : "max-h-[220px]"
            )}
          >
            {feedRows.map((row) => (
              <div
                key={row.id}
                className={cn(
                  "grid grid-cols-[1.2fr_0.8fr_1fr] items-center rounded-xl px-2.5 py-2 text-[11.5px]",
                  row.isUser
                    ? "bg-[#2C2352] ring-1 ring-[#7B3FE4]/50"
                    : "bg-[#141026]"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold text-white",
                      row.color
                    )}
                  >
                    {row.initial}
                  </span>
                  <div className="min-w-0 leading-tight">
                    <p className="truncate font-semibold text-white">{row.name}</p>
                    <p className="text-[10.5px] text-[#A9A0D6] tabular-nums">
                      {formatCompactStake(row.stake)}
                    </p>
                  </div>
                </div>
                <span className="text-center tabular-nums">
                  {row.multiplier ? (
                    <span className="inline-block rounded-md bg-[#6B35E8] px-1.5 py-0.5 text-[10.5px] font-bold text-white">
                      {row.multiplier.toFixed(2)}x
                    </span>
                  ) : (
                    <span className="text-[#6F6699]">--</span>
                  )}
                </span>
                <span className="text-right font-semibold text-[#F5D042] tabular-nums">
                  {row.win ? formatCompactStake(row.win) : "--"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {feedTab === "my" && (
        <div className={cn("mt-2.5", isDesktop && "flex min-h-0 flex-1 flex-col")}>
          {myHistory.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8E84B8]">
              Place a bet. Become the top player!
            </p>
          ) : (
            <div
              className={cn(
                "space-y-1.5 overflow-y-auto pr-0.5",
                isDesktop ? "min-h-0 flex-1" : "max-h-[220px]"
              )}
            >
              {myHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl bg-[#141026] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white tabular-nums">
                      {formatAmount(item.stake, currency)}
                    </p>
                    <p className="text-[10.5px] text-[#8E84B8]">
                      {item.time} · Crash {item.crashPoint.toFixed(2)}x
                    </p>
                  </div>
                  <div className="text-right">
                    {item.multiplier ? (
                      <>
                        <span className="rounded bg-[#7B3FE4] px-1.5 py-0.5 text-[10.5px] font-bold text-white tabular-nums">
                          x{item.multiplier.toFixed(2)}
                        </span>
                        <p className="mt-0.5 font-semibold text-[#1ED760] tabular-nums">
                          +{formatAmount(item.win, currency)}
                        </p>
                      </>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#FF5E84]">
                        Flew away
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {feedTab === "top" && (
        <div
          className={cn(
            "mt-2.5 space-y-1.5 overflow-y-auto pr-0.5",
            isDesktop ? "min-h-0 flex-1" : "max-h-[220px]"
          )}
        >
          {topMultipliers.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-xl bg-[#141026] px-3 py-2 text-xs"
            >
              <span className="font-semibold text-white">{t.name}</span>
              <span
                className={cn(
                  "rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums",
                  historyPillClass(t.multiplier)
                )}
              >
                x{t.multiplier.toFixed(2)}
              </span>
              <span className="font-semibold text-[#1ED760] tabular-nums">
                {formatAmount(t.win, currency)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  /* ================= STAGE 1: PRE-LAUNCH LOBBY (Mobile Fullscreen + Desktop Inline Theater) ================= */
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
              aria-label="Share Lucky Jet"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              {copiedShare ? <Check className="h-4 w-4 text-[#1ED760]" /> : <Share2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label="Bookmark Lucky Jet"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] hover:bg-[#173B4F]"
            >
              <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
            </button>
          </div>
        </div>

        {/* Mobile Pre-launch Wrapper */}
        <div className="flex flex-1 flex-col lg:hidden">
          {/* Mobile Pre-launch Content */}
          <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center px-4 pb-10 lg:hidden">
            <div className="relative flex flex-col items-center">
              {/* Draft Grid Background centered behind the Lucky Jet card on every screen height */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[380px] w-[420px] -translate-x-1/2 -translate-y-1/2"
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
                className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[300px] w-[320px] -translate-x-1/2 -translate-y-1/2"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 50% 50%, rgba(102, 146, 174, 0.18) 0%, rgba(8, 25, 34, 0) 68%)",
                }}
              />
              <div className="aspect-[3/4.1] w-[132px] overflow-hidden rounded-2xl ring-1 ring-white/15">
                <img src="/games/lucky-jet.jpg" alt="Lucky Jet" className="h-full w-full object-cover" />
              </div>
            </div>

            <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">Lucky Jet</h2>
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

        {/* Desktop Pre-launch (Exact 1win Blurred Theater) */}
        <DesktopGamePrelaunch
          title="Lucky Jet"
          description="Lucky Jet — watch Lucky Joe take off with his jetpack, climb the multiplier curve, and withdraw before he flies away."
          coverSrc="/games/lucky-jet.jpg"
          currency={currency}
          isDemoMode={playMode === "demo"}
          fullscreen={fullscreen}
          isFavorite={isFavorite}
          copiedShare={copiedShare}
          onBack={onClose}
          onToggleDemo={handleToggleDemoSwitch}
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

  /* ================= STAGE 2: BRANDED SPLASH LOADER (Mobile Fullscreen + Desktop Inline Theater) ================= */
  if (stage === "loading") {
    return (
      <div
        className={cn(
          fullscreen
            ? "fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#110D20] text-white"
            : "fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#110D20] text-white lg:static lg:z-auto lg:block lg:h-auto lg:bg-transparent"
        )}
      >
        <div
          className={cn(
            "flex flex-1 flex-col",
            !fullscreen && "lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.07] lg:bg-[#110D20]"
          )}
        >
          {renderDesktopUtilityBar()}

          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-between bg-[#110D20] px-6 py-10 text-white",
              !fullscreen && "lg:h-[620px] lg:flex-none lg:justify-center lg:gap-8 xl:h-[660px]"
            )}
          >
            <img
              src="/brand/1win-logo.png"
              alt="1win"
              className="h-7 w-auto opacity-45 grayscale"
            />

            <div className="flex flex-col items-center">
              <div className="relative flex h-44 w-44 items-center justify-center rounded-full bg-[#6D28D9]/35">
                <div className="h-36 w-36 rounded-full bg-gradient-to-b from-[#7C3AED] to-[#4C1D95] p-2">
                  <LuckyJetPilotSprite className="h-full w-full" flying splash />
                </div>
              </div>
              <div className="-mt-4 text-center">
                <p className="text-[36px] leading-none font-bold tracking-tight text-[#A78BFA] italic">
                  LUCKY
                </p>
                <p className="text-[38px] leading-none font-bold tracking-tight text-[#F59E0B] italic">
                  JET
                </p>
              </div>
            </div>

            <div className="w-full max-w-[300px] space-y-2 text-center">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="block h-full w-full origin-left rounded-full"
                  style={{
                    backgroundColor: "#F59E0B",
                    backgroundImage: "linear-gradient(90deg, #F59E0B 0%, #FBBF24 100%)",
                    transform: `scaleX(${Math.max(0, Math.min(1, loadPct / 100))})`,
                    willChange: "transform",
                  }}
                />
              </div>
              <p className="text-[13px] font-medium text-[#C8C0EB] tabular-nums">{loadPct}%</p>
            </div>
          </div>
        </div>

        {renderDesktopFooter()}
      </div>
    );
  }

  /* ================= STAGE 3: LIVE LUCKY JET GAME SCREEN ================= */
  return (
    <div
      className={cn(
        fullscreen
          ? "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#141026] text-white"
          : "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-[#141026] text-white lg:static lg:z-auto lg:block lg:h-auto lg:overflow-visible lg:bg-transparent"
      )}
    >
      {/* Mobile Outer App Top Bar (< Back | In play | Wallet | Close) */}
      {!fullscreen && (
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#081922] px-3.5 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[14px] font-medium text-white hover:text-[#38BDF8]"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl bg-[#102A39] py-1 pr-1 pl-2.5 text-xs font-semibold text-white">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-bold text-[#081922]">
                {getCurrencyShortBadge(currency)}
              </span>
              <span>{playMode === "demo" ? "Demo play" : "In play"}</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openDepositModal();
                }}
                aria-label="Deposit"
                className="ml-1 flex h-6 w-7 items-center justify-center rounded-lg bg-[#0075FF] text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit Lucky Jet"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#102A39] text-[#9AB4C3] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ==================== MOBILE LAYOUT (< lg) ==================== */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain lg:hidden">
        <div className="mx-auto flex w-full max-w-[920px] flex-col gap-2.5 px-3 py-2.5 pb-8">
          {/* Mobile Game Header Bar */}
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {fullscreen && (
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="rounded-lg bg-[#241E42] p-1.5 text-white"
                  aria-label="Exit fullscreen"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              <span className="text-[16px] font-bold tracking-tight italic">
                <span className="text-white">LUCKY</span>
                <span className="text-[#9D7BFF]">JET</span>
              </span>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                aria-label="How to play"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2A2449] text-[#B8B0DC] hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="rounded-xl bg-[#221D3D] px-3 py-1.5 text-[12.5px] font-semibold text-white tabular-nums ring-1 ring-white/[0.06]">
                {formatAmount(activeBalance, currency)}
                {playMode === "demo" && (
                  <span className="ml-1.5 rounded bg-amber-400/20 px-1 py-0.5 text-[9px] text-amber-300">
                    DEMO
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Toggle sound"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221D3D] text-[#B8B0DC] hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-label="Round history"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221D3D] text-[#B8B0DC] hover:text-white"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile History Multipliers Strip */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
              {history.slice(0, 14).map((val, idx) => (
                <span
                  key={`m-${val}-${idx}`}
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
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#221D3D] text-[#B8B0DC] hover:text-white"
            >
              <Clock className="h-3.5 w-3.5" />
            </button>
          </div>

          {historyOpen && (
            <div className="shrink-0 rounded-2xl bg-[#1F1A38] p-3 ring-1 ring-white/[0.08]">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#C8C0EB]">
                <span>Recent Round Multipliers</span>
                <button type="button" onClick={() => setHistoryOpen(false)} className="text-[#9A8FD1] hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {history.map((val, idx) => (
                  <span
                    key={`mfull-${val}-${idx}`}
                    className={cn("rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums", historyPillClass(val))}
                  >
                    {val.toFixed(2)}x
                  </span>
                ))}
              </div>
            </div>
          )}

          {errorBanner && (
            <div className="flex shrink-0 items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-2 text-xs font-medium text-rose-200">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {renderFlightArena(false)}

          <div className="grid shrink-0 grid-cols-1 gap-2.5 md:grid-cols-2">
            {renderBetPanel(1, panel1, setPanel1)}
            {renderBetPanel(2, panel2, setPanel2)}
          </div>

          {renderLiveFeed(false)}
        </div>
      </div>

      {/* ==================== DESKTOP THEATER LAYOUT (lg+, Exact 3-Column Reference Video!) ==================== */}
      <div className="hidden lg:block">
        {renderDesktopUtilityBar()}

        <div
          className={cn(
            "flex overflow-hidden rounded-2xl border border-white/[0.07] bg-[#130F24] shadow-2xl",
            fullscreen ? "h-[calc(100vh-64px)] w-full" : "h-[635px] xl:h-[675px]"
          )}
        >
          {/* LEFT + CENTER WRAPPER (Header + 2-Column Game Body) */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Desktop In-Game Top Header Bar */}
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#17122B] px-4">
              <span className="text-[18px] font-bold tracking-tight italic">
                <span className="text-white">LUCKY</span>
                <span className="text-[#9D7BFF]">JET</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#251F44] px-3 py-1.5 text-xs font-semibold text-[#D6CEFA] transition hover:bg-[#312959] hover:text-white"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#9D7BFF]" />
                  <span>How to play?</span>
                </button>

                <div className="inline-flex items-center gap-2 rounded-xl bg-[#221D3D] px-3 py-1.5 text-xs font-bold text-white tabular-nums ring-1 ring-white/[0.06]">
                  <Wallet className="h-3.5 w-3.5 text-[#9D7BFF]" />
                  <span>{formatAmount(activeBalance, currency)}</span>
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
                      ? "bg-[#6D28D9] text-white"
                      : "bg-[#221D3D] text-[#B8B0DC] hover:bg-[#312959] hover:text-white"
                  )}
                >
                  <Music className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label="Toggle sound"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221D3D] text-[#B8B0DC] transition hover:bg-[#312959] hover:text-white"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label="Provably fair"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221D3D] text-[#B8B0DC] transition hover:bg-[#312959] hover:text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-label="Settings"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#221D3D] text-[#B8B0DC] transition hover:bg-[#312959] hover:text-white"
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
                      ? "bg-[#7B3FE4] text-white"
                      : "bg-[#221D3D] text-[#B8B0DC] hover:bg-[#312959] hover:text-white"
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 2-Column Game Body: Left Live Bets Feed + Center Flight Arena & Dual Bet Panels */}
            <div className="grid min-h-0 flex-1 grid-cols-[246px_1fr] gap-2.5 p-2.5 xl:grid-cols-[264px_1fr]">
              {/* COLUMN 1: All | My | Top Feed */}
              {renderLiveFeed(true)}

              {/* COLUMN 2: History Bar + Big Flight Arena + 2 Side-by-Side Bet Panels */}
              <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
                {/* History Multipliers Strip */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRulesOpen(true)}
                    aria-label="Multiplier info"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#221D3D] text-[#B8B0DC] hover:bg-[#312959] hover:text-white"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>
                  <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
                    {history.slice(0, 16).map((val, idx) => (
                      <span
                        key={`d-${val}-${idx}`}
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
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#221D3D] text-[#B8B0DC] hover:bg-[#312959] hover:text-white"
                  >
                    <Clock className="h-3.5 w-3.5" />
                  </button>
                </div>

                {historyOpen && (
                  <div className="shrink-0 rounded-2xl bg-[#1F1A38] p-3 ring-1 ring-white/[0.08]">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#C8C0EB]">
                      <span>Recent Round Multipliers</span>
                      <button
                        type="button"
                        onClick={() => setHistoryOpen(false)}
                        className="text-[#9A8FD1] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {history.map((val, idx) => (
                        <span
                          key={`dfull-${val}-${idx}`}
                          className={cn(
                            "rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums",
                            historyPillClass(val)
                          )}
                        >
                          {val.toFixed(2)}x
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {errorBanner && (
                  <div className="flex shrink-0 items-center justify-between rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/15 px-3 py-1.5 text-xs font-medium text-rose-200">
                    <span>{errorBanner}</span>
                    <button type="button" onClick={() => setErrorBanner(null)} className="ml-2 text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Huge Flight Arena */}
                {renderFlightArena(true)}

                {/* Side-by-Side Dual Bet Control Panels */}
                <div className="grid shrink-0 grid-cols-2 gap-2.5">
                  {renderBetPanel(1, panel1, setPanel1)}
                  {renderBetPanel(2, panel2, setPanel2)}
                </div>
              </div>
            </div>
          </div>

          {/* COLUMN 3: Right Docked Live Chat Panel (Exact match to video) */}
          {chatOpen && (
            <div className="flex w-[238px] shrink-0 flex-col border-l border-white/[0.06] bg-[#191430] xl:w-[258px]">
              {/* Online Header */}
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
              <div className="mx-2.5 mt-2.5 shrink-0 rounded-xl border border-[#342A5E] bg-[#211A3D] p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#C8C0EB]">
                    <ThumbsUp className="h-3 w-3 text-[#9D7BFF]" />
                    Like
                  </span>
                  <span className="rounded-md bg-[#7B3FE4]/25 px-1.5 py-0.5 font-extrabold text-[#C084FC] tabular-nums">
                    x4.87
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold tabular-nums">
                  <span className="text-white">{currency} 481.80K</span>
                  <span className="text-[#34D399]">{currency} 681.80K</span>
                </div>
              </div>

              {/* Scrollable Chat Messages */}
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

              {/* Chat Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = chatInput.trim().slice(0, 150);
                  if (!trimmed) return;
                  setChatMessages((prev) => [
                    ...prev.slice(-24),
                    {
                      id: `u-${Date.now()}`,
                      user: user?.username ?? "You",
                      text: trimmed,
                      color: "#38BDF8",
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
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#7B3FE4] text-white hover:bg-[#8B5CF6]"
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
      </div>

      {renderDesktopFooter()}

      {/* How to Play Modal */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-[380px] space-y-3 rounded-2xl bg-[#1F1A38] p-5 text-xs text-[#C8C0EB] ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">How to Play Lucky Jet</h3>
              <button type="button" onClick={() => setRulesOpen(false)} className="text-[#9A8FD1] hover:text-white">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p>1. Choose your bet amount on one or both panels and tap <strong>BET</strong> before takeoff.</p>
            <p>2. Watch Lucky Joe fly as the multiplier climbs from <strong>x1.00</strong> upward.</p>
            <p>3. Tap the orange <strong>WITHDRAW</strong> button (or enable <strong>Autowithdrawal</strong>) before Joe flies away to lock in your winnings instantly!</p>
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
