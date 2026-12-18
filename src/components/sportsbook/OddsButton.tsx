"use client";

import React, { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useBetSlip } from "@/context/BetSlipContext";
import { cn, formatOdds } from "@/lib/utils";
import type { MarketDTO, MatchDTO, SelectionDTO } from "@/types/sportsbook";

interface OddsButtonProps {
  match: MatchDTO;
  market: MarketDTO;
  selection: SelectionDTO;
  compact?: boolean;
  labelOverride?: string;
}

export function OddsButton({
  match,
  market,
  selection,
  compact = false,
  labelOverride,
}: OddsButtonProps) {
  const { isSelected, toggleSelection } = useBetSlip();
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevOddsRef = useRef(selection.odds);

  useEffect(() => {
    if (prevOddsRef.current !== selection.odds) {
      setFlash(selection.odds > prevOddsRef.current ? "up" : "down");
      prevOddsRef.current = selection.odds;
      const timer = setTimeout(() => setFlash(null), 1500);
      return () => clearTimeout(timer);
    }
  }, [selection.odds]);

  const selected = isSelected(selection.id);
  const suspended =
    market.status !== "open" ||
    selection.status !== "open" ||
    match.status === "finished" ||
    match.status === "cancelled" ||
    match.status === "postponed" ||
    match.status === "abandoned";

  const handleClick = () => {
    if (suspended) return;
    toggleSelection({
      selectionId: selection.id,
      marketId: market.id,
      matchId: match.id,
      matchTitle: `${match.homeTeam.shortName} vs ${match.awayTeam.shortName}`,
      competitionName: match.competition.name,
      marketName: market.name,
      selectionLabel: selection.label,
      odds: selection.odds,
      isLive: match.status === "live" || match.status === "halftime",
      status: selection.status,
    });
  };

  if (suspended) {
    return (
      <div
        title="Market suspended"
        className={cn(
          "flex cursor-not-allowed items-center justify-center gap-1 rounded-xl bg-[#132E3E]/60 text-[#688699]",
          compact ? "h-10 px-2 text-xs" : "h-11 px-3 text-xs"
        )}
      >
        <Lock className="h-3 w-3" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "group relative flex w-full items-center justify-between gap-1.5 rounded-xl border transition active:scale-[0.97]",
        compact ? "h-10 px-2.5" : "h-11 px-3",
        selected
          ? "border-[#1A88FF] bg-[#0075FF] text-white shadow-[0_4px_16px_rgba(0,117,255,0.45)]"
          : "border-white/[0.06] bg-[#163648] text-white hover:border-[#0075FF]/60 hover:bg-[#1C4359]",
        flash === "up" && !selected && "animate-odds-up",
        flash === "down" && !selected && "animate-odds-down"
      )}
    >
      <span
        className={cn(
          "truncate text-[11px] font-semibold",
          selected ? "text-white/90" : "text-[#8EA8B8] group-hover:text-white"
        )}
      >
        {labelOverride ?? selection.label}
      </span>
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-0.5 text-xs font-extrabold tabular-nums sm:text-[13px]",
          selected
            ? "text-white"
            : flash === "up"
            ? "text-[#1ED760]"
            : flash === "down"
            ? "text-[#FF3B6B]"
            : "text-white"
        )}
      >
        {flash === "up" && !selected && <span className="text-[9px]">▲</span>}
        {flash === "down" && !selected && <span className="text-[9px]">▼</span>}
        {formatOdds(selection.odds)}
      </span>
    </button>
  );
}
