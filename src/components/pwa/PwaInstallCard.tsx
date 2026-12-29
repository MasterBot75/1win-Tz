"use client";

import React from "react";
import { Check, ChevronRight, Download, Monitor } from "lucide-react";
import {
  getPlatformTitle,
  usePwaInstall,
  type DevicePlatform,
} from "@/components/pwa/PwaProvider";
import { cn } from "@/lib/utils";

function DeviceSilverBadge({
  platform,
  compact = false,
}: {
  platform: DevicePlatform;
  compact?: boolean;
}) {
  const sizeClass = compact ? "h-10 w-10 rounded-[8px]" : "h-11 w-11 rounded-[8px]";

  return (
    <span
      className={cn(
        "flex shrink-0 flex-col items-center justify-center bg-gradient-to-b from-[#C1CFD9] via-[#A9BAC7] to-[#8C9FAD] text-[#0A1E2A] shadow-inner ring-1 ring-white/25",
        sizeClass
      )}
    >
      {platform === "ios" ? (
        <span
          className={cn(
            "font-semibold tracking-tight text-[#0A1E2A] select-none",
            compact ? "text-[16px] leading-none" : "text-[18px] leading-none"
          )}
        >
          iOS
        </span>
      ) : platform === "android" ? (
        <span className="flex flex-col items-center justify-center leading-none">
          <svg
            viewBox="0 0 24 15"
            className={cn(compact ? "h-3.5 w-5" : "h-4 w-5.5")}
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M16.53 4.18l1.38-2.39a.42.42 0 0 0-.15-.57.42.42 0 0 0-.57.15l-1.41 2.45A8.95 8.95 0 0 0 12 3c-1.36 0-2.64.29-3.78.82L6.81 1.37a.42.42 0 0 0-.57-.15.42.42 0 0 0-.15.57l1.38 2.39C4.76 5.69 3 8.46 3 11.75c0 .14.11.25.25.25h17.5c.14 0 .25-.11.25-.25 0-3.29-1.76-6.06-4.47-7.57zM8.5 9.25a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8zm7 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8z" />
          </svg>
          <span
            className={cn(
              "mt-0.5 font-extrabold tracking-tight text-[#0A1E2A] select-none",
              compact ? "text-[7.5px]" : "text-[8.5px]"
            )}
          >
            android
          </span>
        </span>
      ) : platform === "windows" ? (
        <svg
          viewBox="0 0 24 24"
          className={cn(compact ? "h-4.5 w-4.5" : "h-5 w-5")}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M3 5.55L10.35 4.5v7.1H3V5.55zm0 12.9l7.35 1.05v-7.05H3v6zm8.25 1.18L21 21v-8.55h-9.75v7.18zm0-15.26v7.23H21V3l-9.75 1.37z" />
        </svg>
      ) : platform === "macos" ? (
        <span className="flex flex-col items-center justify-center leading-none">
          <Monitor className={cn(compact ? "h-4 w-4" : "h-4.5 w-4.5")} />
          <span className="mt-0.5 text-[7.5px] font-extrabold tracking-tight">
            macOS
          </span>
        </span>
      ) : (
        <Download className={cn(compact ? "h-4.5 w-4.5" : "h-5 w-5")} />
      )}
    </span>
  );
}

export function PwaInstallCard({
  compact = false,
  onAction,
  className,
}: {
  compact?: boolean;
  onAction?: () => void;
  className?: string;
}) {
  const { platform, isInstalled, installApp } = usePwaInstall();
  const title = getPlatformTitle(platform);

  return (
    <button
      type="button"
      onClick={() => void installApp(onAction)}
      className={cn(
        "group flex w-full items-center justify-between gap-3 rounded-[8px] bg-[#113144] text-left ring-1 ring-white/[0.07] transition hover:bg-[#163D54] active:scale-[0.99]",
        compact ? "p-2.5" : "px-3 py-3",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <DeviceSilverBadge platform={platform} compact={compact} />
        <div className="min-w-0">
          <p
            className={cn(
              "truncate font-bold text-white",
              compact ? "text-[12.5px] leading-tight" : "text-[13.5px] leading-snug"
            )}
          >
            {title}
          </p>
          <p
            className={cn(
              "mt-0.5 leading-snug",
              compact ? "text-[10.5px]" : "text-[11.5px]",
              isInstalled ? "font-semibold text-[#1ED760]" : "text-[#86A4B5]"
            )}
          >
            {isInstalled
              ? "Web app installed on this device"
              : "Install the web app for instant access"}
          </p>
        </div>
      </div>

      {isInstalled ? (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1ED760]/15 text-[#1ED760]">
          <Check className="h-3.5 w-3.5" />
        </span>
      ) : (
        <ChevronRight className="h-4 w-4 shrink-0 text-[#86A4B5] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
      )}
    </button>
  );
}
