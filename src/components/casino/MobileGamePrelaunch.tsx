"use client";

import React from "react";
import { Bookmark, Check, ChevronDown, ChevronLeft, Share2 } from "lucide-react";
import { cn, getCurrencyShortBadge } from "@/lib/utils";

export interface MobileGamePrelaunchProps {
  title: string;
  provider?: string;
  coverSrc: string;
  currency: string;
  fullscreen: boolean;
  isFavorite: boolean;
  copiedShare: boolean;
  onBack: () => void;
  onShare: () => void;
  onToggleFavorite?: () => void;
  onToggleFullscreen: () => void;
  onPlayReal: () => void;
  onPlayDemo: () => void;
}

/**
 * Exact 1win Mobile Game Pre-Launch Screen:
 * Renders inline between the real top app header (1win + Balance + Wallet + Bell)
 * and bottom nav bar (Menu | Home | Casino | Free money | Sports):
 * - Top row: < Back | Share + Bookmark
 * - Center: Radial-masked draft grid behind portrait cover artwork + Title + "1W 1win Games"
 * - Settings card: Game balance currency (TSh TZS v), Fullscreen mode toggle,
 *   side-by-side white [Play] and petrol [Demo mode] buttons.
 */
export function MobileGamePrelaunch({
  title,
  provider = "1win Games",
  coverSrc,
  currency,
  fullscreen,
  isFavorite,
  copiedShare,
  onBack,
  onShare,
  onToggleFavorite,
  onToggleFullscreen,
  onPlayReal,
  onPlayDemo,
}: MobileGamePrelaunchProps) {
  return (
    <div className="relative flex min-h-[calc(100dvh-132px)] flex-col overflow-hidden bg-[#081922] pb-4 text-white lg:hidden">
      {/* Top Action Row: < Back | Share & Bookmark */}
      <div className="relative z-10 flex items-center justify-between pt-1 pb-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-[15px] font-medium text-white transition hover:text-[#38BDF8]"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onShare}
            aria-label={`Share ${title}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] transition hover:bg-[#173B4F]"
          >
            {copiedShare ? (
              <Check className="h-4 w-4 text-[#1ED760]" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={`Bookmark ${title}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#CBE0EC] transition hover:bg-[#173B4F]"
            >
              <Bookmark
                className={cn(
                  "h-4 w-4",
                  isFavorite ? "fill-white text-white" : "fill-current"
                )}
              />
            </button>
          )}
        </div>
      </div>

      {/* Center Portrait Cover + Radial Draft Grid + Title + Controls Card */}
      <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col items-center justify-center pt-2 pb-4">
        <div className="relative flex flex-col items-center">
          {/* Radial-masked subtle blueprint/draft grid behind portrait card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[340px] w-[380px] -translate-x-1/2 -translate-y-1/2"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(164, 198, 222, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(164, 198, 222, 0.14) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              backgroundPosition: "center center",
              maskImage:
                "radial-gradient(ellipse 52% 52% at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 78%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 52% 52% at 50% 48%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 78%)",
            }}
          />

          <div className="aspect-[3/4.05] w-[124px] overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/15">
            <img
              src={coverSrc}
              alt={title}
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <h2 className="mt-4 text-[22px] font-bold tracking-tight text-white">
          {title}
        </h2>
        <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#CFE0EA]">
          <span className="text-[11px] font-black italic tracking-tighter text-white">
            1W
          </span>
          <span>{provider}</span>
        </p>

        {/* Settings & Launch Card */}
        <div className="mt-5 w-full rounded-2xl bg-[#0F2A3A] p-4 ring-1 ring-white/[0.06]">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5 text-[14px]">
            <span className="font-medium text-[#CFE0EA]">
              Game balance currency
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FACC15] text-[9px] font-black text-[#081922]">
                {getCurrencyShortBadge(currency)}
              </span>
              <span>{currency}</span>
              <ChevronDown className="h-4 w-4 text-[#8FA9B9]" />
            </span>
          </div>

          <div className="flex items-center justify-between py-3.5 text-[14px]">
            <span className="font-medium text-[#CFE0EA]">Fullscreen mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={fullscreen}
              onClick={onToggleFullscreen}
              className={cn(
                "relative inline-flex h-7 w-12 items-center rounded-full transition",
                fullscreen ? "bg-[#0075FF]" : "bg-[#1C3D50]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-5 w-5 rounded-full bg-white transition-transform",
                  fullscreen ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onPlayReal}
              className="h-[46px] rounded-xl bg-white text-[14.5px] font-semibold text-[#081922] transition hover:bg-slate-100 active:scale-[0.98]"
            >
              Play
            </button>
            <button
              type="button"
              onClick={onPlayDemo}
              className="h-[46px] rounded-xl bg-[#1A3C4F] text-[14.5px] font-semibold text-white transition hover:bg-[#234E66] active:scale-[0.98]"
            >
              Demo mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
