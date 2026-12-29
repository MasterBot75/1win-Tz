"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

interface DemoModePromptModalProps {
  /** True when the user is actively playing inside Demo mode */
  active: boolean;
  /** Called when the user taps "Play for money" */
  onSwitchToReal: () => void;
  /** Delay in ms before showing prompt (defaults to 90,000 ms = 1.5 minutes) */
  delayMs?: number;
}

/**
 * Exact 1win "You're in demo mode" bottom-sheet prompt shown after 1.5 minutes of demo play.
 */
export function DemoModePromptModal({
  active,
  onSwitchToReal,
  delayMs = 90_000,
}: DemoModePromptModalProps) {
  const [open, setOpen] = useState(false);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (!active) {
      setOpen(false);
      return;
    }
    const timer = setTimeout(() => {
      setOpen(true);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs, cycle]);

  if (!open || !active) return null;

  const handleStay = () => {
    setOpen(false);
    setCycle((c) => c + 1);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={handleStay}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border-t border-white/10 bg-[#0B222E] px-5 pt-5 pb-7 text-white shadow-2xl sm:rounded-2xl sm:border sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[18px] font-bold tracking-tight text-white">
            You&apos;re in demo mode
          </h3>
          <button
            type="button"
            onClick={handleStay}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AB3C4] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#CFE0EA]">
          To receive real winnings switch to &ldquo;Play for money&rdquo; mode
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onSwitchToReal();
            }}
            className="h-12 w-full rounded-xl bg-white text-[14.5px] font-bold text-[#081922] transition hover:bg-slate-100 active:scale-[0.99]"
          >
            Play for money
          </button>

          <button
            type="button"
            onClick={handleStay}
            className="h-12 w-full rounded-xl bg-[#1A3C4F] text-[14.5px] font-bold text-white transition hover:bg-[#224C63] active:scale-[0.99]"
          >
            Stay in demo
          </button>
        </div>
      </div>
    </div>
  );
}
