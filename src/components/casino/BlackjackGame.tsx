"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  Crown,
  Hand,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Skull,
  SquarePlus,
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
  canSplitHand,
  drawBjCardLocal,
  evaluate21Plus3,
  evaluateBjHand,
  evaluatePerfectPairs,
  formatBjRank,
  getBjSuitSymbol,
  isBjRedSuit,
  playDealerToStand,
  settleHandAgainstDealer,
  type BjCard,
  type BjPlayerHandState,
  type BjSideBetResult,
} from "@/lib/casino/blackjack-engine";

interface BlackjackGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type LiveTab = "live" | "my" | "top";
type BetModeTab = "standard" | "side";

interface BjLiveBet {
  id: string;
  player: string;
  stake: number;
  multiplier: number;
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
  "sBWrRnb",
  "LithoAtlas4109",
  "DarAce21",
  "MwanzaKing",
  "ZanzibarBJ",
  "ArushaSplit",
  "Tanga21",
  "SimbaDealer",
];

function splitAmountParts(amount: number): { whole: string; frac: string } {
  const fixed = Math.max(0, amount).toFixed(2);
  const [w, f] = fixed.split(".");
  return { whole: Number(w).toLocaleString("en-US"), frac: `.${f}` };
}

function buildSeedLiveBets(currency: SupportedCurrency): BjLiveBet[] {
  const stakes =
    currency === "KES"
      ? [50, 100, 250, 500]
      : currency === "UGX"
      ? [1000, 2000, 5000, 10000]
      : [500, 1000, 2450, 5000, 17865];
  const mults = [0, 2, 2.5, 2, 0, 2, 1, 2.5];
  return SEED_PLAYERS.map((player, idx) => {
    const stake = stakes[idx % stakes.length];
    const mult = mults[idx % mults.length];
    return {
      id: `bj-seed-${idx}-${player}`,
      player,
      stake,
      multiplier: mult,
      win: Number((stake * mult).toFixed(2)),
    };
  });
}

function CardBackPattern({
  showTopLogo = false,
  className,
}: {
  showTopLogo?: boolean;
  className?: string;
}) {
  const patternId = React.useId();
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-[#2F3239]",
        className
      )}
    >
      {/* Crisp geometric diamond/triangle tessellation matching 1win card back */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
      >
        <defs>
          <pattern
            id={patternId}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M12 0 L24 12 L12 24 L0 12 Z"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.9"
            />
            <path
              d="M0 0 L24 24 M24 0 L0 24"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="0.6"
            />
            <circle cx="12" cy="12" r="2" fill="rgba(255,255,255,0.18)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Inner card border frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[5px] rounded-[7px] border border-white/15"
      />

      <span
        className={cn(
          "relative z-10 font-black italic tracking-tight text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] select-none",
          showTopLogo ? "mt-6 text-[13px] text-white/35" : "text-[17px]"
        )}
      >
        1win
      </span>
    </div>
  );
}

function PlayingCardView({
  card,
  faceDown = false,
  compact = false,
  desktopLarge = false,
}: {
  card?: BjCard;
  faceDown?: boolean;
  compact?: boolean;
  desktopLarge?: boolean;
}) {
  const sizeClass = compact
    ? "h-[86px] w-[62px]"
    : desktopLarge
    ? "h-[130px] w-[92px]"
    : "h-[104px] w-[74px] sm:h-[116px] sm:w-[82px]";

  if (faceDown || !card) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-xl border border-white/15 shadow-[-6px_6px_22px_rgba(0,0,0,0.55)] select-none",
          sizeClass
        )}
      >
        <CardBackPattern className="h-full w-full" />
      </div>
    );
  }

  const red = isBjRedSuit(card.suit);
  const rank = formatBjRank(card.rank);
  const sym = getBjSuitSymbol(card.suit);
  const isCourt = card.rank >= 11 && card.rank <= 13;

  return (
    <div
      className={cn(
        "relative flex shrink-0 flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br from-[#F7F8FA] via-[#EEF0F4] to-[#E3E6EC] p-2 shadow-[-6px_8px_22px_rgba(0,0,0,0.45)] ring-1 ring-black/15 select-none",
        sizeClass
      )}
    >
      <div
        className={cn(
          "flex flex-col items-center leading-none",
          desktopLarge ? "w-[28px]" : compact ? "w-[20px]" : "w-[24px]",
          red ? "text-[#DC2626]" : "text-[#17191D]"
        )}
      >
        <span
          className={cn(
            "font-black tracking-tighter leading-none",
            compact ? "text-[18px]" : desktopLarge ? "text-[34px]" : "text-[23px]"
          )}
        >
          {rank}
        </span>
        <span
          className={cn(
            "mt-1 leading-none",
            compact ? "text-[14px]" : desktopLarge ? "text-[24px]" : "text-[18px]"
          )}
        >
          {sym}
        </span>
      </div>

      {isCourt ? (
        <div
          className={cn(
            "pointer-events-none absolute bottom-1 right-1 flex h-11 w-9 items-center justify-center rounded-lg border text-lg font-black",
            red
              ? "border-rose-300/70 bg-gradient-to-br from-amber-200 via-rose-200 to-red-300 text-[#B91C1C]"
              : "border-slate-300/80 bg-gradient-to-br from-amber-200 via-sky-200 to-indigo-300 text-[#1E3A8A]"
          )}
        >
          <span className="drop-shadow-xs">{rank}</span>
        </div>
      ) : (
        <div
          className={cn(
            "pointer-events-none absolute -bottom-1 right-1 leading-none opacity-[0.07]",
            compact ? "text-[36px]" : desktopLarge ? "text-[58px]" : "text-[44px]",
            red ? "text-[#DC2626]" : "text-[#111827]"
          )}
        >
          {sym}
        </div>
      )}
    </div>
  );
}

export function BlackjackGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: BlackjackGameProps) {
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
  const [muted, setMuted] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [betModeTab, setBetModeTab] = useState<BetModeTab>("standard");

  const cfg = CURRENCY_CONFIG[currency];
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user?.wallet?.balance ?? 0
  );

  // Main & Side Bet Stakes
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(cfg.defaultStake.toFixed(2));
  const [ppStake, setPpStake] = useState<number>(0);
  const [t21Stake, setT21Stake] = useState<number>(0);

  // Active Blackjack Table State
  const [dealerCards, setDealerCards] = useState<BjCard[]>([]);
  const [dealerHidden, setDealerHidden] = useState<boolean>(false);
  const [hands, setHands] = useState<BjPlayerHandState[]>([]);
  const [activeHandIndex, setActiveHandIndex] = useState<number>(0);
  const [isSplit, setIsSplit] = useState<boolean>(false);
  const [roundActive, setRoundActive] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [roundToken, setRoundToken] = useState<string | null>(null);
  const [sideBetResult, setSideBetResult] = useState<BjSideBetResult | null>(null);
  const [winToast, setWinToast] = useState<{ payout: number; multiplier: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets state
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [liveBets, setLiveBets] = useState<BjLiveBet[]>(() =>
    buildSeedLiveBets(defaultCurrency)
  );
  const [myBets, setMyBets] = useState<BjLiveBet[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(27);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localDealerFullRef = useRef<BjCard[]>([]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (user?.wallet?.balance != null) setLiveBalance(user.wallet.balance);
    if (user?.wallet?.currency) {
      setCurrency(normalizeCurrency(user.wallet.currency) as SupportedCurrency);
    }
  }, [user?.wallet?.balance, user?.wallet?.currency]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStake(cfg.defaultStake);
    setStakeInput(cfg.defaultStake.toFixed(2));
    setLiveBets(buildSeedLiveBets(currency));
  }, [cfg.demoStart, cfg.defaultStake, currency]);

  // Ambient Live Bets ticker
  useEffect(() => {
    if (stage !== "playing") return;
    const id = window.setInterval(() => {
      const player =
        SEED_PLAYERS[Math.floor(Math.random() * SEED_PLAYERS.length)];
      const stakes =
        currency === "KES"
          ? [50, 100, 250, 500]
          : currency === "UGX"
          ? [1000, 2000, 5000]
          : [500, 1000, 2000, 5000, 10000];
      const multPool = [0, 0, 2, 2, 2.5, 1];
      const betStake = stakes[Math.floor(Math.random() * stakes.length)];
      const mult = multPool[Math.floor(Math.random() * multPool.length)];
      const entry: BjLiveBet = {
        id: `bj-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        player,
        stake: betStake,
        multiplier: mult,
        win: Number((betStake * mult).toFixed(2)),
      };
      setLiveBets((prev) => [entry, ...prev].slice(0, 20));
      setOnlineCount((c) => Math.max(12, Math.min(64, c + (Math.random() > 0.5 ? 1 : -1))));
    }, 3600);
    return () => window.clearInterval(id);
  }, [stage, currency]);

  const playTone = useCallback(
    (freq: number, dur = 0.08, type: OscillatorType = "sine", vol = 0.08) => {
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

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((b) => b.win > 0)
      .sort((a, b) => b.win - a.win)
      .slice(0, 15);
  }, [liveBets, myBets]);

  const showWinBanner = useCallback(
    (payout: number, totalStake: number) => {
      if (payout <= 0) return;
      const mult = totalStake > 0 ? Number((payout / totalStake).toFixed(2)) : 2;
      setWinToast({ payout, multiplier: mult });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setWinToast(null), 3200);
      playTone(740, 0.12, "sine", 0.1);
      window.setTimeout(() => playTone(1040, 0.16, "sine", 0.1), 90);
    },
    [playTone]
  );

  const recordFinishedRound = useCallback(
    (finalHands: BjPlayerHandState[], sidePayout = 0) => {
      const totalStake = finalHands.reduce((s, h) => s + h.stake, 0);
      const totalWin = Number(
        (finalHands.reduce((s, h) => s + h.payout, 0) + sidePayout).toFixed(2)
      );
      const mult =
        totalStake > 0 && totalWin > 0
          ? Number((totalWin / totalStake).toFixed(2))
          : 0;
      const entry: BjLiveBet = {
        id: `bj-my-${Date.now()}`,
        player: user?.username ?? "You (Demo)",
        stake: totalStake,
        multiplier: mult,
        win: totalWin,
        isUser: true,
      };
      setMyBets((prev) => [entry, ...prev].slice(0, 25));
      setLiveBets((prev) => [entry, ...prev].slice(0, 20));
      if (totalWin > totalStake) {
        showWinBanner(totalWin, totalStake);
      } else if (totalWin === 0) {
        playTone(220, 0.1, "triangle", 0.06);
      }
    },
    [playTone, showWinBanner, user?.username]
  );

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

  const handleLaunch = useCallback(
    (mode: "real" | "demo") => {
      if (mode === "real" && !user) {
        openAuthModal("login");
        return;
      }
      setPlayMode(mode);
      setErrorMsg(null);
      setStage("playing");
    },
    [user, openAuthModal]
  );

  const handleShare = useCallback(async () => {
    try {
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/casino?game=1wintz-blackjack`
          : "";
      if (navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // ignore
    }
  }, []);

  /** Settle local demo round once all hands are done */
  const finishDemoRound = useCallback(
    (nextHands: BjPlayerHandState[], splitFlag: boolean, sidePayout = 0) => {
      const anyLive = nextHands.some(
        (h) => !evaluateBjHand(h.cards, splitFlag).isBust
      );
      const fullDealer = anyLive
        ? playDealerToStand(localDealerFullRef.current, drawBjCardLocal)
        : localDealerFullRef.current;
      const settledHands = nextHands.map((h) =>
        settleHandAgainstDealer(h, fullDealer, splitFlag)
      );
      const handsPayout = Number(
        settledHands.reduce((acc, h) => acc + h.payout, 0).toFixed(2)
      );
      setDealerCards(fullDealer);
      setDealerHidden(false);
      setHands(settledHands);
      setRoundActive(false);
      if (handsPayout > 0) {
        setDemoBalance((b) => Number((b + handsPayout).toFixed(2)));
      }
      recordFinishedRound(settledHands, sidePayout);
    },
    [recordFinishedRound]
  );

  /** Deal a new Blackjack hand */
  const handleDeal = useCallback(async () => {
    if (busy || roundActive) return;
    const mainStake = Math.max(cfg.min, Math.min(cfg.max, stake));
    const usePp = betModeTab === "side" ? Math.max(0, ppStake) : 0;
    const useT21 = betModeTab === "side" ? Math.max(0, t21Stake) : 0;
    const totalWager = Number((mainStake + usePp + useT21).toFixed(2));

    setErrorMsg(null);
    setWinToast(null);
    setSideBetResult(null);

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return;
      }
      if (liveBalance < totalWager) {
        setErrorMsg("Insufficient balance. Please deposit to continue.");
        return;
      }
    } else if (demoBalance < totalWager) {
      setDemoBalance(cfg.demoStart);
    }

    setBusy(true);
    playTone(460, 0.06, "triangle", 0.07);

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/blackjack", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "deal",
            stake: mainStake,
            perfectPairsStake: usePp,
            twentyOnePlusThreeStake: useT21,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setErrorMsg(data?.error ?? "Could not deal Blackjack hand.");
          setBusy(false);
          return;
        }
        setDealerCards(data.dealerCards ?? []);
        setDealerHidden(Boolean(data.dealerHidden));
        setHands(data.hands ?? []);
        setActiveHandIndex(Number(data.activeHandIndex ?? 0));
        setIsSplit(Boolean(data.isSplit));
        setRoundToken(data.roundToken ?? null);
        setRoundActive(!data.settled);
        if (data.sideBets) setSideBetResult(data.sideBets);
        if (typeof data.balance === "number") setLiveBalance(data.balance);
        void refreshUser();
        if (data.settled) {
          recordFinishedRound(data.hands ?? [], Number(data.sideBetPayout ?? 0));
        }
      } catch {
        setErrorMsg("Network error dealing Blackjack.");
      } finally {
        setBusy(false);
      }
      return;
    }

    // Demo Mode Deal
    setDemoBalance((b) => Math.max(0, Number((b - totalWager).toFixed(2))));
    const p1 = drawBjCardLocal();
    const d1 = drawBjCardLocal();
    const p2 = drawBjCardLocal();
    const d2 = drawBjCardLocal();
    localDealerFullRef.current = [d1, d2];

    const pp = evaluatePerfectPairs(p1, p2, usePp);
    const t21 = evaluate21Plus3(p1, p2, d1, useT21);
    const sidePayout = Number((pp.payout + t21.payout).toFixed(2));
    if (sidePayout > 0) {
      setDemoBalance((b) => Number((b + sidePayout).toFixed(2)));
    }
    setSideBetResult({
      perfectPairsStake: usePp,
      perfectPairsMultiplier: pp.multiplier,
      perfectPairsPayout: pp.payout,
      perfectPairsLabel: pp.label,
      twentyOnePlusThreeStake: useT21,
      twentyOnePlusThreeMultiplier: t21.multiplier,
      twentyOnePlusThreePayout: t21.payout,
      twentyOnePlusThreeLabel: t21.label,
    });

    const initialHand: BjPlayerHandState = {
      cards: [p1, p2],
      stake: mainStake,
      doubled: false,
      stood: false,
      outcome: "playing",
      payout: 0,
    };

    setDealerCards([d1]);
    setDealerHidden(true);
    setHands([initialHand]);
    setActiveHandIndex(0);
    setIsSplit(false);

    const pEval = evaluateBjHand(initialHand.cards);
    const dEval = evaluateBjHand([d1, d2]);
    if (pEval.isBlackjack || dEval.isBlackjack) {
      window.setTimeout(() => {
        finishDemoRound([{ ...initialHand, stood: true }], false, sidePayout);
        setBusy(false);
      }, 360);
    } else {
      setRoundActive(true);
      setBusy(false);
    }
  }, [
    betModeTab,
    busy,
    cfg.demoStart,
    cfg.max,
    cfg.min,
    demoBalance,
    finishDemoRound,
    liveBalance,
    openAuthModal,
    playMode,
    playTone,
    ppStake,
    recordFinishedRound,
    refreshUser,
    roundActive,
    stake,
    t21Stake,
    user,
  ]);

  /** Action handler: hit | stand | double | split */
  const handleAction = useCallback(
    async (action: "hit" | "stand" | "double" | "split") => {
      if (busy || !roundActive) return;
      const activeHand = hands[activeHandIndex];
      if (!activeHand || activeHand.stood) return;

      setErrorMsg(null);
      setBusy(true);
      playTone(action === "hit" ? 540 : action === "stand" ? 360 : 620, 0.06, "sine", 0.07);

      if (playMode === "real") {
        try {
          const res = await fetch("/api/casino/blackjack", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, roundToken }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.ok) {
            setErrorMsg(data?.error ?? `Could not ${action}.`);
            setBusy(false);
            return;
          }
          setDealerCards(data.dealerCards ?? []);
          setDealerHidden(Boolean(data.dealerHidden));
          setHands(data.hands ?? []);
          setActiveHandIndex(Number(data.activeHandIndex ?? 0));
          setIsSplit(Boolean(data.isSplit));
          setRoundToken(data.roundToken ?? null);
          setRoundActive(!data.settled);
          if (typeof data.balance === "number") setLiveBalance(data.balance);
          void refreshUser();
          if (data.settled) {
            recordFinishedRound(data.hands ?? []);
          }
        } catch {
          setErrorMsg("Network error processing Blackjack action.");
        } finally {
          setBusy(false);
        }
        return;
      }

      // Demo Mode Actions
      if (action === "hit") {
        const nextCards = [...activeHand.cards, drawBjCardLocal()];
        const ev = evaluateBjHand(nextCards, isSplit);
        const updated: BjPlayerHandState = {
          ...activeHand,
          cards: nextCards,
          stood: ev.isBust || ev.total === 21,
          outcome: ev.isBust ? "bust" : "playing",
        };
        const nextHands = hands.map((h, i) => (i === activeHandIndex ? updated : h));
        setHands(nextHands);

        const allDone = nextHands.every(
          (h) => h.stood || evaluateBjHand(h.cards, isSplit).isBust
        );
        if (allDone) {
          window.setTimeout(() => {
            finishDemoRound(nextHands, isSplit);
            setBusy(false);
          }, 320);
        } else {
          if (updated.stood && activeHandIndex + 1 < nextHands.length) {
            setActiveHandIndex(activeHandIndex + 1);
          }
          setBusy(false);
        }
        return;
      }

      if (action === "stand") {
        const nextHands = hands.map((h, i) =>
          i === activeHandIndex ? { ...h, stood: true } : h
        );
        setHands(nextHands);
        const allDone = nextHands.every(
          (h) => h.stood || evaluateBjHand(h.cards, isSplit).isBust
        );
        if (allDone) {
          window.setTimeout(() => {
            finishDemoRound(nextHands, isSplit);
            setBusy(false);
          }, 320);
        } else {
          setActiveHandIndex(activeHandIndex + 1);
          setBusy(false);
        }
        return;
      }

      if (action === "double") {
        if (activeHand.cards.length !== 2 || demoBalance < activeHand.stake) {
          setBusy(false);
          return;
        }
        setDemoBalance((b) => Math.max(0, Number((b - activeHand.stake).toFixed(2))));
        const nextCards = [...activeHand.cards, drawBjCardLocal()];
        const ev = evaluateBjHand(nextCards, isSplit);
        const updated: BjPlayerHandState = {
          ...activeHand,
          cards: nextCards,
          stake: Number((activeHand.stake * 2).toFixed(2)),
          doubled: true,
          stood: true,
          outcome: ev.isBust ? "bust" : "playing",
        };
        const nextHands = hands.map((h, i) => (i === activeHandIndex ? updated : h));
        setHands(nextHands);
        const allDone = nextHands.every(
          (h) => h.stood || evaluateBjHand(h.cards, isSplit).isBust
        );
        if (allDone) {
          window.setTimeout(() => {
            finishDemoRound(nextHands, isSplit);
            setBusy(false);
          }, 340);
        } else {
          setActiveHandIndex(activeHandIndex + 1);
          setBusy(false);
        }
        return;
      }

      if (action === "split") {
        if (isSplit || !canSplitHand(activeHand.cards) || demoBalance < activeHand.stake) {
          setBusy(false);
          return;
        }
        setDemoBalance((b) => Math.max(0, Number((b - activeHand.stake).toFixed(2))));
        const h1: BjPlayerHandState = {
          cards: [activeHand.cards[0], drawBjCardLocal()],
          stake: activeHand.stake,
          doubled: false,
          stood: false,
          outcome: "playing",
          payout: 0,
        };
        const h2: BjPlayerHandState = {
          cards: [activeHand.cards[1], drawBjCardLocal()],
          stake: activeHand.stake,
          doubled: false,
          stood: false,
          outcome: "playing",
          payout: 0,
        };
        setHands([h1, h2]);
        setActiveHandIndex(0);
        setIsSplit(true);
        setBusy(false);
      }
    },
    [
      activeHandIndex,
      busy,
      demoBalance,
      finishDemoRound,
      hands,
      isSplit,
      playMode,
      playTone,
      recordFinishedRound,
      refreshUser,
      roundActive,
      roundToken,
    ]
  );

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

  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Blackjack"
          description="Classic 1win Blackjack 3:2 with Split, Double Down, Perfect Pairs, and 21+3 side bets."
          coverSrc="/games/blackjack.jpg"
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
          title="Blackjack"
          coverSrc="/games/blackjack.jpg"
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

  const activeHand = hands[activeHandIndex];
  const canDouble =
    roundActive &&
    Boolean(activeHand) &&
    !activeHand.stood &&
    activeHand.cards.length === 2 &&
    displayedBalance >= activeHand.stake;
  const canSplit =
    roundActive &&
    !isSplit &&
    Boolean(activeHand) &&
    canSplitHand(activeHand.cards) &&
    displayedBalance >= activeHand.stake;

  const dealerEval = evaluateBjHand(dealerCards);
  const visibleBets =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

  /** Shared Blackjack Felt Table Arena (used on both Mobile & Desktop) */
  const renderTableArena = (isDesktop: boolean) => (
    <div
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.05]",
        isDesktop ? "min-h-[470px] flex-1 px-8 pb-8 pt-6" : "min-h-[380px] px-4 py-5"
      )}
      style={{
        background: isDesktop
          ? "radial-gradient(ellipse 75% 65% at 50% 42%, #1E1F23 0%, #15161A 52%, #0E0F12 100%)"
          : "linear-gradient(180deg, #15171A 0%, #121417 55%, #0D0E10 100%)",
      }}
    >
      {/* Curved Casino Table Rail Arc (thick beveled leather rim matching desktop screenshot) */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute rounded-[50%] border-t-[16px] border-x-[14px] border-[#1F2024] bg-[#0B0C0E]/35 shadow-[inset_0_2px_0_rgba(255,255,255,0.06),inset_0_16px_38px_rgba(0,0,0,0.75),0_-12px_34px_rgba(0,0,0,0.7)]",
          isDesktop
            ? "inset-x-[-11%] bottom-[-255px] h-[395px]"
            : "inset-x-[-14%] bottom-[-240px] h-[310px]"
        )}
      />

      {/* Top-right 1win Stacked Card Shoe Deck */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute hidden flex-col items-center sm:flex",
          isDesktop ? "right-8 top-0 w-[86px]" : "right-3 top-3 w-12"
        )}
      >
        <div
          className={cn(
            "relative w-full overflow-hidden border border-white/15 shadow-[0_14px_28px_rgba(0,0,0,0.65)]",
            isDesktop
              ? "h-[98px] rounded-b-xl border-t-0"
              : "h-16 rounded-lg"
          )}
        >
          <CardBackPattern showTopLogo className="h-full w-full opacity-90" />
        </div>
        {/* Subtle stacked card edge lines under deck */}
        {isDesktop && (
          <div className="h-[3px] w-[96%] rounded-b-sm bg-[#2B2E35]/80 shadow-sm" />
        )}
      </div>

      {/* Arched Table Felt Watermark (matches curved print on desktop screenshot) */}
      {isDesktop ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 900 320"
          className="pointer-events-none absolute left-1/2 top-[44%] w-[92%] max-w-[780px] -translate-x-1/2 -translate-y-1/2 select-none"
        >
          <defs>
            <path
              id="bj-arc-1"
              d="M 110,120 Q 450,210 790,120"
              fill="none"
            />
            <path
              id="bj-arc-2"
              d="M 120,170 Q 450,256 780,170"
              fill="none"
            />
            <path
              id="bj-arc-3"
              d="M 160,224 Q 450,292 740,224"
              fill="none"
            />
          </defs>
          <text
            fill="rgba(255,255,255,0.065)"
            fontSize="30"
            fontWeight="800"
            letterSpacing="4"
            textAnchor="middle"
          >
            <textPath href="#bj-arc-1" startOffset="50%">
              BLACKJACK 3:2
            </textPath>
          </text>
          <text
            fill="rgba(255,255,255,0.05)"
            fontSize="15"
            fontWeight="700"
            letterSpacing="2.4"
            textAnchor="middle"
          >
            <textPath href="#bj-arc-2" startOffset="50%">
              DEALER: STAND 17+, HIT &lt;17
            </textPath>
          </text>
          <text
            fill="rgba(255,255,255,0.042)"
            fontSize="14"
            fontWeight="700"
            letterSpacing="2.2"
            textAnchor="middle"
          >
            <textPath href="#bj-arc-3" startOffset="50%">
              INSURANCE 2:1
            </textPath>
          </text>
        </svg>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center select-none"
        >
          <span className="text-[84px] leading-none text-white/[0.03]">♠</span>
          <p className="-mt-2 text-lg font-black tracking-[0.14em] text-white/[0.06]">
            BLACKJACK 3:2
          </p>
          <p className="mt-1 text-[10px] font-bold tracking-[0.16em] text-white/[0.05]">
            DEALER: STAND 17+, HIT &lt;17
          </p>
          <p className="mt-2 text-[10px] font-bold tracking-[0.16em] text-white/[0.04]">
            INSURANCE 2:1
          </p>
        </div>
      )}

      {/* Floating You Win! Toast (matches video 00:16, 00:27, 00:40) */}
      {winToast && (
        <div className="relative z-30 mx-auto mb-1 flex w-full max-w-[330px] items-center justify-between rounded-2xl border border-white/10 bg-[#1B1F2A]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
          <div>
            <p className="text-sm font-black text-white">You Win! 🎉</p>
            <p className="text-[11px] font-semibold text-slate-400">
              Multiplier x{winToast.multiplier}
            </p>
          </div>
          <span className="rounded-xl bg-[#0075FF] px-3.5 py-1.5 text-xs font-black text-white tabular-nums shadow">
            {currency}{" "}
            {winToast.payout.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
      )}

      {/* Dealer Area (with subtle flanking diamonds on desktop) */}
      <div className="relative z-10 flex min-h-[136px] items-center justify-center">
        {isDesktop && (
          <div
            aria-hidden="true"
            className="pointer-events-none mr-10 flex items-center gap-12"
          >
            <span className="h-4 w-4 rotate-45 rounded-[2px] bg-white/[0.035] ring-1 ring-white/[0.04]" />
            <span className="h-4 w-4 rotate-45 rounded-[2px] bg-white/[0.035] ring-1 ring-white/[0.04]" />
          </div>
        )}

        {dealerCards.length > 0 && (
          <div className="flex items-center gap-3.5">
            {/* Dealer Score / Bust Pill */}
            <div className="flex flex-col items-center gap-1">
              {dealerEval.isBust ? (
                <div className="flex flex-col items-center">
                  <span className="flex h-7 w-10 items-center justify-center rounded-full bg-[#26282E] text-slate-300 shadow">
                    <Skull className="h-3.5 w-3.5" />
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold text-slate-400">
                    Bust
                  </span>
                </div>
              ) : (
                <span className="flex h-6 min-w-[30px] items-center justify-center rounded-full bg-[#26282E] px-2 text-[11px] font-extrabold text-white tabular-nums shadow">
                  {dealerEval.total}
                </span>
              )}
            </div>

            {/* Dealer Cards (straight horizontal overlap matching screenshot) */}
            <div className="flex items-center">
              {dealerCards.map((c, idx) => (
                <div key={`d-${idx}`} className={cn(idx > 0 && (isDesktop ? "-ml-12" : "-ml-6"))}>
                  <PlayingCardView card={c} desktopLarge={isDesktop} />
                </div>
              ))}
              {dealerHidden && (
                <div className={isDesktop ? "-ml-12" : "-ml-6"}>
                  <PlayingCardView faceDown desktopLarge={isDesktop} />
                </div>
              )}
            </div>
          </div>
        )}

        {isDesktop && (
          <div
            aria-hidden="true"
            className="pointer-events-none ml-10 flex items-center gap-12"
          >
            <span className="h-4 w-4 rotate-45 rounded-[2px] bg-white/[0.035] ring-1 ring-white/[0.04]" />
            <span className="h-4 w-4 rotate-45 rounded-[2px] bg-white/[0.035] ring-1 ring-white/[0.04]" />
          </div>
        )}
      </div>

      {/* Player Hand(s) Area */}
      <div className="relative z-10 mt-6 flex min-h-[172px] flex-col items-center justify-end gap-3">
        {hands.length > 0 && (
          <div
            className={cn(
              "flex w-full items-end justify-center",
              hands.length > 1 ? "gap-6" : "gap-3.5"
            )}
          >
            {hands.map((hand, hIdx) => {
              const ev = evaluateBjHand(hand.cards, isSplit);
              const isCurrent = roundActive && hIdx === activeHandIndex;
              return (
                <div
                  key={`hand-${hIdx}`}
                  className={cn(
                    "flex flex-col items-center rounded-2xl p-1.5 transition",
                    isCurrent && hands.length > 1 && "ring-2 ring-[#0075FF]/70"
                  )}
                >
                  <div className="flex items-center gap-3">
                    {/* Score / Win / Bust Badge */}
                    <div className="flex flex-col items-center">
                      {hand.outcome === "win" || hand.outcome === "blackjack" ? (
                        <>
                          <span className="flex h-7 w-11 items-center justify-center rounded-full bg-[#0075FF] text-white shadow-[0_0_16px_rgba(0,117,255,0.55)]">
                            <Crown className="h-3.5 w-3.5" />
                          </span>
                          <span className="mt-0.5 text-[10px] font-extrabold text-[#4B9BFF]">
                            {hand.outcome === "blackjack" ? "BJ 3:2" : "Win"}
                          </span>
                        </>
                      ) : hand.outcome === "bust" ? (
                        <>
                          <span className="flex h-7 w-11 items-center justify-center rounded-full bg-[#26282E] text-slate-300 shadow">
                            <Skull className="h-3.5 w-3.5" />
                          </span>
                          <span className="mt-0.5 text-[10px] font-bold text-slate-400">
                            Bust
                          </span>
                        </>
                      ) : hand.outcome === "push" ? (
                        <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-300">
                          Push
                        </span>
                      ) : (
                        <span className="flex h-6 min-w-[30px] items-center justify-center rounded-full bg-[#26282E] px-2 text-[11px] font-extrabold text-white tabular-nums shadow">
                          {ev.total}
                        </span>
                      )}
                    </div>

                    {/* Player Cards (diagonally stepped fan matching 1win desktop screenshot) */}
                    <div className="flex items-end pt-4">
                      {hand.cards.map((c, cIdx) => (
                        <div
                          key={`p-${hIdx}-${cIdx}`}
                          style={{
                            transform:
                              cIdx > 0 && hands.length === 1
                                ? `translateY(${-cIdx * (isDesktop ? 16 : 12)}px)`
                                : undefined,
                          }}
                          className={cn(
                            cIdx > 0 &&
                              (hands.length > 1
                                ? "-ml-7"
                                : isDesktop
                                ? "-ml-[54px]"
                                : "-ml-6")
                          )}
                        >
                          <PlayingCardView
                            card={c}
                            compact={hands.length > 1}
                            desktopLarge={isDesktop && hands.length === 1}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Stake Below Hand */}
                  <p className="mt-3 text-sm font-black tracking-tight text-white tabular-nums">
                    {currency}{" "}
                    {hand.stake.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* PP & 21+3 Table Spots when Side Bets tab is active */}
        {betModeTab === "side" && (
          <div className="flex items-center gap-3 pt-1">
            <div
              className={cn(
                "rounded-full border px-3 py-0.5 text-[11px] font-bold transition",
                sideBetResult?.perfectPairsPayout
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                  : ppStake > 0
                  ? "border-[#0075FF]/60 bg-[#0075FF]/15 text-[#60A5FA]"
                  : "border-white/10 bg-[#1B1F28] text-slate-400"
              )}
            >
              PP{sideBetResult?.perfectPairsLabel ? ` · ${sideBetResult.perfectPairsLabel}` : ""}
            </div>
            <div
              className={cn(
                "rounded-full border px-3 py-0.5 text-[11px] font-bold transition",
                sideBetResult?.twentyOnePlusThreePayout
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                  : t21Stake > 0
                  ? "border-[#0075FF]/60 bg-[#0075FF]/15 text-[#60A5FA]"
                  : "border-white/10 bg-[#1B1F28] text-slate-400"
              )}
            >
              21+3
              {sideBetResult?.twentyOnePlusThreeLabel
                ? ` · ${sideBetResult.twentyOnePlusThreeLabel}`
                : ""}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  /** Shared Side Bets Inputs (Perfect Pairs + 21+3) */
  const renderSideBetControls = () => (
    <div className="space-y-2.5 pt-2">
      {/* Perfect Pairs */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-300">
          <span>Perfect Pairs</span>
          <span
            title="Mixed Pair 6:1 · Colored Pair 12:1 · Perfect Pair 25:1"
            className="text-slate-500"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-[#23262E] px-2.5 py-2">
            <span className="text-xs font-bold text-slate-400">{currency}</span>
            <input
              type="number"
              min={0}
              max={cfg.max}
              value={ppStake === 0 ? "0.00" : ppStake}
              disabled={roundActive || busy}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setPpStake(Number.isFinite(v) && v >= 0 ? v : 0);
              }}
              className="w-full bg-transparent text-xs font-extrabold text-white outline-none tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={roundActive || busy}
            onClick={() => setPpStake((v) => (v <= 0 ? 0 : Number((v / 2).toFixed(2))))}
            className="rounded-lg bg-[#23262E] px-2.5 py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
          >
            /2
          </button>
          <button
            type="button"
            disabled={roundActive || busy}
            onClick={() =>
              setPpStake((v) => (v <= 0 ? cfg.defaultStake : Math.min(cfg.max, v * 2)))
            }
            className="rounded-lg bg-[#23262E] px-2.5 py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
          >
            x2
          </button>
        </div>
      </div>

      {/* 21+3 */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-300">
          <span>21+3</span>
          <span
            title="Flush 5:1 · Straight 10:1 · 3 of a Kind 30:1 · Straight Flush 40:1 · Suited Trips 100:1"
            className="text-slate-500"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-[#23262E] px-2.5 py-2">
            <span className="text-xs font-bold text-slate-400">{currency}</span>
            <input
              type="number"
              min={0}
              max={cfg.max}
              value={t21Stake === 0 ? "0.00" : t21Stake}
              disabled={roundActive || busy}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setT21Stake(Number.isFinite(v) && v >= 0 ? v : 0);
              }}
              className="w-full bg-transparent text-xs font-extrabold text-white outline-none tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={roundActive || busy}
            onClick={() => setT21Stake((v) => (v <= 0 ? 0 : Number((v / 2).toFixed(2))))}
            className="rounded-lg bg-[#23262E] px-2.5 py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
          >
            /2
          </button>
          <button
            type="button"
            disabled={roundActive || busy}
            onClick={() =>
              setT21Stake((v) => (v <= 0 ? cfg.defaultStake : Math.min(cfg.max, v * 2)))
            }
            className="rounded-lg bg-[#23262E] px-2.5 py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
          >
            x2
          </button>
        </div>
      </div>
    </div>
  );

  /** Action buttons row (Split | Stand | Hit | Double) — always 4-column horizontal row */
  const renderActionRow = (compactDesktop = false) => (
    <div className={cn("grid grid-cols-4", compactDesktop ? "gap-1.5" : "gap-2")}>
      <button
        type="button"
        disabled={!canSplit || busy}
        onClick={() => void handleAction("split")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-xl bg-[#22252E] font-bold text-white transition hover:bg-[#2C303C] active:scale-[0.98] disabled:opacity-35",
          compactDesktop ? "h-[56px] text-[10.5px]" : "h-[58px] text-xs"
        )}
      >
        <ArrowLeftRight className="h-3.5 w-3.5" />
        <span>Split</span>
      </button>

      <button
        type="button"
        disabled={!roundActive || busy}
        onClick={() => void handleAction("stand")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-xl bg-[#FF4528] font-extrabold text-white shadow-[0_6px_18px_rgba(255,69,40,0.35)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40",
          compactDesktop ? "h-[56px] text-[10.5px]" : "h-[58px] text-xs"
        )}
      >
        <Hand className="h-4 w-4" />
        <span>Stand</span>
      </button>

      <button
        type="button"
        disabled={!roundActive || busy}
        onClick={() => void handleAction("hit")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-xl bg-[#0075FF] font-extrabold text-white shadow-[0_6px_18px_rgba(0,117,255,0.35)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40",
          compactDesktop ? "h-[56px] text-[10.5px]" : "h-[58px] text-xs"
        )}
      >
        <SquarePlus className="h-4 w-4" />
        <span>Hit</span>
      </button>

      <button
        type="button"
        disabled={!canDouble || busy}
        onClick={() => void handleAction("double")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-xl bg-[#22252E] font-bold text-white transition hover:bg-[#2C303C] active:scale-[0.98] disabled:opacity-35",
          compactDesktop ? "h-[56px] text-[10.5px]" : "h-[58px] text-xs"
        )}
      >
        <span className="text-sm font-black leading-none">x2</span>
        <span>Double</span>
      </button>
    </div>
  );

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

      {/* ==================== DESKTOP THEATER LAYOUT ==================== */}
      <div className="hidden lg:block">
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
              aria-label="Share Blackjack"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark Blackjack"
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

        {/* Main Rounded Dark Blackjack Container */}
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
              <span>BLACKJACK</span>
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
                onClick={() => setShowSettings((s) => !s)}
                aria-label="Game settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body (exact match to desktop screenshot) */}
          <div className="grid grid-cols-[268px_1fr] gap-3.5 px-4 pb-4 xl:grid-cols-[282px_1fr]">
            {/* Left Controls Column */}
            <div className="flex flex-col gap-3">
              <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                {/* Main Stake Input (top, dimmed during active hand) */}
                <div
                  className={cn(
                    "flex items-center justify-between rounded-lg bg-[#23252A] px-3 py-2.5 transition",
                    roundActive && "opacity-50"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">{currency}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={cfg.min}
                      max={cfg.max}
                      value={stakeInput}
                      disabled={roundActive || busy}
                      onChange={(e) => {
                        setStakeInput(e.target.value);
                        const parsed = parseFloat(e.target.value);
                        if (Number.isFinite(parsed) && parsed > 0) setStake(parsed);
                      }}
                      onBlur={() => commitStake(stake)}
                      className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={roundActive || busy}
                      onClick={() => handleStakeStep(-1)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={roundActive || busy}
                      onClick={() => handleStakeStep(1)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* /2 and x2 row */}
                <div
                  className={cn(
                    "grid grid-cols-2 gap-2 transition",
                    roundActive && "opacity-50"
                  )}
                >
                  <button
                    type="button"
                    disabled={roundActive || busy}
                    onClick={() => commitStake(stake / 2)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={roundActive || busy}
                    onClick={() => commitStake(stake * 2)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    x2
                  </button>
                </div>

                {/* Active Hand 4-button row OR Bet button */}
                {roundActive ? (
                  renderActionRow(true)
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeal()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
                  >
                    <span>Bet</span>
                    <Layers className="h-4 w-4" />
                  </button>
                )}

                {betModeTab === "side" && renderSideBetControls()}

                {/* Standard | Side bets Switcher AT THE BOTTOM of top card */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#111215] p-1">
                  <button
                    type="button"
                    onClick={() => setBetModeTab("standard")}
                    className={cn(
                      "rounded-md py-1.5 text-xs font-bold transition",
                      betModeTab === "standard"
                        ? "bg-[#23252A] text-white"
                        : "text-slate-400 hover:text-white"
                    )}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setBetModeTab("side")}
                    className={cn(
                      "rounded-md py-1.5 text-xs font-bold transition",
                      betModeTab === "side"
                        ? "bg-[#23252A] text-white"
                        : "text-slate-400 hover:text-white"
                    )}
                  >
                    Side bets
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-rose-300">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-end rounded-xl border border-white/[0.06] bg-[#16171A] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                  <span>
                    Provably fair{" "}
                    <strong className="font-bold text-white">protected</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Table + Live Bets Column */}
            <div className="flex min-w-0 flex-col justify-between gap-3">
              {renderTableArena(true)}

              <div className="rounded-xl border border-white/[0.05] bg-[#16171A] p-3">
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

                <div className="max-h-[140px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.05] text-[11px] font-semibold text-slate-500">
                        <th className="pb-1.5">Name / Bet {currency}</th>
                        <th className="pb-1.5 text-center">Multiplier</th>
                        <th className="pb-1.5 text-right">Win {currency}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {visibleBets.slice(0, 8).map((row) => (
                        <tr key={`dt-${row.id}`} className={cn(row.isUser && "bg-[#0075FF]/10")}>
                          <td className="py-1.5">
                            <span className="font-semibold text-slate-200">{row.player}</span>
                            <span className="ml-2 text-[11px] text-slate-400 tabular-nums">
                              {row.stake.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          </td>
                          <td className="py-1.5 text-center">
                            {row.multiplier > 0 ? (
                              <span className="inline-block rounded bg-[#0075FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
                                x{row.multiplier.toFixed(2)}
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
            <img src="/games/blackjack.jpg" alt="Blackjack" className="h-full w-full object-cover" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Blackjack</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Blackjack 3:2 by 1win Games with Split, Double, Perfect Pairs &amp; 21+3 side bets.
            </p>
          </div>
        </div>
      </div>

      {/* ==================== MOBILE VERTICAL LAYOUT (Exact match to video) ==================== */}
      <div className="mx-auto flex w-full max-w-[540px] flex-1 flex-col px-3 pb-6 pt-3 lg:hidden">
        <div className="mb-2 flex items-center justify-center">
          <span className="text-[17px] font-black tracking-wide text-white">
            <span className="italic">1win</span>
            <span className="mx-1.5 text-slate-500">·</span>
            <span>BLACKJACK</span>
          </span>
        </div>

        {/* Balance + Audio/Settings */}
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
                className="ml-1 rounded-md bg-[#182232] px-2 py-0.5 text-[11px] font-semibold text-[#4B9BFF]"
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
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="Game settings"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Blackjack Table */}
        <div className="mb-3">{renderTableArena(false)}</div>

        {errorMsg && (
          <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Controls Panel (Betting OR Split/Stand/Hit/Double + Standard/Side bets) */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          {roundActive ? (
            renderActionRow(false)
          ) : (
            <div className="grid grid-cols-[1.2fr_1fr] gap-2.5">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between rounded-xl border border-[#262E3D] bg-[#11151D] px-2.5 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">{currency}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={cfg.min}
                      max={cfg.max}
                      value={stakeInput}
                      disabled={busy}
                      onChange={(e) => {
                        setStakeInput(e.target.value);
                        const parsed = parseFloat(e.target.value);
                        if (Number.isFinite(parsed) && parsed > 0) setStake(parsed);
                      }}
                      onBlur={() => commitStake(stake)}
                      className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStakeStep(-1)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-[#1E2634]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStakeStep(1)}
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-[#1E2634]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => commitStake(stake / 2)}
                    className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E]"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => commitStake(stake * 2)}
                    className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E]"
                  >
                    x2
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeal()}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#0075FF] text-base font-extrabold text-white shadow-[0_8px_20px_rgba(0,117,255,0.35)] active:scale-[0.98] disabled:opacity-50"
              >
                <span>Bet</span>
                <Layers className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Side Bets Expanded Inputs */}
          {betModeTab === "side" && renderSideBetControls()}

          {/* Bottom Standard | Side bets Tabs (matches 00:47–00:53) */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-[#11151D] p-1">
            <button
              type="button"
              onClick={() => setBetModeTab("standard")}
              className={cn(
                "rounded-lg py-2 text-xs font-bold transition",
                betModeTab === "standard"
                  ? "bg-[#232938] text-white"
                  : "text-slate-400"
              )}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => setBetModeTab("side")}
              className={cn(
                "rounded-lg py-2 text-xs font-bold transition",
                betModeTab === "side"
                  ? "bg-[#232938] text-white"
                  : "text-slate-400"
              )}
            >
              Side bets
            </button>
          </div>
        </div>

        {/* Mobile Live Bets Section */}
        <div className="rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <h3 className="mb-3 text-sm font-extrabold text-white">Live Bets</h3>

          <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#11151D] p-1">
            <button
              type="button"
              onClick={() => setLiveTab("live")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "live" ? "bg-[#0075FF] text-white" : "text-slate-400"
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
                liveTab === "my" ? "bg-[#0075FF] text-white" : "text-slate-400"
              )}
            >
              My
            </button>
            <button
              type="button"
              onClick={() => setLiveTab("top")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "top" ? "bg-[#0075FF] text-white" : "text-slate-400"
              )}
            >
              Top
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#222A38] text-[11px] font-semibold text-slate-500">
                  <th className="pb-2">Name / Bet {currency}</th>
                  <th className="pb-2 text-right">Multiplier</th>
                  <th className="pb-2 text-right">Win {currency}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2532]">
                {visibleBets.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-5 text-center text-xs text-slate-500">
                      Deal a Blackjack hand to see your bets here.
                    </td>
                  </tr>
                ) : (
                  visibleBets.map((row) => (
                    <tr key={row.id} className={cn(row.isUser && "bg-[#0075FF]/10")}>
                      <td className="py-2">
                        <div className="font-semibold text-slate-200">{row.player}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {row.stake.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </td>
                      <td className="py-2 text-right">
                        {row.multiplier > 0 ? (
                          <span className="inline-block rounded-md bg-[#0075FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
                            x{row.multiplier.toFixed(2)}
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

      {/* Rules Modal */}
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
              <h4 className="text-sm font-extrabold">Blackjack Rules</h4>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E2634] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>1. Beat the dealer by getting closer to 21 without busting.</li>
              <li>2. Natural <strong>Blackjack pays 3:2</strong> (x2.5); standard win pays <strong>1:1</strong> (x2).</li>
              <li>3. Dealer stands on 17+ and hits below 17.</li>
              <li>4. Use <strong>Hit</strong>, <strong>Stand</strong>, <strong>Double</strong> (2x stake + 1 card), or <strong>Split</strong> on equal-value pairs.</li>
              <li>5. Optional <strong>Side bets</strong>: Perfect Pairs (up to 25:1) and 21+3 (up to 100:1).</li>
            </ul>
          </div>
        </div>
      )}

      <DemoModePromptModal
        active={stage === "playing" && playMode === "demo"}
        onSwitchToReal={() => {
          if (!user) openAuthModal("login");
          else setPlayMode("real");
        }}
      />
    </div>
  );
}
