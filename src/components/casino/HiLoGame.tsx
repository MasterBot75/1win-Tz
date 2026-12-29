"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  Equal,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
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
  evaluateHiLoResult,
  formatHiLoRank,
  getHiLoOdds,
  getHiLoSuitSymbol,
  HILO_RANKS,
  HILO_SUITS,
  isHiLoRedSuit,
  type HiLoCard,
  type HiLoChoice,
} from "@/lib/casino/hilo-engine";

interface HiLoGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type LiveTab = "live" | "my" | "top";

interface HiLoLiveBet {
  id: string;
  player: string;
  stake: number;
  multiplier: number;
  win: number;
  isUser?: boolean;
}

interface HiLoHistoryItem {
  id: string;
  card: HiLoCard;
  highlighted: boolean;
}

const INITIAL_CARD_HISTORY: HiLoHistoryItem[] = [
  { id: "h-1", card: { rank: 13, suit: "hearts" }, highlighted: false },
  { id: "h-2", card: { rank: 8, suit: "spades" }, highlighted: true },
  { id: "h-3", card: { rank: 8, suit: "clubs" }, highlighted: false },
  { id: "h-4", card: { rank: 5, suit: "spades" }, highlighted: false },
  { id: "h-5", card: { rank: 14, suit: "hearts" }, highlighted: true },
  { id: "h-6", card: { rank: 9, suit: "diamonds" }, highlighted: false },
  { id: "h-7", card: { rank: 10, suit: "hearts" }, highlighted: true },
  { id: "h-8", card: { rank: 5, suit: "spades" }, highlighted: false },
  { id: "h-9", card: { rank: 3, suit: "clubs" }, highlighted: false },
  { id: "h-10", card: { rank: 11, suit: "hearts" }, highlighted: false },
  { id: "h-11", card: { rank: 5, suit: "hearts" }, highlighted: true },
  { id: "h-12", card: { rank: 3, suit: "hearts" }, highlighted: true },
  { id: "h-13", card: { rank: 7, suit: "diamonds" }, highlighted: true },
  { id: "h-14", card: { rank: 4, suit: "spades" }, highlighted: false },
  { id: "h-15", card: { rank: 12, suit: "clubs" }, highlighted: false },
  { id: "h-16", card: { rank: 7, suit: "spades" }, highlighted: false },
];

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 100, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 10, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 200, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const SEED_PLAYERS = [
  "DarHiLo255",
  "MwanzaAce",
  "ZanzibarQ",
  "ArushaKing",
  "TangaJack",
  "Dodoma9",
  "SimbaCard",
  "BongoFlip",
];

function splitAmountParts(amount: number): { whole: string; frac: string } {
  const fixed = Math.max(0, amount).toFixed(2);
  const [w, f] = fixed.split(".");
  return { whole: Number(w).toLocaleString("en-US"), frac: `.${f}` };
}

function drawLocalCard(exclude?: HiLoCard): HiLoCard {
  const deck: HiLoCard[] = [];
  for (const suit of HILO_SUITS) {
    for (const rank of HILO_RANKS) {
      if (exclude && rank === exclude.rank && suit === exclude.suit) continue;
      deck.push({ rank, suit });
    }
  }
  return deck[Math.floor(Math.random() * deck.length)];
}

function buildSeedLiveBets(currency: SupportedCurrency): HiLoLiveBet[] {
  const stakes =
    currency === "KES"
      ? [50, 100, 200, 500]
      : currency === "UGX"
      ? [1000, 2000, 5000, 10000]
      : [500, 1000, 2000, 5000];
  const mults = [0, 1.11, 1.54, 1.77, 2.08, 3.19, 4.35, 6.84];
  return SEED_PLAYERS.map((player, idx) => {
    const stake = stakes[idx % stakes.length];
    const mult = mults[(idx + 1) % mults.length];
    return {
      id: `hl-seed-${idx}-${player}`,
      player,
      stake,
      multiplier: mult,
      win: Number((stake * mult).toFixed(2)),
    };
  });
}

export function HiLoGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: HiLoGameProps) {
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

  const cfg = CURRENCY_CONFIG[currency];
  const [demoBalance, setDemoBalance] = useState<number>(cfg.demoStart);
  const [liveBalance, setLiveBalance] = useState<number>(
    user?.wallet?.balance ?? 0
  );
  const [stake, setStake] = useState<number>(cfg.defaultStake);
  const [stakeInput, setStakeInput] = useState<string>(
    cfg.defaultStake.toFixed(2)
  );

  // HiLo game state
  const [currentCard, setCurrentCard] = useState<HiLoCard>({
    rank: 14,
    suit: "hearts",
  });
  const [cardHistory, setCardHistory] = useState<HiLoHistoryItem[]>(
    INITIAL_CARD_HISTORY
  );
  const [isFlipping, setIsFlipping] = useState(false);
  const [showBack, setShowBack] = useState(false);
  const [lastWon, setLastWon] = useState<boolean | null>(null);
  const [winBanner, setWinBanner] = useState<{ payout: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Bets state
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [liveBets, setLiveBets] = useState<HiLoLiveBet[]>(() =>
    buildSeedLiveBets(defaultCurrency)
  );
  const [myBets, setMyBets] = useState<HiLoLiveBet[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(9);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const winTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (winTimerRef.current) window.clearTimeout(winTimerRef.current);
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
          : [500, 1000, 2000, 5000];
      const multPool = [0, 1.11, 1.22, 1.54, 1.77, 2.08, 3.19, 4.35];
      const betStake = stakes[Math.floor(Math.random() * stakes.length)];
      const mult = multPool[Math.floor(Math.random() * multPool.length)];
      const entry: HiLoLiveBet = {
        id: `hl-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        player,
        stake: betStake,
        multiplier: mult,
        win: Number((betStake * mult).toFixed(2)),
      };
      setLiveBets((prev) => [entry, ...prev].slice(0, 20));
      setOnlineCount((c) => Math.max(4, Math.min(32, c + (Math.random() > 0.5 ? 1 : -1))));
    }, 3500);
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
  const odds = useMemo(() => getHiLoOdds(currentCard.rank), [currentCard.rank]);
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
      setStage("playing");
    },
    [user, openAuthModal]
  );

  const handleShare = useCallback(async () => {
    try {
      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/casino?game=1wintz-hilo`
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

  const handleSkipCard = useCallback(() => {
    if (isFlipping) return;
    const prevCard = currentCard;
    setIsFlipping(true);
    setShowBack(true);
    setLastWon(null);
    setWinBanner(null);
    playTone(380, 0.06, "triangle", 0.06);
    window.setTimeout(() => {
      setCardHistory((prev) =>
        [...prev, { id: `skip-${Date.now()}`, card: prevCard, highlighted: false }].slice(-16)
      );
      setCurrentCard((prev) => drawLocalCard(prev));
      setShowBack(false);
      setIsFlipping(false);
    }, 240);
  }, [currentCard, isFlipping, playTone]);

  const handleBetChoice = useCallback(
    async (choice: HiLoChoice) => {
      if (isFlipping) return;
      const stakeToUse = Math.max(cfg.min, Math.min(cfg.max, stake));
      setErrorMsg(null);
      setWinBanner(null);
      setLastWon(null);

      if (playMode === "real") {
        if (!user) {
          openAuthModal("login");
          return;
        }
        if (liveBalance < stakeToUse) {
          setErrorMsg("Insufficient balance. Please deposit to continue.");
          return;
        }
      } else if (demoBalance < stakeToUse) {
        setDemoBalance(cfg.demoStart);
      }

      setIsFlipping(true);
      setShowBack(true);
      playTone(420, 0.07, "sine", 0.07);

      let nextCard: HiLoCard;
      let won = false;
      let mult = choice === "high" ? odds.highMultiplier : odds.lowMultiplier;
      let payout = 0;
      let finalRealBalance: number | null = null;

      if (playMode === "real") {
        try {
          const res = await fetch("/api/casino/hilo", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              stake: stakeToUse,
              choice,
              currentCard,
            }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.ok) {
            setShowBack(false);
            setIsFlipping(false);
            setErrorMsg(data?.error ?? "Could not complete HiLo bet.");
            return;
          }
          nextCard = data.nextCard as HiLoCard;
          won = Boolean(data.won);
          mult = Number(data.multiplier);
          payout = Number(data.payout);
          finalRealBalance = Number(data.balance);
          setLiveBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
        } catch {
          setShowBack(false);
          setIsFlipping(false);
          setErrorMsg("Network error placing HiLo bet.");
          return;
        }
      } else {
        nextCard = drawLocalCard(currentCard);
        won = evaluateHiLoResult(currentCard.rank, nextCard.rank, choice);
        payout = won ? Number((stakeToUse * mult).toFixed(2)) : 0;
        setDemoBalance((b) => Math.max(0, Number((b - stakeToUse).toFixed(2))));
      }

      // Flip animation reveal (matches 00:18, 00:22, 00:27, 00:31)
      window.setTimeout(() => {
        setCardHistory((prev) =>
          [...prev, { id: `play-${Date.now()}`, card: nextCard, highlighted: won }].slice(-16)
        );
        setCurrentCard(nextCard);
        setShowBack(false);
        setLastWon(won);

        if (playMode === "real") {
          if (finalRealBalance != null) setLiveBalance(finalRealBalance);
          void refreshUser();
        } else if (payout > 0) {
          setDemoBalance((b) => Number((b + payout).toFixed(2)));
        }

        if (won && payout > 0) {
          playTone(760, 0.12, "sine", 0.1);
          window.setTimeout(() => playTone(1020, 0.16, "sine", 0.1), 85);
          setWinBanner({ payout });
          if (winTimerRef.current) window.clearTimeout(winTimerRef.current);
          winTimerRef.current = window.setTimeout(() => setWinBanner(null), 2800);
        } else {
          playTone(230, 0.09, "triangle", 0.06);
        }

        const entry: HiLoLiveBet = {
          id: `hl-my-${Date.now()}`,
          player: user?.username ?? "You (Demo)",
          stake: stakeToUse,
          multiplier: won ? mult : 0,
          win: payout,
          isUser: true,
        };
        setMyBets((prev) => [entry, ...prev].slice(0, 25));
        setLiveBets((prev) => [entry, ...prev].slice(0, 20));
        setIsFlipping(false);
      }, 320);
    },
    [
      cfg.demoStart,
      cfg.max,
      cfg.min,
      currentCard,
      demoBalance,
      isFlipping,
      liveBalance,
      odds.highMultiplier,
      odds.lowMultiplier,
      openAuthModal,
      playMode,
      playTone,
      refreshUser,
      stake,
      user,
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
          title="Hilo"
          description="HiLo — predict whether the next card will be Higher or Lower (or Same), flip instantaneously, and win up to x15.98."
          coverSrc="/games/hilo.jpg"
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
          title="Hilo"
          coverSrc="/games/hilo.jpg"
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

  const visibleBets =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;
  const redSuit = isHiLoRedSuit(currentCard.suit);
  const rankLabel = formatHiLoRank(currentCard.rank);
  const suitSym = getHiLoSuitSymbol(currentCard.suit);
  const highIsSame = currentCard.rank === 14;
  const lowIsSame = currentCard.rank === 2;

  /** Desktop 3-element symmetric HiLo table (Left High card | Center Card + Replace card | Right Low card) */
  const renderDesktopCardArena = () => (
    <div className="relative flex min-h-[385px] flex-1 flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-b from-[#131417] via-[#111215] to-[#0D0E10] px-6 pb-5 pt-3.5">
      {/* Curved Casino Table Rail Arc */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-10%] bottom-[-215px] h-[360px] rounded-[50%] border-[14px] border-[#18191D] bg-[#0B0C0E]/60 shadow-[inset_0_12px_32px_rgba(0,0,0,0.75),0_-12px_36px_rgba(0,0,0,0.6)]"
      />

      {/* Top Card History Strip */}
      <div className="relative z-10 flex items-center gap-1.5 overflow-hidden">
        {cardHistory.map((item) => {
          const isRed = isHiLoRedSuit(item.card.suit);
          return (
            <React.Fragment key={item.id}>
              <div
                className={cn(
                  "flex h-[26px] w-[20px] shrink-0 flex-col items-center justify-center rounded-[4px] leading-none shadow-sm select-none",
                  item.highlighted
                    ? "bg-[#EEF2F6]"
                    : "bg-[#4B4E56]/75"
                )}
              >
                <span
                  className={cn(
                    "text-[7px] leading-none",
                    isRed
                      ? item.highlighted
                        ? "text-[#DC2626]"
                        : "text-[#F87171]/80"
                      : item.highlighted
                      ? "text-[#111827]"
                      : "text-slate-900/80"
                  )}
                >
                  {getHiLoSuitSymbol(item.card.suit)}
                </span>
                <span
                  className={cn(
                    "mt-0.5 text-[10px] font-black leading-none",
                    item.highlighted ? "text-[#111827]" : "text-slate-200/85"
                  )}
                >
                  {formatHiLoRank(item.card.rank)}
                </span>
              </div>
              <span className="text-[10px] text-slate-600 select-none">·</span>
            </React.Fragment>
          );
        })}
      </div>

      {/* Center 3-Element Row: Left Probability Card | Center Playing Card | Right Probability Card */}
      <div className="relative z-10 my-auto flex items-center justify-center gap-5 pt-4">
        {/* Left: High / Same Probability Card */}
        <button
          type="button"
          disabled={isFlipping}
          onClick={() => void handleBetChoice("high")}
          className="group relative flex h-[104px] w-[166px] flex-col justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-[#1A1C21]/90 px-4 py-3 text-left transition hover:border-[#0075FF]/60 hover:bg-[#20232A] disabled:opacity-60"
        >
          <span className="pointer-events-none absolute right-2.5 top-1 text-[34px] font-light leading-none text-white/[0.14] select-none">
            A
          </span>
          <p className="text-xs font-medium text-slate-300">{odds.highLabel}</p>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-xs font-extrabold text-white">
              {odds.highProbPct}%
            </span>
            <span className="text-xs font-semibold text-slate-400">
              x{odds.highMultiplier.toFixed(2)}
            </span>
          </div>
          <span className="absolute bottom-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0075FF] text-white shadow">
            {highIsSame ? (
              <Equal className="h-3 w-3 stroke-[3]" />
            ) : (
              <ArrowUp className="h-3 w-3 stroke-[3]" />
            )}
          </span>
        </button>

        {/* Center: Stacked Deck Peek + Playing Card + Replace Card */}
        <div className="relative flex flex-col items-center">
          {/* Deck peek behind top edge */}
          <div
            aria-hidden="true"
            className="mb-[-16px] h-[28px] w-[124px] rounded-t-xl border border-white/15 bg-gradient-to-b from-[#555A66] to-[#3A3E48] opacity-90 shadow"
          />

          <div
            className="relative h-[184px] w-[128px]"
            style={{ perspective: "900px" }}
          >
            <div
              className="relative h-full w-full transition-transform duration-300"
              style={{
                transformStyle: "preserve-3d",
                transform: showBack
                  ? "rotateY(180deg) scale(0.96)"
                  : "rotateY(0deg) scale(1)",
              }}
            >
              {/* Front Face */}
              <div
                className={cn(
                  "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-xl bg-[#EEF2F6] p-3 shadow-2xl transition-all duration-200 select-none",
                  lastWon === true
                    ? "ring-[3px] ring-[#FACC15] shadow-[0_0_32px_rgba(250,204,21,0.45)]"
                    : "ring-1 ring-white/25"
                )}
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                }}
              >
                <div
                  className={cn(
                    "flex flex-col items-start leading-none",
                    redSuit ? "text-[#DC2626]" : "text-[#111827]"
                  )}
                >
                  <span className="text-[34px] font-black tracking-tight">
                    {rankLabel}
                  </span>
                  <span className="mt-1 text-[28px] leading-none">
                    {suitSym}
                  </span>
                </div>

                <div
                  className={cn(
                    "pointer-events-none self-end text-[68px] leading-none opacity-[0.07]",
                    redSuit ? "text-[#DC2626]" : "text-[#111827]"
                  )}
                >
                  {suitSym}
                </div>
              </div>

              {/* Back Face */}
              <div
                className="absolute inset-0 flex items-center justify-center rounded-xl border-2 border-[#4B5263] bg-gradient-to-b from-[#3A404D] to-[#262B35] shadow-2xl select-none"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <span className="text-2xl font-black italic tracking-tight text-white/80">
                  1win
                </span>
              </div>
            </div>
          </div>

          {/* Replace Card Button + Label */}
          <button
            type="button"
            disabled={isFlipping}
            onClick={handleSkipCard}
            aria-label="Replace card"
            className="group relative z-20 -mt-5 flex flex-col items-center gap-1.5 disabled:opacity-50"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#363A43] text-slate-200 shadow-lg transition group-hover:bg-[#464B57] group-hover:text-white active:scale-95">
              <RefreshCw className={cn("h-4 w-4", isFlipping && "animate-spin")} />
            </span>
            <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-200">
              Replace card
            </span>
          </button>
        </div>

        {/* Right: Low / Same Probability Card */}
        <button
          type="button"
          disabled={isFlipping}
          onClick={() => void handleBetChoice("low")}
          className="group relative flex h-[104px] w-[166px] flex-col justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-[#1A1C21]/90 px-4 py-3 text-left transition hover:border-[#16A34A]/60 hover:bg-[#20232A] disabled:opacity-60"
        >
          <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#16A34A] text-white shadow">
            {lowIsSame ? (
              <Equal className="h-3 w-3 stroke-[3]" />
            ) : (
              <ArrowDown className="h-3 w-3 stroke-[3]" />
            )}
          </span>
          <p className="text-xs font-medium text-slate-300">{odds.lowLabel}</p>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-xs font-extrabold text-white">
              {odds.lowProbPct}%
            </span>
            <span className="text-xs font-semibold text-slate-400">
              x{odds.lowMultiplier.toFixed(2)}
            </span>
          </div>
          <span className="pointer-events-none absolute bottom-1 right-2.5 text-[34px] font-light leading-none text-white/[0.14] select-none">
            2
          </span>
        </button>
      </div>

      {/* Win Sparkle Banner */}
      <div className="relative z-10 mt-2 flex h-7 w-full items-center justify-center">
        {winBanner && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F5CE6]/75 via-[#1E88FF]/95 to-[#0F5CE6]/75 px-6 py-1 text-xs font-black text-white shadow-[0_0_24px_rgba(30,136,255,0.45)]">
            <Sparkles className="h-3.5 w-3.5 text-[#BAE6FD]" />
            <span className="text-[#BAE6FD]">+ Win</span>
            <span className="tabular-nums">
              {currency}{" "}
              {winBanner.payout.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  /** Mobile HiLo Card + Higher/Lower Probability Cards Stage */
  const renderCardArena = (isDesktop: boolean) => (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.05] bg-gradient-to-b from-[#17191F] via-[#13151B] to-[#0E1015]",
        isDesktop ? "min-h-[370px] flex-1 px-8 py-8" : "px-4 pb-8 pt-6"
      )}
    >
      {/* Subtle Curved Poker Table Rim Arc */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-14%] bottom-[-255px] h-[310px] rounded-[50%] border-t-[10px] border-[#090B0E] shadow-[0_-18px_40px_rgba(0,0,0,0.65)]"
      />

      <div className="relative z-10 flex w-full max-w-[440px] items-center justify-center gap-5 sm:gap-7">
        {/* Left: Main Flipping Playing Card + Bottom Skip Button */}
        <div className="relative flex flex-col items-center">
          {/* Card Deck Stack Shadow */}
          <div className="relative h-[186px] w-[132px] sm:h-[212px] sm:w-[150px]" style={{ perspective: "900px" }}>
            <div
              className="relative h-full w-full transition-transform duration-300"
              style={{
                transformStyle: "preserve-3d",
                transform: showBack ? "rotateY(180deg) scale(0.96)" : "rotateY(0deg) scale(1)",
              }}
            >
              {/* Front Card Face */}
              <div
                className={cn(
                  "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-[#EEF2F6] p-3.5 shadow-2xl transition-all duration-200 select-none",
                  lastWon === true
                    ? "ring-[3px] ring-[#FACC15] shadow-[0_0_32px_rgba(250,204,21,0.45)]"
                    : "ring-1 ring-white/25"
                )}
                style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
              >
                <div
                  className={cn(
                    "flex flex-col items-start leading-none",
                    redSuit ? "text-[#DC2626]" : "text-[#111827]"
                  )}
                >
                  <span className="text-[34px] font-black tracking-tight sm:text-[38px]">
                    {rankLabel}
                  </span>
                  <span className="mt-1 text-[26px] leading-none sm:text-[30px]">
                    {suitSym}
                  </span>
                </div>

                {/* Subtle watermark suit in bottom-right */}
                <div
                  className={cn(
                    "pointer-events-none self-end text-[64px] leading-none opacity-[0.07]",
                    redSuit ? "text-[#DC2626]" : "text-[#111827]"
                  )}
                >
                  {suitSym}
                </div>
              </div>

              {/* Back Card Face (1win dark geometric card back) */}
              <div
                className="absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-[#4B5263] bg-gradient-to-b from-[#3A404D] to-[#262B35] shadow-2xl select-none"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <span className="text-2xl font-black italic tracking-tight text-white/80">
                  1win
                </span>
              </div>
            </div>
          </div>

          {/* Skip / Shuffle Card Circular Button */}
          <button
            type="button"
            disabled={isFlipping}
            onClick={handleSkipCard}
            aria-label="Skip card"
            className="relative z-20 -mt-5 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#2A303C] text-slate-200 shadow-lg transition hover:bg-[#384050] hover:text-white active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={cn("h-4 w-4", isFlipping && "animate-spin")} />
          </button>
        </div>

        {/* Right: Higher or Same + Lower or Same Probability Cards */}
        <div className="flex flex-1 flex-col gap-3">
          {/* Higher / Same Card */}
          <button
            type="button"
            disabled={isFlipping}
            onClick={() => void handleBetChoice("high")}
            className="group relative flex items-center justify-between overflow-hidden rounded-xl border border-white/[0.06] bg-[#1C2029]/90 px-3.5 py-3 text-left transition hover:border-[#0075FF]/60 hover:bg-[#222733] disabled:opacity-60"
          >
            <div className="relative z-10">
              <p className="text-[11.5px] font-medium text-slate-300">
                {odds.highLabel}
              </p>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="text-xs font-extrabold text-white">
                  {odds.highProbPct}%
                </span>
                <span className="text-xs font-bold text-slate-400">
                  x{odds.highMultiplier.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="relative flex items-center gap-1.5">
              <span className="text-3xl font-black text-white/[0.12] select-none">
                A
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0075FF] text-white shadow">
                <ArrowUp className="h-3 w-3 stroke-[3]" />
              </span>
            </div>
          </button>

          {/* Lower / Same Card */}
          <button
            type="button"
            disabled={isFlipping}
            onClick={() => void handleBetChoice("low")}
            className="group relative flex items-center justify-between overflow-hidden rounded-xl border border-white/[0.06] bg-[#1C2029]/90 px-3.5 py-3 text-left transition hover:border-[#16A34A]/60 hover:bg-[#222733] disabled:opacity-60"
          >
            <div className="relative z-10">
              <p className="text-[11.5px] font-medium text-slate-300">
                {odds.lowLabel}
              </p>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="text-xs font-extrabold text-white">
                  {odds.lowProbPct}%
                </span>
                <span className="text-xs font-bold text-slate-400">
                  x{odds.lowMultiplier.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="relative flex items-center gap-1.5">
              <span className="text-3xl font-black text-white/[0.12] select-none">
                2
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#16A34A] text-white shadow">
                <ArrowDown className="h-3 w-3 stroke-[3]" />
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Blue Sparkle "+ Win TZS ..." Banner below card (matches 00:28–00:59!) */}
      <div className="relative z-10 mt-5 flex h-9 w-full items-center justify-center">
        {winBanner && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F5CE6]/75 via-[#1E88FF]/95 to-[#0F5CE6]/75 px-6 py-1.5 text-xs font-black text-white shadow-[0_0_24px_rgba(30,136,255,0.45)]">
            <Sparkles className="h-3.5 w-3.5 text-[#BAE6FD]" />
            <span className="text-[#BAE6FD]">+ Win</span>
            <span className="tabular-nums">
              {currency}{" "}
              {winBanner.payout.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
        )}
      </div>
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
              aria-label="Share HiLo"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102533] text-[#B8D0DF] ring-1 ring-white/[0.06] hover:bg-[#173446]"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label="Bookmark HiLo"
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

        {/* Main Rounded Dark HiLo Container */}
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
              <span>HILO</span>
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
          <div className="grid grid-cols-[264px_1fr] gap-3.5 px-4 pb-4 xl:grid-cols-[278px_1fr]">
            {/* Left Column: Top Stake/Buttons Card + Bottom Tall Provably Fair Card */}
            <div className="flex flex-col gap-3">
              <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#16171A] p-3">
                <div className="flex items-center justify-between rounded-lg bg-[#23252A] px-3 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">{currency}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={cfg.min}
                      max={cfg.max}
                      value={stakeInput}
                      disabled={isFlipping}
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
                      disabled={isFlipping}
                      onClick={() => handleStakeStep(-1)}
                      aria-label="Decrease stake"
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isFlipping}
                      onClick={() => handleStakeStep(1)}
                      aria-label="Increase stake"
                      className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => commitStake(stake / 2)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    /2
                  </button>
                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => commitStake(stake * 2)}
                    className="rounded-lg bg-[#23252A] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C2F36] disabled:opacity-40"
                  >
                    x2
                  </button>
                </div>

                {/* Side-by-side Bet High / Same (Blue) + Bet Low / Same (Green) */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => void handleBetChoice("high")}
                    className="flex h-11 items-center justify-between rounded-lg bg-[#0075FF] px-3 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(0,117,255,0.3)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="truncate">{odds.highButtonLabel}</span>
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[#0075FF]">
                      {highIsSame ? (
                        <Equal className="h-2.5 w-2.5 stroke-[3]" />
                      ) : (
                        <ArrowUp className="h-2.5 w-2.5 stroke-[3]" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => void handleBetChoice("low")}
                    className="flex h-11 items-center justify-between rounded-lg bg-[#16A34A] px-3 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(22,163,74,0.3)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="truncate">{odds.lowButtonLabel}</span>
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[#16A34A]">
                      {lowIsSame ? (
                        <Equal className="h-2.5 w-2.5 stroke-[3]" />
                      ) : (
                        <ArrowDown className="h-2.5 w-2.5 stroke-[3]" />
                      )}
                    </span>
                  </button>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] font-semibold text-rose-300">
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Bottom Tall Dark Card with Provably Fair Footer */}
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

            {/* Right Stage Column */}
            <div className="flex min-w-0 flex-col justify-between gap-3">
              {renderDesktopCardArena()}

              {/* Bottom Horizontal Live Bets */}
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

        {/* Desktop Game Info Row */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0B1E2A] p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img src="/games/hilo.jpg" alt="Hilo" className="h-full w-full object-cover" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Hilo</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              HiLo Card Game by 1win Games: Play Online at 1win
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
            <span>HILO</span>
          </span>
        </div>

        {/* Balance + Mute/Settings Row */}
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

        {/* Card + Higher/Lower Stage */}
        <div className="mb-3">{renderCardArena(false)}</div>

        {errorMsg && (
          <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Mobile Bet Panel: Left Stake + /2 x2 | Right Bet High (Blue) + Bet Low (Green) */}
        <div className="mb-3 rounded-2xl border border-[#222936] bg-[#171C26] p-3">
          <div className="grid grid-cols-[1.15fr_1fr] gap-2.5">
            <div className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[#262E3D] bg-[#11151D] px-2.5 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400">{currency}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={cfg.min}
                    max={cfg.max}
                    value={stakeInput}
                    disabled={isFlipping}
                    onChange={(e) => {
                      setStakeInput(e.target.value);
                      const parsed = parseFloat(e.target.value);
                      if (Number.isFinite(parsed) && parsed > 0) setStake(parsed);
                    }}
                    onBlur={() => commitStake(stake)}
                    className="w-full bg-transparent text-sm font-extrabold text-white outline-none tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => handleStakeStep(1)}
                    aria-label="Increase stake"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-[#1E2634]"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isFlipping}
                    onClick={() => handleStakeStep(-1)}
                    aria-label="Decrease stake"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-[#1E2634]"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isFlipping}
                  onClick={() => commitStake(stake / 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2.5 text-xs font-bold text-slate-200 hover:bg-[#272F3E]"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={isFlipping}
                  onClick={() => commitStake(stake * 2)}
                  className="rounded-xl border border-[#262E3D] bg-[#1E2430] py-2.5 text-xs font-bold text-slate-200 hover:bg-[#272F3E]"
                >
                  x2
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isFlipping}
                onClick={() => void handleBetChoice("high")}
                className="flex h-12 items-center justify-between rounded-xl bg-[#0075FF] px-3.5 text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(0,117,255,0.35)] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{odds.highButtonLabel}</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0075FF]">
                  <ArrowUp className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>

              <button
                type="button"
                disabled={isFlipping}
                onClick={() => void handleBetChoice("low")}
                className="flex h-12 items-center justify-between rounded-xl bg-[#16A34A] px-3.5 text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(22,163,74,0.35)] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{odds.lowButtonLabel}</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#16A34A]">
                  <ArrowDown className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>
            </div>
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
                      Flip a HiLo card to see your bets here.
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
              <h4 className="text-sm font-extrabold">How to play HiLo</h4>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E2634] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li>1. Look at the current card (or tap the refresh icon below it to skip to a fresh card).</li>
              <li>2. Choose your stake and tap <strong>Bet High</strong> (Higher or Same) or <strong>Bet Low</strong> (Lower or Same).</li>
              <li>3. On Ace, bet <strong>Same (x15.98)</strong> or <strong>Lower (x0.99)</strong>; on 2, bet <strong>Higher (x0.99)</strong> or <strong>Same (x15.98)</strong>.</li>
              <li>4. Every correct flip pays out instantly and becomes the new card for your next bet!</li>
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
