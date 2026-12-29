"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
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
import {
  formatPlinkoBucketLabel,
  getPlinkoBucketWeights,
  getPlinkoMultipliers,
  PLINKO_PRESETS,
  PLINKO_RISK_OPTIONS,
  PLINKO_ROW_OPTIONS,
  type PlinkoPreset,
  type PlinkoRisk,
  type PlinkoRows,
} from "@/lib/casino/plinko-config";
import { DesktopGamePrelaunch } from "./DesktopGamePrelaunch";
import { DemoModePromptModal } from "./DemoModePromptModal";
import { MobileGamePrelaunch } from "./MobileGamePrelaunch";

interface PlinkoGameProps {
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

type Stage = "prelaunch" | "playing";
type SupportedCurrency = "TZS" | "KES" | "UGX";
type BallsOption = 1 | 10 | 20 | 50 | 100;
type LiveTab = "live" | "my" | "top";

interface PlinkoDrop {
  bucket: number;
  multiplier: number;
  payout: number;
  path: number[];
}

interface ActiveBall {
  id: number;
  rows: number;
  path: number[];
  bucket: number;
  multiplier: number;
  payout: number;
  spawnTime: number;
  rowDurationMs: number;
  xJitter: number;
  landed: boolean;
}

interface LiveBetRow {
  id: string;
  player: string;
  balls: number;
  bet: number;
  multiplier: number;
  win: number;
}

const BALL_OPTIONS: BallsOption[] = [1, 10, 20, 50, 100];

const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 100, max: 25_000_000, defaultStake: 500, demoStart: 100_000 },
  KES: { min: 10, max: 1_000_000, defaultStake: 50, demoStart: 50_000 },
  UGX: { min: 200, max: 35_000_000, defaultStake: 1000, demoStart: 1_200_000 },
};

const LIVE_NAMES = [
  "DarDrop255",
  "Kirill990",
  "S14c14",
  "MoshiPlinko",
  "ZanzibarPro",
  "SimbaBall",
  "ArushaKing",
  "Poovi",
  "stib6c",
];

function drawDemoDrop(stake: number, risk: PlinkoRisk, rows: PlinkoRows): PlinkoDrop {
  const weights = getPlinkoBucketWeights(risk, rows);
  const mults = getPlinkoMultipliers(risk, rows);
  const total = weights.reduce((a, b) => a + b, 0);
  const rand = Math.random() * total;
  let cursor = 0;
  let bucket = Math.floor(mults.length / 2);
  for (let i = 0; i < weights.length; i++) {
    cursor += weights[i];
    if (rand < cursor) {
      bucket = i;
      break;
    }
  }
  const path: number[] = [];
  for (let i = 0; i < rows; i++) {
    path.push(i < bucket ? 1 : 0);
  }
  for (let i = path.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = path[i];
    path[i] = path[j];
    path[j] = tmp;
  }
  const multiplier = mults[bucket];
  const payout = Number((stake * multiplier).toFixed(2));
  return { bucket, multiplier, payout, path };
}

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

function getBucketColorClass(idx: number, totalBuckets: number): string {
  const center = (totalBuckets - 1) / 2;
  const ratio = center > 0 ? Math.abs(idx - center) / center : 0;
  if (ratio >= 0.85) return "bg-[#1565E8] text-white";
  if (ratio >= 0.6) return "bg-[#1D78F5] text-white";
  if (ratio >= 0.35) return "bg-[#2B8BFF] text-white";
  if (ratio >= 0.12) return "bg-[#3E9BFF] text-white";
  return "bg-[#54ABFF] text-white";
}

function computePlinkoGeometry(cssW: number, cssH: number, currentRows: number) {
  const padTop = 18;
  const padBottom = 10;
  const usableH = Math.max(120, cssH - padTop - padBottom);
  const maxCols = currentRows + 2; // bottom row has rows + 2 pegs, leaving rows + 1 gaps
  const rowGapByH = usableH / Math.max(1, currentRows - 1);
  const maxColGapByW = Math.max(12, (cssW - 20) / Math.max(1, maxCols - 1));
  // Lock aspect ratio so pyramid stays crisp and balanced on wide desktop stages
  const colGap = Math.min(maxColGapByW, rowGapByH * 1.18);
  const rowGap = Math.min(rowGapByH, colGap / 1.1);
  const pyramidH = (currentRows - 1) * rowGap;
  const topY = Math.max(padTop, cssH - padBottom - pyramidH);
  const bucketStripWidth = (currentRows + 1) * colGap;
  return { colGap, rowGap, topY, bucketStripWidth };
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

export function PlinkoGame({
  onClose,
  isFavorite = false,
  onToggleFavorite,
}: PlinkoGameProps) {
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
  const [ballsPerDrop, setBallsPerDrop] = useState<BallsOption>(1);
  const [risk, setRisk] = useState<PlinkoRisk>("extreme");
  const [rows, setRows] = useState<PlinkoRows>(16);
  const [activePreset, setActivePreset] = useState<PlinkoPreset | null>("extreme");
  const [pickerModal, setPickerModal] = useState<"risk" | "rows" | null>(null);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [isDropping, setIsDropping] = useState<boolean>(false);
  const [winBanner, setWinBanner] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [litBuckets, setLitBuckets] = useState<Record<number, number>>({});
  const [bucketStripWidth, setBucketStripWidth] = useState<number | null>(null);
  const rowsRef = useRef<PlinkoRows>(16);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  // Live Bets bottom section
  const [liveTab, setLiveTab] = useState<LiveTab>("live");
  const [onlineCount, setOnlineCount] = useState<number>(39);
  const [liveBets, setLiveBets] = useState<LiveBetRow[]>(() => [
    { id: "pl-1", player: "DarDrop255", balls: 10, bet: 5000, multiplier: 1.8, win: 9000 },
    { id: "pl-2", player: "Kirill990", balls: 20, bet: 10000, multiplier: 0.53, win: 5300 },
    { id: "pl-3", player: "S14c14", balls: 1, bet: 500, multiplier: 9.0, win: 4500 },
    { id: "pl-4", player: "MoshiPlinko", balls: 50, bet: 25000, multiplier: 0.83, win: 20750 },
    { id: "pl-5", player: "ZanzibarPro", balls: 1, bet: 500, multiplier: 3.0, win: 1500 },
  ]);
  const [myBets, setMyBets] = useState<LiveBetRow[]>([]);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeBallsRef = useRef<ActiveBall[]>([]);
  const pegFlashesRef = useRef<Map<string, number>>(new Map());
  const nextBallIdRef = useRef<number>(1);
  const settlePendingRef = useRef<{
    remaining: number;
    totalPayout: number;
    totalStake: number;
    balls: number;
    finalRealBalance: number | null;
    playMode: "real" | "demo";
  } | null>(null);

  useEffect(() => {
    if (user) setLiveBalance(Number(user.wallet.balance));
  }, [user]);

  useEffect(() => {
    setDemoBalance(cfg.demoStart);
    setStakeInput(cfg.defaultStake.toFixed(2));
  }, [cfg.demoStart, cfg.defaultStake]);

  // Organic Live Bets feed
  useEffect(() => {
    if (stage !== "playing") return;
    const interval = setInterval(() => {
      setOnlineCount((c) => Math.max(22, Math.min(72, c + (Math.random() > 0.5 ? 1 : -1))));
      const player = LIVE_NAMES[Math.floor(Math.random() * LIVE_NAMES.length)];
      const balls = BALL_OPTIONS[Math.floor(Math.random() * 4)];
      const unit = [200, 500, 1000][Math.floor(Math.random() * 3)];
      const bet = unit * balls;
      const mult = [0.3, 0.5, 0.85, 1.4, 1.8, 3.0, 9.0][Math.floor(Math.random() * 7)];
      const win = Number((bet * mult).toFixed(2));
      setLiveBets((prev) => [
        {
          id: `pl-${Date.now()}-${Math.random()}`,
          player,
          balls,
          bet,
          multiplier: mult,
          win,
        },
        ...prev.slice(0, 24),
      ]);
    }, 3300);
    return () => clearInterval(interval);
  }, [stage]);

  const playTone = useCallback(
    (kind: "peg" | "land" | "bigwin") => {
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

        if (kind === "peg") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(720 + Math.random() * 180, ctx.currentTime);
          gain.gain.setValueAtTime(0.018, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
          osc.start();
          osc.stop(ctx.currentTime + 0.045);
        } else if (kind === "bigwin") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.07);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
          gain.gain.setValueAtTime(0.07, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
          osc.start();
          osc.stop(ctx.currentTime + 0.3);
        } else {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(460, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.08);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
          osc.start();
          osc.stop(ctx.currentTime + 0.09);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const recordBetRow = useCallback(
    (balls: number, totalStake: number, totalPayout: number) => {
      const playerLabel = user?.email?.split("@")[0] || "You";
      const mult = totalStake > 0 ? Number((totalPayout / totalStake).toFixed(2)) : 0;
      const row: LiveBetRow = {
        id: `my-${Date.now()}-${Math.random()}`,
        player: playerLabel,
        balls,
        bet: totalStake,
        multiplier: mult,
        win: totalPayout,
      };
      setMyBets((prev) => [row, ...prev.slice(0, 29)]);
      setLiveBets((prev) => [row, ...prev.slice(0, 24)]);
    },
    [user?.email]
  );

  // 60fps HTML5 Canvas Plinko Pyramid & Multi-Ball Physics Loop
  useEffect(() => {
    if (stage !== "playing") return;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 380;
      const cssH = canvas.clientHeight || 290;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const currentRows = rowsRef.current;
      const { colGap, rowGap, topY, bucketStripWidth: stripW } = computePlinkoGeometry(
        cssW,
        cssH,
        currentRows
      );
      const roundedStripW = Math.round(stripW);
      setBucketStripWidth((prev) =>
        prev === null || Math.abs(prev - roundedStripW) >= 1 ? roundedStripW : prev
      );

      const getPegX = (row: number, col: number) => {
        const pegsInRow = row + 3;
        const rowWidth = (pegsInRow - 1) * colGap;
        return (cssW - rowWidth) / 2 + col * colGap;
      };
      const getPegY = (row: number) => topY + row * rowGap;

      // Draw dynamic rows of crisp pegs (with subtle cyan glow flash when hit!)
      for (let r = 0; r < currentRows; r++) {
        const pegsInRow = r + 3;
        const py = getPegY(r);
        for (let c = 0; c < pegsInRow; c++) {
          const px = getPegX(r, c);
          const flashKey = `${r}:${c}`;
          const flashTs = pegFlashesRef.current.get(flashKey);
          const flashAge = flashTs ? now - flashTs : 9999;

          if (flashAge < 220) {
            const alpha = 1 - flashAge / 220;
            ctx.beginPath();
            ctx.arc(px, py, 5.2, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.45})`;
            ctx.fill();
          }

          ctx.beginPath();
          ctx.arc(px, py, currentRows <= 12 ? 2.6 : 2.1, 0, Math.PI * 2);
          ctx.fillStyle = flashAge < 220 ? "#E0F2FE" : "rgba(216, 228, 240, 0.72)";
          ctx.fill();
        }
      }

      // Update & draw all active falling balls
      const balls = activeBallsRef.current;
      const remainingBalls: ActiveBall[] = [];

      for (const ball of balls) {
        const elapsed = now - ball.spawnTime;
        if (elapsed < 0) {
          remainingBalls.push(ball);
          continue;
        }

        const ballRows = ball.rows;
        const totalDuration = ballRows * ball.rowDurationMs;
        if (elapsed >= totalDuration) {
          if (!ball.landed) {
            ball.landed = true;
            const bIdx = ball.bucket;
            setLitBuckets((prev) => ({ ...prev, [bIdx]: Date.now() }));
            if (balls.length <= 2) {
              playTone(ball.multiplier >= 3 ? "bigwin" : "land");
            }
            if (settlePendingRef.current) {
              settlePendingRef.current.remaining -= 1;
              if (settlePendingRef.current.playMode === "demo") {
                setDemoBalance((b) => Number((b + ball.payout).toFixed(2)));
              }
              if (settlePendingRef.current.remaining <= 0) {
                const done = settlePendingRef.current;
                settlePendingRef.current = null;
                if (done.playMode === "real" && done.finalRealBalance !== null) {
                  setLiveBalance(done.finalRealBalance);
                  void refreshUser();
                }
                setWinBanner(done.totalPayout);
                recordBetRow(done.balls, done.totalStake, done.totalPayout);
                setIsDropping(false);
                playTone(done.totalPayout >= done.totalStake ? "bigwin" : "land");
              }
            }
          }
          continue;
        }

        const rowFloat = elapsed / ball.rowDurationMs;
        const rowIdx = Math.min(ballRows - 1, Math.floor(rowFloat));
        const t = rowFloat - rowIdx; // 0..1 within current peg hop

        // Sum right steps before current row
        let rightsBefore = 0;
        for (let k = 0; k < rowIdx; k++) {
          rightsBefore += ball.path[k];
        }
        const dir = ball.path[rowIdx]; // 0 = left, 1 = right

        // Start & end X positions between rowIdx and rowIdx + 1
        const startX = getPegX(rowIdx, rightsBefore + 1);
        const endX =
          rowIdx + 1 < ballRows
            ? getPegX(rowIdx + 1, rightsBefore + dir + 1)
            : getPegX(ballRows - 1, ball.bucket) + colGap * 0.5;

        const startY = getPegY(rowIdx);
        const endY = rowIdx + 1 < ballRows ? getPegY(rowIdx + 1) : cssH - 4;

        // Smooth parabolic hop arc over peg
        const bx = startX + (endX - startX) * t + ball.xJitter * (1 - t);
        const arcLift = Math.sin(t * Math.PI) * (rowGap * 0.32);
        const by = startY + (endY - startY) * (t * t) - arcLift;

        // Flash peg near impact
        if (t < 0.14) {
          pegFlashesRef.current.set(`${rowIdx}:${rightsBefore + 1}`, now);
        }

        // Glowing blue Plinko sphere (exact match to video)
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(59, 130, 246, 0.35)";
        ctx.fill();

        const grad = ctx.createRadialGradient(bx - 1.3, by - 1.3, 0.6, bx, by, 4.1);
        grad.addColorStop(0, "#E0F2FE");
        grad.addColorStop(0.45, "#3898FF");
        grad.addColorStop(1, "#1D4ED8");
        ctx.beginPath();
        ctx.arc(bx, by, 3.9, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        remainingBalls.push(ball);
      }

      activeBallsRef.current = remainingBalls;
      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [stage, playTone, recordBetRow, refreshUser]);

  // Decay bucket glow timers
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setLitBuckets((prev) => {
        let changed = false;
        const next: Record<number, number> = {};
        for (const [k, ts] of Object.entries(prev)) {
          if (now - ts < 320) next[Number(k)] = ts;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 120);
    return () => clearInterval(t);
  }, []);

  const displayedBalance = playMode === "real" ? liveBalance : demoBalance;
  const balParts = formatMoneyParts(displayedBalance);
  const parsedStake = parseFloat(stakeInput);
  const safeStake = Number.isFinite(parsedStake) && parsedStake > 0 ? parsedStake : cfg.defaultStake;
  const totalBetAmount = Number((safeStake * ballsPerDrop).toFixed(2));

  const topBets = useMemo(() => {
    return [...myBets, ...liveBets]
      .sort((a, b) => b.win - a.win)
      .slice(0, 15);
  }, [myBets, liveBets]);

  const handleStakeChange = (delta: number) => {
    if (isDropping) return;
    const next = Math.max(cfg.min, Math.min(cfg.max, safeStake + delta));
    setStakeInput(next.toFixed(2));
  };

  const handleStakeFactor = (factor: number) => {
    if (isDropping) return;
    const next = Math.max(cfg.min, Math.min(cfg.max, safeStake * factor));
    setStakeInput(next.toFixed(2));
  };

  const handleDropBalls = async () => {
    if (isDropping) return;
    setErrorMsg(null);
    setWinBanner(null);

    if (!Number.isFinite(parsedStake) || parsedStake < cfg.min || totalBetAmount > cfg.max) {
      setErrorMsg(
        `Stake per ball must be at least ${currency} ${cfg.min.toLocaleString()} and total bet under ${currency} ${cfg.max.toLocaleString()}.`
      );
      return;
    }

    if (playMode === "real") {
      if (!user) {
        openAuthModal("login");
        return;
      }
      if (liveBalance < totalBetAmount) {
        setErrorMsg("Insufficient balance. Please deposit or switch to Demo mode.");
        return;
      }
    } else if (demoBalance < totalBetAmount) {
      setErrorMsg("Insufficient demo balance. Resetting demo credits...");
      setDemoBalance(cfg.demoStart);
      return;
    }

    setIsDropping(true);

    let drops: PlinkoDrop[] = [];
    let totalPayout = 0;
    let finalRealBalance: number | null = null;

    if (playMode === "real") {
      try {
        const res = await fetch("/api/casino/plinko", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stake: parsedStake, balls: ballsPerDrop, risk, rows }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Bet failed. Please try again.");
          setIsDropping(false);
          return;
        }
        drops = data.drops as PlinkoDrop[];
        totalPayout = Number(data.totalPayout ?? 0);
        finalRealBalance = typeof data.balance === "number" ? data.balance : null;
        setLiveBalance((b) => Math.max(0, Number((b - totalBetAmount).toFixed(2))));
      } catch {
        setErrorMsg("Network error. Please try again.");
        setIsDropping(false);
        return;
      }
    } else {
      drops = Array.from({ length: ballsPerDrop }, () => drawDemoDrop(parsedStake, risk, rows));
      totalPayout = Number(drops.reduce((acc, d) => acc + d.payout, 0).toFixed(2));
      setDemoBalance((b) => Math.max(0, Number((b - totalBetAmount).toFixed(2))));
    }

    const now = performance.now();
    const rowDurationMs = turboMode ? 52 : 118;
    const staggerMs = turboMode
      ? Math.max(12, Math.min(35, 420 / drops.length))
      : Math.max(26, Math.min(95, 1100 / drops.length));

    settlePendingRef.current = {
      remaining: drops.length,
      totalPayout,
      totalStake: totalBetAmount,
      balls: ballsPerDrop,
      finalRealBalance,
      playMode,
    };

    const spawned: ActiveBall[] = drops.map((d, idx) => ({
      id: nextBallIdRef.current++,
      rows,
      path: d.path,
      bucket: d.bucket,
      multiplier: d.multiplier,
      payout: d.payout,
      spawnTime: now + idx * staggerMs,
      rowDurationMs,
      xJitter: (Math.random() - 0.5) * 4.5,
      landed: false,
    }));

    activeBallsRef.current = [...activeBallsRef.current, ...spawned];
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
  // STAGE 1: PRELAUNCH (Unified Mobile + Desktop Blurred Theater)
  // =========================================================================
  if (stage === "prelaunch") {
    return (
      <div className="w-full">
        <DesktopGamePrelaunch
          title="Plinko"
          description="1win Games · Drop 1 to 100 balls down the 16-row pyramid and hit multipliers up to x10,000"
          coverSrc="/games/plinko.jpg"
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
          title="Plinko"
          coverSrc="/games/plinko.jpg"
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
  // STAGE 2: LIVE GAMEPLAY (1win · PLINKO Dark #0B0D12 Theme)
  // =========================================================================
  const displayedLiveRows =
    liveTab === "live" ? liveBets : liveTab === "my" ? myBets : topBets;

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
      <div className="mx-auto max-w-4xl px-2.5 pt-2 pb-24 lg:max-w-none lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.06] lg:bg-[#111318] lg:p-0 lg:shadow-2xl">
        {/* Desktop Inner Top Bar: Balance | 1win x PLINKO | Mute Switch + Settings */}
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
            <span>PLINKO</span>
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

        {/* Mobile Game Header: 1win · PLINKO */}
        <div className="flex items-center justify-center py-1.5 lg:hidden">
          <span className="text-base font-black italic tracking-tight text-white">
            1win
          </span>
          <span className="mx-1.5 text-sm text-white/40">·</span>
          <span className="text-base font-black tracking-wider text-white uppercase">
            PLINKO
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

        {/* Desktop 2-Column Body: Left Control Cards + Right Plinko Pyramid & Live Bets */}
        <div className="lg:grid lg:grid-cols-[296px_1fr] lg:gap-4 lg:px-4 lg:pb-4 xl:grid-cols-[314px_1fr]">
          {/* DESKTOP LEFT CONTROLS SIDEBAR */}
          <div className="hidden flex-col gap-2.5 lg:flex">
            {/* Card 1: Stake + /2 x2 + Blue Bet ● */}
            <div className="rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
              <div className="mb-2 flex items-center justify-between rounded-lg bg-[#23262E] px-3 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400">{currency}</span>
                  <input
                    type="number"
                    step="any"
                    disabled={isDropping}
                    value={stakeInput}
                    onChange={(e) => setStakeInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-sm font-extrabold text-white outline-none tabular-nums disabled:opacity-60"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isDropping}
                    onClick={() => handleStakeChange(-100)}
                    aria-label="Decrease stake"
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDropping}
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
                  disabled={isDropping}
                  onClick={() => handleStakeFactor(0.5)}
                  className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                >
                  /2
                </button>
                <button
                  type="button"
                  disabled={isDropping}
                  onClick={() => handleStakeFactor(2)}
                  className="rounded-lg bg-[#23262E] py-2 text-xs font-bold text-slate-300 hover:bg-[#2C303A] disabled:opacity-40"
                >
                  x2
                </button>
              </div>

              <button
                type="button"
                disabled={isDropping}
                onClick={() => void handleDropBalls()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(0,117,255,0.38)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70"
              >
                {isDropping ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <span>Bet</span>
                    <span className="h-2.5 w-2.5 rounded-full bg-white shadow-sm" />
                  </>
                )}
              </button>
            </div>

            {/* Turbo Mode Bar */}
            <div className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-[#181A20] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-300">Turbo Mode</span>
              <button
                type="button"
                role="switch"
                aria-checked={turboMode}
                onClick={() => setTurboMode((v) => !v)}
                className={cn(
                  "relative h-5.5 w-10 rounded-full transition-colors",
                  turboMode ? "bg-[#0075FF]" : "bg-[#2A303D]"
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
                    turboMode && "translate-x-4.5"
                  )}
                />
              </button>
            </div>

            {/* Card 2: Balls per drop + Risk/Rows + Presets + Provably Fair */}
            <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.05] bg-[#181A20] p-3">
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-400">Balls per drop</span>
                    <span className="font-semibold text-slate-400">
                      Total bet{" "}
                      <strong className="font-extrabold text-white tabular-nums">
                        {currency} {formatMoney(totalBetAmount)}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {BALL_OPTIONS.map((count) => (
                      <button
                        key={`dt-b-${count}`}
                        type="button"
                        disabled={isDropping}
                        onClick={() => setBallsPerDrop(count)}
                        className={cn(
                          "rounded-lg py-2 text-xs font-bold tabular-nums transition disabled:opacity-50",
                          ballsPerDrop === count
                            ? "border border-white/50 bg-[#282C38] text-white"
                            : "border border-white/[0.05] bg-[#22252D] text-slate-400 hover:text-white"
                        )}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Risk & Rows */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                      Risk
                    </label>
                    <button
                      type="button"
                      disabled={isDropping}
                      onClick={() => setPickerModal("risk")}
                      className="flex w-full items-center justify-between rounded-lg border border-white/[0.06] bg-[#111318] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1A1D26] disabled:opacity-50"
                    >
                      <span className="capitalize">{risk}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                      Rows
                    </label>
                    <button
                      type="button"
                      disabled={isDropping}
                      onClick={() => setPickerModal("rows")}
                      className="flex w-full items-center justify-between rounded-lg border border-white/[0.06] bg-[#111318] px-3 py-2 text-xs font-semibold text-white tabular-nums hover:bg-[#1A1D26] disabled:opacity-50"
                    >
                      <span>{rows}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  </div>
                </div>

                {/* Presets */}
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                    Presets
                  </label>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#111318] p-1">
                    {PLINKO_PRESETS.map((preset) => {
                      const isSelected = activePreset === preset.key;
                      return (
                        <button
                          key={`dt-p-${preset.key}`}
                          type="button"
                          disabled={isDropping}
                          onClick={() => {
                            setRisk(preset.risk);
                            setRows(preset.rows);
                            setActivePreset(preset.key);
                            setLitBuckets({});
                          }}
                          className={cn(
                            "rounded-md py-1.5 text-[11px] font-bold transition disabled:opacity-50",
                            isSelected
                              ? "bg-[#262A36] text-white shadow-sm"
                              : "text-slate-400 hover:text-white"
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-2 text-[11px] font-semibold text-rose-200">
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Provably Fair Footer */}
              <div className="mt-5 flex items-center gap-1.5 pt-3 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
                <span>
                  Provably fair{" "}
                  <strong className="font-bold text-white">protected</strong>
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT STAGE COLUMN (Shared Mobile Pyramid + Desktop Wide Pyramid + Live Bets) */}
          <div className="flex min-w-0 flex-col justify-between gap-3">

        {/* PLINKO PYRAMID ARENA (Locked Peg Pyramid & Aligned Multiplier Strip) */}
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0A0C10] px-1.5 pt-2 pb-3 shadow-2xl lg:flex lg:flex-1 lg:flex-col lg:items-center lg:justify-center lg:bg-[#13151A] lg:px-4 lg:py-4">
          {/* Subtle Diagonal Background Beams (desktop screenshot polish) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-[18%] hidden h-[140%] w-44 rotate-[26deg] bg-gradient-to-b from-white/[0.03] to-transparent lg:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-[18%] hidden h-[140%] w-44 -rotate-[26deg] bg-gradient-to-b from-white/[0.03] to-transparent lg:block"
          />

          {/* 60fps Pegs & Multi-Ball Canvas */}
          <div className="relative z-10 mx-auto h-[265px] w-full max-w-[540px] sm:h-[310px] lg:h-[356px] lg:max-w-[680px]">
            <canvas
              ref={canvasRef}
              className="h-full w-full"
            />
          </div>

          {/* Dynamic Symmetrical Multiplier Buckets (exact pixel width matching bottom row peg gaps) */}
          {(() => {
            const currentMults = getPlinkoMultipliers(risk, rows);
            return (
              <div
                className="relative z-10 mx-auto grid w-full max-w-[540px] gap-[2px] lg:max-w-[680px] lg:gap-[3px]"
                style={{
                  width: bucketStripWidth ? `${bucketStripWidth}px` : "100%",
                  gridTemplateColumns: `repeat(${currentMults.length}, minmax(0, 1fr))`,
                }}
              >
                {currentMults.map((mult, idx) => {
                  const isLit = Boolean(litBuckets[idx]);
                  const label = formatPlinkoBucketLabel(mult);
                  return (
                    <div
                      key={`${rows}-${risk}-${idx}`}
                      className={cn(
                        "flex h-6 items-center justify-center rounded-[4px] font-black tracking-tighter tabular-nums transition-transform duration-150 sm:h-7",
                        rows >= 15 ? "text-[7px] sm:text-[8.5px] lg:text-[9px]" : "text-[9px] sm:text-[10.5px]",
                        getBucketColorClass(idx, currentMults.length),
                        isLit && "scale-110 brightness-125 ring-1 ring-white shadow-[0_0_12px_#38BDF8]"
                      )}
                    >
                      {label}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* + Win TZS ... Banner below buckets (exact match to video 00:16, 00:20, 00:38, 00:59) */}
          <div className="mt-2.5 flex h-8 items-center justify-center">
            {winBanner !== null && (
              <div className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F5CE6]/70 via-[#1E88FF]/90 to-[#0F5CE6]/70 px-5 py-1.5 text-xs font-black text-white shadow-[0_0_20px_rgba(30,136,255,0.45)]">
                <span className="text-[#BAE6FD]">+ Win</span>
                <span className="tabular-nums">
                  {currency} {formatMoney(winBanner)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* MOBILE CONTROLS STACK (Hidden on Desktop where Left Sidebar holds them) */}
        <div className="lg:hidden">
        {/* ERROR MESSAGE */}
        {errorMsg && (
          <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* BETTING PANEL (Left: Stake + /2 x2 | Right: Bet ●) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.06] bg-[#13161E] p-2.5">
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl bg-[#1A1F2B] px-2.5 py-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400">
                  {currency}
                </span>
                <input
                  type="number"
                  step="any"
                  disabled={isDropping}
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full min-w-0 bg-transparent text-sm font-black text-white outline-none tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isDropping}
                  onClick={() => handleStakeChange(-100)}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#252C3D] text-slate-300 hover:text-white disabled:opacity-40"
                  aria-label="Decrease stake"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isDropping}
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
                disabled={isDropping}
                onClick={() => handleStakeFactor(0.5)}
                className="rounded-xl bg-[#1A1F2B] py-2 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                /2
              </button>
              <button
                type="button"
                disabled={isDropping}
                onClick={() => handleStakeFactor(2)}
                className="rounded-xl bg-[#1A1F2B] py-2 text-xs font-extrabold text-slate-300 hover:bg-[#232A3A] disabled:opacity-40"
              >
                x2
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isDropping}
            onClick={() => void handleDropBalls()}
            className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E88FF] to-[#0F62E6] px-4 py-3 text-base font-black text-white shadow-lg shadow-[#1E7BFF]/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-70"
          >
            {isDropping ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <span>Bet</span>
                <span className="h-3 w-3 rounded-full bg-white shadow-sm" />
              </>
            )}
          </button>
        </div>

        {/* TURBO MODE ROW */}
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/[0.06] bg-[#13161E] px-3.5 py-3">
          <span className="text-xs font-bold text-slate-300">Turbo Mode</span>
          <button
            type="button"
            role="switch"
            aria-checked={turboMode}
            onClick={() => setTurboMode((v) => !v)}
            className={cn(
              "relative h-6 w-11 rounded-full transition-colors",
              turboMode ? "bg-[#1E7BFF]" : "bg-[#262C3B]"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                turboMode && "translate-x-5"
              )}
            />
          </button>
        </div>

        {/* BALLS PER DROP (1 | 10 | 20 | 50 | 100) + TOTAL BET */}
        <div className="mt-3 space-y-2 rounded-2xl border border-white/[0.06] bg-[#13161E] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-400">Balls per drop</span>
            <span className="font-semibold text-slate-400">
              Total bet{" "}
              <strong className="font-black text-white tabular-nums">
                {currency} {formatMoney(totalBetAmount)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {BALL_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                disabled={isDropping}
                onClick={() => setBallsPerDrop(count)}
                className={cn(
                  "rounded-xl py-2.5 text-xs font-black tabular-nums transition disabled:opacity-50",
                  ballsPerDrop === count
                    ? "border border-white/60 bg-[#212736] text-white shadow-sm"
                    : "border border-white/[0.06] bg-[#171B26] text-slate-400 hover:text-white"
                )}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        {/* RISK & ROWS DROPDOWN SELECTORS (Exact match to video 01:09–01:58) */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <label className="block px-1 text-xs font-semibold text-slate-400">
              Risk
            </label>
            <button
              type="button"
              disabled={isDropping}
              onClick={() => setPickerModal("risk")}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-[#13161E] px-3.5 py-3 text-sm font-bold text-white transition hover:bg-[#191D28] disabled:opacity-50"
            >
              <span className="capitalize">{risk}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block px-1 text-xs font-semibold text-slate-400">
              Rows
            </label>
            <button
              type="button"
              disabled={isDropping}
              onClick={() => setPickerModal("rows")}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-[#13161E] px-3.5 py-3 text-sm font-bold text-white tabular-nums transition hover:bg-[#191D28] disabled:opacity-50"
            >
              <span>{rows}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>
          </div>
        </div>

        {/* PRESETS ROW: Classic | Balanced | Wild | Extreme (Exact match to video 01:21–01:58) */}
        <div className="mt-3 space-y-1.5">
          <label className="block px-1 text-xs font-semibold text-slate-400">
            Presets
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {PLINKO_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  disabled={isDropping}
                  onClick={() => {
                    setRisk(preset.risk);
                    setRows(preset.rows);
                    setActivePreset(preset.key);
                    setLitBuckets({});
                  }}
                  className={cn(
                    "rounded-xl py-2.5 text-xs font-bold transition disabled:opacity-50",
                    isSelected
                      ? "border border-white/60 bg-[#212736] text-white shadow-sm"
                      : "border border-white/[0.06] bg-[#13161E] text-slate-400 hover:text-white"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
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

          <div className="grid grid-cols-[1.2fr_0.55fr_0.9fr_0.7fr_0.9fr] px-3.5 py-2 text-[11px] font-bold text-slate-500">
            <span>Player</span>
            <span className="text-center">Balls</span>
            <span>Bet</span>
            <span className="text-center">Coeff</span>
            <span className="text-right">Win</span>
          </div>

          <div className="max-h-72 divide-y divide-white/[0.04] overflow-y-auto px-3.5 pb-2 lg:max-h-[140px]">
            {displayedLiveRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No bets yet. Tap Bet to drop your first Plinko ball!
              </div>
            ) : (
              displayedLiveRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.2fr_0.55fr_0.9fr_0.7fr_0.9fr] items-center py-2 text-xs"
                >
                  <span className="truncate pr-2 font-semibold text-slate-200">
                    {row.player}
                  </span>
                  <span className="text-center font-bold text-slate-400 tabular-nums">
                    {row.balls}
                  </span>
                  <div className="font-bold text-slate-300 tabular-nums">
                    {formatMoney(row.bet)}
                  </div>
                  <div className="text-center font-black tabular-nums">
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[11px]",
                        row.multiplier >= 1
                          ? "bg-[#1E7BFF]/20 text-[#60A5FA]"
                          : "bg-white/5 text-slate-400"
                      )}
                    >
                      x{row.multiplier.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-right font-extrabold tabular-nums">
                    <span
                      className={
                        row.win >= row.bet ? "text-[#35E67A]" : "text-slate-300"
                      }
                    >
                      {formatMoney(row.win)}
                    </span>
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
              src="/games/plinko.jpg"
              alt="Plinko"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Plinko</h2>
            <p className="mt-0.5 text-xs font-bold text-[#8EA8B8]">
              <span className="mr-1 italic text-white">1W</span> 1win Games
            </p>
            <p className="mt-1.5 text-xs text-[#7DA1B6]">
              Plinko Game by 1win Games: Play Online at 1win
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
              <h3 className="text-base font-black">How to play Plinko</h3>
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
                1. Choose your stake per ball and select{" "}
                <strong>1, 10, 20, 50, or 100</strong> balls per drop.
              </li>
              <li>
                2. Tap <strong>Bet ●</strong> to release balls down the 16-row peg
                pyramid.
              </li>
              <li>
                3. Each ball lands in one of 17 multiplier buckets from{" "}
                <strong>x0.2</strong> in the center up to <strong>x10,000</strong>{" "}
                on the outer edges.
              </li>
              <li>
                4. Enable <strong>Turbo Mode</strong> for ultra-fast multi-ball
                drops.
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

      {/* Risk / Rows Bottom-Sheet Picker Modal (Exact match to video 01:23–01:35) */}
      {pickerModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setPickerModal(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#141720] p-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-h-72 divide-y divide-white/[0.06] overflow-y-auto">
              {pickerModal === "risk"
                ? PLINKO_RISK_OPTIONS.map((opt) => {
                    const selected = risk === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setRisk(opt.value);
                          const matched = PLINKO_PRESETS.find(
                            (p) => p.risk === opt.value && p.rows === rows
                          );
                          setActivePreset(matched ? matched.key : null);
                          setLitBuckets({});
                          setPickerModal(null);
                        }}
                        className="flex w-full items-center justify-between px-3 py-3.5 text-sm font-semibold text-white transition hover:bg-white/[0.04]"
                      >
                        <span>{opt.label}</span>
                        {selected && <Check className="h-4 w-4 text-[#1E7BFF]" />}
                      </button>
                    );
                  })
                : PLINKO_ROW_OPTIONS.map((r) => {
                    const selected = rows === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setRows(r);
                          const matched = PLINKO_PRESETS.find(
                            (p) => p.risk === risk && p.rows === r
                          );
                          setActivePreset(matched ? matched.key : null);
                          setLitBuckets({});
                          setPickerModal(null);
                        }}
                        className="flex w-full items-center justify-between px-3 py-3.5 text-sm font-semibold text-white tabular-nums transition hover:bg-white/[0.04]"
                      >
                        <span>{r} rows</span>
                        {selected && <Check className="h-4 w-4 text-[#1E7BFF]" />}
                      </button>
                    );
                  })}
            </div>

            <button
              type="button"
              onClick={() => setPickerModal(null)}
              className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#1E88FF] to-[#0F62E6] py-3 text-sm font-black text-white shadow-lg shadow-[#1E7BFF]/25"
            >
              Close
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
