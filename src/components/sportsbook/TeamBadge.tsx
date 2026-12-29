import React from "react";
import { cn } from "@/lib/utils";
import type { TeamDTO } from "@/types/sportsbook";

interface TeamBadgeProps {
  team: TeamDTO;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

export function TeamBadge({ team, size = "sm", className }: TeamBadgeProps) {
  const sizes = {
    xs: "h-4.5 w-4.5 text-[8px]",
    sm: "h-6 w-6 text-[9px]",
    md: "h-8 w-8 text-[10px]",
    lg: "h-12 w-12 text-xs",
  };

  if (team.logoUrl) {
    return (
      <img
        src={team.logoUrl}
        alt={team.name}
        className={cn(sizes[size], "shrink-0 rounded-full bg-white/10 object-contain p-0.5", className)}
      />
    );
  }

  return (
    <span
      style={{
        background: `linear-gradient(135deg, ${team.primaryColor || "#1E3A8A"}, #0A1C27)`,
        borderColor: `${team.primaryColor || "#0075FF"}88`,
      }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border font-black tracking-tight text-white shadow-inner select-none",
        sizes[size],
        className
      )}
    >
      {team.code.slice(0, 3).toUpperCase()}
    </span>
  );
}
