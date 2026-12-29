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
  segmented?: boolean;
  labelOverride?: string;
}

export function OddsButton({
  match,
  market,
  selection,
  compact = false,
  segmented = false,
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

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (suspended) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cleanMarketName =
      market.marketKey === "1x2" ? "Full time result" : market.name;
    const cleanSelectionLabel =
      market.marketKey === "1x2"
        ? selection.outcomeKey === "home"
          ? match.homeTeam.name
          : selection.outcomeKey === "away"
          ? match.awayTeam.name
          : "Draw"
        : selection.label;
    toggleSelection(
      {
        selectionId: selection.id,
        marketId: market.id,
        matchId: match.id,
        matchTitle: `${match.homeTeam.name} - ${match.awayTeam.name}`,
        competitionName: match.competition.name,
        marketName: cleanMarketName,
        selectionLabel: cleanSelectionLabel,
        odds: selection.odds,
        isLive: match.status === "live" || match.status === "halftime",
        status: selection.status,
        kickoffAt: match.kickoffAt,
        sportName: match.competition.sportSlug
          ? match.competition.sportSlug.charAt(0).toUpperCase() + match.competition.sportSlug.slice(1)
          : "Football",
        countryName: match.competition.countryName,
        homeTeamName: match.homeTeam.name,
        awayTeamName: match.awayTeam.name,
      },
      { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    );
  };

  if (suspended) {
    return (
      <div
        title="Market suspended"
        className={cn(
          "flex cursor-not-allowed items-center justify-center gap-1 bg-[#132E3E]/60 text-[#688699]",
          segmented ? "rounded-none" : "rounded-[6px]",
          compact ? "h-[36px] px-2 text-xs" : "h-[40px] px-3 text-xs"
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
        "group relative flex w-full items-center justify-between gap-1.5 transition active:scale-[0.98]",
        segmented ? "rounded-none border-0" : "rounded-[6px] border",
        compact ? "h-[36px] px-2.5" : "h-[40px] px-3",
        selected
          ? segmented
            ? "bg-[#0075FF] text-white"
            : "border-[#0075FF] bg-[#0075FF] text-white"
          : segmented
          ? "bg-[#173649] text-white hover:bg-[#1E465E]"
          : "border-white/[0.04] bg-[#173649] text-white hover:border-[#0075FF]/50 hover:bg-[#1E465E]",
        flash === "up" && !selected && "animate-odds-up",
        flash === "down" && !selected && "animate-odds-down"
      )}
    >
      <span
        className={cn(
          "truncate text-[11.5px] font-normal",
          selected ? "text-white/90" : "text-[#8CA8B8] group-hover:text-white"
        )}
      >
        {labelOverride ?? selection.label}
      </span>
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-0.5 text-[13px] font-bold tabular-nums",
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
