"use client";

import React from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Share2,
} from "lucide-react";
import { cn, getCurrencyShortBadge } from "@/lib/utils";

export interface DesktopGamePrelaunchProps {
  title: string;
  provider?: string;
  description: string;
  coverSrc: string;
  currency: string;
  isDemoMode: boolean;
  fullscreen: boolean;
  isFavorite: boolean;
  copiedShare: boolean;
  onBack: () => void;
  onToggleDemo: () => void;
  onShare: () => void;
  onToggleFavorite?: () => void;
  onToggleFullscreen: () => void;
  onPlayReal: () => void;
  onPlayDemo: () => void;
  hideDemoControls?: boolean;
}

/**
 * Exact 1win Desktop Game Start / Pre-Launch Theater:
 * - Top bar above canvas: [< Back] [Demo mode toggle] ... [Share] [Bookmark] [Fullscreen]
 * - Full-bleed blurred game cover artwork canvas with centered compact dark-navy Play / Demo card
 * - Below canvas: Cover art thumbnail + Title + "1W 1win Games" + short description
 */
export function DesktopGamePrelaunch({
  title,
  provider = "1win Games",
  description,
  coverSrc,
  currency,
  isDemoMode,
  fullscreen,
  isFavorite,
  copiedShare,
  onBack,
  onToggleDemo,
  onShare,
  onToggleFavorite,
  onToggleFullscreen,
  onPlayReal,
  onPlayDemo,
  hideDemoControls = false,
}: DesktopGamePrelaunchProps) {
  return (
    <div className="hidden w-full flex-col lg:flex">
      {/* Top Action Row above blurred canvas */}
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-[#102A39] px-3 text-[13px] font-semibold text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          {!hideDemoControls && (
            <button
              type="button"
              role="switch"
              aria-checked={isDemoMode}
              onClick={onToggleDemo}
              className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#D5E4EE] transition hover:text-white"
            >
              <span>Demo mode</span>
              <span
                className={cn(
                  "relative inline-flex h-6 w-11 items-center rounded-full transition",
                  isDemoMode ? "bg-[#0075FF]" : "bg-[#1A3B4E]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4.5 w-4.5 rounded-full bg-white transition-transform",
                    isDemoMode ? "translate-x-5.5" : "translate-x-1"
                  )}
                />
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onShare}
            aria-label={`Share ${title}`}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
          >
            {copiedShare ? (
              <Check className="h-4 w-4 text-[#1ED760]" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={`Bookmark ${title}`}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
          >
            <Bookmark className={cn("h-4 w-4", isFavorite && "fill-[#0075FF] text-[#0075FF]")} />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label="Toggle fullscreen"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#D5E4EE] transition hover:bg-[#16394D] hover:text-white"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Blurred Artwork Theater Canvas */}
      <div
        className={cn(
          "relative flex w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#0F2C41] ring-1 ring-white/[0.06]",
          fullscreen ? "h-[calc(100dvh-160px)]" : "h-[540px] xl:h-[580px]"
        )}
      >
        {/* Full-bleed blurred game artwork backdrop */}
        <img
          src={coverSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-55 blur-[52px] saturate-125"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 55% 65%, rgba(65, 118, 152, 0.25) 0%, rgba(11, 35, 53, 0.72) 75%)",
          }}
        />

        {/* Centered Compact Play / Demo Card */}
        <div className="relative z-10 w-[320px] rounded-[12px] bg-[#0B2332]/92 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-semibold text-white">Game balance currency</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FACC15] text-[8px] font-black text-[#081922]">
                {getCurrencyShortBadge(currency)}
              </span>
              <span>{currency}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8FA9B9]" />
            </span>
          </div>

          {hideDemoControls ? (
            <div className="mt-3.5">
              <button
                type="button"
                onClick={onPlayReal}
                className="h-[42px] w-full rounded-[8px] bg-white text-[13.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
              >
                Play
              </button>
            </div>
          ) : (
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onPlayReal}
                className="h-[40px] rounded-[8px] bg-white text-[13.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
              >
                Play
              </button>
              <button
                type="button"
                onClick={onPlayDemo}
                className="h-[40px] rounded-[8px] bg-[#1A3B4E] text-[13.5px] font-semibold text-white transition hover:bg-[#234E66] active:scale-[0.98]"
              >
                Demo mode
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Game Info Row (Thumbnail + Title + 1win Games + Description) */}
      {!fullscreen && (
        <div className="mt-4 flex items-start gap-4">
          <div className="aspect-[3/3.4] w-[108px] shrink-0 overflow-hidden rounded-[10px] ring-1 ring-white/10">
            <img src={coverSrc} alt={title} className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0 pt-0.5">
            <h1 className="text-[26px] leading-tight font-bold tracking-tight text-white">
              {title}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-[#9CB5C5]">
              <span className="font-black tracking-tighter text-white italic">1W</span>
              <span>{provider}</span>
            </p>
            <p className="mt-2 line-clamp-2 max-w-2xl text-[13px] leading-relaxed text-[#7F9CAC]">
              {description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
