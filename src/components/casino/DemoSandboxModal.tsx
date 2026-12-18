"use client";

import React, { useEffect, useState } from "react";
import { Lock, Play, RotateCcw, ShieldAlert, Sparkles, X } from "lucide-react";
import type { CasinoGameDTO } from "@/types/sportsbook";
import { formatTZS } from "@/lib/utils";

interface DemoSandboxModalProps {
  game: CasinoGameDTO | null;
  launchResponse: {
    authorized: boolean;
    launchType: string;
    providerName: string;
    message: string;
  } | null;
  onClose: () => void;
}

export function DemoSandboxModal({ game, launchResponse, onClose }: DemoSandboxModalProps) {
  const [sandboxCredits, setSandboxCredits] = useState(100000);
  const [stake, setStake] = useState(5000);
  const [statusText, setStatusText] = useState("Ready for non-monetary sandbox demo round.");

  // Crash demo state
  const [crashRunning, setCrashRunning] = useState(false);
  const [multiplier, setMultiplier] = useState(1.0);
  const [crashPoint, setCrashPoint] = useState(2.5);

  // Slots / Roulette / Blackjack / Baccarat / Mines / Plinko / Dice states
  const [reels, setReels] = useState(["💎", "🦁", "7️⃣"]);
  const [rouletteResult, setRouletteResult] = useState<number | null>(null);
  const [cardHand, setCardHand] = useState<{ player: number; banker: number } | null>(null);
  const [minesRevealed, setMinesRevealed] = useState<number[]>([]);
  const [minesBoom, setMinesBoom] = useState<number | null>(null);
  const [plinkoSlot, setPlinkoSlot] = useState<string | null>(null);
  const [diceRoll, setDiceRoll] = useState<number | null>(null);

  useEffect(() => {
    setCrashRunning(false);
    setMultiplier(1.0);
    setRouletteResult(null);
    setCardHand(null);
    setMinesRevealed([]);
    setMinesBoom(null);
    setPlinkoSlot(null);
    setDiceRoll(null);
    setStatusText("Ready for non-monetary sandbox demo round.");
  }, [game?.slug]);

  useEffect(() => {
    if (!crashRunning) return;
    const timer = setInterval(() => {
      setMultiplier((prev) => {
        const next = +(prev + 0.08).toFixed(2);
        if (next >= crashPoint) {
          setCrashRunning(false);
          setStatusText(`Demo round crashed at ${crashPoint.toFixed(2)}x. Try another demo round!`);
          return crashPoint;
        }
        return next;
      });
    }, 110);
    return () => clearInterval(timer);
  }, [crashRunning, crashPoint]);

  if (!game || !launchResponse) return null;

  const s = game.slug.toLowerCase();
  const mode =
    s.includes("crash") || s.includes("jet") || s.includes("rocket")
      ? "crash"
      : s.includes("roulette")
      ? "roulette"
      : s.includes("blackjack")
      ? "blackjack"
      : s.includes("baccarat")
      ? "baccarat"
      : s.includes("mines") || s.includes("tower")
      ? "mines"
      : s.includes("plinko")
      ? "plinko"
      : s.includes("dice") || s.includes("coinflip")
      ? "dice"
      : "slots";

  const startCrashDemo = () => {
    if (sandboxCredits < stake) return;
    setSandboxCredits((c) => c - stake);
    setMultiplier(1.0);
    setCrashPoint(+(1.3 + Math.random() * 4.5).toFixed(2));
    setCrashRunning(true);
    setStatusText("Climb in progress — click Demo Cashout before crash!");
  };

  const cashoutCrashDemo = () => {
    if (!crashRunning) return;
    setCrashRunning(false);
    const won = Math.round(stake * multiplier);
    setSandboxCredits((c) => c + won);
    setStatusText(`Demo Cashout at ${multiplier.toFixed(2)}x! +${formatTZS(won)} fun credits.`);
  };

  const spinSlotsDemo = () => {
    if (sandboxCredits < stake) return;
    const symbols = ["🦁", "💎", "7️⃣", "⚡", "🏆", "🍀"];
    const next = [
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
    ];
    setReels(next);
    let delta = -stake;
    if (next[0] === next[1] && next[1] === next[2]) {
      delta += stake * 8;
      setStatusText(`Triple match demo win! +${formatTZS(stake * 8)} virtual sandbox credits.`);
    } else if (next[0] === next[1] || next[1] === next[2] || next[0] === next[2]) {
      delta += stake * 2;
      setStatusText(`Pair demo match! +${formatTZS(stake * 2)} virtual sandbox credits.`);
    } else {
      setStatusText("No match on this demo spin. Try again!");
    }
    setSandboxCredits((c) => c + delta);
  };

  const spinRouletteDemo = (color: "red" | "black") => {
    if (sandboxCredits < stake) return;
    const num = Math.floor(Math.random() * 37);
    setRouletteResult(num);
    const landed = num === 0 ? "green" : num % 2 === 0 ? "black" : "red";
    if (landed === color) {
      setSandboxCredits((c) => c + stake);
      setStatusText(`Landed on ${num} (${landed.toUpperCase()})! Demo win +${formatTZS(stake * 2)}.`);
    } else {
      setSandboxCredits((c) => c - stake);
      setStatusText(`Landed on ${num} (${landed.toUpperCase()}). Non-monetary demo round complete.`);
    }
  };

  const dealCardsDemo = (pick?: "player" | "banker") => {
    if (sandboxCredits < stake) return;
    if (mode === "blackjack") {
      const playerScore = 15 + Math.floor(Math.random() * 7); // 15..21
      const dealerScore = 16 + Math.floor(Math.random() * 6); // 16..21
      setCardHand({ player: playerScore, banker: dealerScore });
      if (playerScore > dealerScore) {
        setSandboxCredits((c) => c + stake);
        setStatusText(`You ${playerScore} vs Dealer ${dealerScore} — Demo Win +${formatTZS(stake * 2)}!`);
      } else if (playerScore === dealerScore) {
        setStatusText(`Push (${playerScore} - ${dealerScore}) — Demo stake returned.`);
      } else {
        setSandboxCredits((c) => c - stake);
        setStatusText(`You ${playerScore} vs Dealer ${dealerScore} — Dealer wins demo hand.`);
      }
    } else {
      const p = Math.floor(Math.random() * 10);
      const b = Math.floor(Math.random() * 10);
      setCardHand({ player: p, banker: b });
      const winner = p > b ? "player" : b > p ? "banker" : "tie";
      if (winner === pick) {
        setSandboxCredits((c) => c + stake);
        setStatusText(`Player ${p} · Banker ${b} — ${winner.toUpperCase()} wins! +${formatTZS(stake * 2)}.`);
      } else if (winner === "tie") {
        setStatusText(`Tie (${p} - ${b}) — Demo stake returned.`);
      } else {
        setSandboxCredits((c) => c - stake);
        setStatusText(`Player ${p} · Banker ${b} — ${winner.toUpperCase()} won this demo hand.`);
      }
    }
  };

  const clickMineTile = (idx: number) => {
    if (minesBoom !== null || minesRevealed.includes(idx)) return;
    if (minesRevealed.length === 0 && sandboxCredits < stake) return;
    if (minesRevealed.length === 0) setSandboxCredits((c) => c - stake);

    // 1 in 4 chance of hitting demo mine
    if (Math.random() < 0.25) {
      setMinesBoom(idx);
      setStatusText("Hit a demo mine! Reset grid to try another non-monetary round.");
    } else {
      const next = [...minesRevealed, idx];
      setMinesRevealed(next);
      const winBonus = Math.round(stake * 0.45);
      setSandboxCredits((c) => c + winBonus);
      setStatusText(`Gem uncovered! +${formatTZS(winBonus)} fun credits (${next.length} safe tiles).`);
    }
  };

  const dropPlinkoBall = () => {
    if (sandboxCredits < stake) return;
    const buckets = [
      { label: "5.0x", mult: 5.0 },
      { label: "2.0x", mult: 2.0 },
      { label: "1.2x", mult: 1.2 },
      { label: "0.5x", mult: 0.5 },
      { label: "1.2x", mult: 1.2 },
      { label: "2.0x", mult: 2.0 },
      { label: "5.0x", mult: 5.0 },
    ];
    const weights = [0.06, 0.14, 0.22, 0.16, 0.22, 0.14, 0.06];
    let r = Math.random();
    let idx = 3;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    const hit = buckets[idx];
    setPlinkoSlot(hit.label);
    const won = Math.round(stake * hit.mult);
    setSandboxCredits((c) => c - stake + won);
    setStatusText(`Demo ball landed in ${hit.label}! Returned ${formatTZS(won)} fun credits.`);
  };

  const rollDiceDemo = (choice: "high" | "low") => {
    if (sandboxCredits < stake) return;
    const roll = 1 + Math.floor(Math.random() * 100);
    setDiceRoll(roll);
    const won = (choice === "high" && roll > 50) || (choice === "low" && roll <= 50);
    if (won) {
      setSandboxCredits((c) => c + stake);
      setStatusText(`Rolled ${roll} (${choice.toUpperCase()} wins)! +${formatTZS(stake * 2)} fun credits.`);
    } else {
      setSandboxCredits((c) => c - stake);
      setStatusText(`Rolled ${roll}. Non-monetary demo round complete.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#21485F] bg-[#0E2431] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[#1A3B4E] bg-[#102B3B] px-4 py-3">
          <div>
            <h3 className="text-sm font-black text-white">{game.title}</h3>
            <p className="text-[11px] text-[#8EA8B8]">
              {game.providerName} · {game.rtp || "Demo"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game modal"
            className="rounded-lg bg-[#163648] p-1.5 text-[#CBD5E1] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Demo Only Warning */}
        <div className="flex items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-[10px] font-bold text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          DEMO SANDBOX — NO REAL MONEY · EXTERNAL PROVIDERS NOT CONNECTED
        </div>

        <div className="p-5">
          {!launchResponse.authorized ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                <Lock className="h-7 w-7" />
              </div>
              <h4 className="text-base font-black text-white">
                External Studio Not Connected — Agreement Required
              </h4>
              <p className="mx-auto max-w-md text-xs leading-relaxed text-[#9FB0CC]">
                {launchResponse.message}
              </p>
              <div className="rounded-xl border border-[#1A3B4E] bg-[#0A1C27] p-3 text-left text-[11px] text-[#8EA8B8]">
                <p className="font-bold text-white">Authorized Launch Requirements:</p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  <li>Official studio or B2B aggregator agreement (SOFTSWISS / Slotegrator / Direct)</li>
                  <li>Gaming Board of Tanzania (GBT) Internet Casino Licence</li>
                  <li>Verified sandbox API keys & seamless wallet callback certification</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
              >
                Try 1WIN TZ Demo Lab Games
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Virtual Sandbox Balance */}
              <div className="flex items-center justify-between rounded-xl border border-[#1A3B4E] bg-[#0A1C27] px-4 py-2.5 text-xs">
                <div>
                  <span className="block text-[10px] text-amber-300">SANDBOX FUN CREDITS (DEMO)</span>
                  <span className="text-base font-black text-[#38BDF8]">
                    {formatTZS(sandboxCredits)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSandboxCredits(100000);
                    setMinesRevealed([]);
                    setMinesBoom(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#163648] px-2.5 py-1.5 text-[11px] font-bold text-[#CBD5E1] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Fun Credits
                </button>
              </div>

              {/* Interactive Sandbox Stage */}
              <div
                className={`flex min-h-[195px] flex-col items-center justify-center rounded-2xl border border-[#21485F] bg-gradient-to-br ${game.thumbnailGradient} p-5 text-center`}
              >
                {mode === "crash" && (
                  <>
                    <span className="text-[11px] font-bold tracking-widest text-white/75 uppercase">
                      Live Demo Multiplier
                    </span>
                    <div className="mt-1 text-5xl font-black text-white tabular-nums">
                      {multiplier.toFixed(2)}x
                    </div>
                  </>
                )}

                {mode === "roulette" && (
                  <>
                    <span className="text-[11px] font-bold tracking-widest text-white/75 uppercase">
                      Demo Wheel Pocket
                    </span>
                    <div className="mt-2 flex h-20 w-20 items-center justify-center rounded-full border-4 border-[#0075FF] bg-black/50 text-3xl font-black text-white">
                      {rouletteResult !== null ? rouletteResult : "00"}
                    </div>
                  </>
                )}

                {(mode === "blackjack" || mode === "baccarat") && (
                  <div className="flex items-center gap-6">
                    <div className="rounded-xl border border-white/20 bg-black/45 px-5 py-3">
                      <span className="block text-[10px] font-bold text-[#9FB0CC]">PLAYER</span>
                      <span className="text-3xl font-black text-[#38BDF8]">
                        {cardHand ? cardHand.player : "--"}
                      </span>
                    </div>
                    <span className="text-xs font-black text-white/70">VS</span>
                    <div className="rounded-xl border border-white/20 bg-black/45 px-5 py-3">
                      <span className="block text-[10px] font-bold text-[#9FB0CC]">
                        {mode === "blackjack" ? "DEALER" : "BANKER"}
                      </span>
                      <span className="text-3xl font-black text-white">
                        {cardHand ? cardHand.banker : "--"}
                      </span>
                    </div>
                  </div>
                )}

                {mode === "mines" && (
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: 9 }).map((_, idx) => {
                      const revealed = minesRevealed.includes(idx);
                      const boom = minesBoom === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => clickMineTile(idx)}
                          className={`flex h-12 w-16 items-center justify-center rounded-xl border text-lg font-black transition ${
                            boom
                              ? "border-[#FF3B5C] bg-[#FF3B5C]/30"
                              : revealed
                              ? "border-[#0075FF] bg-[#0075FF]/25"
                              : "border-white/20 bg-black/45 hover:border-[#0075FF]"
                          }`}
                        >
                          {boom ? "💥" : revealed ? "💎" : "?"}
                        </button>
                      );
                    })}
                  </div>
                )}

                {mode === "plinko" && (
                  <div className="space-y-2">
                    <Sparkles className="mx-auto h-10 w-10 text-[#38BDF8]" />
                    <div className="text-3xl font-black text-white">{plinkoSlot || "DROP BALL"}</div>
                    <div className="flex gap-1.5 text-[10px] font-black">
                      {["5.0x", "2.0x", "1.2x", "0.5x", "1.2x", "2.0x", "5.0x"].map((b, i) => (
                        <span
                          key={i}
                          className={`rounded px-1.5 py-0.5 ${
                            plinkoSlot === b ? "bg-[#0075FF] text-white" : "bg-black/45 text-white/80"
                          }`}
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {mode === "dice" && (
                  <>
                    <span className="text-[11px] font-bold tracking-widest text-white/75 uppercase">
                      Demo Roll (1 - 100)
                    </span>
                    <div className="mt-2 flex h-20 w-24 items-center justify-center rounded-2xl border-2 border-[#0075FF] bg-black/50 text-4xl font-black text-white tabular-nums">
                      {diceRoll ?? "50"}
                    </div>
                  </>
                )}

                {mode === "slots" && (
                  <div className="flex items-center gap-3">
                    {reels.map((sym, idx) => (
                      <div
                        key={idx}
                        className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/20 bg-black/45 text-4xl shadow-inner"
                      >
                        {sym}
                      </div>
                    ))}
                  </div>
                )}

                <p className="mt-3 text-xs font-semibold text-white/95">{statusText}</p>
              </div>

              {/* Demo Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#8EA8B8]">Demo Stake:</span>
                  {[1000, 5000, 10000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setStake(amt)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                        stake === amt
                          ? "bg-[#0075FF] text-white"
                          : "bg-[#163648] text-[#CBD5E1]"
                      }`}
                    >
                      {amt / 1000}k
                    </button>
                  ))}
                </div>

                {mode === "crash" &&
                  (crashRunning ? (
                    <button
                      type="button"
                      onClick={cashoutCrashDemo}
                      className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-white"
                    >
                      Demo Cashout ({multiplier.toFixed(2)}x)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startCrashDemo}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
                    >
                      <Play className="h-3.5 w-3.5" /> Start Demo Round
                    </button>
                  ))}

                {mode === "roulette" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => spinRouletteDemo("red")}
                      className="rounded-xl bg-[#FF3B5C] px-4 py-2 text-xs font-black text-white"
                    >
                      Spin Red
                    </button>
                    <button
                      type="button"
                      onClick={() => spinRouletteDemo("black")}
                      className="rounded-xl bg-[#1E293B] px-4 py-2 text-xs font-black text-white ring-1 ring-white/20"
                    >
                      Spin Black
                    </button>
                  </div>
                )}

                {mode === "blackjack" && (
                  <button
                    type="button"
                    onClick={() => dealCardsDemo()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
                  >
                    <Play className="h-3.5 w-3.5" /> Deal Demo Hand
                  </button>
                )}

                {mode === "baccarat" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => dealCardsDemo("player")}
                      className="rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
                    >
                      Bet Player
                    </button>
                    <button
                      type="button"
                      onClick={() => dealCardsDemo("banker")}
                      className="rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-black text-white"
                    >
                      Bet Banker
                    </button>
                  </div>
                )}

                {mode === "mines" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMinesRevealed([]);
                      setMinesBoom(null);
                      setStatusText("Grid reset — tap any tile to test!");
                    }}
                    className="rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
                  >
                    Reset Demo Grid
                  </button>
                )}

                {mode === "plinko" && (
                  <button
                    type="button"
                    onClick={dropPlinkoBall}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
                  >
                    <Play className="h-3.5 w-3.5" /> Drop Demo Ball
                  </button>
                )}

                {mode === "dice" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => rollDiceDemo("low")}
                      className="rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-black text-white"
                    >
                      Under 50
                    </button>
                    <button
                      type="button"
                      onClick={() => rollDiceDemo("high")}
                      className="rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
                    >
                      Over 50
                    </button>
                  </div>
                )}

                {mode === "slots" && (
                  <button
                    type="button"
                    onClick={spinSlotsDemo}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
                  >
                    <Play className="h-3.5 w-3.5" /> Spin Demo Reels
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
