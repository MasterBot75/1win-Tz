"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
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
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";

interface PenaltyGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type LiveTab = "live" | "my" | "top";

interface FlagOption {
  code: string;
  label: string;
  is1W?: boolean;
  emoji?: string;
  bg?: string;
}

interface LiveBetRow {
  id: string;
  player: string;
  flag: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const PENALTY_MULTIPLIERS = [1.76, 3.3, 7.08, 15.17] as const;

const STEP_DEMO_WIN_PROB = [
  0.96 / 1.76,
  1.76 / 3.3,
  3.3 / 7.08,
  7.08 / 15.17,
] as const;

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const FLAG_OPTIONS: FlagOption[] = [
  { code: "1W", label: "1WIN", is1W: true },
  { code: "AU", label: "Australia", emoji: "🇦🇺" },
  { code: "AT", label: "Austria", emoji: "🇦🇹" },
  { code: "BE", label: "Belgium", emoji: "🇧🇪" },
  { code: "BR", label: "Brazil", emoji: "🇧🇷" },
  { code: "BG", label: "Bulgaria", emoji: "🇧🇬" },
  { code: "TZ", label: "Tanzania", emoji: "🇹🇿" },
  { code: "KE", label: "Kenya", emoji: "🇰🇪" },
  { code: "UG", label: "Uganda", emoji: "🇺🇬" },
  { code: "AR", label: "Argentina", emoji: "🇦🇷" },
  { code: "GB", label: "UK", emoji: "🇬🇧" },
  { code: "JP", label: "Japan", emoji: "🇯🇵" },
  { code: "TR", label: "Turkey", emoji: "🇹🇷" },
  { code: "HU", label: "Hungary", emoji: "🇭🇺" },
  { code: "RO", label: "Romania", emoji: "🇷🇴" },
  { code: "QA", label: "Qatar", emoji: "🇶🇦" },
  { code: "UA", label: "Ukraine", emoji: "🇺🇦" },
];

const OPPONENT_FLAGS = FLAG_OPTIONS.filter((f) => !f.is1W);

/**
 * 5 target zones inside the goal frame (percentages relative to goal inner box)
 * 0: Top-Left, 1: Top-Center, 2: Top-Right, 3: Bottom-Left, 4: Bottom-Right
 */
const GOAL_ZONES: Array<{
  id: number;
  label: string;
  xPct: number;
  yPct: number;
  arenaX: number;
  arenaY: number;
  gloveRotate: number;
  spinDir: number;
}> = [
  { id: 0, label: "Top Left", xPct: 18, yPct: 28, arenaX: 22, arenaY: 25, gloveRotate: -26, spinDir: -1 },
  { id: 1, label: "Top Center", xPct: 50, yPct: 28, arenaX: 50, arenaY: 23, gloveRotate: 0, spinDir: 1 },
  { id: 2, label: "Top Right", xPct: 82, yPct: 28, arenaX: 78, arenaY: 25, gloveRotate: 26, spinDir: 1 },
  { id: 3, label: "Bottom Left", xPct: 28, yPct: 72, arenaX: 30, arenaY: 50, gloveRotate: -40, spinDir: -1 },
  { id: 4, label: "Bottom Right", xPct: 72, yPct: 72, arenaX: 70, arenaY: 50, gloveRotate: 40, spinDir: 1 },
];

const LIVE_PLAYER_NAMES = [
  "Kiboko99",
  "DarStriker",
  "MoshiGoal",
  "S14c14",
  "Kirill990",
  "SimbaFan255",
  "YangaKing",
  "ZanzibarPro",
  "ArushaBet",
];

function formatMoneyParts(val: number): { whole: string; dec: string } {
  const fixed = val.toFixed(2);
  const [w, d] = fixed.split(".");
  return { whole: Number(w).toLocaleString("en-US"), dec: d };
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

function FlagSvg({ code, className }: { code: string; className?: string }) {
  switch (code) {
    case "AR":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#75AADB" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.8" fill="#F6B40E" />
        </svg>
      );
    case "AT":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#ED2939" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
        </svg>
      );
    case "BE":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="8" height="16" fill="#111111" />
          <rect x="8" width="8" height="16" fill="#FAE042" />
          <rect x="16" width="8" height="16" fill="#ED2939" />
        </svg>
      );
    case "BR":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#009B3A" />
          <polygon points="12,2 21.5,8 12,14 2.5,8" fill="#FEDF00" />
          <circle cx="12" cy="8" r="3.4" fill="#002776" />
          <path d="M8.8 7.5 Q12 6.8 15.2 8.7" fill="none" stroke="#FFFFFF" strokeWidth="0.8" />
        </svg>
      );
    case "BG":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.34" fill="#FFFFFF" />
          <rect y="5.34" width="24" height="5.33" fill="#00966E" />
          <rect y="10.67" width="24" height="5.33" fill="#D62612" />
        </svg>
      );
    case "TZ":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#1EB53A" />
          <polygon points="24,0 24,16 0,16" fill="#00A3DD" />
          <path d="M0,16 L24,0" stroke="#FCD116" strokeWidth="6" />
          <path d="M0,16 L24,0" stroke="#000000" strokeWidth="3.6" />
        </svg>
      );
    case "KE":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="4.8" fill="#111111" />
          <rect y="4.8" width="24" height="0.8" fill="#FFFFFF" />
          <rect y="5.6" width="24" height="4.8" fill="#BB0000" />
          <rect y="10.4" width="24" height="0.8" fill="#FFFFFF" />
          <rect y="11.2" width="24" height="4.8" fill="#006600" />
          <ellipse cx="12" cy="8" rx="2.1" ry="3.6" fill="#BB0000" stroke="#FFFFFF" strokeWidth="0.6" />
          <ellipse cx="12" cy="8" rx="0.7" ry="1.8" fill="#111111" />
        </svg>
      );
    case "UG":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="2.67" fill="#111111" />
          <rect y="2.67" width="24" height="2.67" fill="#FCDC04" />
          <rect y="5.34" width="24" height="2.67" fill="#D90000" />
          <rect y="8.01" width="24" height="2.67" fill="#111111" />
          <rect y="10.68" width="24" height="2.67" fill="#FCDC04" />
          <rect y="13.35" width="24" height="2.65" fill="#D90000" />
          <circle cx="12" cy="8" r="2.7" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.2" fill="#111111" />
        </svg>
      );
    case "AU":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#00008B" />
          {/* Simplified Union Jack canton */}
          <rect width="12" height="8" fill="#012169" />
          <path d="M0,0 L12,8 M12,0 L0,8" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M0,0 L12,8 M12,0 L0,8" stroke="#C8102E" strokeWidth="0.8" />
          <path d="M6,0 V8 M0,4 H12" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M6,0 V8 M0,4 H12" stroke="#C8102E" strokeWidth="1.3" />
          {/* Commonwealth & Southern Cross stars */}
          <circle cx="6" cy="12" r="1.3" fill="#FFFFFF" />
          <circle cx="18" cy="4" r="0.9" fill="#FFFFFF" />
          <circle cx="20.8" cy="7" r="0.8" fill="#FFFFFF" />
          <circle cx="16" cy="7.6" r="0.8" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="0.9" fill="#FFFFFF" />
          <circle cx="19.6" cy="9.4" r="0.5" fill="#FFFFFF" />
        </svg>
      );
    case "GB":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.5" />
          <path d="M12,0 V16 M0,8 H24" stroke="#FFFFFF" strokeWidth="5" />
          <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="2.8" />
        </svg>
      );
    case "JP":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.6" fill="#BC002D" />
        </svg>
      );
    case "TR":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#E30A17" />
          <circle cx="9.8" cy="8" r="4" fill="#FFFFFF" />
          <circle cx="10.9" cy="8" r="3.2" fill="#E30A17" />
          <polygon points="15.2,6.2 15.8,7.7 17.4,7.7 16.1,8.6 16.6,10.1 15.2,9.2 13.9,10.1 14.4,8.6 13.1,7.7 14.7,7.7" fill="#FFFFFF" />
        </svg>
      );
    case "HU":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.34" fill="#CD2A3E" />
          <rect y="5.34" width="24" height="5.33" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#436F4D" />
        </svg>
      );
    case "RO":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="8" height="16" fill="#002B7F" />
          <rect x="8" width="8" height="16" fill="#FCD116" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
        </svg>
      );
    case "QA":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#8A1538" />
          <polygon
            points="0,0 7,0 9,1.1 7,2.3 9,3.4 7,4.6 9,5.7 7,6.9 9,8 7,9.1 9,10.3 7,11.4 9,12.6 7,13.7 9,14.9 7,16 0,16"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "UA":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="8" fill="#005BBB" />
          <rect y="8" width="24" height="8" fill="#FFD500" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#0065BD" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
        </svg>
      );
  }
}

function FlagBadge({
  flag,
  size = "sm",
}: {
  flag: FlagOption;
  size?: "sm" | "md";
}) {
  if (flag.is1W) {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-md bg-gradient-to-br from-[#2B8CFF] to-[#005CE6] font-black italic tracking-tighter text-white shadow-sm",
          size === "sm" ? "h-6 w-9 text-[11px]" : "h-9 w-12 text-sm"
        )}
      >
        1W
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center overflow-hidden rounded-md bg-[#1B202C] ring-1 ring-white/10",
        size === "sm" ? "h-6 w-9" : "h-9 w-12"
      )}
      title={flag.label}
    >
      <FlagSvg code={flag.code} className="h-full w-full object-cover" />
    </span>
  );
}

/** Original user-uploaded transparent PNG Goalkeeper Gloves (no backgrounds/shadows/borders) */
function KeeperGlovesImg({ className }: { className?: string }) {
  return (
    <img
      src="/games/penalty-gloves.png"
      alt="Goalkeeper gloves"
      draggable={false}
      className={cn("object-contain select-none", className)}
    />
  );
}

/** Original user-uploaded transparent PNG 1W Football (no backgrounds/shadows/borders) */
function SoccerBallImg({ className }: { className?: string }) {
  return (
    <img
      src="/games/penalty-ball.png"
      alt="1W Football"
      draggable={false}
      className={cn("object-contain select-none", className)}
    />
  );
}

export function PenaltyGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: PenaltyGameProps) {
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
  const [seriesMode, setSeriesMode] = useState<boolean>(true);
  const [selectedFlag, setSelectedFlag] = useState<FlagOption>(FLAG_OPTIONS[0]);
  const [opponentIndex, setOpponentIndex] = useState<number>(9); // UK initially

  // Round state
  const [activeRoundId, setActiveRoundId] = useState<string | null>(null);
  const [activeStake, setActiveStake] = useState<number>(cfg.defaultStake);
  const [currentStep, setCurrentStep] = useState<number>(0); // 0..4 goals scored
  const [isShooting, setIsShooting] = useState<boolean>(false);

  // Shot animation state
  const [ballTargetZone, setBallTargetZone] = useState<number | null>(null);
  const [keeperTargetZone, setKeeperTargetZone] = useState<number | null>(null);
  const [ballPhase, setBallPhase] = useState<"idle" | "flying" | "goal_settle" | "save_rebound">("idle");
  const [glovesResetting, setGlovesResetting] = useState<boolean>(false);
  const [netRippling, setNetRippling] = useState<boolean>(false);
  const [winBanner, setWinBanner] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets bottom section
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [onlineCount, setOnlineCount] = useState<number>(42);
  const [liveBets, setLiveBets] = useState<LiveBetRow[]>(() => [
    { id: "pb-1", player: "Kiboko99", flag: "TZ", bet: 500, multiplier: 1.76, win: 880 },
    { id: "pb-2", player: "DarStriker", flag: "BR", bet: 1000, multiplier: 3.3, win: 3300 },
    { id: "pb-3", player: "S14c14", flag: "1W", bet: 500, multiplier: null, win: null },
    { id: "pb-4", player: "MoshiGoal", flag: "AR", bet: 2000, multiplier: 7.08, win: 14160 },
    { id: "pb-5", player: "Kirill990", flag: "GB", bet: 500, multiplier: 1.76, win: 880 },
  ]);
  const [myBets, setMyBets] = useState<LiveBetRow[]>([]);

  const shotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dtMultStripRef = useRef<HTMLDivElement | null>(null);
  const dtFlagStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (user) setLiveBalance(Number(user.wallet.balance));
  }, [user]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStakeInput(cfg.defaultStake.toFixed(2));
  }, [cfg.demoStart, cfg.defaultStake]);

  useEffect(() => {
    return () => {
      if (shotTimerRef.current) clearTimeout(shotTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (winBannerTimerRef.current) clearTimeout(winBannerTimerRef.current);
    };
  }, []);

  // Organic Live Bets ticker at the bottom
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      setOnlineCount((c) => Math.max(24, Math.min(78, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_PLAYER_NAMES[Math.floor(Math.random() * LIVE_PLAYER_NAMES.length)];
      const flagObj = FLAG_OPTIONS[Math.floor(Math.random() * FLAG_OPTIONS.length)];
      const bet = [500, 1000, 2000, 5000, 10000][Math.floor(Math.random() * 5)];
      const won = Math.random() < 0.52;
      const mult = won
        ? PENALTY_MULTIPLIERS[
            Math.random() < 0.65 ? 0 : Math.random() < 0.85 ? 1 : Math.random() < 0.96 ? 2 : 3
          ]
        : null;
      setLiveBets((prev) => [
        {
          id: `pb-${Date.now()}-${Math.random()}`,
          player,
          flag: flagObj.code,
          bet,
          multiplier: mult,
          win: mult ? Number((bet * mult).toFixed(2)) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3200);
    return () => clearInterval(interval);
  }, [stage]);

  const playTone = useCallback(
    (kind: "kick" | "goal" | "save" | "cashout") => {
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

        if (kind === "kick") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(170, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.11);
          gain.gain.setValueAtTime(0.11, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
          osc.start();
          osc.stop(ctx.currentTime + 0.12);
        } else if (kind === "goal" || kind === "cashout") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08);
          osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.16);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
          osc.start();
          osc.stop(ctx.currentTime + 0.32);
        } else {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(220, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.18);
          gain.gain.setValueAtTime(0.05, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
          osc.start();
          osc.stop(ctx.currentTime + 0.2);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const balParts = formatMoneyParts(displayedBalance);
  const opponentFlag = OPPONENT_FLAGS[opponentIndex % OPPONENT_FLAGS.length];
  const isRoundActive = activeRoundId !== null;
  const currentPotentialPayout =
    currentStep > 0
      ? Number((activeStake * PENALTY_MULTIPLIERS[currentStep - 1]).toFixed(2))
      : 0;

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((r) => r.win !== null)
      .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
      .slice(0, 15);
  }, [myBets, liveBets]);

  const recordBetRow = useCallback(
    (bet: number, multiplier: number | null, win: number | null) => {
      const playerLabel = user?.email?.split("@")[0] || "You";
      const row: LiveBetRow = {
        id: `my-${Date.now()}-${Math.random()}`,
        player: playerLabel,
        flag: selectedFlag.code,
        bet,
        multiplier,
        win,
      };
      setMyBets((prev) => [row, ...prev.slice(0, 29)]);
      setLiveBets((prev) => [row, ...prev.slice(0, 24)]);
    },
    [user?.email, selectedFlag]
  );

  const showWinBanner = useCallback((amount: number) => {
    setWinBanner(amount);
    if (winBannerTimerRef.current) clearTimeout(winBannerTimerRef.current);
    winBannerTimerRef.current = setTimeout(() => setWinBanner(null), 2800);
  }, []);

  const rotateOpponent = useCallback(() => {
    setOpponentIndex((prev) => (prev + 1 + Math.floor(Math.random() * 4)) % OPPONENT_FLAGS.length);
  }, []);

  const handleStakeChange = (delta: number) => {
    if (isRoundActive || isShooting) return;
    const parsed = parseFloat(stakeInput);
    const base = Number.isFinite(parsed) ? parsed : cfg.defaultStake;
    const next = Math.max(cfg.min, Math.min(cfg.max, base + delta));
    setStakeInput(next.toFixed(2));
  };

  const handleStakeFactor = (factor: number) => {
    if (isRoundActive || isShooting) return;
    const parsed = parseFloat(stakeInput);
    const base = Number.isFinite(parsed) ? parsed : cfg.defaultStake;
    const next = Math.max(cfg.min, Math.min(cfg.max, base * factor));
    setStakeInput(next.toFixed(2));
  };

  const handleShootZone = async (zoneIndex: number) => {
    if (isShooting) return;
    setErrorMsg(null);
    setWinBanner(null);

    const parsedStake = parseFloat(stakeInput);
    const stakeToUse = isRoundActive ? activeStake : parsedStake;

    if (!isRoundActive) {
      if (!Number.isFinite(stakeToUse) || stakeToUse < cfg.min || stakeToUse > cfg.max) {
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
        if (liveBalance < stakeToUse) {
          setErrorMsg("Insufficient balance. Please deposit or switch to Demo mode.");
          return;
        }
      } else if (demoBalance < stakeToUse) {
        setErrorMsg("Insufficient demo balance. Resetting demo credits...");
        setDemoBalance(cfg.demoStart);
        return;
      }
    }

    setIsShooting(true);
    playTone("kick");

    let scored = false;
    let keeperZone = zoneIndex;
    let nextStep = currentStep;
    let nextStatus: "active" | "saved" | "won" = "active";
    let roundId = activeRoundId;
    let payout = 0;
    let nextBalance = displayedBalance;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/penalty", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            !isRoundActive
              ? {
                  action: "start",
                  stake: stakeToUse,
                  series: seriesMode,
                  targetZone: zoneIndex,
                }
              : {
                  action: "shoot",
                  roundId: activeRoundId,
                  targetZone: zoneIndex,
                }
          ),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Shot failed. Please try again.");
          setIsShooting(false);
          return;
        }
        roundId = data.roundId;
        scored = Boolean(data.scored);
        keeperZone = Number(data.keeperZone ?? zoneIndex);
        nextStep = Number(data.step ?? 0);
        nextStatus = data.status;
        payout = Number(data.payout ?? 0);
        if (typeof data.balance === "number") {
          nextBalance = data.balance;
        }
        if (!isRoundActive) {
          setActiveStake(stakeToUse);
          setLiveBalance((b) => Math.max(0, b - stakeToUse));
        }
      } catch {
        setErrorMsg("Network error. Please try again.");
        setIsShooting(false);
        return;
      }
    } else {
      // Demo mode resolution
      if (!isRoundActive) {
        roundId = `demo_${Date.now()}`;
        setActiveStake(stakeToUse);
        setDemoBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
      }
      const stepIdx = isRoundActive ? currentStep : 0;
      const prob = STEP_DEMO_WIN_PROB[Math.min(stepIdx, STEP_DEMO_WIN_PROB.length - 1)];
      scored = Math.random() < prob;
      if (!scored) {
        keeperZone = zoneIndex;
        nextStatus = "saved";
      } else {
        const others = [0, 1, 2, 3, 4].filter((z) => z !== zoneIndex);
        keeperZone = others[Math.floor(Math.random() * others.length)];
        nextStep = stepIdx + 1;
        if (!seriesMode || nextStep >= PENALTY_MULTIPLIERS.length) {
          nextStatus = "won";
          payout = Number((stakeToUse * PENALTY_MULTIPLIERS[nextStep - 1]).toFixed(2));
        } else {
          nextStatus = "active";
        }
      }
    }

    // Trigger physical ball flight + keeper dive immediately
    setGlovesResetting(false);
    setNetRippling(false);
    setBallTargetZone(zoneIndex);
    setKeeperTargetZone(keeperZone);
    setBallPhase("flying");

    shotTimerRef.current = setTimeout(() => {
      if (scored) {
        playTone("goal");
        setNetRippling(true);
        setBallPhase("goal_settle");
        setCurrentStep(nextStep);
        if (nextStatus === "won") {
          setActiveRoundId(null);
          if (playMode === "real") {
            setLiveBalance(nextBalance);
            void refreshUser();
          } else {
            setDemoBalance((b) => Number((b + payout).toFixed(2)));
          }
          const finalMult = PENALTY_MULTIPLIERS[nextStep - 1];
          showWinBanner(payout);
          recordBetRow(stakeToUse, finalMult, payout);
        } else {
          setActiveRoundId(roundId);
        }
      } else {
        playTone("save");
        setBallPhase("save_rebound");
        setGlovesResetting(true);
        setKeeperTargetZone(null);
        setActiveRoundId(null);
        setCurrentStep(0);
        recordBetRow(stakeToUse, null, null);
        if (playMode === "real") void refreshUser();
      }

      // Reset ball & gloves smoothly back to ready position
      resetTimerRef.current = setTimeout(() => {
        setBallPhase("idle");
        setBallTargetZone(null);
        setKeeperTargetZone(null);
        setGlovesResetting(false);
        setNetRippling(false);
        setIsShooting(false);
        if (nextStatus === "saved" || nextStatus === "won") {
          setCurrentStep(0);
          rotateOpponent();
        }
      }, 640);
    }, 380);
  };

  const handleWithdraw = async () => {
    if (!isRoundActive || currentStep < 1 || isShooting) return;
    setErrorMsg(null);
    setIsShooting(true);

    const mult = PENALTY_MULTIPLIERS[currentStep - 1];
    let payout = Number((activeStake * mult).toFixed(2));

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/penalty", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "withdraw", roundId: activeRoundId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Could not withdraw winnings.");
          setIsShooting(false);
          return;
        }
        payout = Number(data.payout ?? payout);
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();
      } catch {
        setErrorMsg("Network error while withdrawing.");
        setIsShooting(false);
        return;
      }
    } else {
      setDemoBalance((b) => Number((b + payout).toFixed(2)));
    }

    playTone("cashout");
    showWinBanner(payout);
    recordBetRow(activeStake, mult, payout);
    setActiveRoundId(null);
    setCurrentStep(0);
    setIsShooting(false);
    rotateOpponent();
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
  // STAGE 1: PRELAUNCH (Mobile Draft-Grid Card + Desktop Blurred Theater)
  // =========================================================================
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Penalty"
          description="1win Games · Pick your corner, beat the keeper, and climb up to 15.17x in Series mode"
          coverSrc="/games/penalty.jpg"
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
          title="Penalty"
          coverSrc="/games/penalty.jpg"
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
  // STAGE 2: LIVE GAMEPLAY (1win · PENALTY Dark Stadium Theme #0B0D12)
  // =========================================================================
  const displayedLiveRows =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

  const activeBallCoords =
    ballTargetZone !== null ? GOAL_ZONES[ballTargetZone] : null;
  const activeKeeperCoords =
    keeperTargetZone !== null ? GOAL_ZONES[keeperTargetZone] : null;

  return (
    <div
      className={cn(
        "w-full bg-[#0B0D12] text-white lg:bg-transparent",
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-[#07161F] p-4"
          : "fixed inset-0 z-50 overflow-y-auto lg:static lg:z-auto lg:overflow-visible"
      )}
    >
      {/* ==================== DESKTOP THEATER LAYOUT (Exact match to screenshot) ==================== */}
      <div className="hidden lg:block">
        {/* Outer Desktop Utility Bar */}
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
                  if (isRoundActive || isShooting) return;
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
              aria-label="Share Penalty"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              {copiedShare ? (
                <Check className="h-3.5 w-3.5 text-[#1ED760]" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark Penalty"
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
              onClick={() => setFullscreen((f) => !f)}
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

        {/* Main Rounded Dark Penalty Container */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111318] shadow-2xl">
          {/* Inner Header */}
          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D2028] text-slate-400">
                <Wallet className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-bold text-slate-400">{currency}</span>
              <span className="text-sm font-extrabold tracking-tight text-white tabular-nums">
                {balParts.whole}
                <span className="text-slate-500">.{balParts.dec}</span>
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
              <span>PENALTY</span>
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
                onClick={() => setRulesOpen(true)}
                aria-label="Game rules"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body */}
          <div className="grid grid-cols-[276px_1fr] gap-3.5 px-4 pb-4 xl:grid-cols-[296px_1fr]">
            {/* Left Column: 3 Stacked Cards */}
            <div className="flex flex-col gap-3">
              {/* Top Card: Stake + /2 x2 + Bet / Withdraw */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                <div className="flex items-center justify-between rounded-lg bg-[#23252A] px-3 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">
                      {currency}
                    </span>
                    <input
                      type="number"
                      step="any"
                      disabled={isRoundActive || isShooting}
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-sm font-extrabold text-white outline-none tabular-nums disabled:opacity-60"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isRoundActive || isShooting}
                      onClick={() => handleStakeChange(-100)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                      aria-label="Decrease stake"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isRoundActive || isShooting}
                      onClick={() => handleStakeChange(100)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                      aria-label="Increase stake"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isRoundActive || isShooting}
                    onClick={() => handleStakeFactor(0.5)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={isRoundActive || isShooting}
                    onClick={() => handleStakeFactor(2)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    x2
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                    {errorMsg}
                  </div>
                )}

                {isRoundActive && currentStep > 0 ? (
                  <button
                    type="button"
                    disabled={isShooting}
                    onClick={() => void handleWithdraw()}
                    className="flex h-12 w-full flex-col items-center justify-center rounded-xl border border-[#22C55E]/40 bg-gradient-to-b from-[#164A33] to-[#0E3323] text-white shadow-lg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  >
                    {isShooting ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[#35E67A]" />
                    ) : (
                      <>
                        <span className="text-[11px] font-bold text-[#86EFAC]">
                          Withdraw
                        </span>
                        <span className="text-sm font-black tabular-nums">
                          {currency} {formatMoney(currentPotentialPayout)}
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isShooting}
                    onClick={() => {
                      const randomZone = Math.floor(
                        Math.random() * GOAL_ZONES.length
                      );
                      void handleShootZone(randomZone);
                    }}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  >
                    {isShooting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <span>Bet</span>
                        <span className="text-base leading-none">⚽</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Middle Card: Multiplier Ladder + Series Toggle */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16171A] p-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <div
                    ref={dtMultStripRef}
                    className="no-scrollbar flex items-center gap-1 overflow-x-auto"
                  >
                    {PENALTY_MULTIPLIERS.map((mult, idx) => {
                      const stepNum = idx + 1;
                      const isDisabledBySingle = !seriesMode && idx > 0;
                      const isCompleted = currentStep >= stepNum;
                      const isIdleFirst = !isRoundActive && idx === 0;
                      const isNextStep = isRoundActive && currentStep === idx;

                      return (
                        <div
                          key={`dt-m-${mult}`}
                          className={cn(
                            "flex shrink-0 flex-col items-center justify-center rounded-lg px-2 py-1.5 transition",
                            isDisabledBySingle && "opacity-30",
                            isCompleted || isIdleFirst
                              ? "border border-[#3B82F6] bg-[#132948] text-white"
                              : isNextStep
                              ? "border border-white/15 bg-[#23252A] text-white"
                              : "border border-transparent bg-[#1D1F25] text-slate-400"
                          )}
                        >
                          <span className="text-[9px] leading-none">
                            {isCompleted ? "✓" : "⚽"}
                          </span>
                          <span className="mt-0.5 text-[10.5px] font-extrabold tabular-nums">
                            {mult.toFixed(2)}x
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      dtMultStripRef.current?.scrollBy({
                        left: 80,
                        behavior: "smooth",
                      })
                    }
                    aria-label="Scroll multipliers"
                    className="flex h-7 w-5 shrink-0 items-center justify-center rounded-md bg-[#23252A] text-slate-300 hover:bg-[#2C2F36]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400">
                    Series
                  </span>
                  <button
                    type="button"
                    disabled={isRoundActive || isShooting}
                    onClick={() => setSeriesMode((v) => !v)}
                    aria-label="Toggle Series mode"
                    className={cn(
                      "relative h-5 w-9 rounded-full transition-colors disabled:opacity-50",
                      seriesMode ? "bg-[#0075FF]" : "bg-[#262C3B]"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform",
                        seriesMode && "translate-x-4"
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Bottom Tall Card: Flag Selector + Provably Fair */}
              <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-400">Flag</p>
                  <div className="flex items-center gap-1">
                    <div
                      ref={dtFlagStripRef}
                      className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
                    >
                      {FLAG_OPTIONS.map((flag) => {
                        const isSelected = selectedFlag.code === flag.code;
                        return (
                          <button
                            key={`dt-flag-${flag.code}`}
                            type="button"
                            onClick={() => setSelectedFlag(flag)}
                            className={cn(
                              "shrink-0 rounded-lg p-0.5 transition",
                              isSelected
                                ? "bg-[#0075FF]/25 ring-2 ring-[#0075FF]"
                                : "bg-[#20232A] ring-1 ring-white/[0.06] hover:bg-[#2A2D36]"
                            )}
                          >
                            <FlagBadge flag={flag} size="sm" />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        dtFlagStripRef.current?.scrollBy({
                          left: 110,
                          behavior: "smooth",
                        })
                      }
                      aria-label="Scroll flags"
                      className="flex h-7 w-5 shrink-0 items-center justify-center rounded-md bg-[#23252A] text-slate-300 hover:bg-[#2C2F36]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-8 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                  <span>
                    Provably fair{" "}
                    <strong className="font-bold text-white">protected</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Wide Night-Stadium Pitch + Live Bets */}
            <div className="flex min-w-0 flex-col justify-between gap-3">
              {/* Wide Night-Stadium Arena */}
              <div className="relative flex min-h-[345px] flex-1 flex-col items-center justify-end overflow-hidden rounded-xl border border-white/[0.05] bg-gradient-to-b from-[#090A0D] via-[#0B0C10] to-[#0D0F13] px-4 pb-5 pt-4">
                {/* Angled Floodlight Cones */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 left-[14%] h-64 w-36 rotate-[-24deg] bg-gradient-to-b from-white/[0.11] via-white/[0.03] to-transparent blur-xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 right-[14%] h-64 w-36 rotate-[24deg] bg-gradient-to-b from-white/[0.11] via-white/[0.03] to-transparent blur-xl"
                />

                {/* Full-Width Blue 1win Perimeter Ad Board */}
                <div className="pointer-events-none absolute inset-x-0 top-[53%] z-0 flex h-9 -translate-y-1/2 items-center justify-around overflow-hidden bg-gradient-to-r from-[#0A3472] via-[#1359C2] to-[#0A3472] shadow-[0_0_24px_rgba(19,89,194,0.35)]">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <span
                      key={`dt-ad-${i}`}
                      className="text-xs font-black italic tracking-tight text-white/35 select-none"
                    >
                      1win
                    </span>
                  ))}
                </div>

                {/* Subtle Penalty Box Pitch Lines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] bg-gradient-to-t from-[#121418] to-transparent"
                >
                  <div className="mx-auto mt-2 h-[88px] w-[72%] border-x border-b border-white/[0.08]" />
                  <div className="mx-auto -mt-[88px] h-[38px] w-[36%] border-x border-b border-white/[0.08]" />
                </div>

                {/* Matchup Header */}
                <div className="relative z-10 mb-4 flex items-center justify-center gap-2.5">
                  <FlagBadge flag={selectedFlag} size="sm" />
                  <span className="text-xs font-black tracking-widest text-slate-400">
                    VS
                  </span>
                  <FlagBadge flag={opponentFlag} size="sm" />
                </div>

                {/* Goalpost + Net + Original PNG Gloves & Football */}
                <div className="relative z-10 mx-auto w-full max-w-[460px]">
                  <div className="relative mx-auto h-[196px] w-full">
                    {/* Netting Mesh */}
                    <div
                      className={cn(
                        "absolute inset-x-5 top-2 bottom-2 z-[1] rounded-t-sm border-x border-t border-white/20",
                        netRippling && "pen-net-ripple"
                      )}
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, rgba(255,255,255,0.11) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.11) 1px, transparent 1px)",
                        backgroundSize: "14px 14px",
                      }}
                    />

                    {/* Metallic Silver Goal Frame */}
                    <div className="pointer-events-none absolute inset-x-3 top-0 z-10 h-2.5 rounded-t-md bg-gradient-to-b from-white via-slate-300 to-slate-500 shadow-md" />
                    <div className="pointer-events-none absolute top-1 bottom-0 left-3 z-10 w-2.5 origin-top -skew-x-[6deg] rounded-b-sm bg-gradient-to-r from-white via-slate-300 to-slate-500 shadow-md" />
                    <div className="pointer-events-none absolute top-1 right-3 z-10 w-2.5 origin-top skew-x-[6deg] rounded-b-sm bg-gradient-to-l from-white via-slate-300 to-slate-500 shadow-md" />

                    {/* 5 Concentric Target Rings + Gloves */}
                    <div className="absolute inset-x-6 top-3 bottom-3 z-20">
                      {GOAL_ZONES.map((zone, idx) => (
                        <button
                          key={`dt-z-${zone.id}`}
                          type="button"
                          disabled={isShooting}
                          onClick={() => void handleShootZone(zone.id)}
                          aria-label={`Shoot ${zone.label}`}
                          style={{
                            left: `${zone.xPct}%`,
                            top: `${zone.yPct}%`,
                          }}
                          className={cn(
                            "group absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-2 transition focus:outline-none",
                            isShooting
                              ? "cursor-default opacity-0"
                              : "cursor-pointer opacity-100"
                          )}
                        >
                          <span
                            className="pen-target-pulse flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-white/[0.02] transition duration-200 group-hover:scale-110 group-hover:border-[#38BDF8] group-hover:bg-[#1E7BFF]/20"
                            style={{ animationDelay: `${idx * 240}ms` }}
                          >
                            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20">
                              <span className="h-2 w-2 rounded-full bg-white/25 group-hover:bg-[#38BDF8]" />
                            </span>
                          </span>
                        </button>
                      ))}

                      {/* Original Transparent PNG Goalkeeper Gloves */}
                      <div
                        className={cn(
                          "pointer-events-none absolute z-30 transition-all duration-300 ease-out",
                          !activeKeeperCoords &&
                            !glovesResetting &&
                            "pen-gloves-idle",
                          glovesResetting && "opacity-45"
                        )}
                        style={{
                          left: activeKeeperCoords
                            ? `${activeKeeperCoords.xPct}%`
                            : "50%",
                          top: activeKeeperCoords
                            ? `${activeKeeperCoords.yPct}%`
                            : "58%",
                          transform: activeKeeperCoords
                            ? `translate(-50%, -50%) rotate(${activeKeeperCoords.gloveRotate}deg) scale(0.96)`
                            : "translate(-50%, -50%)",
                        }}
                      >
                        <KeeperGlovesImg className="h-[74px] w-[128px]" />
                      </div>
                    </div>
                  </div>

                  {/* Penalty Spot + Shadow + Win Banner */}
                  <div className="relative mt-2 flex h-[76px] flex-col items-center justify-center">
                    <div
                      className={cn(
                        "pointer-events-none absolute bottom-1.5 h-3.5 w-16 rounded-full bg-black/75 blur-[4px] transition-all duration-300",
                        ballPhase === "idle"
                          ? "scale-100 opacity-100"
                          : "scale-50 opacity-0"
                      )}
                    />
                    {winBanner !== null && (
                      <div className="absolute inset-x-4 bottom-0 z-30 flex justify-center">
                        <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F5CE6]/90 via-[#1E88FF] to-[#0F5CE6]/90 px-5 py-1.5 text-xs font-black text-white shadow-[0_0_20px_rgba(30,136,255,0.5)]">
                          <span>+ Win</span>
                          <span className="tabular-nums">
                            {currency} {formatMoney(winBanner)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Single Continuous Original Transparent PNG 1W Football */}
                  {(() => {
                    let leftPct = 50;
                    let topPct = 86;
                    let scale = 1;
                    let rotateDeg = 0;
                    let transitionStr = "all 260ms ease-out";

                    if (ballPhase === "flying" && activeBallCoords) {
                      leftPct = activeBallCoords.arenaX;
                      topPct = activeBallCoords.arenaY;
                      scale = 0.56;
                      rotateDeg = activeBallCoords.spinDir * 340;
                      transitionStr =
                        "all 360ms cubic-bezier(0.16, 0.84, 0.34, 1)";
                    } else if (
                      ballPhase === "goal_settle" &&
                      activeBallCoords
                    ) {
                      leftPct = activeBallCoords.arenaX;
                      topPct = activeBallCoords.arenaY + 8;
                      scale = 0.52;
                      rotateDeg = activeBallCoords.spinDir * 420;
                      transitionStr = "all 280ms ease-out";
                    } else if (
                      ballPhase === "save_rebound" &&
                      activeBallCoords
                    ) {
                      leftPct = 50 + (activeBallCoords.arenaX - 50) * 0.25;
                      topPct = 71;
                      scale = 0.8;
                      rotateDeg = -activeBallCoords.spinDir * 140;
                      transitionStr =
                        "all 420ms cubic-bezier(0.22, 0.61, 0.36, 1)";
                    }

                    return (
                      <button
                        type="button"
                        disabled={isShooting}
                        onClick={() => {
                          if (isShooting) return;
                          const randomZone = Math.floor(
                            Math.random() * GOAL_ZONES.length
                          );
                          void handleShootZone(randomZone);
                        }}
                        aria-label="Kick penalty ball"
                        className={cn(
                          "absolute z-25 bg-transparent p-0 focus:outline-none will-change-transform",
                          ballPhase === "idle" && !isShooting
                            ? "cursor-pointer hover:brightness-105"
                            : "pointer-events-none"
                        )}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                          transform: `translate(-50%, -50%) scale(${scale}) rotate(${rotateDeg}deg)`,
                          transition: transitionStr,
                        }}
                      >
                        <SoccerBallImg className="h-[72px] w-[72px]" />
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Bottom Horizontal Live Bets Panel */}
              <div className="rounded-xl border border-white/[0.05] bg-[#16171A] p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">
                    Live Bets
                  </h3>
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

                <div className="max-h-[135px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.05] text-[11px] font-semibold text-slate-500">
                        <th className="pb-1.5">Name / Bet {currency}</th>
                        <th className="pb-1.5 text-center">Multiplier</th>
                        <th className="pb-1.5 text-right">Win {currency}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {displayedLiveRows.slice(0, 8).map((row) => (
                        <tr key={`dt-pb-${row.id}`}>
                          <td className="py-1.5">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2A2D36] text-[10px] font-bold text-slate-300">
                                {row.player.charAt(0).toUpperCase()}
                              </span>
                              <div className="min-w-0 leading-tight">
                                <p className="truncate font-semibold text-slate-200">
                                  {row.player}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                  {formatMoney(row.bet)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-1.5 text-center">
                            {row.multiplier !== null ? (
                              <span className="inline-block rounded bg-[#0075FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
                                x{row.multiplier.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-500">--</span>
                            )}
                          </td>
                          <td className="py-1.5 text-right font-bold tabular-nums">
                            {row.win !== null ? (
                              <span className="text-emerald-400">
                                {formatMoney(row.win)}
                              </span>
                            ) : (
                              <span className="text-slate-500">--</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Game Info Card */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/penalty.jpg"
              alt="Penalty"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Penalty</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Penalty by 1win Games: play this instant game online at 1win.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Outer App Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-[#090B10]/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#141923] px-2.5 py-1.5 text-xs font-bold text-white ring-1 ring-white/10"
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
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141923] text-[#CFE2EC] ring-1 ring-white/10"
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

      {/* Main Content (Mobile Only) */}
      <div className="mx-auto max-w-4xl px-3 pt-2 pb-24 lg:hidden">
        {/* Game Header: 1win · PENALTY */}
        <div className="flex items-center justify-center py-1.5">
          <span className="text-base font-black italic tracking-tight text-white">
            1win
          </span>
          <span className="mx-1.5 text-sm text-white/40">·</span>
          <span className="text-base font-black tracking-wider text-white uppercase">
            PENALTY
          </span>
        </div>

        {/* Balance + Audio/Settings Row */}
        <div className="flex items-center justify-between px-1 pb-2">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px] font-black text-slate-300">
              {currencyBadge}
            </span>
            <span className="text-xs font-bold text-slate-400">{currency}</span>
            <span className="text-base font-black tracking-tight text-white tabular-nums">
              {balParts.whole}
              <span className="text-slate-500">.{balParts.dec}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {playMode === "demo" && (
              <button
                type="button"
                onClick={() => setDemoBalance(cfg.demoStart)}
                className="rounded-lg bg-[#181D29] px-2 py-1 text-[10px] font-bold text-sky-400 hover:bg-[#212838]"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#151923] text-slate-300 hover:text-white"
              aria-label="Toggle Sound"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#151923] text-slate-300 hover:text-white"
              aria-label="Rules"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* STADIUM ARENA CARD */}
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-b from-[#0C1018] via-[#0B0F15] to-[#0B1710] px-3 pt-3 pb-4 shadow-2xl">
          {/* Atmospheric Night-Stadium Floodlight Cones */}
          <div className="pointer-events-none absolute -top-10 left-1/4 h-44 w-44 -translate-x-1/2 rounded-full bg-[#38BDF8]/[0.07] blur-3xl" />
          <div className="pointer-events-none absolute -top-10 right-1/4 h-44 w-44 translate-x-1/2 rounded-full bg-[#38BDF8]/[0.07] blur-3xl" />
          {/* Pitch Grass Horizon Glow */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D2315]/85 via-[#0B1A11]/45 to-transparent" />

          {/* Matchup Header: [Your Flag] VS [Opponent Flag] */}
          <div className="relative z-10 mb-3 flex items-center justify-center gap-3">
            <FlagBadge flag={selectedFlag} size="sm" />
            <span className="text-xs font-black tracking-widest text-slate-500">VS</span>
            <FlagBadge flag={opponentFlag} size="sm" />
          </div>

          {/* GOALPOST & NET CONTAINER + CONTINUOUS PHYSICAL BALL LAYER */}
          <div className="relative mx-auto w-full max-w-[440px]">
            {/* Outer Goal Frame */}
            <div className="relative mx-auto h-[185px] w-full sm:h-[215px]">
              {/* Blue 1win Stadium Sponsor Strip behind the net */}
              <div className="pointer-events-none absolute inset-x-3 top-[52%] z-0 flex h-9 -translate-y-1/2 items-center justify-around overflow-hidden bg-gradient-to-r from-[#0B3A7A]/70 via-[#0E52B5]/80 to-[#0B3A7A]/70 opacity-75">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span
                    key={i}
                    className="text-xs font-black italic tracking-tight text-[#60A5FA]/50 select-none"
                  >
                    1win
                  </span>
                ))}
              </div>

              {/* Netting Mesh (ripples realistically on goal impact!) */}
              <div
                className={cn(
                  "absolute inset-x-4 top-2 bottom-2 z-[1] rounded-t-sm border-x border-t border-white/15",
                  netRippling && "pen-net-ripple"
                )}
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(255,255,255,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.09) 1px, transparent 1px)",
                  backgroundSize: "14px 14px",
                }}
              />

              {/* Goal Crossbar & Posts (Metallic Silver-White) */}
              <div className="pointer-events-none absolute inset-x-2 top-0 z-10 h-2.5 rounded-t-md bg-gradient-to-b from-white via-slate-300 to-slate-500 shadow-md" />
              <div className="pointer-events-none absolute top-1 bottom-0 left-2 z-10 w-2.5 origin-top -skew-x-[4deg] rounded-b-sm bg-gradient-to-r from-white via-slate-300 to-slate-500 shadow-md" />
              <div className="pointer-events-none absolute top-1 right-2 bottom-0 z-10 w-2.5 origin-top skew-x-[4deg] rounded-b-sm bg-gradient-to-l from-white via-slate-300 to-slate-500 shadow-md" />

              {/* 5 Subtle Concentric Pulsing Target Zones inside Goal */}
              <div className="absolute inset-x-5 top-3 bottom-3 z-20">
                {GOAL_ZONES.map((zone, idx) => (
                  <button
                    key={zone.id}
                    type="button"
                    disabled={isShooting}
                    onClick={() => void handleShootZone(zone.id)}
                    aria-label={`Shoot ${zone.label}`}
                    style={{
                      left: `${zone.xPct}%`,
                      top: `${zone.yPct}%`,
                    }}
                    className={cn(
                      "group absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-2 transition focus:outline-none",
                      isShooting ? "cursor-default opacity-0" : "cursor-pointer opacity-100"
                    )}
                  >
                    <span
                      className="pen-target-pulse flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/[0.02] transition duration-200 group-hover:scale-110 group-hover:border-[#38BDF8] group-hover:bg-[#1E7BFF]/20"
                      style={{ animationDelay: `${idx * 240}ms` }}
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20">
                        <span className="h-2 w-2 rounded-full bg-white/25 group-hover:bg-[#38BDF8]" />
                      </span>
                    </span>
                  </button>
                ))}

                {/* Goalkeeper Gloves (Original Transparent PNG — ready bounce at center, smooth dive on kick) */}
                <div
                  className={cn(
                    "pointer-events-none absolute z-30 transition-all duration-300 ease-out",
                    !activeKeeperCoords && !glovesResetting && "pen-gloves-idle",
                    glovesResetting && "opacity-45"
                  )}
                  style={{
                    left: activeKeeperCoords ? `${activeKeeperCoords.xPct}%` : "50%",
                    top: activeKeeperCoords ? `${activeKeeperCoords.yPct}%` : "61%",
                    transform: activeKeeperCoords
                      ? `translate(-50%, -50%) rotate(${activeKeeperCoords.gloveRotate}deg) scale(0.96)`
                      : "translate(-50%, -50%)",
                  }}
                >
                  <KeeperGlovesImg className="h-[62px] w-[108px] sm:h-[74px] sm:w-[128px]" />
                </div>
              </div>
            </div>

            {/* Penalty Spot Area + Grounded Turf Shadow + Win Banner */}
            <div className="relative mt-3 flex h-[74px] flex-col items-center justify-center">
              {/* Subtle White Penalty Spot Dot on the Turf */}
              <div className="pointer-events-none absolute bottom-3 h-1.5 w-3.5 rounded-full bg-white/25 blur-[0.5px]" />

              {/* Independent Grounded Shadow on Turf Beneath Ball (never attached to PNG) */}
              <div
                className={cn(
                  "pointer-events-none absolute bottom-2 h-3.5 w-14 rounded-full bg-black/75 blur-[4px] transition-all duration-300",
                  ballPhase === "idle" ? "scale-100 opacity-100" : "scale-50 opacity-0"
                )}
              />

              {/* + Win TZS 880.00 Banner */}
              {winBanner !== null && (
                <div className="absolute inset-x-4 bottom-0 z-30 flex justify-center">
                  <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F5CE6]/90 via-[#1E88FF] to-[#0F5CE6]/90 px-4 py-1.5 text-xs font-black text-white shadow-[0_0_20px_rgba(30,136,255,0.5)]">
                    <span>+ Win</span>
                    <span className="tabular-nums">
                      {currency} {formatMoney(winBanner)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* SINGLE CONTINUOUS INTERACTIVE 1W FOOTBALL (Original Transparent PNG) */}
            {(() => {
              let leftPct = 50;
              let topPct = 84;
              let scale = 1;
              let rotateDeg = 0;
              let transitionStr = "all 260ms ease-out";

              if (ballPhase === "flying" && activeBallCoords) {
                leftPct = activeBallCoords.arenaX;
                topPct = activeBallCoords.arenaY;
                scale = 0.56;
                rotateDeg = activeBallCoords.spinDir * 340;
                transitionStr = "all 360ms cubic-bezier(0.16, 0.84, 0.34, 1)";
              } else if (ballPhase === "goal_settle" && activeBallCoords) {
                leftPct = activeBallCoords.arenaX;
                topPct = activeBallCoords.arenaY + 8;
                scale = 0.52;
                rotateDeg = activeBallCoords.spinDir * 420;
                transitionStr = "all 280ms ease-out";
              } else if (ballPhase === "save_rebound" && activeBallCoords) {
                leftPct = 50 + (activeBallCoords.arenaX - 50) * 0.25;
                topPct = 71;
                scale = 0.8;
                rotateDeg = -activeBallCoords.spinDir * 140;
                transitionStr = "all 420ms cubic-bezier(0.22, 0.61, 0.36, 1)";
              }

              return (
                <button
                  type="button"
                  disabled={isShooting}
                  onClick={() => {
                    if (isShooting) return;
                    const randomZone = Math.floor(Math.random() * GOAL_ZONES.length);
                    void handleShootZone(randomZone);
                  }}
                  aria-label="Kick penalty ball"
                  className={cn(
                    "absolute z-25 bg-transparent p-0 focus:outline-none will-change-transform",
                    ballPhase === "idle" && !isShooting
                      ? "cursor-pointer hover:brightness-105"
                      : "pointer-events-none"
                  )}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: `translate(-50%, -50%) scale(${scale}) rotate(${rotateDeg}deg)`,
                    transition: transitionStr,
                  }}
                >
                  <SoccerBallImg className="h-[62px] w-[62px] sm:h-[72px] sm:w-[72px]" />
                </button>
              );
            })()}
          </div>
        </div>

        {/* MULTIPLIER LADDER + SERIES TOGGLE */}
        <div className="mt-3 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {PENALTY_MULTIPLIERS.map((mult, idx) => {
              const stepNum = idx + 1;
              const isDisabledBySingle = !seriesMode && idx > 0;
              const isCompleted = currentStep >= stepNum;
              const isIdleFirst = !isRoundActive && idx === 0;
              const isNextStep = isRoundActive && currentStep === idx;

              return (
                <div
                  key={mult}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 transition sm:px-3.5",
                    isDisabledBySingle && "opacity-30",
                    isCompleted || isIdleFirst
                      ? "bg-[#1E7BFF] text-white shadow-[0_0_12px_rgba(30,123,255,0.4)]"
                      : isNextStep
                      ? "bg-[#1E2330] text-white ring-1 ring-white/15"
                      : "bg-[#13161E] text-slate-400"
                  )}
                >
                  <span className="text-[10px] leading-none">
                    {isCompleted ? "✓" : "⚽"}
                  </span>
                  <span className="mt-0.5 text-xs font-black tabular-nums">
                    {mult.toFixed(2)}x
                  </span>
                </div>
              );
            })}
          </div>

          {/* Series Toggle */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">Series</span>
            <button
              type="button"
              disabled={isRoundActive || isShooting}
              onClick={() => setSeriesMode((v) => !v)}
              aria-label="Toggle Series mode"
              className={cn(
                "relative h-6 w-11 rounded-full transition-colors disabled:opacity-50",
                seriesMode ? "bg-[#1E7BFF]" : "bg-[#262C3B]"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                  seriesMode && "translate-x-5"
                )}
              />
            </button>
          </div>
        </div>

        {/* ERROR MESSAGE */}
        {errorMsg && (
          <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* BETTING PANEL (Left: Stake + /2 x2 | Right: Bet / Withdraw) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.06] bg-[#13161E] p-2.5">
          {/* Stake Controls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl bg-[#1A1F2B] px-2.5 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400">{currency}</span>
                <input
                  type="number"
                  step="any"
                  disabled={isRoundActive || isShooting}
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-sm font-black text-white outline-none tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isRoundActive || isShooting}
                  onClick={() => handleStakeChange(-100)}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#252C3D] text-slate-300 hover:text-white disabled:opacity-40"
                  aria-label="Decrease stake"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isRoundActive || isShooting}
                  onClick={() => handleStakeChange(100)}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#252C3D] text-slate-300 hover:text-white disabled:opacity-40"
                  aria-label="Increase stake"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isRoundActive || isShooting}
                onClick={() => handleStakeFactor(0.5)}
                className="rounded-xl bg-[#1A1F2B] py-2 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                /2
              </button>
              <button
                type="button"
                disabled={isRoundActive || isShooting}
                onClick={() => handleStakeFactor(2)}
                className="rounded-xl bg-[#1A1F2B] py-2 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                x2
              </button>
            </div>
          </div>

          {/* Right Action Button: Bet ⚽ or Withdraw TZS {payout} */}
          {isRoundActive && currentStep > 0 ? (
            <button
              type="button"
              disabled={isShooting}
              onClick={() => void handleWithdraw()}
              className="flex flex-col items-center justify-center rounded-xl border border-[#22C55E]/40 bg-gradient-to-b from-[#164A33] to-[#0E3323] px-3 py-2 text-center shadow-lg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {isShooting ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#35E67A]" />
              ) : (
                <>
                  <span className="text-xs font-bold text-[#86EFAC]">Withdraw</span>
                  <span className="mt-0.5 text-sm font-black text-white tabular-nums">
                    {currency} {formatMoney(currentPotentialPayout)}
                  </span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isShooting}
              onClick={() => {
                const randomZone = Math.floor(Math.random() * GOAL_ZONES.length);
                void handleShootZone(randomZone);
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E88FF] to-[#0F62E6] px-4 py-3 text-base font-black text-white shadow-lg shadow-[#1E7BFF]/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-75"
            >
              {isShooting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <span>Bet</span>
                  <span className="text-lg leading-none">⚽</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* FLAG SELECTOR BAR */}
        <div className="mt-3 space-y-1.5">
          <div className="px-1 text-xs font-bold text-slate-400">Flag</div>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {FLAG_OPTIONS.map((flag) => {
              const isSelected = selectedFlag.code === flag.code;
              return (
                <button
                  key={flag.code}
                  type="button"
                  onClick={() => setSelectedFlag(flag)}
                  className={cn(
                    "shrink-0 rounded-xl p-1 transition",
                    isSelected
                      ? "bg-[#1E7BFF]/25 ring-2 ring-[#1E7BFF]"
                      : "bg-[#13161E] ring-1 ring-white/[0.06] hover:bg-[#1B202C]"
                  )}
                >
                  <FlagBadge flag={flag} size="md" />
                </button>
              );
            })}
          </div>
        </div>

        {/* LIVE BETS SECTION AT THE BOTTOM */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.06] bg-[#13161E]">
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
                      ? "bg-[#1E7BFF] text-white"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <span className="h-2 w-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
              <span className="tabular-nums">{onlineCount}</span>
              <span className="text-slate-500">online</span>
            </div>
          </div>

          <div className="grid grid-cols-[1.3fr_0.9fr_0.7fr_0.9fr] px-3.5 py-2 text-[11px] font-bold text-slate-500">
            <span>Player</span>
            <span>Bet</span>
            <span className="text-center">Coeff</span>
            <span className="text-right">Win</span>
          </div>

          <div className="max-h-72 divide-y divide-white/[0.04] overflow-y-auto px-3.5 pb-2">
            {displayedLiveRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No bets yet. Pick a corner and take your first shot!
              </div>
            ) : (
              displayedLiveRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.3fr_0.9fr_0.7fr_0.9fr] items-center py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-1.5 pr-2">
                    {row.flag === "1W" ? (
                      <span className="inline-flex h-4 w-6 shrink-0 items-center justify-center rounded-[3px] bg-gradient-to-br from-[#2B8CFF] to-[#005CE6] text-[8px] font-black italic text-white">
                        1W
                      </span>
                    ) : (
                      <FlagSvg code={row.flag} className="h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-white/10" />
                    )}
                    <span className="truncate font-semibold text-slate-200">
                      {row.player}
                    </span>
                  </div>
                  <div className="font-bold text-slate-300 tabular-nums">
                    {formatMoney(row.bet)}
                  </div>
                  <div className="text-center font-black tabular-nums">
                    {row.multiplier !== null ? (
                      <span className="rounded-md bg-[#1E7BFF]/20 px-1.5 py-0.5 text-[11px] text-[#60A5FA]">
                        {row.multiplier.toFixed(2)}x
                      </span>
                    ) : (
                      <span className="text-slate-600">--</span>
                    )}
                  </div>
                  <div className="text-right font-extrabold tabular-nums">
                    {row.win !== null ? (
                      <span className="text-[#35E67A]">{formatMoney(row.win)}</span>
                    ) : (
                      <span className="text-slate-600">--</span>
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
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#13161E] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">How to play Penalty</h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="rounded-lg bg-[#1F2533] p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                1. Choose your stake and flag, then tap <strong>Bet ⚽</strong> or
                click any of the <strong>5 target zones</strong> inside the goal.
              </li>
              <li>
                2. Beat the goalkeeper to score and climb the multiplier ladder:{" "}
                <strong>1.76x → 3.30x → 7.08x → 15.17x</strong>.
              </li>
              <li>
                3. With <strong>Series</strong> ON, you can tap{" "}
                <strong>Withdraw</strong> after any goal to lock in your winnings, or
                keep shooting for a bigger multiplier.
              </li>
              <li>
                4. Turn <strong>Series</strong> OFF for fast single-shot rounds at{" "}
                <strong>1.76x</strong>.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="mt-4 w-full rounded-xl bg-[#1E7BFF] py-2.5 text-xs font-black text-white"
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
