"use client";

import React, { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { SupportedCurrency } from "@/lib/casino/mines-classic";

export interface MinesMyRound {
  id: string;
  stake: number;
  multiplier: number | null;
  win: number;
}

interface FeedRow {
  id: string;
  name: string;
  stake: number;
  multiplier: number | null;
  win: number | null;
}

const NAME_PREFIXES = [
  "Peppy", "Pristine", "Dimpled", "Icy", "Tiny", "Brave", "Lucky", "Swift", "Golden", "Quiet",
  "Sunny", "Bold", "Clever", "Happy", "Misty", "Rapid", "Silver", "Wild", "Calm", "Jolly",
];
const NAME_SUFFIXES = [
  "Acubens", "Alcyone", "Sadalmelik", "Bharani47", "Ogma43", "Kilimanjaro", "Serengeti", "Zanzibar",
  "Mwanza88", "Arusha21", "Tembo", "Simba09", "Twiga", "Pemba", "Nyota", "Baraka", "Upepo", "Jabari",
];
const MULT_POOL = [1.06, 1.11, 1.17, 1.22, 1.3, 1.4, 1.48, 1.62, 1.84, 1.89, 2.23, 2.45, 2.64, 3.22, 3.88];

function randomName(): string {
  const r = Math.random();
  if (r < 0.15) {
    // short random handle like "UfCfxq"
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  }
  const p = NAME_PREFIXES[Math.floor(Math.random() * NAME_PREFIXES.length)];
  const s = NAME_SUFFIXES[Math.floor(Math.random() * NAME_SUFFIXES.length)];
  return `${p}${s}`;
}

function randomStake(currency: SupportedCurrency): number {
  const base = currency === "KES" ? 25 : currency === "UGX" ? 1000 : 200;
  const r = Math.random();
  const factor = r < 0.55 ? 1 + Math.random() * 1.5 : r < 0.85 ? 3 + Math.random() * 12 : 20 + Math.random() * 80;
  return Math.round(base * factor * 100) / 100;
}

function makeRow(currency: SupportedCurrency): FeedRow {
  const stake = randomStake(currency);
  const won = Math.random() < 0.45;
  const multiplier = won ? MULT_POOL[Math.floor(Math.random() * MULT_POOL.length)] : null;
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: randomName(),
    stake,
    multiplier,
    win: multiplier ? Math.round(stake * multiplier * 100) / 100 : null,
  };
}

/** 1win-style compact money: 250.62 / 1.39K / 13.5K / 2.64M */
function compactParts(amount: number): { whole: string; frac: string } {
  if (amount >= 1_000_000) {
    const v = amount / 1_000_000;
    const s = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    const [w, f] = s.split(".");
    return { whole: w, frac: f ? `.${f}M` : "M" };
  }
  if (amount >= 1_000) {
    const v = amount / 1_000;
    const s = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    const [w, f] = s.split(".");
    return { whole: w, frac: f ? `.${f}K` : "K" };
  }
  const s = amount.toFixed(2);
  const [w, f] = s.split(".");
  return { whole: w, frac: `.${f}` };
}

function compactText(amount: number): string {
  const p = compactParts(amount);
  return `${p.whole}${p.frac}`;
}

function GoldCoin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="mcCoinFace" cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#FFF3A8" />
          <stop offset="45%" stopColor="#FFD233" />
          <stop offset="100%" stopColor="#E59A00" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill="#C98200" />
      <circle cx="20" cy="19" r="18" fill="url(#mcCoinFace)" />
      <circle cx="20" cy="19" r="13.5" fill="none" stroke="#FFF6C4" strokeOpacity="0.45" strokeWidth="1.2" />
      <ellipse cx="14" cy="12" rx="6" ry="3.2" fill="#FFFFFF" opacity="0.35" transform="rotate(-25 14 12)" />
    </svg>
  );
}

function StarBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mcFeedStar" x1="15%" y1="6%" x2="82%" y2="96%">
          <stop offset="0%" stopColor="#FFD88A" />
          <stop offset="45%" stopColor="#FF9F3D" />
          <stop offset="100%" stopColor="#C85312" />
        </linearGradient>
      </defs>
      <path
        d="M32 5.2c1.4 0 2.7.8 3.4 2.1l6 11.9 13.2 1.9c3.1.5 4.3 4.2 2.1 6.4l-9.6 9.3 2.3 13.1c.5 3-2.7 5.3-5.5 3.9L32 47.6l-11.9 6.2c-2.8 1.4-6-.9-5.5-3.9l2.3-13.1-9.6-9.3c-2.2-2.2-1-5.9 2.1-6.4l13.2-1.9 6-11.9c.7-1.3 2-2.1 3.4-2.1z"
        fill="url(#mcFeedStar)"
        stroke="#FFE7B0"
        strokeWidth="2"
      />
    </svg>
  );
}

export function MinesLiveFeed({
  currency,
  myRounds,
  username,
}: {
  currency: SupportedCurrency;
  myRounds: MinesMyRound[];
  username?: string | null;
}) {
  const [tab, setTab] = useState<"live" | "my">("live");
  const [rows, setRows] = useState<FeedRow[]>([]);

  // Seed after mount (avoids SSR/CSR random mismatch) and keep feed moving
  useEffect(() => {
    setRows(Array.from({ length: 12 }, () => makeRow(currency)));
    const timer = window.setInterval(() => {
      setRows((prev) => {
        const fresh = Array.from({ length: 1 + Math.floor(Math.random() * 2) }, () => makeRow(currency));
        return [...fresh, ...prev].slice(0, 12);
      });
    }, 2600);
    return () => window.clearInterval(timer);
  }, [currency]);

  const myRows: FeedRow[] = useMemo(
    () =>
      myRounds.map((r) => ({
        id: r.id,
        name: username || "You",
        stake: r.stake,
        multiplier: r.multiplier,
        win: r.multiplier ? r.win : null,
      })),
    [myRounds, username]
  );

  const visible = tab === "live" ? rows : myRows;

  return (
    <div className="overflow-hidden rounded-[18px] bg-[#131A29] ring-1 ring-white/[0.04]">
      {/* Header: ★ CAVEMINES   [• Live] [My] */}
      <div className="flex items-center justify-between px-3.5 py-3">
        <div className="flex items-center gap-2">
          <StarBadge className="h-[22px] w-[22px]" />
          <span className="text-[17px] font-black tracking-tight text-white italic">CAVEMINES</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("live")}
            className={cn(
              "inline-flex h-[36px] items-center gap-1.5 rounded-[10px] px-3.5 text-[14px] font-medium transition",
              tab === "live" ? "bg-[#0075FF] text-white" : "bg-[#1B2435] text-[#8E9EB4] hover:text-white"
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", tab === "live" ? "bg-white" : "bg-[#8E9EB4]")} />
            Live
          </button>
          <button
            type="button"
            onClick={() => setTab("my")}
            className={cn(
              "inline-flex h-[36px] items-center rounded-[10px] px-3.5 text-[14px] font-medium transition",
              tab === "my" ? "bg-[#0075FF] text-white" : "bg-[#1B2435] text-[#8E9EB4] hover:text-white"
            )}
          >
            My
          </button>
        </div>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[1.35fr_0.9fr_0.9fr] items-center bg-[#0F1522] px-3.5 py-2.5 text-[12px] font-medium text-[#8090A6]">
        <span>
          Name / Bet <span className="ml-0.5">{currency}</span>
        </span>
        <span className="text-center">Multiplier</span>
        <span className="text-right">
          Win <span className="ml-0.5">{currency}</span>
        </span>
      </div>

      {/* Rows */}
      {visible.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-[#7E8FA6]">
          {tab === "my" ? "Your rounds will appear here after you play." : "Loading bets..."}
        </div>
      ) : (
        <div>
          {visible.map((row, i) => {
            const stakeParts = compactParts(row.stake);
            return (
              <div
                key={row.id}
                className={cn(
                  "grid grid-cols-[1.35fr_0.9fr_0.9fr] items-center px-3.5 py-2.5",
                  i % 2 === 0 ? "bg-[#1A2234]" : "bg-[#141B2A]"
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <GoldCoin className="h-[30px] w-[30px] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-[13px] font-medium text-[#D6E0EB]">{row.name}</p>
                    <p className="text-[14px] font-bold tabular-nums">
                      <span className="text-white">{stakeParts.whole}</span>
                      <span className="text-[#8E9EB4]">{stakeParts.frac}</span>
                    </p>
                  </div>
                </div>
                <span className="text-center text-[14px] font-semibold tabular-nums text-[#A9B6C8]">
                  {row.multiplier ? `×${row.multiplier.toFixed(2)}` : "--"}
                </span>
                <span
                  className={cn(
                    "text-right text-[14px] font-bold tabular-nums",
                    row.win ? "text-[#2BD67B]" : "text-[#8090A6]"
                  )}
                >
                  {row.win ? compactText(row.win) : "--"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
