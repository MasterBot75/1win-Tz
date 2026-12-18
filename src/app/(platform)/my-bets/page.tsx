"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, ShieldAlert, Ticket } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn, formatEATDateTime, formatMoney, formatOdds } from "@/lib/utils";

interface UserBetRecord {
  id: number;
  betCode: string;
  betType: string;
  stake: number;
  totalOdds: number;
  potentialReturn: number;
  payout: number;
  status: string;
  placedAt: string;
  settledAt: string | null;
  selections: Array<{
    id: number;
    matchId: number;
    matchTitle: string;
    marketName: string;
    selectionLabel: string;
    oddsAtPlacement: number;
    status: string;
  }>;
}

export default function MyBetsPage() {
  const { user, loading } = useAuth();
  const [filter, setFilter] = useState("all");
  const [bets, setBets] = useState<UserBetRecord[]>([]);
  const [fetching, setFetching] = useState(false);

  const loadBets = useCallback(async () => {
    setFetching(true);
    try {
      const res = await fetch(`/api/bets?status=${filter}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setBets(json.bets || []);
      }
    } finally {
      setFetching(false);
    }
  }, [filter]);

  useEffect(() => {
    if (user) void loadBets();
  }, [user, loadBets]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-8 text-center text-xs text-[#8EA8B8]">
        Loading bets...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-8 text-center">
        <Ticket className="mx-auto mb-3 h-10 w-10 text-[#38BDF8]" />
        <h1 className="text-lg font-black text-white">Log In to View Your Bets</h1>
        <p className="mt-1 text-xs text-[#8EA8B8]">
          Track open singles, accumulators, live leg statuses, and settled payouts.
        </p>
        <Link
          href="/auth/login"
          className="mt-4 inline-block rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
        >
          Log In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-4">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black text-white">
            <Ticket className="h-5 w-5 text-[#38BDF8]" />
            {user.wallet.walletType === "demo" ? "My Demo Bets" : "My Bets"}
          </h1>
          <p className="mt-0.5 text-xs text-[#8EA8B8]">
            {user.wallet.walletType === "demo"
              ? "Demo account wagers using virtual credits."
              : `Open and settled wagers in ${user.wallet.currency}.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadBets()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-xs font-bold text-white hover:border-[#0075FF]"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", fetching && "animate-spin")} />
          Refresh
        </button>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {["all", "open", "won", "lost", "void"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={cn(
              "rounded-xl border px-3.5 py-1.5 text-xs font-bold capitalize transition",
              filter === st
                ? "border-[#0075FF] bg-[#0075FF] text-white"
                : "border-[#1A3B4E] bg-[#0E2431] text-[#CBD5E1] hover:border-[#0075FF]/50"
            )}
          >
            {st}
          </button>
        ))}
      </div>

      {bets.length === 0 ? (
        <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-10 text-center">
          <p className="text-sm font-bold text-white">No demo bets in this view</p>
          <p className="mt-1 text-xs text-[#8EA8B8]">
            Click odds on any football match to place a single or accumulator demo bet.
          </p>
          <Link
            href="/football"
            className="mt-4 inline-block rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
          >
            Browse Football Odds
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {bets.map((bet) => (
            <div
              key={bet.id}
              className="overflow-hidden rounded-xl border border-[#1A3B4E] bg-[#0E2431]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#182542] bg-[#102B3B] px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-[#38BDF8]">{bet.betCode}</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                    {bet.betType} ({bet.selections.length})
                  </span>
                  <span className="text-[11px] text-[#8EA8B8]">
                    {formatEATDateTime(bet.placedAt)} EAT
                  </span>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase",
                    bet.status === "won"
                      ? "bg-[#0075FF]/20 text-[#38BDF8]"
                      : bet.status === "lost"
                      ? "bg-[#FF3B5C]/20 text-[#FF3B5C]"
                      : bet.status === "void"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-sky-500/20 text-sky-300"
                  )}
                >
                  {bet.status}
                </span>
              </div>

              <div className="divide-y divide-[#182542] px-4">
                {bet.selections.map((leg) => (
                  <div
                    key={leg.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div>
                      <Link
                        href={`/football/${leg.matchId}`}
                        className="font-bold text-white hover:text-[#38BDF8]"
                      >
                        {leg.matchTitle}
                      </Link>
                      <p className="text-[11px] text-[#8EA8B8]">
                        {leg.marketName} ·{" "}
                        <span className="font-bold text-[#38BDF8]">{leg.selectionLabel}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#163648] px-2 py-0.5 font-black text-white tabular-nums">
                        {formatOdds(leg.oddsAtPlacement)}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-extrabold uppercase",
                          leg.status === "won"
                            ? "text-[#38BDF8]"
                            : leg.status === "lost"
                            ? "text-[#FF3B5C]"
                            : leg.status === "void"
                            ? "text-amber-300"
                            : "text-[#8EA8B8]"
                        )}
                      >
                        {leg.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#182542] bg-[#0A1C27] px-4 py-2.5 text-xs">
                <div>
                  <span className="block text-[10px] text-[#8EA8B8]">Stake</span>
                  <span className="font-bold text-white">{formatMoney(bet.stake, user.wallet.currency)}</span>
                </div>
                <div className="text-center">
                  <span className="block text-[10px] text-[#8EA8B8]">Total Odds</span>
                  <span className="font-black text-white">{formatOdds(bet.totalOdds)}</span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-[#8EA8B8]">
                    {bet.status === "open" ? "Potential Return" : "Payout"}
                  </span>
                  <span className="font-black text-[#38BDF8]">
                    {formatMoney(bet.status === "open" ? bet.potentialReturn : bet.payout, user.wallet.currency)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-200/90">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          Bets are settled exclusively via verified match results in the idempotent PostgreSQL
          settlement engine.
        </span>
      </div>
    </div>
  );
}
