"use client";

import React from "react";
import { ChevronUp, Ticket } from "lucide-react";
import { useBetSlip } from "@/context/BetSlipContext";
import { BetSlipContent } from "./RightBetSlip";

/**
 * Screenshot 2-inspired Floating Centered Royal Blue Bet Slip Pill (`[🎟️ 0 ^]`)
 * floating right above the 5-tab mobile bottom dock.
 */
export function MobileBetSlipSheet() {
  const { items, mobileOpen, setMobileOpen } = useBetSlip();

  return (
    <div className="xl:hidden">
      {!mobileOpen && (
        <div className="pointer-events-none fixed right-0 bottom-[74px] left-0 z-40 flex justify-center">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Demo Bet Slip"
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-2xl bg-[#0075FF] px-5 py-2.5 text-sm font-black text-white shadow-[0_8px_28px_rgba(0,117,255,0.55)] ring-1 ring-white/20 transition hover:bg-[#1A88FF] active:scale-95"
          >
            <Ticket className="h-4.5 w-4.5" />
            <span className="tabular-nums">{items.length}</span>
            <ChevronUp className="h-4 w-4 opacity-90" />
          </button>
        </div>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-[85vh] w-full max-w-lg self-center px-2 pb-2">
            <BetSlipContent onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
