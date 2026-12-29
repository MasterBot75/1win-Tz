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

interface CoinFlipGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type CoinSide = "heads" | "tails";
type LiveTab = "live" | "my" | "top";

interface WinBannerState {
  id: number;
  multiplier: number;
  payout: number;
}

interface LiveBetRow {
  id: string;
  player: string;
  side: CoinSide;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const SERIES_STEPS = Array.from({ length: 10 }, (_, idx) => ({
  step: idx + 1,
  multiplier: Number((1.88 * Math.pow(2, idx)).toFixed(2)),
}));

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 260, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 15, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 370, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const LIVE_NAMES = [
  "DarFlip255",
  "Kirill990",
  "S14c14",
  "MoshiGold",
  "ZanzibarPro",
  "SimbaCoin",
  "ArushaKing",
  "Poovi",
  "stib6c",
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

/** Crisp SVG Coin Face (Gold for Heads, Silver/Ice-Blue for Tails) */
function CoinFaceSvg({ side }: { side: CoinSide }) {
  const isGold = side === "heads";
  const gradId = isGold ? "coinGoldGrad" : "coinSilverGrad";
  const ringGradId = isGold ? "coinGoldRing" : "coinSilverRing";
  const pathId = isGold ? "coinGoldTextPath" : "coinSilverTextPath";

  return (
    <svg viewBox="0 0 220 220" className="h-full w-full select-none" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor={isGold ? "#FFF2A6" : "#F8FAFC"} />
          <stop offset="48%" stopColor={isGold ? "#F5BC2E" : "#C5D4E3"} />
          <stop offset="85%" stopColor={isGold ? "#C57E0E" : "#8FA5BC"} />
          <stop offset="100%" stopColor={isGold ? "#8F5404" : "#64748B"} />
        </radialGradient>
        <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isGold ? "#FEF08A" : "#FFFFFF"} />
          <stop offset="100%" stopColor={isGold ? "#92400E" : "#475569"} />
        </linearGradient>
        <path
          id={pathId}
          d="M 110, 110 m -74, 0 a 74,74 0 1,1 148,0 a 74,74 0 1,1 -148,0"
        />
      </defs>

      {/* Outer beveled edge */}
      <circle
        cx="110"
        cy="110"
        r="105"
        fill={`url(#${gradId})`}
        stroke={`url(#${ringGradId})`}
        strokeWidth="6"
      />
      {/* Milled inner ring */}
      <circle
        cx="110"
        cy="110"
        r="92"
        fill="none"
        stroke={isGold ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.65)"}
        strokeWidth="2"
      />
      <circle
        cx="110"
        cy="110"
        r="62"
        fill="none"
        stroke={isGold ? "rgba(120,63,4,0.35)" : "rgba(51,65,85,0.35)"}
        strokeWidth="2"
      />

      {/* Circular PLAY AND WIN inscription */}
      <text
        fill={isGold ? "rgba(120,63,4,0.62)" : "rgba(51,65,85,0.65)"}
        fontSize="11.5"
        fontWeight="800"
        letterSpacing="3.2"
      >
        <textPath href={`#${pathId}`} startOffset="4%">
          PLAY AND WIN  •  PLAY AND WIN  •  PLAY AND WIN  •
        </textPath>
      </text>

      {/* Embossed 1win center mark */}
      <text
        x="110"
        y="123"
        textAnchor="middle"
        fill={isGold ? "rgba(120,63,4,0.48)" : "rgba(30,41,59,0.52)"}
        fontSize="44"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-1.5"
      >
        1win
      </text>
      <text
        x="108.5"
        y="121.5"
        textAnchor="middle"
        fill={isGold ? "#FFF5C2" : "#F8FAFC"}
        opacity="0.72"
        fontSize="44"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-1.5"
      >
        1win
      </text>
    </svg>
  );
}

/** Mini real coin PNG indicator for the Series multiplier ladder & Live Bets */
function MiniStepIcon({ side, className }: { side?: CoinSide; className?: string }) {
  if (!side) {
    return (
      <span
        className={cn(
          "inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/10 text-[9px] font-black text-slate-400",
          className
        )}
      >
        ?
      </span>
    );
  }
  return (
    <img
      src={side === "heads" ? "/games/coinflip-heads.png" : "/games/coinflip-tails.png"}
      alt={side}
      draggable={false}
      className={cn("h-4 w-4 object-contain select-none", className)}
    />
  );
}

const WIN_SPARKLE_POINTS = [
  { top: "14%", left: "26%", delay: "0ms" },
  { top: "22%", left: "74%", delay: "220ms" },
  { top: "76%", left: "24%", delay: "410ms" },
  { top: "80%", left: "72%", delay: "160ms" },
  { top: "48%", left: "16%", delay: "320ms" },
  { top: "44%", left: "82%", delay: "500ms" },
];

export function CoinFlipGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: CoinFlipGameProps) {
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

  // Active Series round state
  const [activeRoundId, setActiveRoundId] = useState<string | null>(null);
  const [activeStake, setActiveStake] = useState<number>(cfg.defaultStake);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [wonSides, setWonSides] = useState<CoinSide[]>([]);

  // Coin 3D flip animation state
  const [isFlipping, setIsFlipping] = useState<boolean>(false);
  const [rotationDeg, setRotationDeg] = useState<number>(0); // 0 = heads (gold), 180 = tails (silver)
  const [currentFace, setCurrentFace] = useState<CoinSide>("heads");
  const [auraState, setAuraState] = useState<"idle" | "win" | "loss">("idle");
  const [recentFlips, setRecentFlips] = useState<CoinSide[]>([
    "heads",
    "heads",
    "heads",
    "tails",
    "tails",
  ]);
  const [winBanner, setWinBanner] = useState<WinBannerState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets bottom section
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [onlineCount, setOnlineCount] = useState<number>(34);
  const [liveBets, setLiveBets] = useState<LiveBetRow[]>(() => [
    { id: "cf-1", player: "DarFlip255", side: "heads", bet: 500, multiplier: 1.88, win: 940 },
    { id: "cf-2", player: "Kirill990", side: "tails", bet: 1000, multiplier: 3.76, win: 3760 },
    { id: "cf-3", player: "S14c14", side: "heads", bet: 500, multiplier: null, win: null },
    { id: "cf-4", player: "MoshiGold", side: "heads", bet: 2000, multiplier: 7.52, win: 15040 },
    { id: "cf-5", player: "ZanzibarPro", side: "tails", bet: 500, multiplier: 1.88, win: 940 },
  ]);
  const [myBets, setMyBets] = useState<LiveBetRow[]>([]);

  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (user) setLiveBalance(Number(user.wallet.balance));
  }, [user]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStakeInput(cfg.defaultStake.toFixed(2));
  }, [cfg.demoStart, cfg.defaultStake]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  // Organic Live Bets feed
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      setOnlineCount((c) => Math.max(18, Math.min(68, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const side: CoinSide = Math.random() < 0.5 ? "heads" : "tails";
      const bet = [500, 1000, 2000, 5000, 10000][Math.floor(Math.random() * 5)];
      const won = Math.random() < 0.5;
      const mult = won
        ? [1.88, 1.88, 1.88, 3.76, 3.76, 7.52, 15.04][Math.floor(Math.random() * 7)]
        : null;
      setLiveBets((prev) => [
        {
          id: `cf-${Date.now()}-${Math.random()}`,
          player,
          side,
          bet,
          multiplier: mult,
          win: mult ? Number((bet * mult).toFixed(2)) : null,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3100);
    return () => clearInterval(interval);
  }, [stage]);

  const playTone = useCallback(
    (kind: "flip" | "win" | "loss") => {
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

        if (kind === "flip") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(920, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(1480, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.05, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
          osc.start();
          osc.stop(ctx.currentTime + 0.14);
        } else if (kind === "win") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08);
          osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.16);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
          osc.start();
          osc.stop(ctx.currentTime + 0.34);
        } else {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(210, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(115, ctx.currentTime + 0.16);
          gain.gain.setValueAtTime(0.045, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
          osc.start();
          osc.stop(ctx.currentTime + 0.18);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const balParts = formatMoneyParts(displayedBalance);
  const isRoundActive = activeRoundId !== null;
  const currentPotentialPayout =
    currentStep > 0
      ? Number((activeStake * SERIES_STEPS[currentStep - 1].multiplier).toFixed(2))
      : 0;

  const parsedStakeNum = parseFloat(stakeInput);
  const singlePossiblePayout =
    Number.isFinite(parsedStakeNum) && parsedStakeNum > 0
      ? Number((parsedStakeNum * 1.88).toFixed(2))
      : 0;

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((r) => r.win !== null)
      .sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
      .slice(0, 15);
  }, [myBets, liveBets]);

  const recordBetRow = useCallback(
    (side: CoinSide, bet: number, multiplier: number | null, win: number | null) => {
      const playerLabel = user?.email?.split("@")[0] || "You";
      const row: LiveBetRow = {
        id: `my-${Date.now()}-${Math.random()}`,
        player: playerLabel,
        side,
        bet,
        multiplier,
        win,
      };
      setMyBets((prev) => [row, ...prev.slice(0, 29)]);
      setLiveBets((prev) => [row, ...prev.slice(0, 24)]);
    },
    [user?.email]
  );

  const showWinBanner = useCallback((multiplier: number, payout: number) => {
    setWinBanner({ id: Date.now(), multiplier, payout });
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setWinBanner(null), 2800);
  }, []);

  const handleStakeChange = (delta: number) => {
    if (isRoundActive || isFlipping) return;
    const base = Number.isFinite(parsedStakeNum) ? parsedStakeNum : cfg.defaultStake;
    const next = Math.max(cfg.min, Math.min(cfg.max, base + delta));
    setStakeInput(next.toFixed(2));
  };

  const handleStakeFactor = (factor: number) => {
    if (isRoundActive || isFlipping) return;
    const base = Number.isFinite(parsedStakeNum) ? parsedStakeNum : cfg.defaultStake;
    const next = Math.max(cfg.min, Math.min(cfg.max, base * factor));
    setStakeInput(next.toFixed(2));
  };

  const handlePickSide = async (pick: CoinSide) => {
    if (isFlipping) return;
    setErrorMsg(null);
    setWinBanner(null);

    const stakeToUse = isRoundActive ? activeStake : parsedStakeNum;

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

    setIsFlipping(true);
    setAuraState("idle");
    playTone("flip");

    let resultSide: CoinSide = pick;
    let won = false;
    let nextStep = currentStep;
    let nextStatus: "active" | "lost" | "won" = "active";
    let roundId = activeRoundId;
    let payout = 0;
    let nextBalance = displayedBalance;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/coinflip", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            !isRoundActive
              ? {
                  action: "start",
                  stake: stakeToUse,
                  series: seriesMode,
                  pick,
                }
              : {
                  action: "flip",
                  roundId: activeRoundId,
                  pick,
                }
          ),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Flip failed. Please try again.");
          setIsFlipping(false);
          return;
        }
        roundId = data.roundId;
        resultSide = data.resultSide as CoinSide;
        won = Boolean(data.won);
        nextStep = Number(data.step ?? 0);
        nextStatus = data.status;
        payout = Number(data.payout ?? 0);
        if (typeof data.balance === "number") nextBalance = data.balance;
        if (!isRoundActive) {
          setActiveStake(stakeToUse);
          setLiveBalance((b) => Math.max(0, b - stakeToUse));
        }
      } catch {
        setErrorMsg("Network error. Please try again.");
        setIsFlipping(false);
        return;
      }
    } else {
      if (!isRoundActive) {
        roundId = `demo_${Date.now()}`;
        setActiveStake(stakeToUse);
        setDemoBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
      }
      resultSide = Math.random() < 0.5 ? "heads" : "tails";
      won = resultSide === pick;
      if (!won) {
        nextStatus = "lost";
      } else {
        nextStep = (isRoundActive ? currentStep : 0) + 1;
        if (!seriesMode || nextStep >= SERIES_STEPS.length) {
          nextStatus = "won";
          payout = Number((stakeToUse * SERIES_STEPS[nextStep - 1].multiplier).toFixed(2));
        } else {
          nextStatus = "active";
        }
      }
    }

    // Snappy 3-revolution 3D spin landing cleanly on target face (0 mod 360 = heads, 180 mod 360 = tails)
    setRotationDeg((prev) => {
      const baseTurns = Math.floor(prev / 360) * 360 + 360 * 3;
      return resultSide === "heads" ? baseTurns : baseTurns + 180;
    });

    flipTimerRef.current = setTimeout(() => {
      setCurrentFace(resultSide);
      setRecentFlips((prev) => [resultSide, ...prev.slice(0, 11)]);
      if (won) {
        playTone("win");
        setAuraState("win");
        setCurrentStep(nextStep);
        setWonSides((prev) => (isRoundActive ? [...prev, resultSide] : [resultSide]));

        if (nextStatus === "won") {
          setActiveRoundId(null);
          const mult = SERIES_STEPS[nextStep - 1].multiplier;
          if (playMode === "real") {
            setLiveBalance(nextBalance);
            void refreshUser();
          } else {
            setDemoBalance((b) => Number((b + payout).toFixed(2)));
          }
          showWinBanner(mult, payout);
          recordBetRow(pick, stakeToUse, mult, payout);
          setCurrentStep(0);
          setWonSides([]);
        } else {
          setActiveRoundId(roundId);
        }
      } else {
        playTone("loss");
        setAuraState("loss");
        setActiveRoundId(null);
        setCurrentStep(0);
        setWonSides([]);
        recordBetRow(pick, stakeToUse, null, null);
        if (playMode === "real") void refreshUser();
      }
      setIsFlipping(false);
    }, 720);
  };

  const handleWithdraw = async () => {
    if (!isRoundActive || currentStep < 1 || isFlipping) return;
    setErrorMsg(null);
    setIsFlipping(true);

    const mult = SERIES_STEPS[currentStep - 1].multiplier;
    let payout = Number((activeStake * mult).toFixed(2));

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/coinflip", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "withdraw", roundId: activeRoundId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Could not withdraw winnings.");
          setIsFlipping(false);
          return;
        }
        payout = Number(data.payout ?? payout);
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();
      } catch {
        setErrorMsg("Network error while withdrawing.");
        setIsFlipping(false);
        return;
      }
    } else {
      setDemoBalance((b) => Number((b + payout).toFixed(2)));
    }

    playTone("win");
    setAuraState("win");
    showWinBanner(mult, payout);
    recordBetRow(currentFace, activeStake, mult, payout);
    setActiveRoundId(null);
    setCurrentStep(0);
    setWonSides([]);
    setIsFlipping(false);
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
          title="Coinflip"
          description="1win Games · Pick Heads or Tails, double your payout every flip in Series mode, and cash out anytime"
          coverSrc="/games/coinflip.jpg"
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
          title="Coinflip"
          coverSrc="/games/coinflip.jpg"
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
  // STAGE 2: LIVE GAMEPLAY (1win · COINFLIP Dark #0B0D12 Theme)
  // =========================================================================
  const displayedLiveRows =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

  const auraClass =
    auraState === "win"
      ? "bg-[#22C55E]/35"
      : auraState === "loss"
      ? "bg-rose-500/35"
      : currentFace === "heads"
      ? "bg-[#F59E0B]/25"
      : "bg-[#94A3B8]/20";

  return (
    <div
      className={cn(
        "w-full bg-[#0B0D12] text-white lg:bg-transparent",
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-[#07161F] p-4"
          : "fixed inset-0 z-50 overflow-y-auto lg:static lg:z-auto lg:overflow-visible"
      )}
    >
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

      {/* Desktop Outer Top Utility Bar (Exact match to screenshot) */}
      <div className="hidden items-center justify-between pb-3 pt-1 lg:flex">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102533] px-3.5 py-2 text-xs font-bold text-[#DCEBF4] ring-1 ring-white/[0.06] transition hover:bg-[#173446]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back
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
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            aria-label="Share"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
              aria-label="Bookmark"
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
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            aria-label="Fullscreen"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content (Mobile vertical stack + Desktop 2-column dark theater matching screenshot!) */}
      <div className="mx-auto max-w-4xl px-3 pt-2 pb-24 lg:max-w-none lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.06] lg:bg-[#111318] lg:p-0 lg:shadow-2xl">
        {/* Desktop Inner Top Bar: Balance | 1win x COINFLIP | Mute Switch + Settings */}
        <div className="hidden items-center justify-between px-5 py-3.5 lg:flex">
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
            <span>COINFLIP</span>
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
                {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Rules"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Mobile Game Header: 1win · COINFLIP */}
        <div className="flex items-center justify-center py-1.5 lg:hidden">
          <span className="text-base font-black italic tracking-tight text-white">
            1win
          </span>
          <span className="mx-1.5 text-sm text-white/40">·</span>
          <span className="text-base font-black tracking-wider text-white uppercase">
            COINFLIP
          </span>
        </div>

        {/* Mobile Balance + Audio/Settings Row */}
        <div className="flex items-center justify-between px-1 pb-2 lg:hidden">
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

        {/* Desktop 2-Column Body: Left Controls Sidebar + Right Coin Stage & Bottom Live Bets */}
        <div className="lg:grid lg:grid-cols-[296px_1fr] lg:gap-4 lg:px-4 lg:pb-4 xl:grid-cols-[314px_1fr]">
          {/* DESKTOP LEFT CONTROLS SIDEBAR */}
          <div className="hidden flex-col gap-2.5 lg:flex">
            {/* Card 1: Stake + /2 x2 + Heads / Tails */}
            <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
              <div className="mb-2 flex items-center justify-between rounded-lg bg-[#23262E] px-3 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400">{currency}</span>
                  <input
                    type="number"
                    step="any"
                    disabled={isRoundActive || isFlipping}
                    value={stakeInput}
                    onChange={(e) => setStakeInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-sm font-extrabold text-white outline-none tabular-nums disabled:opacity-60"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRoundActive || isFlipping}
                    onClick={() => handleStakeChange(-100)}
                    aria-label="Decrease stake"
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isRoundActive || isFlipping}
                    onClick={() => handleStakeChange(100)}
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
                  disabled={isRoundActive || isFlipping}
                  onClick={() => handleStakeFactor(0.5)}
                  className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={isRoundActive || isFlipping}
                  onClick={() => handleStakeFactor(2)}
                  className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                >
                  x2
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isFlipping}
                  onClick={() => void handlePickSide("heads")}
                  className={cn(
                    "flex h-11 items-center justify-center rounded-xl text-sm font-extrabold transition active:scale-[0.98]",
                    isFlipping
                      ? "bg-[#5B4519] text-[#FDE68A]/70"
                      : "bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#D97706] text-[#0B0D12] shadow-md hover:brightness-105"
                  )}
                >
                  {isFlipping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Heads"}
                </button>
                <button
                  type="button"
                  disabled={isFlipping}
                  onClick={() => void handlePickSide("tails")}
                  className={cn(
                    "flex h-11 items-center justify-center rounded-xl text-sm font-extrabold transition active:scale-[0.98]",
                    isFlipping
                      ? "bg-[#2C3744] text-slate-300/70"
                      : "bg-gradient-to-r from-[#E2F1FC] via-[#B4D1E6] to-[#87ABC4] text-[#0B0D12] shadow-md hover:brightness-105"
                  )}
                >
                  {isFlipping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Tails"}
                </button>
              </div>
            </div>

            {/* Card 2: Series Multipliers + Series Toggle */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#181A20] p-2.5">
              <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                {SERIES_STEPS.slice(0, 3).map((item, idx) => {
                  const isCompleted = currentStep >= item.step;
                  const wonFace = wonSides[idx];
                  return (
                    <div
                      key={`ds-${item.step}`}
                      className={cn(
                        "flex min-w-[44px] flex-1 flex-col items-center justify-center rounded-lg px-1.5 py-1.5 text-center transition",
                        isCompleted
                          ? "border border-white/50 bg-[#252B3B] text-white"
                          : "border border-white/[0.05] bg-[#22252D] text-slate-400"
                      )}
                    >
                      <MiniStepIcon side={wonFace} />
                      <span className="mt-0.5 text-[10.5px] font-bold tabular-nums">
                        x{item.multiplier}
                      </span>
                    </div>
                  );
                })}
                <span className="flex h-6 w-5 shrink-0 items-center justify-center rounded bg-[#22252D] text-slate-400">
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2 pl-1">
                <span className="text-xs font-semibold text-slate-300">Series</span>
                <button
                  type="button"
                  disabled={isRoundActive || isFlipping}
                  onClick={() => setSeriesMode((v) => !v)}
                  aria-label="Toggle Series mode"
                  className={cn(
                    "relative h-5.5 w-10 rounded-full transition-colors disabled:opacity-50",
                    seriesMode ? "bg-[#0075FF]" : "bg-[#2A303D]"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
                      seriesMode && "translate-x-4.5"
                    )}
                  />
                </button>
              </div>
            </div>

            {/* Card 3: Withdraw Button + Provably Fair Footer */}
            <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
              <div>
                <button
                  type="button"
                  disabled={!seriesMode || !isRoundActive || currentStep < 1 || isFlipping}
                  onClick={() => void handleWithdraw()}
                  className={cn(
                    "flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold tabular-nums transition active:scale-[0.99]",
                    seriesMode && isRoundActive && currentStep > 0
                      ? "border-[#22C55E]/45 bg-gradient-to-b from-[#164A33] to-[#0F3524] text-white shadow-lg hover:brightness-110"
                      : "cursor-not-allowed border-[#22C55E]/20 bg-[#131819] text-slate-500"
                  )}
                >
                  <span>Withdraw</span>
                  <span>
                    {currency} {formatMoney(seriesMode ? currentPotentialPayout : 0)}
                  </span>
                </button>

                {errorMsg && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-2 text-[11px] font-semibold text-rose-200">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="mt-8 flex items-center gap-1.5 pt-3 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                <span>
                  Provably fair{" "}
                  <strong className="font-bold text-white">protected</strong>
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT STAGE COLUMN (Shared 3D Coin Stage + Bottom Live Bets) */}
          <div className="flex min-w-0 flex-col justify-between gap-3">

        {/* Recent Flips Mini-Coin Strip (Mobile) */}
        <div className="no-scrollbar mb-2 flex items-center gap-2 overflow-x-auto px-1 lg:hidden">
          {recentFlips.map((side, idx) => (
            <img
              key={`rf-${idx}-${side}`}
              src={side === "heads" ? "/games/coinflip-heads.png" : "/games/coinflip-tails.png"}
              alt={side}
              draggable={false}
              className="h-6 w-6 shrink-0 object-contain select-none transition-opacity"
              style={{ opacity: Math.max(0.28, 1 - idx * 0.1) }}
            />
          ))}
        </div>

        {/* 3D COIN ARENA */}
        <div className="relative flex h-[285px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.06] bg-[#090B10] shadow-2xl sm:h-[310px] lg:min-h-[340px] lg:flex-1 lg:border-0 lg:bg-transparent lg:shadow-none">
          {/* You Win! 🎉 Toast Overlay (exact match to video 00:07.5 & 00:11.5) */}
          {winBanner && (
            <div
              key={winBanner.id}
              className="absolute inset-x-3 top-3 z-30 mx-auto max-w-md animate-in fade-in slide-in-from-top-2 duration-200"
            >
              <div className="flex items-center justify-between rounded-2xl border border-[#1E7BFF]/40 bg-[#131924]/95 px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.6)] backdrop-blur-md">
                <div>
                  <div className="text-sm font-black text-white">You Win! 🎉</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-400">
                    Multiplier{" "}
                    <span className="font-black text-[#3898FF] tabular-nums">
                      x{winBanner.multiplier.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-[#1E7BFF]/40 bg-[#0D1420] px-3.5 py-2 text-sm font-black text-white tabular-nums">
                  {currency} {formatMoney(winBanner.payout)}
                </div>
              </div>
            </div>
          )}

          {/* Soft Radial Aura Glow Behind Coin (hides during flip, bursts green on win / red on loss) */}
          <div
            className={cn(
              "pointer-events-none absolute h-56 w-56 rounded-full blur-3xl transition-all duration-300",
              isFlipping ? "opacity-0 scale-90" : "opacity-100 scale-100",
              auraClass
            )}
          />

          {/* Twinkling Green Sparkle Dots on Win (matches video 00:07.0 & 00:11.0) */}
          {!isFlipping && auraState === "win" && (
            <div className="pointer-events-none absolute inset-0 z-10">
              {WIN_SPARKLE_POINTS.map((pt, i) => (
                <span
                  key={i}
                  className="cf-win-sparkle absolute h-1.5 w-1.5 rounded-full bg-[#4ADE80] shadow-[0_0_8px_#22C55E]"
                  style={{ top: pt.top, left: pt.left, animationDelay: pt.delay }}
                />
              ))}
            </div>
          )}

          {/* 3D Rotating Transparent Coin PNGs (Zero backgrounds, borders, shadows, or square containers) */}
          <div
            className="relative h-44 w-44 sm:h-48 sm:w-48"
            style={{ perspective: "900px" }}
          >
            <div
              className="relative h-full w-full will-change-transform"
              style={{
                transformStyle: "preserve-3d",
                transform: `rotateY(${rotationDeg}deg) scale(${isFlipping ? 1.08 : 1})`,
                transition: "transform 0.72s cubic-bezier(0.20, 0.90, 0.25, 1.03)",
              }}
            >
              {/* Front Face: HEADS (Transparent Gold PNG) */}
              <img
                src="/games/coinflip-heads.png"
                alt="Heads 1win Gold Coin"
                draggable={false}
                className="absolute inset-0 h-full w-full object-contain select-none"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                }}
              />

              {/* Back Face: TAILS (Transparent Silver PNG) */}
              <img
                src="/games/coinflip-tails.png"
                alt="Tails 1win Silver Coin"
                draggable={false}
                className="absolute inset-0 h-full w-full object-contain select-none"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              />
            </div>
          </div>
        </div>

        {/* MOBILE CONTROLS STACK (Hidden on Desktop where Left Sidebar holds them) */}
        <div className="lg:hidden">
        {/* MULTIPLIER LADDER (Series ON) OR POSSIBLE PAYOUT BAR (Series OFF) */}
        <div className="mt-3 flex items-center justify-between gap-2 px-0.5">
          {seriesMode ? (
            <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
              {SERIES_STEPS.map((item, idx) => {
                const isCompleted = currentStep >= item.step;
                const wonFace = wonSides[idx];
                return (
                  <div
                    key={item.step}
                    className={cn(
                      "flex shrink-0 flex-col items-center justify-center rounded-xl px-3 py-1.5 transition",
                      isCompleted
                        ? "border border-white/60 bg-[#1E2534] text-white shadow-sm"
                        : "border border-white/[0.05] bg-[#13161E] text-slate-400"
                    )}
                  >
                    <MiniStepIcon side={wonFace} />
                    <span className="mt-1 text-xs font-black tabular-nums">
                      x{item.multiplier}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 items-center gap-6 px-1">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Possible payout
                </div>
                <div className="text-sm font-black text-white tabular-nums">
                  {currency} {formatMoney(singlePossiblePayout)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Multiplier
                </div>
                <div className="text-sm font-black text-white tabular-nums">
                  x1.88
                </div>
              </div>
            </div>
          )}

          {/* Series Toggle */}
          <div className="flex shrink-0 items-center gap-2 pl-2">
            <span className="text-xs font-bold text-slate-400">Series</span>
            <button
              type="button"
              disabled={isRoundActive || isFlipping}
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

        {/* BETTING PANEL (Left: Stake + /2 x2 | Right: Gold Heads + Silver Tails) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.06] bg-[#13161E] p-2.5">
          {/* Left: Stake Input & Quick Adjust */}
          <div className="flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between rounded-xl bg-[#1A1F2B] px-2.5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400">
                  {currency}
                </span>
                <input
                  type="number"
                  step="any"
                  disabled={isRoundActive || isFlipping}
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-sm font-black text-white outline-none tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isRoundActive || isFlipping}
                  onClick={() => handleStakeChange(-100)}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#252C3D] text-slate-300 hover:text-white disabled:opacity-40"
                  aria-label="Decrease stake"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isRoundActive || isFlipping}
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
                disabled={isRoundActive || isFlipping}
                onClick={() => handleStakeFactor(0.5)}
                className="rounded-xl bg-[#1A1F2B] py-2.5 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                /2
              </button>
              <button
                type="button"
                disabled={isRoundActive || isFlipping}
                onClick={() => handleStakeFactor(2)}
                className="rounded-xl bg-[#1A1F2B] py-2.5 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                x2
              </button>
            </div>
          </div>

          {/* Right: Heads (Gold) & Tails (Silver) Buttons */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={isFlipping}
              onClick={() => void handlePickSide("heads")}
              className={cn(
                "flex h-12 items-center justify-center rounded-xl text-sm font-black transition active:scale-[0.99]",
                isFlipping
                  ? "bg-[#5B4519] text-[#FDE68A]/70"
                  : "bg-gradient-to-b from-[#F5BC2E] to-[#D48B14] text-[#0B0D12] shadow-md shadow-[#EAB308]/20 hover:brightness-105"
              )}
            >
              {isFlipping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Heads"}
            </button>

            <button
              type="button"
              disabled={isFlipping}
              onClick={() => void handlePickSide("tails")}
              className={cn(
                "flex h-12 items-center justify-center rounded-xl text-sm font-black transition active:scale-[0.99]",
                isFlipping
                  ? "bg-[#2C3744] text-slate-300/70"
                  : "bg-gradient-to-b from-[#CBE0EE] to-[#87A5BA] text-[#0B0D12] shadow-md shadow-sky-200/10 hover:brightness-105"
              )}
            >
              {isFlipping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Tails"}
            </button>
          </div>
        </div>

        {/* FULL-WIDTH WITHDRAW BUTTON (Shown in Series mode, exact match to video) */}
        {seriesMode && (
          <button
            type="button"
            disabled={!isRoundActive || currentStep < 1 || isFlipping}
            onClick={() => void handleWithdraw()}
            className={cn(
              "mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border text-sm font-black tabular-nums transition active:scale-[0.99]",
              isRoundActive && currentStep > 0
                ? "border-[#22C55E]/40 bg-gradient-to-b from-[#164A33] to-[#0F3524] text-white shadow-lg shadow-emerald-950/40 hover:brightness-110"
                : "cursor-not-allowed border-white/[0.06] bg-[#13161E] text-slate-500"
            )}
          >
            <span>Withdraw</span>
            <span>
              {currency} {formatMoney(currentPotentialPayout)}
            </span>
          </button>
        )}
        </div>

        {/* LIVE BETS SECTION AT THE BOTTOM */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.06] bg-[#13161E] lg:mt-0 lg:rounded-xl lg:bg-[#181A20]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
            <h3 className="hidden text-sm font-extrabold text-white lg:block">
              Live Bets
            </h3>

            <div className="flex items-center gap-1.5 lg:rounded-lg lg:bg-[#111318] lg:p-1">
              <button
                type="button"
                onClick={() => setLiveTab("live")}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition lg:rounded-md lg:py-1",
                  liveTab === "live"
                    ? "bg-[#0075FF] text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <span className="hidden h-1.5 w-1.5 rounded-full bg-white lg:inline-block" />
                <span>Live</span>
                <span className="hidden opacity-60 lg:inline">|</span>
                <Users className="hidden h-3 w-3 lg:inline" />
                <span className="hidden lg:inline">{onlineCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setLiveTab("my")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-bold transition lg:rounded-md lg:py-1",
                  liveTab === "my"
                    ? "bg-[#0075FF] text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                My
              </button>
              <button
                type="button"
                onClick={() => setLiveTab("top")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-bold transition lg:rounded-md lg:py-1",
                  liveTab === "top"
                    ? "bg-[#0075FF] text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                Top
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300 lg:hidden">
              <span className="h-2 w-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
              <span className="tabular-nums">{onlineCount}</span>
              <span className="text-slate-500">online</span>
            </div>
          </div>

          <div className="grid grid-cols-[1.2fr_0.6fr_0.9fr_0.7fr_0.9fr] px-3.5 py-2 text-[11px] font-bold text-slate-500">
            <span>Player</span>
            <span className="text-center">Side</span>
            <span>Bet</span>
            <span className="text-center">Coeff</span>
            <span className="text-right">Win</span>
          </div>

          <div className="max-h-72 divide-y divide-white/[0.04] overflow-y-auto px-3.5 pb-2 lg:max-h-[145px]">
            {displayedLiveRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No bets yet. Pick Heads or Tails to start flipping!
              </div>
            ) : (
              displayedLiveRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.2fr_0.6fr_0.9fr_0.7fr_0.9fr] items-center py-2 text-xs"
                >
                  <span className="truncate pr-2 font-semibold text-slate-200">
                    {row.player}
                  </span>
                  <div className="flex justify-center">
                    <MiniStepIcon side={row.side} />
                  </div>
                  <div className="font-bold text-slate-300 tabular-nums">
                    {formatMoney(row.bet)}
                  </div>
                  <div className="text-center font-black tabular-nums">
                    {row.multiplier !== null ? (
                      <span className="rounded-md bg-[#1E7BFF]/20 px-1.5 py-0.5 text-[11px] text-[#60A5FA]">
                        x{row.multiplier.toFixed(2)}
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
        </div>
      </div>

      {/* Desktop Game Info Row below theater */}
      {!fullscreen && (
        <div className="mt-4 hidden items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4 lg:flex">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/coinflip.jpg"
              alt="Coinflip"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Coinflip</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Coinflip Game by 1win Games: Play Online at 1win
            </p>
          </div>
        </div>
      )}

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
              <h3 className="text-base font-black">How to play Coinflip</h3>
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
                1. Set your stake and choose <strong>Heads (Gold)</strong> or{" "}
                <strong>Tails (Silver)</strong>.
              </li>
              <li>
                2. Each winning flip doubles your multiplier:{" "}
                <strong>x1.88 → x3.76 → x7.52 → x15.04 → x30.08...</strong>
              </li>
              <li>
                3. With <strong>Series</strong> ON, keep flipping to build your streak
                or tap <strong>Withdraw</strong> anytime to bank your payout.
              </li>
              <li>
                4. Turn <strong>Series</strong> OFF for instant single-flip rounds at{" "}
                <strong>x1.88</strong>.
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
