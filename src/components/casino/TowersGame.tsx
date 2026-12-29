"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Flame,
  Gem,
  Infinity as InfinityIcon,
  Maximize2,
  Minimize2,
  Settings,
  Share2,
  ShieldCheck,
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
import {
  generateDemoTowersBoard,
  getTowersMultiplier,
  TOWERS_DIFFICULTIES,
  TOWERS_FLOORS,
  type TowersCellState,
  type TowersDifficulty,
} from "@/lib/casino/towers-shared";

interface TowersGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type BetMode = "manual" | "auto";
type HistoryTab = "live" | "my" | "top";

interface HistoryRow {
  id: string;
  player: string;
  bet: number;
  multiplier: number | null;
  win: number | null;
}

const DEMO_START_BALANCE = 100_000;
const DIFFICULTY_LIST: TowersDifficulty[] = ["easy", "medium", "hard", "expert", "master"];

const SEED_LIVE_NAMES = [
  "DarTower255",
  "KiliClimb",
  "ZanzibarAce",
  "ArushaGem",
  "MwanzaKing",
  "SerengetiX",
  "SimbaPro",
  "BongoWin",
  "TangaStar",
  "Kirill990",
];

function CoinBadge({ badge, className }: { badge: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922] select-none",
        className
      )}
    >
      {badge}
    </span>
  );
}

function buildInitialLiveRows(currency: string): HistoryRow[] {
  const base = currency === "KES" ? 200 : currency === "UGX" ? 4000 : 1300;
  return SEED_LIVE_NAMES.slice(0, 10).map((name, i) => {
    const mult = i % 3 === 0 ? null : [1.28, 1.71, 2.28, 3.03, 4.05, 5.39][i % 6];
    const bet = Math.round(base * (0.6 + ((i * 37) % 10) * 0.25));
    return {
      id: `live-seed-${i}`,
      player: name,
      bet,
      multiplier: mult,
      win: mult ? Number((bet * mult).toFixed(2)) : null,
    };
  });
}

export function TowersGame({ onClose, isFavorite = false, onToggleFavorite }: TowersGameProps) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal } = useModal();
  const currency = normalizeCurrency(user?.wallet?.currency ?? "TZS");
  const coinBadge = getCurrencyShortBadge(currency);
  const realBalance = user?.wallet?.balance ?? 0;

  const [stage, setStage] = useState<Stage>("prelaunch");
  const [isDemoMode, setIsDemoMode] = useState(!user);
  const [demoBalance, setDemoBalance] = useState(DEMO_START_BALANCE);
  const [fullscreen, setFullscreen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Core Towers Controls (default matches screenshot: Auto/Manual ready, Easy, 1300.00)
  const [betMode, setBetMode] = useState<BetMode>("manual");
  const [stakeInput, setStakeInput] = useState<string>(
    currency === "KES" ? "100.00" : currency === "UGX" ? "2000.00" : "1300.00"
  );
  const [difficulty, setDifficulty] = useState<TowersDifficulty>("easy");
  const [autoBetCount, setAutoBetCount] = useState<string>(""); // empty = ∞
  const [autoRunning, setAutoRunning] = useState(false);
  const autoStopRef = useRef(false);

  // Game Round State
  const [roundActive, setRoundActive] = useState(false);
  const [roundToken, setRoundToken] = useState<string | null>(null);
  const [demoBoard, setDemoBoard] = useState<TowersCellState[][] | null>(null);
  const [revealedBoard, setRevealedBoard] = useState<TowersCellState[][] | null>(null);
  const [picks, setPicks] = useState<number[]>([]); // col index per cleared/attempted floor (0 = bottom)
  const [clearedFloors, setClearedFloors] = useState(0);
  const [burned, setBurned] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Pre-selected Auto path (index = floor 0..8 from bottom)
  const [autoPicks, setAutoPicks] = useState<number[]>([]);

  // Bet History panel (docked at bottom of right theater column)
  const [historyTab, setHistoryTab] = useState<HistoryTab>("live");
  const [historyLimit, setHistoryLimit] = useState<number>(10);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [liveCount, setLiveCount] = useState(71);
  const [liveRows, setLiveRows] = useState<HistoryRow[]>(() => buildInitialLiveRows(currency));
  const [myRows, setMyRows] = useState<HistoryRow[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const spec = TOWERS_DIFFICULTIES[difficulty];
  const displayBalance = isDemoMode ? demoBalance : realBalance;
  const stake = Math.max(0, Number(stakeInput) || 0);
  const minStake = currency === "KES" ? 10 : currency === "UGX" ? 200 : 100;
  const maxStake = currency === "KES" ? 1_000_000 : currency === "UGX" ? 35_000_000 : 25_000_000;

  const currentMultiplier = getTowersMultiplier(difficulty, clearedFloors);
  const nextMultiplier =
    clearedFloors < TOWERS_FLOORS ? getTowersMultiplier(difficulty, clearedFloors + 1) : currentMultiplier;
  const currentCashoutAmt = Number((stake * currentMultiplier).toFixed(2));

  // Web Audio subtle SFX
  const playTone = useCallback(
    (freq: number, dur = 0.08, type: OscillatorType = "sine", vol = 0.06) => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // Ignore audio errors
      }
    },
    [muted]
  );

  // Sync live player feed counter gently
  useEffect(() => {
    const id = setInterval(() => {
      setLiveCount((c) => Math.max(48, Math.min(124, c + Math.floor(Math.random() * 5) - 2)));
    }, 4500);
    return () => clearInterval(id);
  }, []);

  // Load user's real history when logged in
  useEffect(() => {
    if (!user) return;
    fetch("/api/casino/towers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.history) return;
        const parsed: HistoryRow[] = data.history.map(
          (h: { id: number; txType: string; amount: number; metadata?: { multiplier?: number; stake?: number } }) => {
            const isWin = h.txType === "bet_payout";
            return {
              id: `my-${h.id}`,
              player: user.username,
              bet: Number(h.metadata?.stake ?? Math.abs(h.amount)),
              multiplier: isWin ? Number(h.metadata?.multiplier ?? 1) : null,
              win: isWin ? h.amount : null,
            };
          }
        );
        setMyRows(parsed);
      })
      .catch(() => {});
  }, [user]);

  const handleToggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setFullscreen(false);
    }
  };

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href).catch(() => {});
    }
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const resetBoardForNewRound = () => {
    setRoundActive(false);
    setRoundToken(null);
    setDemoBoard(null);
    setRevealedBoard(null);
    setPicks([]);
    setClearedFloors(0);
    setBurned(false);
    setStatusMessage(null);
    setErrorMsg(null);
  };

  const handleDifficultyChange = (next: TowersDifficulty) => {
    if (roundActive || autoRunning) return;
    setDifficulty(next);
    setAutoPicks([]);
    resetBoardForNewRound();
  };

  const adjustStake = (op: "half" | "double" | "max") => {
    if (roundActive || autoRunning) return;
    if (op === "half") setStakeInput(Math.max(minStake, stake / 2).toFixed(2));
    else if (op === "double") setStakeInput(Math.min(maxStake, Math.max(minStake, stake * 2)).toFixed(2));
    else setStakeInput(Math.max(minStake, Math.min(maxStake, displayBalance)).toFixed(2));
  };

  const pushMyRow = (betAmt: number, mult: number | null, winAmt: number | null) => {
    const row: HistoryRow = {
      id: `local-${Date.now()}-${Math.random()}`,
      player: user?.username ?? "You",
      bet: betAmt,
      multiplier: mult,
      win: winAmt,
    };
    setMyRows((prev) => [row, ...prev].slice(0, 30));
    setLiveRows((prev) => [row, ...prev].slice(0, 30));
  };

  /* ---------------- MANUAL PLAY ---------------- */
  const handleStartManual = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    if (stake < minStake || stake > maxStake) {
      setErrorMsg(`Stake must be between ${currency} ${minStake.toLocaleString()} and ${currency} ${maxStake.toLocaleString()}.`);
      return;
    }
    if (stake > displayBalance) {
      setErrorMsg("Insufficient balance.");
      return;
    }

    setBusy(true);
    try {
      if (isDemoMode) {
        setDemoBalance((b) => Number((b - stake).toFixed(2)));
        setDemoBoard(generateDemoTowersBoard(difficulty));
        setRevealedBoard(null);
        setPicks([]);
        setClearedFloors(0);
        setBurned(false);
        setRoundActive(true);
        playTone(440, 0.08, "triangle");
      } else {
        if (!user) {
          openAuthModal("login");
          return;
        }
        const res = await fetch("/api/casino/towers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start", stake, difficulty }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not start round.");
        setRoundToken(data.roundToken);
        setRevealedBoard(null);
        setPicks([]);
        setClearedFloors(0);
        setBurned(false);
        setRoundActive(true);
        await refreshUser();
        playTone(440, 0.08, "triangle");
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to start Towers.");
    } finally {
      setBusy(false);
    }
  };

  const handleManualPick = async (floorIdx: number, colIdx: number) => {
    if (busy || !roundActive || floorIdx !== clearedFloors) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      if (isDemoMode && demoBoard) {
        const cell = demoBoard[floorIdx][colIdx];
        const nextPicks = [...picks, colIdx];
        setPicks(nextPicks);
        if (cell === "flame") {
          setBurned(true);
          setRevealedBoard(demoBoard);
          setRoundActive(false);
          setStatusMessage("You hit a trap!");
          pushMyRow(stake, null, null);
          playTone(150, 0.28, "sawtooth", 0.08);
        } else {
          const nextCleared = clearedFloors + 1;
          setClearedFloors(nextCleared);
          const mult = getTowersMultiplier(difficulty, nextCleared);
          playTone(520 + nextCleared * 55, 0.1, "sine", 0.07);
          if (nextCleared >= TOWERS_FLOORS) {
            const winAmt = Number((stake * mult).toFixed(2));
            setDemoBalance((b) => Number((b + winAmt).toFixed(2)));
            setRevealedBoard(demoBoard);
            setRoundActive(false);
            setStatusMessage(`Top floor cleared! Won ${currency} ${winAmt.toLocaleString()}`);
            pushMyRow(stake, mult, winAmt);
          }
        }
      } else if (roundToken) {
        const res = await fetch("/api/casino/towers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "pick", roundToken, col: colIdx }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Invalid move.");
        setPicks(data.picks || []);
        setClearedFloors(data.clearedFloors ?? 0);
        if (data.burned) {
          setBurned(true);
          setRevealedBoard(data.board);
          setRoundActive(false);
          setRoundToken(null);
          setStatusMessage("You hit a trap!");
          pushMyRow(stake, null, null);
          playTone(150, 0.28, "sawtooth", 0.08);
        } else if (data.settled) {
          setRevealedBoard(data.board);
          setRoundActive(false);
          setRoundToken(null);
          setStatusMessage(`Top floor cleared! Won ${currency} ${Number(data.payout).toLocaleString()}`);
          pushMyRow(stake, data.multiplier, data.payout);
          playTone(880, 0.25, "triangle", 0.08);
          await refreshUser();
        } else {
          setRoundToken(data.roundToken);
          playTone(520 + (data.clearedFloors ?? 1) * 55, 0.1, "sine", 0.07);
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not process pick.");
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (busy || !roundActive || clearedFloors <= 0) return;
    setBusy(true);
    try {
      if (isDemoMode) {
        const winAmt = currentCashoutAmt;
        setDemoBalance((b) => Number((b + winAmt).toFixed(2)));
        setRevealedBoard(demoBoard);
        setRoundActive(false);
        setStatusMessage(`Cashed out ${currency} ${winAmt.toLocaleString()} (x${currentMultiplier.toFixed(2)})`);
        pushMyRow(stake, currentMultiplier, winAmt);
        playTone(760, 0.22, "triangle", 0.08);
      } else if (roundToken) {
        const res = await fetch("/api/casino/towers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cashout", roundToken }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Cashout failed.");
        setRevealedBoard(data.board);
        setRoundActive(false);
        setRoundToken(null);
        setStatusMessage(`Cashed out ${currency} ${Number(data.payout).toLocaleString()} (x${Number(data.multiplier).toFixed(2)})`);
        pushMyRow(stake, data.multiplier, data.payout);
        playTone(760, 0.22, "triangle", 0.08);
        await refreshUser();
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Cashout failed.");
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- AUTO MODE CELL SELECTION & RUN ---------------- */
  const handleAutoCellClick = (floorIdx: number, colIdx: number) => {
    if (autoRunning) return;
    // Allow toggling/changing any already-selected floor, or picking the next sequential floor (bottom-up)
    if (floorIdx < autoPicks.length) {
      setAutoPicks((prev) => {
        const copy = [...prev];
        if (copy[floorIdx] === colIdx && floorIdx === prev.length - 1) {
          copy.pop();
        } else {
          copy[floorIdx] = colIdx;
        }
        return copy;
      });
    } else if (floorIdx === autoPicks.length && autoPicks.length < TOWERS_FLOORS) {
      setAutoPicks((prev) => [...prev, colIdx]);
      playTone(480 + floorIdx * 40, 0.06, "sine", 0.04);
    }
  };

  const runSingleAutoRound = async (): Promise<boolean> => {
    if (autoPicks.length === 0) {
      setErrorMsg("Select at least 1 cell on the tower first.");
      return false;
    }
    if (stake < minStake || stake > displayBalance) {
      setErrorMsg(stake > displayBalance ? "Insufficient balance." : `Min stake is ${currency} ${minStake}`);
      return false;
    }
    setErrorMsg(null);
    if (isDemoMode) {
      const board = generateDemoTowersBoard(difficulty);
      let isBurned = false;
      let cleared = 0;
      const attempted: number[] = [];
      for (let f = 0; f < autoPicks.length; f++) {
        attempted.push(autoPicks[f]);
        if (board[f][autoPicks[f]] === "flame") {
          isBurned = true;
          break;
        }
        cleared += 1;
      }
      const mult = isBurned ? 0 : getTowersMultiplier(difficulty, cleared);
      const payout = isBurned ? 0 : Number((stake * mult).toFixed(2));
      setDemoBalance((b) => Number((b - stake + payout).toFixed(2)));
      setPicks(attempted);
      setClearedFloors(cleared);
      setBurned(isBurned);
      setRevealedBoard(board);
      setStatusMessage(
        isBurned
          ? `Trap on Step ${attempted.length}`
          : `Auto Win ${currency} ${payout.toLocaleString()} (x${mult.toFixed(2)})`
      );
      pushMyRow(stake, isBurned ? null : mult, isBurned ? null : payout);
      playTone(isBurned ? 160 : 720, 0.14, isBurned ? "sawtooth" : "triangle", 0.06);
      return true;
    }

    if (!user) {
      openAuthModal("login");
      return false;
    }
    const res = await fetch("/api/casino/towers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "auto", stake, difficulty, picks: autoPicks }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Autobet failed.");
      return false;
    }
    setPicks(data.picks || []);
    setClearedFloors(data.clearedFloors ?? 0);
    setBurned(Boolean(data.burned));
    setRevealedBoard(data.board);
    setStatusMessage(
      data.burned
        ? `Trap on Step ${(data.picks || []).length}`
        : `Auto Win ${currency} ${Number(data.payout).toLocaleString()} (x${Number(data.multiplier).toFixed(2)})`
    );
    pushMyRow(stake, data.burned ? null : data.multiplier, data.burned ? null : data.payout);
    playTone(data.burned ? 160 : 720, 0.14, data.burned ? "sawtooth" : "triangle", 0.06);
    await refreshUser();
    return true;
  };

  const handleToggleAutobet = async () => {
    if (autoRunning) {
      autoStopRef.current = true;
      setAutoRunning(false);
      return;
    }
    if (autoPicks.length === 0) {
      setErrorMsg("Click one cell per row (bottom up) to build your Autobet path.");
      return;
    }
    autoStopRef.current = false;
    setAutoRunning(true);
    const maxRuns = autoBetCount.trim() ? Math.max(1, Math.min(200, Math.floor(Number(autoBetCount)))) : Infinity;
    let runs = 0;
    while (!autoStopRef.current && runs < maxRuns) {
      const ok = await runSingleAutoRound();
      if (!ok) break;
      runs += 1;
      if (!autoStopRef.current && runs < maxRuns) {
        await new Promise((r) => setTimeout(r, 950));
      }
    }
    setAutoRunning(false);
  };

  const displayedRows = useMemo(() => {
    const src =
      historyTab === "my"
        ? myRows
        : historyTab === "top"
        ? [...liveRows].filter((r) => r.win && r.win > 0).sort((a, b) => (b.win ?? 0) - (a.win ?? 0))
        : liveRows;
    return src.slice(0, historyLimit);
  }, [historyTab, liveRows, myRows, historyLimit]);

  // Display rows top-down (floor 8 = Step 9 at top, floor 0 = Step 1 at bottom)
  const floorsTopDown = useMemo(
    () => Array.from({ length: TOWERS_FLOORS }, (_, i) => TOWERS_FLOORS - 1 - i),
    []
  );

  // Desktop Prelaunch Theater
  if (stage === "prelaunch") {
    return (
      <DesktopGamePrelaunch
        title="Towers"
        provider="1win Games"
        description="Climb 9 floors by choosing safe tiles at each step. Pick from Easy to Master difficulty — cash out anytime or reach the top floor for massive multipliers."
        coverSrc="/games/towers.jpg"
        currency={currency}
        isDemoMode={isDemoMode}
        fullscreen={fullscreen}
        isFavorite={isFavorite}
        copiedShare={copiedShare}
        onBack={onClose}
        onToggleDemo={() => setIsDemoMode((v) => !v)}
        onShare={handleShare}
        onToggleFavorite={onToggleFavorite}
        onToggleFullscreen={handleToggleFullscreen}
        onPlayReal={() => {
          if (!user) {
            openAuthModal("login");
            return;
          }
          setIsDemoMode(false);
          setStage("playing");
        }}
        onPlayDemo={() => {
          setIsDemoMode(true);
          setDemoBalance(DEMO_START_BALANCE);
          setStage("playing");
        }}
      />
    );
  }

  return (
    <div ref={containerRef} className={cn("w-full space-y-4", fullscreen && "bg-[#061822] p-4 min-h-screen overflow-y-auto")}>
      {/* 1.5-minute Demo Mode Upsell Modal */}
      <DemoModePromptModal
        active={isDemoMode && stage === "playing"}
        onSwitchToReal={() => {
          if (!user) {
            openAuthModal("login");
            return;
          }
          resetBoardForNewRound();
          setIsDemoMode(false);
        }}
      />

      {/* Top Navigation / Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102B3A] px-3 text-xs font-semibold text-white/90 transition hover:bg-[#173A4D] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (roundActive || autoRunning) return;
              setIsDemoMode((v) => {
                const next = !v;
                if (!next && !user) {
                  openAuthModal("login");
                  return true;
                }
                if (next) setDemoBalance(DEMO_START_BALANCE);
                resetBoardForNewRound();
                return next;
              });
            }}
            className="inline-flex items-center gap-2 text-xs font-medium text-white/80 cursor-pointer"
          >
            <span>Demo mode</span>
            <span
              className={cn(
                "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                isDemoMode ? "bg-[#1D6DF2]" : "bg-[#163647]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform",
                  isDemoMode ? "translate-x-[19px]" : "translate-x-[3px]"
                )}
              />
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#102B3A] text-white/75 transition hover:bg-[#173A4D] hover:text-white cursor-pointer"
            aria-label="Share"
          >
            {copiedShare ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4" />}
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-lg bg-[#102B3A] transition hover:bg-[#173A4D] cursor-pointer",
                isFavorite ? "text-amber-400" : "text-white/75 hover:text-white"
              )}
              aria-label="Favorite"
            >
              <Bookmark className="h-4 w-4" fill={isFavorite ? "currentColor" : "none"} />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#102B3A] text-white/75 transition hover:bg-[#173A4D] hover:text-white cursor-pointer"
            aria-label="Toggle fullscreen"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main 2-Column Petrol-Teal Theater (EXACT Desktop Screenshot Match) */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0B2330] shadow-2xl">
        <div className="flex flex-col lg:flex-row">
          {/* ================= LEFT CONTROL PANEL ================= */}
          <div className="relative flex w-full shrink-0 flex-col justify-between border-b border-white/[0.06] bg-[#0F3142] p-4 lg:w-[325px] lg:border-r lg:border-b-0 xl:w-[345px] lg:p-5">
            <div className="space-y-4">
              {/* Balance + Audio + Settings */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/55">
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Balance</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[15px] font-bold tabular-nums text-white">
                    <CoinBadge badge={coinBadge} className="h-4 w-4 text-[7px]" />
                    <span>
                      {displayBalance.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#163F54] text-white/85 transition hover:bg-[#1E506A] cursor-pointer"
                    aria-label="Toggle sound"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettings((s) => !s)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#163F54] text-white/85 transition hover:bg-[#1E506A] cursor-pointer"
                    aria-label="Game settings"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Optional quick rules popover */}
              {showSettings && (
                <div className="rounded-xl border border-white/10 bg-[#0A222F] p-3 text-xs text-white/75 space-y-1.5">
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span>Towers · Rules</span>
                    <button onClick={() => setShowSettings(false)} className="text-white/50 hover:text-white cursor-pointer">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p>
                    Climb up to 9 floors from bottom to top. Safe tiles reveal emeralds; traps end the round.
                  </p>
                  <p className="text-emerald-400 font-medium">
                    Current ({spec.label}): {spec.safePerRow} safe / {spec.flamesPerRow} trap per row · Max x{spec.multipliers[8]}
                  </p>
                </div>
              )}

              {/* Manual mode | Auto Segmented Toggle */}
              <div className="grid grid-cols-2 rounded-xl bg-[#0A212D] p-1">
                <button
                  type="button"
                  disabled={roundActive || autoRunning}
                  onClick={() => {
                    setBetMode("manual");
                    resetBoardForNewRound();
                  }}
                  className={cn(
                    "h-9 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-60",
                    betMode === "manual"
                      ? "bg-[#143B4E] text-white shadow-sm ring-1 ring-white/[0.08]"
                      : "text-white/55 hover:text-white/85"
                  )}
                >
                  Manual mode
                </button>
                <button
                  type="button"
                  disabled={roundActive || autoRunning}
                  onClick={() => {
                    setBetMode("auto");
                    resetBoardForNewRound();
                  }}
                  className={cn(
                    "h-9 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-60",
                    betMode === "auto"
                      ? "bg-[#143B4E] text-white shadow-sm ring-1 ring-white/[0.08]"
                      : "text-white/55 hover:text-white/85"
                  )}
                >
                  Auto
                </button>
              </div>

              {/* Bet amount input + 1/2 | X2 | MAX */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-white/60">Bet amount</label>
                <div className="flex h-11 overflow-hidden rounded-xl bg-[#081C26] ring-1 ring-white/[0.06]">
                  <div className="flex flex-1 items-center gap-2 px-3">
                    <CoinBadge badge={coinBadge} className="h-4 w-4 text-[7px]" />
                    <input
                      type="number"
                      min={minStake}
                      max={maxStake}
                      step="100"
                      disabled={roundActive || autoRunning}
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full bg-transparent text-sm font-bold tabular-nums text-white outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="flex items-center border-l border-white/[0.06] bg-[#143B4E]/60">
                    <button
                      type="button"
                      disabled={roundActive || autoRunning}
                      onClick={() => adjustStake("half")}
                      className="h-full px-2.5 text-[11px] font-semibold text-white/75 transition hover:bg-[#1C4E67] hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      1/2
                    </button>
                    <button
                      type="button"
                      disabled={roundActive || autoRunning}
                      onClick={() => adjustStake("double")}
                      className="h-full border-x border-white/[0.06] px-2.5 text-[11px] font-semibold text-white/75 transition hover:bg-[#1C4E67] hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      X2
                    </button>
                    <button
                      type="button"
                      disabled={roundActive || autoRunning}
                      onClick={() => adjustStake("max")}
                      className="h-full px-2.5 text-[11px] font-semibold text-white/75 transition hover:bg-[#1C4E67] hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      MAX
                    </button>
                  </div>
                </div>
              </div>

              {/* Difficulty Dropdown */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-white/60">Difficulty</label>
                <div className="relative">
                  <select
                    disabled={roundActive || autoRunning}
                    value={difficulty}
                    onChange={(e) => handleDifficultyChange(e.target.value as TowersDifficulty)}
                    className="h-11 w-full appearance-none rounded-xl bg-[#0C2736] px-3.5 pr-9 text-sm font-semibold text-white ring-1 ring-white/[0.08] outline-none transition hover:bg-[#113347] disabled:opacity-60 cursor-pointer"
                  >
                    {DIFFICULTY_LIST.map((d) => (
                      <option key={d} value={d} className="bg-[#0B222F] text-white">
                        {TOWERS_DIFFICULTIES[d].label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/55" />
                </div>
              </div>

              {/* Number of Bets (Auto mode — exact match to screenshot!) */}
              {betMode === "auto" && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-white/60">Number of Bets</label>
                  <div className="flex h-11 overflow-hidden rounded-xl bg-[#081C26] ring-1 ring-white/[0.06]">
                    <input
                      type="number"
                      min={1}
                      max={200}
                      disabled={autoRunning}
                      placeholder="∞"
                      value={autoBetCount}
                      onChange={(e) => setAutoBetCount(e.target.value)}
                      className="flex-1 bg-transparent px-3.5 text-sm font-semibold text-white placeholder-white/85 outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={autoRunning}
                      onClick={() => setAutoBetCount("")}
                      className={cn(
                        "flex w-20 items-center justify-center border-l border-white/[0.06] transition cursor-pointer",
                        autoBetCount === ""
                          ? "bg-[#194860] text-white"
                          : "bg-[#103040] text-white/60 hover:text-white"
                      )}
                      aria-label="Infinite bets"
                    >
                      <InfinityIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Action CTA */}
              {betMode === "manual" ? (
                roundActive ? (
                  <button
                    type="button"
                    disabled={busy || clearedFloors <= 0}
                    onClick={handleCashout}
                    className={cn(
                      "h-11 w-full rounded-xl text-sm font-bold transition shadow-lg cursor-pointer disabled:opacity-55",
                      clearedFloors > 0
                        ? "bg-[#1D6DF2] hover:bg-[#2F7BFF] text-white shadow-[#1D6DF2]/25"
                        : "bg-[#17465D] text-white/65 cursor-not-allowed"
                    )}
                  >
                    {clearedFloors > 0
                      ? `Cashout ${currency} ${currentCashoutAmt.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                      : "Pick a tile"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStartManual}
                    className="h-11 w-full rounded-xl bg-[#1164EA] hover:bg-[#2574F5] text-sm font-bold text-white shadow-lg shadow-[#1164EA]/25 transition cursor-pointer disabled:opacity-55"
                  >
                    {busy ? "Starting…" : "Bet"}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleToggleAutobet}
                  className={cn(
                    "h-11 w-full rounded-xl text-sm font-bold text-white shadow-lg transition cursor-pointer",
                    autoRunning
                      ? "bg-rose-600 hover:bg-rose-500 shadow-rose-600/25"
                      : "bg-[#1164EA] hover:bg-[#2574F5] shadow-[#1164EA]/25"
                  )}
                >
                  {autoRunning ? "Stop Autobet" : "Start Autobet"}
                </button>
              )}

              {/* Inline feedback */}
              {errorMsg && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                  {errorMsg}
                </div>
              )}
              {statusMessage && !errorMsg && (
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2 text-[11px] font-medium",
                    burned
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  )}
                >
                  {statusMessage}
                </div>
              )}
            </div>

            {/* Bottom Wordmark + Provably Fair (exact screenshot footer!) */}
            <div className="mt-6 flex items-center justify-between pt-3 text-[11px]">
              <span className="font-bold tracking-wider text-white/60 uppercase">TOWERS</span>
              <span className="inline-flex items-center gap-1.5 text-white/60">
                <ShieldCheck className="h-3.5 w-3.5 text-white/55" />
                <span>
                  <strong className="font-semibold text-white/85">Provably Fair</strong> protected
                </span>
              </span>
            </div>
          </div>

          {/* ================= RIGHT GAME STAGE + INTEGRATED BET HISTORY ================= */}
          <div className="flex flex-1 flex-col bg-[#091F2A]">
            {/* Top Stage Header Strip */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2 text-xs lg:px-7">
              <div>
                <div className="text-[11px] text-white/40">Difficulty</div>
                <div className="font-semibold text-white/85">{spec.label}</div>
              </div>

              <div className="text-center text-xs sm:text-sm font-medium text-white/75">
                {betMode === "auto" ? (
                  <span>
                    Cells selected{" "}
                    <strong className="font-bold text-white tabular-nums">{autoPicks.length}</strong>
                    <span className="text-white/45">/{TOWERS_FLOORS}</span>
                  </span>
                ) : roundActive ? (
                  <span>
                    Next:{" "}
                    <strong className="font-bold text-emerald-400 tabular-nums">
                      x{nextMultiplier.toFixed(2)}
                    </strong>
                    {clearedFloors > 0 && (
                      <span className="ml-2 text-white/50">
                        (Current x{currentMultiplier.toFixed(2)})
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-white/70">Place your bet</span>
                )}
              </div>

              <div className="text-right">
                <div className="text-[11px] text-white/40">Step</div>
                <div className="font-semibold tabular-nums text-white/85">
                  {clearedFloors > 0 ? `${clearedFloors}` : "-"}
                </div>
              </div>
            </div>

            {/* 9-Row Tower Grid (Bottom = Step 1, Top = Step 9) */}
            <div className="flex flex-1 items-center justify-center px-4 py-4 sm:px-8 lg:px-10 lg:py-6">
              <div className="w-full max-w-[780px] space-y-2 sm:space-y-2.5">
                {floorsTopDown.map((floorIdx) => {
                  const rowMult = spec.multipliers[floorIdx];
                  const isManualActiveRow = betMode === "manual" && roundActive && floorIdx === clearedFloors;
                  const isAutoNextRow = betMode === "auto" && !autoRunning && floorIdx === autoPicks.length;
                  const isHighlightedRow = isManualActiveRow || isAutoNextRow;

                  return (
                    <div
                      key={floorIdx}
                      className="grid gap-2.5 sm:gap-3"
                      style={{ gridTemplateColumns: `repeat(${spec.cols}, minmax(0, 1fr))` }}
                    >
                      {Array.from({ length: spec.cols }, (_, colIdx) => {
                        const wasPickedThisRound = picks[floorIdx] === colIdx;
                        const isAutoSelected = betMode === "auto" && autoPicks[floorIdx] === colIdx;
                        const revealedCell = revealedBoard ? revealedBoard[floorIdx][colIdx] : null;
                        const isManualClearedSafe =
                          betMode === "manual" && floorIdx < clearedFloors && wasPickedThisRound;

                        const clickable = isManualActiveRow || (betMode === "auto" && !autoRunning && floorIdx <= autoPicks.length);

                        // Tile appearance matching screenshot precisely:
                        let tileClass = "bg-[#113142] border border-[#193F53]/70";
                        if (isAutoSelected && !revealedCell) {
                          // Screenshot signature selected Auto cell: dark navy with crisp 1win blue border!
                          tileClass = "bg-[#123350] border border-[#1D6DF2] shadow-[0_0_0_1px_rgba(29,109,242,0.45)]";
                        } else if (isHighlightedRow && !revealedCell) {
                          // Screenshot active next row: brightened petrol-slate bar!
                          tileClass = "bg-[#224D62] border border-[#326882]/90 hover:bg-[#2A5D76]";
                        } else if (revealedCell === "flame" && wasPickedThisRound) {
                          tileClass = "bg-[#3A1922] border border-rose-500/80 shadow-[0_0_14px_rgba(244,63,94,0.3)]";
                        } else if (revealedCell === "flame") {
                          tileClass = "bg-[#26161D]/90 border border-rose-500/35";
                        } else if ((revealedCell === "diamond" && wasPickedThisRound) || isManualClearedSafe) {
                          tileClass = "bg-[#0D3B32] border border-emerald-400/80 shadow-[0_0_14px_rgba(16,185,129,0.28)]";
                        } else if (revealedCell === "diamond") {
                          tileClass = "bg-[#0F2F3C]/90 border border-emerald-500/20";
                        }

                        return (
                          <button
                            key={colIdx}
                            type="button"
                            disabled={!clickable && !isManualActiveRow}
                            onClick={() => {
                              if (betMode === "manual") void handleManualPick(floorIdx, colIdx);
                              else handleAutoCellClick(floorIdx, colIdx);
                            }}
                            title={`Step ${floorIdx + 1} · x${rowMult.toFixed(2)}`}
                            className={cn(
                              "group relative flex h-[38px] sm:h-[42px] lg:h-[45px] items-center justify-center rounded-[8px] transition-all duration-150",
                              tileClass,
                              clickable ? "cursor-pointer active:scale-[0.985]" : "cursor-default"
                            )}
                          >
                            {/* Subtle multiplier preview on hovered active tile */}
                            {isHighlightedRow && !revealedCell && (
                              <span className="text-[11px] font-bold text-white/0 group-hover:text-white/85 transition-opacity tabular-nums">
                                x{rowMult.toFixed(2)}
                              </span>
                            )}

                            {/* Revealed safe emerald gem */}
                            {(isManualClearedSafe || (revealedCell === "diamond" && wasPickedThisRound)) && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                                <Gem className="h-4 w-4 drop-shadow-[0_0_6px_rgba(52,211,153,0.75)]" />
                                <span className="text-xs font-bold tabular-nums">x{rowMult.toFixed(2)}</span>
                              </span>
                            )}

                            {/* Unpicked revealed diamond */}
                            {revealedCell === "diamond" && !wasPickedThisRound && (
                              <Gem className="h-3.5 w-3.5 text-emerald-400/35" />
                            )}

                            {/* Revealed trap flame */}
                            {revealedCell === "flame" && (
                              <Flame
                                className={cn(
                                  "h-4 w-4",
                                  wasPickedThisRound
                                    ? "text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.85)]"
                                    : "text-rose-400/45"
                                )}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Integrated Bet History Bar (EXACT Screenshot Match) */}
            <div className="border-t border-white/[0.06] bg-[#0D2836]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 lg:px-5">
                <button
                  type="button"
                  onClick={() => setHistoryExpanded((v) => !v)}
                  className="text-xs font-semibold text-white/85 hover:text-white cursor-pointer"
                >
                  Bet history
                </button>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center rounded-lg bg-[#091D28] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("live");
                        setHistoryExpanded(true);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition cursor-pointer",
                        historyTab === "live"
                          ? "bg-[#1164EA] text-white"
                          : "text-white/60 hover:text-white"
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      <span>Live</span>
                      <span className="tabular-nums opacity-90">{liveCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("my");
                        setHistoryExpanded(true);
                      }}
                      className={cn(
                        "rounded-md px-3 py-1 transition cursor-pointer",
                        historyTab === "my"
                          ? "bg-[#1164EA] text-white"
                          : "text-white/60 hover:text-white"
                      )}
                    >
                      My
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryTab("top");
                        setHistoryExpanded(true);
                      }}
                      className={cn(
                        "rounded-md px-3 py-1 transition cursor-pointer",
                        historyTab === "top"
                          ? "bg-[#1164EA] text-white"
                          : "text-white/60 hover:text-white"
                      )}
                    >
                      Top
                    </button>
                  </div>

                  <select
                    value={historyLimit}
                    onChange={(e) => setHistoryLimit(Number(e.target.value))}
                    className="h-7 rounded-lg bg-[#113345] px-2 text-[11px] font-semibold text-white/85 outline-none cursor-pointer"
                  >
                    <option value={10} className="bg-[#0B222F]">10</option>
                    <option value={20} className="bg-[#0B222F]">20</option>
                  </select>
                </div>
              </div>

              {historyExpanded && (
                <div className="max-h-60 overflow-y-auto border-t border-white/[0.06] px-4 py-2 lg:px-5">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] text-white/40">
                      <tr>
                        <th className="py-1.5 pr-2">Player</th>
                        <th className="py-1.5 pr-2 text-right">Bet {currency}</th>
                        <th className="py-1.5 pr-2 text-right">Multiplier</th>
                        <th className="py-1.5 text-right">Win {currency}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-white/40">
                            No bets recorded yet.
                          </td>
                        </tr>
                      ) : (
                        displayedRows.map((row) => (
                          <tr key={row.id} className="border-t border-white/[0.04]">
                            <td className="py-2 pr-2 font-medium text-white/85">{row.player}</td>
                            <td className="py-2 pr-2 text-right tabular-nums text-white/75">
                              {row.bet.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 pr-2 text-right tabular-nums">
                              {row.multiplier ? (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-400">
                                  x{row.multiplier.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-white/35">—</span>
                              )}
                            </td>
                            <td className="py-2 text-right tabular-nums font-semibold">
                              {row.win ? (
                                <span className="text-emerald-400">
                                  {row.win.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              ) : (
                                <span className="text-white/35">—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Below-Theater Game Info Card (EXACT Screenshot Match) */}
      <div className="flex flex-col sm:flex-row items-start gap-4 rounded-2xl border border-white/[0.06] bg-[#0C202B] p-4">
        <img
          src="/games/towers.jpg"
          alt="Towers"
          className="h-24 w-20 shrink-0 rounded-xl object-cover border border-white/10"
        />
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white">Towers</h2>
          <div className="text-xs font-medium text-white/55">
            <span className="font-black text-white mr-1">1w</span>1win Games
          </div>
          <p className="text-xs text-white/50 pt-1 max-w-2xl">
            Towers by 1win Games: climb floor by floor, choose safe cells across 5 difficulty levels, and cash out anytime or conquer all 9 floors.
          </p>
        </div>
      </div>
    </div>
  );
}
