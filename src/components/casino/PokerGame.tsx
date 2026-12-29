"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  Info,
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
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import { cn, getCurrencyShortBadge, normalizeCurrency } from "@/lib/utils";
import {
  cardKey,
  computeAutoHold,
  createStandardDeck,
  evaluatePokerHand,
  formatCardRank,
  getSuitSymbol,
  isRedSuit,
  POKER_MAX_HANDS,
  POKER_PAYTABLE,
  type PokerCard,
  type PokerHandRankId,
} from "@/lib/casino/poker-engine";

interface PokerGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "loading" | "playing";
type RoundPhase = "idle" | "hold" | "result";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type LiveTab = "live" | "my" | "top";

interface ResolvedHand {
  cards: PokerCard[];
  rankId: PokerHandRankId;
  multiplier: number;
  payout: number;
}

interface PokerLiveBet {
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
  TZS: { min: 100, max: 5_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 10, max: 250_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 200, max: 10_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const SEED_PLAYERS = [
  "SaneGudia4",
  "DarFlush255",
  "MwanzaAce",
  "ZanzibarK",
  "ArushaPoker",
  "RoyalTanga",
  "DodomaPair",
  "NairobiJack",
  "SimbaQueen",
  "BongoStraight",
];

function splitAmountParts(amount: number): { whole: string; frac: string } {
  const fixed = Math.max(0, amount).toFixed(2);
  const [w, f] = fixed.split(".");
  return { whole: Number(w).toLocaleString("en-US"), frac: `.${f}` };
}

function shuffleLocal(deck: PokerCard[]): PokerCard[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildSeedLiveBets(currency: SupportedCurrency): PokerLiveBet[] {
  const stakes =
    currency === "KES"
      ? [50, 100, 250, 500, 1000]
      : currency === "UGX"
      ? [1000, 2000, 5000, 10000]
      : [500, 1000, 2000, 5000, 6000];
  const mults = [0, 1, 2, 3, 4, 6, 8, 25];
  return SEED_PLAYERS.slice(0, 8).map((player, idx) => {
    const stake = stakes[idx % stakes.length];
    const mult = mults[(idx + 2) % mults.length];
    return {
      id: `pkr-seed-${idx}-${player}`,
      player,
      stake,
      multiplier: mult,
      win: Number((stake * mult).toFixed(2)),
    };
  });
}

function getRankHighlightClasses(rankId: PokerHandRankId): {
  bar: string;
  badge: string;
  miniBorder: string;
} {
  if (rankId === "jacks_or_better") {
    return {
      bar: "bg-[#1D74FF] text-white",
      badge: "bg-white text-[#1D74FF]",
      miniBorder: "border-[#2B85FF] shadow-[0_0_8px_rgba(29,116,255,0.45)]",
    };
  }
  if (
    rankId === "two_pair" ||
    rankId === "three_of_a_kind" ||
    rankId === "straight"
  ) {
    return {
      bar: "bg-[#D93025] text-white",
      badge: "bg-white text-[#D93025]",
      miniBorder: "border-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.45)]",
    };
  }
  if (
    rankId === "flush" ||
    rankId === "full_house" ||
    rankId === "four_of_a_kind"
  ) {
    return {
      bar: "bg-[#16A34A] text-white",
      badge: "bg-white text-[#16A34A]",
      miniBorder: "border-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.45)]",
    };
  }
  return {
    bar: "bg-[#F59E0B] text-black",
    badge: "bg-black text-[#F59E0B]",
    miniBorder: "border-[#FBBF24] shadow-[0_0_10px_rgba(251,191,36,0.55)]",
  };
}

function CardBack({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-lg border border-[#4D5566] bg-gradient-to-b from-[#3A404D] to-[#2B303B] select-none",
        compact ? "h-full w-full rounded-[4px] border-[#3E4554]" : "aspect-[5/7] w-full shadow-md"
      )}
    >
      {!compact && (
        <span className="text-[13px] font-black italic tracking-tight text-white/75">
          1win
        </span>
      )}
    </div>
  );
}

function PlayingCardFace({
  card,
  held,
  dimmed,
}: {
  card: PokerCard;
  held?: boolean;
  dimmed?: boolean;
}) {
  const red = isRedSuit(card.suit);
  const rankStr = formatCardRank(card.rank);
  const suitSym = getSuitSymbol(card.suit);
  const isCourt = card.rank >= 11 && card.rank <= 13;

  return (
    <div
      className={cn(
        "relative flex aspect-[5/7] w-full flex-col justify-between overflow-hidden rounded-lg bg-[#F8FAFC] p-1.5 shadow-md transition-all duration-150 select-none",
        held
          ? "ring-2 ring-[#2B85FF] shadow-[0_0_16px_rgba(29,116,255,0.45)]"
          : "ring-1 ring-black/15",
        dimmed && "opacity-75"
      )}
    >
      {/* Top-left rank & suit */}
      <div
        className={cn(
          "flex flex-col items-start leading-none",
          red ? "text-[#DC2626]" : "text-[#0F172A]"
        )}
      >
        <span className="text-[17px] font-black tracking-tight sm:text-xl">
          {rankStr}
        </span>
        <span className="mt-0.5 text-sm leading-none sm:text-base">
          {suitSym}
        </span>
      </div>

      {/* Center court emblem or large suit */}
      {isCourt ? (
        <div
          className={cn(
            "mx-auto flex h-7 w-7 items-center justify-center rounded-md border text-xs font-black sm:h-8 sm:w-8",
            red
              ? "border-rose-300 bg-gradient-to-br from-amber-100 to-rose-100 text-[#B91C1C]"
              : "border-slate-300 bg-gradient-to-br from-amber-100 to-sky-100 text-[#0F172A]"
          )}
        >
          {rankStr}
          {suitSym}
        </div>
      ) : (
        <div
          className={cn(
            "self-end text-2xl leading-none opacity-90 sm:text-3xl",
            red ? "text-[#DC2626]" : "text-[#0F172A]"
          )}
        >
          {suitSym}
        </div>
      )}
    </div>
  );
}

export function PokerGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: PokerGameProps) {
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
  const [loadPct, setLoadPct] = useState(8);
  const [muted, setMuted] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showAutoHoldInfo, setShowAutoHoldInfo] = useState(false);

  const cfg = CURRENCY_CONFIG[currency];
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user?.wallet?.balance ?? 0
  );
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(
    cfg.defaultStake.toFixed(2)
  );
  const [handsCount, setHandsCount] = useState<number>(1);
  const [handsHistory, setHandsHistory] = useState<number[]>([]);
  const [autoHold, setAutoHold] = useState<boolean>(true);

  // Poker round state
  const [phase, setPhase] = useState<RoundPhase>("idle");
  const [busy, setBusy] = useState(false);
  const [mainHand, setMainHand] = useState<PokerCard[] | null>(null);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [resolvedHands, setResolvedHands] = useState<ResolvedHand[]>([]);
  const [rankCounts, setRankCounts] = useState<Partial<Record<PokerHandRankId, number>>>({});
  const [roundToken, setRoundToken] = useState<string | null>(null);
  const [winToast, setWinToast] = useState<{ payout: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets state
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [liveBets, setLiveBets] = useState<PokerLiveBet[]>(() =>
    buildSeedLiveBets(defaultCurrency)
  );
  const [myBets, setMyBets] = useState<PokerLiveBet[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(6);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (user?.wallet?.balance != null) {
      setLiveBalance(user.wallet.balance);
    }
    if (user?.wallet?.currency) {
      const nc = normalizeCurrency(user.wallet.currency) as SupportedCurrency;
      setCurrency(nc);
    }
  }, [user?.wallet?.balance, user?.wallet?.currency]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStake(cfg.defaultStake);
    setStakeInput(cfg.defaultStake.toFixed(2));
    setLiveBets(buildSeedLiveBets(currency));
  }, [cfg.demoStart, cfg.defaultStake, currency]);

  // Splash loading progression
  useEffect(() => {
    if (stage !== "loading") return;
    setLoadPct(8);
    const start = performance.now();
    const duration = 850;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setLoadPct(Math.round(8 + p * 92));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setStage("playing");
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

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
          ? [1000, 2000, 5000, 10000]
          : [500, 1000, 2000, 5000, 6000];
      const multPool = [0, 0, 1, 1, 2, 3, 4, 6, 8];
      const betStake = stakes[Math.floor(Math.random() * stakes.length)];
      const mult = multPool[Math.floor(Math.random() * multPool.length)];
      const entry: PokerLiveBet = {
        id: `pkr-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        player,
        stake: betStake,
        multiplier: mult,
        win: Number((betStake * mult).toFixed(2)),
      };
      setLiveBets((prev) => [entry, ...prev].slice(0, 20));
      setOnlineCount((c) => Math.max(4, Math.min(28, c + (Math.random() > 0.5 ? 1 : -1))));
    }, 3600);
    return () => window.clearInterval(id);
  }, [stage, currency]);

  const playTone = useCallback(
    (freq: number, dur = 0.07, type: OscillatorType = "sine", vol = 0.08) => {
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
  const totalBet = Number((stake * handsCount).toFixed(2));

  // Live rank highlight during hold phase (for the main hand)
  const holdPhaseRankCounts = useMemo<Partial<Record<PokerHandRankId, number>>>(() => {
    if (phase !== "hold" || !mainHand) return {};
    const evalRes = evaluatePokerHand(mainHand);
    if (evalRes.rankId === "high_card") return {};
    return { [evalRes.rankId]: 1 };
  }, [phase, mainHand]);

  const activeRankCounts = phase === "result" ? rankCounts : holdPhaseRankCounts;

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .filter((b) => b.win > 0)
      .sort((a, b) => b.win - a.win)
      .slice(0, 15);
  }, [liveBets, myBets]);

  const handleLaunch = useCallback(
    (mode: "real" | "demo") => {
      if (mode === "real" && !user) {
        openAuthModal("login");
        return;
      }
      setPlayMode(mode);
      setErrorMsg(null);
      setStage("loading");
    },
    [user, openAuthModal]
  );

  const handleShare = useCallback(async () => {
    try {
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/casino?game=1wintz-poker`
          : "";
      if (navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  }, []);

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

  const updateHands = useCallback(
    (nextHands: number) => {
      const clamped = Math.max(1, Math.min(POKER_MAX_HANDS, nextHands));
      if (clamped === handsCount) return;
      setHandsHistory((prev) => [...prev.slice(-10), handsCount]);
      setHandsCount(clamped);
      if (phase === "result") {
        setPhase("idle");
        setMainHand(null);
        setResolvedHands([]);
        setRankCounts({});
        setWinToast(null);
      }
      playTone(420, 0.05, "sine", 0.05);
    },
    [handsCount, phase, playTone]
  );

  const handleUndoHands = useCallback(() => {
    if (phase === "hold" || busy) return;
    if (handsHistory.length > 0) {
      const prevVal = handsHistory[handsHistory.length - 1];
      setHandsHistory((h) => h.slice(0, -1));
      setHandsCount(prevVal);
    } else if (handsCount > 1) {
      setHandsCount(1);
    }
    if (phase === "result") {
      setPhase("idle");
      setMainHand(null);
      setResolvedHands([]);
      setRankCounts({});
      setWinToast(null);
    }
    playTone(300, 0.05, "triangle", 0.05);
  }, [busy, handsCount, handsHistory, phase, playTone]);

  const toggleHold = useCallback(
    (idx: number) => {
      if (phase !== "hold" || busy) return;
      setHeld((prev) => {
        const next = [...prev];
        next[idx] = !next[idx];
        return next;
      });
      playTone(500 + idx * 30, 0.05, "sine", 0.06);
    },
    [busy, phase, playTone]
  );

  // PHASE 1: BET / REBET -> deal initial 5 cards
  const handleStartBet = useCallback(async () => {
    if (busy) return;
    const stakePerHand = Math.max(cfg.min, Math.min(cfg.max, stake));
    const total = Number((stakePerHand * handsCount).toFixed(2));
    setErrorMsg(null);
    setWinToast(null);

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return;
      }
      if (liveBalance < total) {
        setErrorMsg("Insufficient balance. Please deposit or reduce hands.");
        return;
      }
    } else if (demoBalance < total) {
      setDemoBalance(cfg.demoStart);
    }

    setBusy(true);
    setResolvedHands([]);
    setRankCounts({});

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/poker", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "bet",
            stake: stakePerHand,
            hands: handsCount,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setBusy(false);
          setErrorMsg(data?.error ?? "Could not place Poker bet.");
          return;
        }
        const dealt = data.initialHand as PokerCard[];
        setMainHand(dealt);
        setRoundToken(data.roundToken as string);
        setLiveBalance(data.balance as number);
        setHeld(autoHold ? computeAutoHold(dealt) : [false, false, false, false, false]);
        setPhase("hold");
        playTone(540, 0.08, "sine", 0.08);
      } catch {
        setErrorMsg("Network error starting Poker hand.");
      } finally {
        setBusy(false);
      }
    } else {
      const deck = shuffleLocal(createStandardDeck());
      const dealt = deck.slice(0, 5);
      setDemoBalance((b) => Math.max(0, Number((b - total).toFixed(2))));
      setMainHand(dealt);
      setRoundToken(null);
      setHeld(autoHold ? computeAutoHold(dealt) : [false, false, false, false, false]);
      setPhase("hold");
      playTone(540, 0.08, "sine", 0.08);
      setBusy(false);
    }
  }, [
    autoHold,
    busy,
    cfg.demoStart,
    cfg.max,
    cfg.min,
    demoBalance,
    handsCount,
    liveBalance,
    openAuthModal,
    playMode,
    playTone,
    stake,
    user,
  ]);

  // PHASE 2: DEAL -> replace unheld cards across all hands & settle
  const handleDrawDeal = useCallback(async () => {
    if (busy || phase !== "hold" || !mainHand) return;
    setBusy(true);
    setErrorMsg(null);

    const stakePerHand = Math.max(cfg.min, Math.min(cfg.max, stake));
    const total = Number((stakePerHand * handsCount).toFixed(2));

    let finalHands: ResolvedHand[] = [];
    let finalRankCounts: Partial<Record<PokerHandRankId, number>> = {};
    let totalPayout = 0;

    if (playMode === "real" && roundToken) {
      try {
        const res = await fetch("/api/casino/poker", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "draw",
            roundToken,
            held,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setBusy(false);
          setErrorMsg(data?.error ?? "Could not settle Poker draw.");
          return;
        }
        finalHands = data.resolvedHands as ResolvedHand[];
        finalRankCounts = (data.rankCounts ?? {}) as Partial<Record<PokerHandRankId, number>>;
        totalPayout = data.totalPayout as number;
        setLiveBalance(data.balance as number);
        void refreshUser();
      } catch {
        setBusy(false);
        setErrorMsg("Network error settling Poker hand.");
        return;
      }
    } else {
      const initialKeys = new Set(mainHand.map(cardKey));
      const remaining47 = createStandardDeck().filter(
        (c) => !initialKeys.has(cardKey(c))
      );

      for (let h = 0; h < handsCount; h++) {
        const shuffledRem = shuffleLocal(remaining47);
        let cursor = 0;
        const cards = mainHand.map((card, idx) =>
          held[idx] ? card : shuffledRem[cursor++]
        );
        const evalRes = evaluatePokerHand(cards);
        const payout =
          evalRes.multiplier > 0
            ? Number((stakePerHand * evalRes.multiplier).toFixed(2))
            : 0;
        totalPayout = Number((totalPayout + payout).toFixed(2));
        if (evalRes.rankId !== "high_card") {
          finalRankCounts[evalRes.rankId] =
            (finalRankCounts[evalRes.rankId] ?? 0) + 1;
        }
        finalHands.push({
          cards,
          rankId: evalRes.rankId,
          multiplier: evalRes.multiplier,
          payout,
        });
      }

      if (totalPayout > 0) {
        setDemoBalance((b) => Number((b + totalPayout).toFixed(2)));
      }
    }

    setResolvedHands(finalHands);
    setMainHand(finalHands[0]?.cards ?? mainHand);
    setRankCounts(finalRankCounts);
    setRoundToken(null);
    setPhase("result");

    if (totalPayout > 0) {
      playTone(784, 0.14, "sine", 0.11);
      window.setTimeout(() => playTone(1046, 0.18, "sine", 0.11), 90);
      setWinToast({ payout: totalPayout });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setWinToast(null);
      }, 3200);
    } else {
      playTone(250, 0.08, "triangle", 0.06);
    }

    const effMult = total > 0 ? Number((totalPayout / total).toFixed(2)) : 0;
    const betEntry: PokerLiveBet = {
      id: `pkr-my-${Date.now()}`,
      player: user?.username ?? "You (Demo)",
      stake: total,
      multiplier: effMult,
      win: totalPayout,
      isUser: true,
    };
    setMyBets((prev) => [betEntry, ...prev].slice(0, 25));
    setLiveBets((prev) => [betEntry, ...prev].slice(0, 20));
    setBusy(false);
  }, [
    busy,
    cfg.max,
    cfg.min,
    handsCount,
    held,
    mainHand,
    phase,
    playMode,
    playTone,
    refreshUser,
    roundToken,
    stake,
    user?.username,
  ]);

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

  // Prelaunch screen
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Poker"
          description="Video Poker — Jacks or Better multi-hand poker with Auto Hold, up to 25 simultaneous hands, and x800 Royal Flush payouts."
          coverSrc="/games/poker.jpg"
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
          title="Poker"
          coverSrc="/games/poker.jpg"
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

  // Splash loading screen (exact sky-blue 1win Poker splash with Royal Flush fan)
  if (stage === "loading") {
    return (
      <div className="relative flex min-h-[78vh] w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#6AB8F7] via-[#2B7CEE] to-[#175BD1] px-6 py-12 text-white shadow-2xl">
        {/* Royal Flush Fan */}
        <div className="relative mb-7 flex h-32 items-center justify-center">
          {(["10", "J", "Q", "K", "A"] as const).map((r, i) => {
            const rot = (i - 2) * 14;
            const yOff = Math.abs(i - 2) * 8;
            return (
              <div
                key={r}
                className="flex h-24 w-16 flex-col justify-between rounded-xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-xl"
                style={{
                  transform: `translateY(${yOff}px) rotate(${rot}deg)`,
                  marginLeft: i === 0 ? 0 : -24,
                  zIndex: i + 1,
                }}
              >
                <div className="text-left leading-none">
                  <div className="text-sm font-black">{r}</div>
                  <div className="text-xs">♠</div>
                </div>
                <div className="self-end text-xl leading-none">♠</div>
              </div>
            );
          })}
        </div>

        <h1 className="text-4xl font-black tracking-wider text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          POKER
        </h1>

        <div className="mt-12 text-2xl font-black italic tracking-tight text-white drop-shadow">
          1win
        </div>

        <div className="mt-5 w-full max-w-[260px]">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full bg-white transition-all duration-100"
              style={{ width: `${loadPct}%` }}
            />
          </div>
          <p className="mt-2 text-center text-xs font-bold text-white/95">
            {loadPct}%
          </p>
        </div>
      </div>
    );
  }

  const visibleBets =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;
  const miniHandsCount = Math.max(0, handsCount - 1);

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
      {/* Mobile Top Bar */}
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

      {/* ==================== DESKTOP THEATER LAYOUT (lg+, Exact match to screenshot) ==================== */}
      <div className="hidden lg:block">
        {/* Outer Desktop Top Utility Bar */}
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
              aria-label="Share Poker"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark Poker"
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

        {/* Main Rounded Dark Poker Theater Container */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111318] shadow-2xl">
          {/* Inner Top Bar: Balance | 1win x POKER | Mute Switch + Settings */}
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
              <span>POKER</span>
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
                onClick={() => setShowSettings((s) => !s)}
                aria-label="Game settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-[#1D2028]"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* 2-Column Body: Left Control Cards + Right Curved Poker Table & Bottom Live Bets */}
          <div className="grid grid-cols-[292px_1fr] gap-4 px-4 pb-4 xl:grid-cols-[312px_1fr]">
            {/* LEFT CONTROLS COLUMN */}
            <div className="flex flex-col gap-3">
              {/* Card 1: Stake + /2 x2 + Full-width Bet/Deal/Rebet Button */}
              <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[#23262E] px-3 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">
                      {currency}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={cfg.min}
                      max={cfg.max}
                      value={stakeInput}
                      disabled={phase === "hold" || busy}
                      onChange={(e) => {
                        setStakeInput(e.target.value);
                        const parsed = parseFloat(e.target.value);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          setStake(parsed);
                        }
                      }}
                      onBlur={() => commitStake(stake)}
                      className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums disabled:opacity-50"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={phase === "hold" || busy}
                      onClick={() => handleStakeStep(-1)}
                      aria-label="Decrease stake"
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={phase === "hold" || busy}
                      onClick={() => handleStakeStep(1)}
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
                    disabled={phase === "hold" || busy}
                    onClick={() => commitStake(stake / 2)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={phase === "hold" || busy}
                    onClick={() => commitStake(stake * 2)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    x2
                  </button>
                </div>

                {phase === "hold" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDrawDeal()}
                    className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-b from-[#22984A] to-[#177036] text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(22,163,74,0.38)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
                  >
                    {busy ? "Dealing..." : "Deal"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartBet()}
                    className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0075FF] text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(0,117,255,0.38)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
                  >
                    {busy ? "..." : phase === "result" ? "Rebet" : "Bet"}
                  </button>
                )}
              </div>

              {/* Card 2: Hands + Total bet + Undo / +1 / +10 / Max */}
              <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div className="mb-2.5 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-400">
                    Hands{" "}
                    <span className="font-extrabold text-white">{handsCount}</span>
                  </span>
                  <span className="text-slate-400">
                    Total bet{" "}
                    <span className="font-extrabold text-white tabular-nums">
                      {currency}{" "}
                      {totalBet.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    disabled={phase === "hold" || busy || handsCount <= 1}
                    onClick={handleUndoHands}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
                    onClick={() => updateHands(handsCount + 1)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-white hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
                    onClick={() => updateHands(handsCount + 10)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-white hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
                    onClick={() => updateHands(POKER_MAX_HANDS)}
                    className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-white hover:bg-[#2C303A] disabled:opacity-40"
                  >
                    Max
                  </button>
                </div>
              </div>

              {/* Card 3: Auto Hold + Provably Fair Footer */}
              <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoHold}
                        onClick={() => setAutoHold((v) => !v)}
                        className={cn(
                          "relative inline-flex h-5.5 w-10 items-center rounded-full transition-colors",
                          autoHold ? "bg-[#0075FF]" : "bg-[#2A3242]"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                            autoHold ? "translate-x-5" : "translate-x-1"
                          )}
                        />
                      </button>
                      <span className="text-xs font-bold text-slate-200">
                        Auto Hold
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowAutoHoldInfo((v) => !v)}
                      aria-label="Auto Hold info"
                      className="text-slate-400 hover:text-white"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {showAutoHoldInfo && (
                    <p className="mt-2.5 rounded-lg bg-[#111318] px-2.5 py-1.5 text-[11px] text-slate-400">
                      Auto Hold highlights optimal cards (pairs, flushes,
                      straights, high cards) automatically on deal.
                    </p>
                  )}

                  {errorMsg && (
                    <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-rose-300">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Provably Fair Footer */}
                <div className="mt-8 flex items-center gap-1.5 pt-3 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                  <span>
                    Provably fair{" "}
                    <strong className="font-bold text-white">protected</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT STAGE COLUMN: Curved Poker Table + Paytable + Cards + Live Bets */}
            <div className="flex min-w-0 flex-col justify-between gap-4">
              {/* Curved Poker Table Arena */}
              <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.04] bg-gradient-to-b from-[#17191F] via-[#13151B] to-[#0E1015] px-5 pb-7 pt-4">
                {/* Subtle Curved Poker Table Rim Arc */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-[-10%] bottom-[-240px] h-[310px] rounded-[50%] border-t-[10px] border-[#0A0C10] bg-transparent shadow-[0_-18px_40px_rgba(0,0,0,0.65)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-[-10%] bottom-[-248px] h-[310px] rounded-[50%] border-t border-white/[0.07]"
                />

                {/* Win Toast Overlay */}
                {winToast && (
                  <div className="pointer-events-none absolute right-5 top-14 z-30 flex items-center justify-between gap-4 rounded-xl border border-[#2C3E5E] bg-[#182233]/95 px-4 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md">
                    <p className="text-sm font-extrabold text-white">
                      You Win! 🎉
                    </p>
                    <div className="rounded-lg bg-[#243248] px-3 py-1 text-sm font-extrabold text-white tabular-nums">
                      {currency}{" "}
                      {winToast.payout.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                )}

                {/* Top Horizontal Wrapped Paytable Strip (7 on Row 1, 2 on Row 2) */}
                <div className="relative z-10 grid grid-cols-7 gap-1.5">
                  {POKER_PAYTABLE.map((item) => {
                    const hitCount = activeRankCounts[item.id] ?? 0;
                    const isHit = hitCount > 0;
                    const cls = getRankHighlightClasses(item.id);
                    return (
                      <div
                        key={`dp-${item.id}`}
                        className={cn(
                          "flex items-center justify-between rounded-md px-2 py-1.5 text-[11px] transition-all",
                          isHit
                            ? cls.bar
                            : "bg-[#1B1E26]/90 text-slate-200 ring-1 ring-white/[0.04]"
                        )}
                      >
                        <span className="truncate font-semibold">
                          {item.label}
                        </span>
                        {isHit ? (
                          <span
                            className={cn(
                              "ml-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black",
                              cls.badge
                            )}
                          >
                            {hitCount}
                          </span>
                        ) : (
                          <span className="ml-1 font-extrabold text-white tabular-nums">
                            x{item.multiplier}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Multi-Hand Mini Grid (when Hands > 1) */}
                {miniHandsCount > 0 && (
                  <div className="relative z-10 my-3 max-h-[150px] overflow-y-auto rounded-xl border border-white/[0.06] bg-[#111319]/90 p-2">
                    <div
                      className={cn(
                        "grid gap-1.5",
                        miniHandsCount <= 4
                          ? "grid-cols-4"
                          : miniHandsCount <= 10
                          ? "grid-cols-5"
                          : "grid-cols-6"
                      )}
                    >
                      {Array.from({ length: miniHandsCount }, (_, idx) => {
                        const resolved =
                          phase === "result" ? resolvedHands[idx + 1] : null;
                        const isWinner =
                          resolved && resolved.rankId !== "high_card";
                        const winStyle = isWinner
                          ? getRankHighlightClasses(resolved.rankId).miniBorder
                          : "border-white/[0.06]";
                        return (
                          <div
                            key={`dm-${idx}`}
                            className={cn(
                              "grid grid-cols-5 gap-0.5 rounded-md border bg-[#171A22] p-1",
                              winStyle
                            )}
                          >
                            {Array.from({ length: 5 }, (_, cIdx) => {
                              if (phase === "result" && resolved) {
                                const card = resolved.cards[cIdx];
                                const red = isRedSuit(card.suit);
                                return (
                                  <div
                                    key={cIdx}
                                    className="flex flex-col items-center justify-center rounded-[2px] bg-white py-0.5 text-[9px] font-black leading-tight"
                                  >
                                    <span
                                      className={
                                        red ? "text-[#DC2626]" : "text-[#0F172A]"
                                      }
                                    >
                                      {formatCardRank(card.rank)}
                                    </span>
                                    <span
                                      className={cn(
                                        "text-[8px] leading-none",
                                        red ? "text-[#DC2626]" : "text-[#0F172A]"
                                      )}
                                    >
                                      {getSuitSymbol(card.suit)}
                                    </span>
                                  </div>
                                );
                              }
                              if (phase === "hold" && mainHand && held[cIdx]) {
                                const card = mainHand[cIdx];
                                const red = isRedSuit(card.suit);
                                return (
                                  <div
                                    key={cIdx}
                                    className="flex flex-col items-center justify-center rounded-[2px] bg-white py-0.5 text-[9px] font-black leading-tight"
                                  >
                                    <span
                                      className={
                                        red ? "text-[#DC2626]" : "text-[#0F172A]"
                                      }
                                    >
                                      {formatCardRank(card.rank)}
                                    </span>
                                    <span
                                      className={cn(
                                        "text-[8px] leading-none",
                                        red ? "text-[#DC2626]" : "text-[#0F172A]"
                                      )}
                                    >
                                      {getSuitSymbol(card.suit)}
                                    </span>
                                  </div>
                                );
                              }
                              return (
                                <div key={cIdx} className="h-6">
                                  <CardBack compact />
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Centered Main 5-Card Hand sitting above table rail */}
                <div className="relative z-10 mx-auto mt-auto w-full max-w-[460px] pt-10">
                  <div className="grid grid-cols-5 gap-3">
                    {Array.from({ length: 5 }, (_, idx) => {
                      const card = mainHand?.[idx] ?? null;
                      const isHeld = phase === "hold" && held[idx];
                      return (
                        <div
                          key={`dc-${idx}`}
                          className="flex flex-col items-center gap-2"
                        >
                          <button
                            type="button"
                            disabled={phase !== "hold" || busy}
                            onClick={() => toggleHold(idx)}
                            className={cn(
                              "w-full transition-transform",
                              phase === "hold" &&
                                !busy &&
                                "cursor-pointer hover:-translate-y-1 active:scale-95"
                            )}
                          >
                            {card ? (
                              <PlayingCardFace card={card} held={isHeld} />
                            ) : (
                              <CardBack />
                            )}
                          </button>

                          {phase === "hold" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => toggleHold(idx)}
                              className={cn(
                                "w-full rounded-md py-1 text-[11px] font-bold transition",
                                isHeld
                                  ? "bg-[#0075FF] text-white shadow-[0_0_10px_rgba(0,117,255,0.45)]"
                                  : "bg-[#262A34] text-slate-300 hover:bg-[#323846]"
                              )}
                            >
                              Hold
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom Horizontal Live Bets Panel */}
              <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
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
                      {visibleBets.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-4 text-center text-xs text-slate-500"
                          >
                            No bets yet.
                          </td>
                        </tr>
                      ) : (
                        visibleBets.slice(0, 8).map((row) => (
                          <tr
                            key={`dt-${row.id}`}
                            className={cn(row.isUser && "bg-[#0075FF]/10")}
                          >
                            <td className="py-1.5">
                              <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black text-slate-900">
                                  {row.player.slice(0, 1).toUpperCase()}
                                </span>
                                <div className="leading-tight">
                                  <div className="font-semibold text-slate-200">
                                    {row.player}
                                  </div>
                                  <div className="text-[11px] text-slate-400 tabular-nums">
                                    {row.stake.toLocaleString("en-US", {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                  </div>
                                </div>
                              </div>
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
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Game Info Row below theater */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src="/games/poker.jpg"
              alt="Poker"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Poker</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Poker by 1win Games: play video poker online at 1win
            </p>
          </div>
        </div>
      </div>

      {/* Main Mobile Game Column */}
      <div className="mx-auto flex w-full max-w-[540px] flex-1 flex-col px-3 pb-6 pt-3 lg:hidden">
        {/* Centered Mobile Title */}
        <div className="mb-2 flex items-center justify-center md:hidden">
          <span className="text-[17px] font-black tracking-wide text-white">
            <span className="italic">1win</span>
            <span className="mx-1.5 text-slate-500">·</span>
            <span>POKER</span>
          </span>
        </div>

        {/* Balance + Audio/Settings Row */}
        <div className="mb-2.5 flex items-center justify-between">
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
                className="ml-1 rounded-md bg-[#182232] px-2 py-0.5 text-[11px] font-semibold text-[#4B9BFF] hover:bg-[#1F2D42]"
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
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300 hover:bg-[#232B3A]"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="Game settings"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A202B] text-slate-300 hover:bg-[#232B3A]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3x3 Paytable Grid + Win Toast Overlay */}
        <div className="relative mb-3">
          {winToast && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between rounded-xl border border-[#2C3E5E] bg-[#182233]/95 px-4 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md">
              <p className="text-sm font-extrabold text-white">You Win! 🎉</p>
              <div className="rounded-lg bg-[#243248] px-3 py-1 text-sm font-extrabold text-white tabular-nums">
                {currency}{" "}
                {winToast.payout.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-x-2 gap-y-1 rounded-xl border border-[#1E2532] bg-[#141821] px-2.5 py-2">
            {POKER_PAYTABLE.map((item) => {
              const hitCount = activeRankCounts[item.id] ?? 0;
              const isHit = hitCount > 0;
              const cls = getRankHighlightClasses(item.id);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex items-center justify-between rounded-md px-1.5 py-0.5 text-[11px] transition-all",
                    isHit ? cls.bar : "text-slate-300"
                  )}
                >
                  <span className="truncate font-semibold">{item.label}</span>
                  {isHit ? (
                    <span
                      className={cn(
                        "ml-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black",
                        cls.badge
                      )}
                    >
                      {hitCount}
                    </span>
                  ) : (
                    <span className="ml-1 font-bold text-slate-400 tabular-nums">
                      x{item.multiplier}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Multi-Hand Mini Grid (when Hands > 1) */}
        {miniHandsCount > 0 && (
          <div className="mb-3 max-h-[168px] overflow-y-auto rounded-xl border border-[#1D2430] bg-[#12161E] p-2">
            <div
              className={cn(
                "grid gap-1.5",
                miniHandsCount <= 4
                  ? "grid-cols-2"
                  : miniHandsCount <= 9
                  ? "grid-cols-3"
                  : "grid-cols-4"
              )}
            >
              {Array.from({ length: miniHandsCount }, (_, idx) => {
                const resolved =
                  phase === "result" ? resolvedHands[idx + 1] : null;
                const isWinner = resolved && resolved.rankId !== "high_card";
                const winStyle = isWinner
                  ? getRankHighlightClasses(resolved.rankId).miniBorder
                  : "border-[#232A38]";

                return (
                  <div
                    key={idx}
                    className={cn(
                      "grid grid-cols-5 gap-0.5 rounded-md border bg-[#171C26] p-1 transition",
                      winStyle
                    )}
                  >
                    {Array.from({ length: 5 }, (_, cIdx) => {
                      if (phase === "result" && resolved) {
                        const card = resolved.cards[cIdx];
                        const red = isRedSuit(card.suit);
                        return (
                          <div
                            key={cIdx}
                            className="flex flex-col items-center justify-center rounded-[3px] bg-white py-0.5 text-[9px] font-black leading-tight"
                          >
                            <span className={red ? "text-[#DC2626]" : "text-[#0F172A]"}>
                              {formatCardRank(card.rank)}
                            </span>
                            <span
                              className={cn(
                                "text-[8px] leading-none",
                                red ? "text-[#DC2626]" : "text-[#0F172A]"
                              )}
                            >
                              {getSuitSymbol(card.suit)}
                            </span>
                          </div>
                        );
                      }
                      if (phase === "hold" && mainHand && held[cIdx]) {
                        const card = mainHand[cIdx];
                        const red = isRedSuit(card.suit);
                        return (
                          <div
                            key={cIdx}
                            className="flex flex-col items-center justify-center rounded-[3px] bg-white py-0.5 text-[9px] font-black leading-tight"
                          >
                            <span className={red ? "text-[#DC2626]" : "text-[#0F172A]"}>
                              {formatCardRank(card.rank)}
                            </span>
                            <span
                              className={cn(
                                "text-[8px] leading-none",
                                red ? "text-[#DC2626]" : "text-[#0F172A]"
                              )}
                            >
                              {getSuitSymbol(card.suit)}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div key={cIdx} className="h-6">
                          <CardBack compact />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main 5-Card Hand Stage */}
        <div className="mb-4 flex min-h-[156px] flex-col items-center justify-center py-2">
          <div className="grid w-full grid-cols-5 gap-2">
            {Array.from({ length: 5 }, (_, idx) => {
              const card = mainHand?.[idx] ?? null;
              const isHeld = phase === "hold" && held[idx];
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    disabled={phase !== "hold" || busy}
                    onClick={() => toggleHold(idx)}
                    className={cn(
                      "w-full transition-transform",
                      phase === "hold" && !busy && "cursor-pointer active:scale-95"
                    )}
                  >
                    {card ? (
                      <PlayingCardFace card={card} held={isHeld} />
                    ) : (
                      <CardBack />
                    )}
                  </button>

                  {phase === "hold" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleHold(idx)}
                      className={cn(
                        "w-full rounded-md py-1 text-[11px] font-bold transition",
                        isHeld
                          ? "bg-[#1D74FF] text-white shadow-[0_0_10px_rgba(29,116,255,0.45)]"
                          : "bg-[#262C38] text-slate-400 hover:bg-[#313949]"
                      )}
                    >
                      Hold
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hands Count & Total Bet Row */}
        <div className="mb-2 flex items-center justify-between text-xs font-semibold">
          <span className="text-slate-400">
            Hands <span className="font-extrabold text-white">{handsCount}</span>
          </span>
          <span className="text-slate-400">
            Total bet{" "}
            <span className="font-extrabold text-white tabular-nums">
              {currency}{" "}
              {totalBet.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </span>
        </div>

        {/* Multi-Hand Quick Buttons: Undo / +1 / +10 / Max */}
        <div className="mb-3 grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={phase === "hold" || busy || handsCount <= 1}
            onClick={handleUndoHands}
            className="rounded-xl border border-[#242B38] bg-[#1A202B] py-2.5 text-xs font-bold text-slate-300 hover:bg-[#232B3A] disabled:opacity-40"
          >
            Undo
          </button>
          <button
            type="button"
            disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
            onClick={() => updateHands(handsCount + 1)}
            className="rounded-xl border border-[#242B38] bg-[#1A202B] py-2.5 text-xs font-bold text-white hover:bg-[#232B3A] disabled:opacity-40"
          >
            +1
          </button>
          <button
            type="button"
            disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
            onClick={() => updateHands(handsCount + 10)}
            className="rounded-xl border border-[#242B38] bg-[#1A202B] py-2.5 text-xs font-bold text-white hover:bg-[#232B3A] disabled:opacity-40"
          >
            +10
          </button>
          <button
            type="button"
            disabled={phase === "hold" || busy || handsCount >= POKER_MAX_HANDS}
            onClick={() => updateHands(POKER_MAX_HANDS)}
            className="rounded-xl border border-[#242B38] bg-[#1A202B] py-2.5 text-xs font-bold text-white hover:bg-[#232B3A] disabled:opacity-40"
          >
            Max
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Bet / Deal / Rebet Control Card */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <div className="grid grid-cols-[1.35fr_1fr] gap-2.5">
            {/* Stake Controls */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[#262E3D] bg-[#11151D] px-2.5 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400">
                    {currency}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={cfg.min}
                    max={cfg.max}
                    value={stakeInput}
                    disabled={phase === "hold" || busy}
                    onChange={(e) => {
                      setStakeInput(e.target.value);
                      const parsed = parseFloat(e.target.value);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        setStake(parsed);
                      }
                    }}
                    onBlur={() => commitStake(stake)}
                    className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums disabled:opacity-50"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={phase === "hold" || busy}
                    onClick={() => handleStakeStep(-1)}
                    aria-label="Decrease stake"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-[#1E2634] disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={phase === "hold" || busy}
                    onClick={() => handleStakeStep(1)}
                    aria-label="Increase stake"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-[#1E2634] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={phase === "hold" || busy}
                  onClick={() => commitStake(stake / 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E] disabled:opacity-40"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={phase === "hold" || busy}
                  onClick={() => commitStake(stake * 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2 text-xs font-bold text-slate-200 hover:bg-[#272F3E] disabled:opacity-40"
                >
                  x2
                </button>
              </div>
            </div>

            {/* Primary Action Button: Bet -> Deal (Green) -> Rebet (Blue) */}
            {phase === "hold" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDrawDeal()}
                className="flex items-center justify-center rounded-xl bg-gradient-to-b from-[#22984A] to-[#177036] text-base font-extrabold text-white shadow-[0_8px_22px_rgba(22,163,74,0.38)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {busy ? "Dealing..." : "Deal"}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartBet()}
                className="flex items-center justify-center rounded-xl bg-gradient-to-b from-[#2A85FF] to-[#1665EC] text-base font-extrabold text-white shadow-[0_8px_22px_rgba(29,116,255,0.4)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {busy ? "..." : phase === "result" ? "Rebet" : "Bet"}
              </button>
            )}
          </div>
        </div>

        {/* Auto Hold Toggle Bar */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <label className="flex cursor-pointer items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={autoHold}
                onClick={() => setAutoHold((v) => !v)}
                className={cn(
                  "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                  autoHold ? "bg-[#1D74FF]" : "bg-[#2A3242]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform",
                    autoHold ? "translate-x-5" : "translate-x-1"
                  )}
                />
              </button>
              <span className="text-xs font-bold text-slate-200">Auto Hold</span>
            </label>

            <button
              type="button"
              onClick={() => setShowAutoHoldInfo((v) => !v)}
              aria-label="Auto Hold info"
              className="text-slate-400 hover:text-white"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>
          {showAutoHoldInfo && (
            <p className="mt-2 rounded-lg bg-[#111620] px-2.5 py-1.5 text-[11px] text-slate-400">
              When enabled, Auto Hold automatically selects optimal cards (pairs,
              flushes, straights, or high cards) on every deal. You can always
              tap any card to change your holds before pressing Deal.
            </p>
          )}
        </div>

        {/* Live Bets Section */}
        <div className="rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white">Live Bets</h3>
          </div>

          <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#11151D] p-1">
            <button
              type="button"
              onClick={() => setLiveTab("live")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "live"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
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
                liveTab === "my"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              My
            </button>
            <button
              type="button"
              onClick={() => setLiveTab("top")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-bold transition",
                liveTab === "top"
                  ? "bg-[#1D74FF] text-white"
                  : "text-slate-400 hover:text-white"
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
                    <td
                      colSpan={3}
                      className="py-5 text-center text-xs text-slate-500"
                    >
                      {liveTab === "my"
                        ? "Play a Poker hand to see your history here."
                        : "No bets yet."}
                    </td>
                  </tr>
                ) : (
                  visibleBets.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "transition",
                        row.isUser && "bg-[#1D74FF]/10"
                      )}
                    >
                      <td className="py-2">
                        <div className="font-semibold text-slate-200">
                          {row.player}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {row.stake.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </td>
                      <td className="py-2 text-right">
                        {row.multiplier > 0 ? (
                          <span className="inline-block rounded-md bg-[#1D74FF]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#4B9BFF] tabular-nums">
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

      {/* Settings / Rules Modal */}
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
              <h4 className="text-sm font-extrabold">How to play Poker</h4>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E2634] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>1. Choose your stake per hand and how many simultaneous hands to play (1–25).</li>
              <li>2. Tap Bet to receive 5 initial cards.</li>
              <li>3. Tap any cards to Hold (or let Auto Hold pick optimal cards).</li>
              <li>4. Tap Deal — all unheld cards are replaced independently for each hand, paying Jacks or Better (x1) up to Royal Flush (x800).</li>
            </ul>
          </div>
        </div>
      )}

      <DemoModePromptModal
        active={stage === "playing" && playMode === "demo"}
        onSwitchToReal={() => {
          if (!user) {
            openAuthModal("login");
          } else {
            setPlayMode("real");
          }
        }}
      />
    </div>
  );
}
