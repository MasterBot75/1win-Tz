"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronUp } from "lucide-react";
import { useBetSlip } from "@/context/BetSlipContext";
import { formatOdds } from "@/lib/utils";
import { BetSlipContent } from "./RightBetSlip";

function TicketBadgeIcon({ count }: { count: number }) {
  return (
    <span className="relative inline-flex h-[24px] w-[20px] shrink-0 items-center justify-center rounded-[5px] bg-white text-[12px] font-bold text-black tabular-nums">
      <span
        aria-hidden="true"
        className="absolute -left-[3px] top-1/2 h-[6px] w-[6px] -translate-y-1/2 rounded-full bg-[#0075FF]"
      />
      <span
        aria-hidden="true"
        className="absolute -right-[3px] top-1/2 h-[6px] w-[6px] -translate-y-1/2 rounded-full bg-[#0075FF]"
      />
      <span className="relative z-10 leading-none">{count}</span>
    </span>
  );
}

/**
 * Exact 1win Mobile Floating Betslip Pill & Flush Bottom Sheet:
 * - Visible strictly on Sports routes (/football, /sports, /live)
 * - 0 items: flat royal-blue pill `[ticket 0] [^]`
 * - 1+ items: flat royal-blue pill `[ticket N] [white odds pill] [^]`
 * - Smooth flying royal-blue dot from tapped odds button straight into the pill
 */
export function MobileBetSlipSheet() {
  const pathname = usePathname();
  const { items, totalOdds, mobileOpen, setMobileOpen, flyDot } = useBetSlip();
  const [dotFlying, setDotFlying] = useState(false);
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);

  useEffect(() => {
    if (mobileOpen) {
      setSheetMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setSheetVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setSheetVisible(false);
    const timer = window.setTimeout(() => setSheetMounted(false), 280);
    return () => window.clearTimeout(timer);
  }, [mobileOpen]);

  useEffect(() => {
    if (!flyDot) {
      setDotFlying(false);
      return;
    }
    const raf = requestAnimationFrame(() => setDotFlying(true));
    return () => cancelAnimationFrame(raf);
  }, [flyDot]);

  const isSportsTab =
    pathname.startsWith("/football") ||
    pathname.startsWith("/sports") ||
    pathname.startsWith("/live");

  if (!isSportsTab) return null;

  const targetX = typeof window !== "undefined" ? window.innerWidth / 2 : 180;
  const targetY = typeof window !== "undefined" ? window.innerHeight - 92 : 680;

  return (
    <div className="xl:hidden">
      {/* Flying Royal-Blue Dot Animation when adding an outcome */}
      {flyDot && !mobileOpen && (
        <span
          key={flyDot.id}
          aria-hidden="true"
          style={{
            left: dotFlying ? targetX : flyDot.x,
            top: dotFlying ? targetY : flyDot.y,
            transform: dotFlying
              ? "translate(-50%, -50%) scale(0.45)"
              : "translate(-50%, -50%) scale(1)",
            opacity: dotFlying ? 0.35 : 1,
          }}
          className="pointer-events-none fixed z-50 h-4 w-4 rounded-full bg-[#0075FF] transition-all duration-350 ease-out"
        />
      )}

      {/* Floating Bottom Betslip Pill (zero shadow on blue button) */}
      {!mobileOpen && (
        <div className="pointer-events-none fixed right-0 bottom-[72px] left-0 z-40 flex justify-center">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Betslip"
            className="pointer-events-auto inline-flex h-[40px] items-center gap-2 rounded-xl bg-[#0075FF] px-3 text-white transition-transform duration-150 hover:bg-[#1A88FF] active:scale-95"
          >
            <TicketBadgeIcon count={items.length} />
            {items.length > 0 && (
              <span className="rounded-md bg-white px-2 py-0.5 text-[13px] font-bold text-black tabular-nums">
                {formatOdds(totalOdds)}
              </span>
            )}
            <ChevronUp className="h-4 w-4 text-white" />
          </button>
        </div>
      )}

      {/* Flush Mobile Betslip Bottom Sheet with Smooth Slide-Up / Slide-Down */}
      {sheetMounted && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className={`fixed inset-0 bg-black/70 backdrop-blur-[1px] transition-opacity duration-250 ease-out ${
              sheetVisible ? "opacity-100" : "opacity-0"
            }`}
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={`relative z-10 max-h-[86vh] w-full max-w-lg self-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
              sheetVisible ? "translate-y-0" : "translate-y-full"
            }`}
          >
            <BetSlipContent onClose={() => setMobileOpen(false)} isMobileSheet />
          </div>
        </div>
      )}
    </div>
  );
}
