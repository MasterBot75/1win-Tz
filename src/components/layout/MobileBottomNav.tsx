"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDollarSign, Home, Menu, Spade, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

/**
 * Exact 5-Tab Mobile Bottom Dock matching Screenshots 1 & 2:
 * Menu | Home | Casino | Promos (Demo) | Sports
 */
export function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const pathname = usePathname();

  const isHome = pathname === "/";
  const isCasino = pathname.startsWith("/casino") || pathname.startsWith("/live-casino");
  const isPromos = pathname.startsWith("/promotions");
  const isSports =
    pathname.startsWith("/football") ||
    pathname.startsWith("/sports") ||
    pathname.startsWith("/live");

  return (
    <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.08] bg-[#081922]/98 backdrop-blur-md xl:hidden">
      <div className="grid h-16 grid-cols-5">
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[#8EA8B8] transition hover:text-white"
        >
          <Menu className="h-5 w-5" />
          <span>Menu</span>
        </button>

        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition",
            isHome ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <Home className={cn("h-5 w-5", isHome && "fill-white")} />
          <span>Home</span>
        </Link>

        <Link
          href="/casino"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition",
            isCasino ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <Spade className={cn("h-5 w-5", isCasino && "fill-white")} />
          <span>Casino</span>
        </Link>

        <Link
          href="/promotions"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition",
            isPromos ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <CircleDollarSign className="h-5 w-5" />
          <span>Bonuses</span>
        </Link>

        <Link
          href="/football"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition",
            isSports ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <Trophy className={cn("h-5 w-5", isSports && "text-[#0075FF]")} />
          <span>Sports</span>
        </Link>
      </div>
    </nav>
  );
}
