"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDollarSign, Home, Menu, Spade } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

function SoccerBallIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
      <circle cx="12" cy="12" r="9.25" />
      <polygon points="12,7.6 15.6,10.2 14.2,14.5 9.8,14.5 8.4,10.2" fill="currentColor" stroke="none" />
      <path d="M12 7.6V3M15.6 10.2l4.4-1.5M14.2 14.5l2.8 4M9.8 14.5L7 18.5M8.4 10.2L4 8.7" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Exact 5-Tab Mobile Bottom Dock matching reference screenshot:
 * Menu | Home | Casino | Free money | Sports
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
    <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.08] bg-[#081922]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-md xl:hidden">
      <div className="grid h-16 grid-cols-5">
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold text-[#8EA8B8] transition hover:text-white"
        >
          <Menu className="h-5 w-5" />
          <span>Menu</span>
        </button>

        <Link
          href="/"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition",
            isHome ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <Home className={cn("h-5 w-5", isHome && "fill-white")} />
          <span>Home</span>
        </Link>

        <Link
          href="/casino"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition",
            isCasino ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <Spade className={cn("h-5 w-5", isCasino && "fill-white")} />
          <span>Casino</span>
        </Link>

        <Link
          href="/promotions"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition",
            isPromos ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <CircleDollarSign className="h-5 w-5" />
          <span>Free money</span>
        </Link>

        <Link
          href="/football"
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition",
            isSports ? "text-white" : "text-[#8EA8B8] hover:text-white"
          )}
        >
          <SoccerBallIcon className={cn("h-5 w-5", isSports && "text-[#0075FF]")} />
          <span>Sports</span>
        </Link>
      </div>
    </nav>
  );
}
