import React from "react";
import { cn } from "@/lib/utils";

interface PageLoadingScreenProps {
  fading?: boolean;
  className?: string;
}

/**
 * Branded 1win petrol-navy skeleton loading screen:
 * - Desktop (lg+): Full-height docked left sidebar column + top header bar with 1win logo,
 *   wide nav pill skeleton, right balance/deposit/bell skeletons, and centered monochrome 1win watermark.
 * - Mobile (< lg): Top bar with 1win logo + right skeletons, centered 1win watermark, and 5-tab bottom dock.
 */
export function PageLoadingScreen({ fading = false, className }: PageLoadingScreenProps) {
  return (
    <div
      aria-label="Loading 1win"
      role="status"
      className={cn(
        "fixed inset-0 z-[95] flex bg-[#081C28] transition-opacity duration-300",
        fading ? "pointer-events-none opacity-0" : "opacity-100",
        className
      )}
    >
      {/* Desktop Full-Height Left Sidebar Panel */}
      <div
        aria-hidden="true"
        className="hidden h-full w-[240px] shrink-0 border-r border-white/[0.04] bg-[#0B2331] lg:block"
      />

      {/* Right Main Column (Full screen on mobile, beside sidebar on desktop) */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        {/* Top Header Skeleton */}
        <div className="flex h-16 w-full items-center justify-between gap-4 px-4 pt-2 lg:px-6 lg:pt-0">
          <div className="flex items-center gap-4">
            <img
              src="/brand/1win-logo.png"
              alt="1win"
              className="h-7 w-auto object-contain select-none sm:h-8"
            />
            {/* Desktop wide nav bar pill skeleton */}
            <div className="hidden h-9 w-[340px] animate-pulse rounded-xl bg-[#0F2F42] lg:block xl:w-[400px]" />
          </div>

          <div className="flex animate-pulse items-center gap-2.5">
            {/* Stacked balance/profile shimmer */}
            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-10 rounded-full bg-[#0F2F42]" />
                <div className="h-3.5 w-3.5 rounded-full bg-[#0F2F42]" />
              </div>
              <div className="h-3.5 w-20 rounded-full bg-[#0F2F42]" />
            </div>

            {/* Primary deposit/wallet pill skeleton */}
            <div className="h-9 w-24 rounded-xl bg-[#0F2F42] sm:w-28" />

            {/* Bell square skeleton */}
            <div className="h-9 w-9 rounded-xl bg-[#0F2F42]" />
          </div>
        </div>

        {/* Center Subtle Monochrome 1win Watermark */}
        <div className="flex flex-1 items-center justify-center px-6">
          <div
            aria-hidden="true"
            className="h-14 w-44 animate-pulse bg-[#0F3043] sm:h-16 sm:w-52"
            style={{
              WebkitMaskImage: "url('/brand/1win-logo.png')",
              maskImage: "url('/brand/1win-logo.png')",
              WebkitMaskSize: "contain",
              maskSize: "contain",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              maskPosition: "center",
            }}
          />
        </div>

        {/* Mobile-Only Bottom 5-Tab Navigation Skeleton Dock */}
        <div className="mx-auto grid w-full max-w-[540px] animate-pulse grid-cols-5 gap-2 px-4 pt-3 pb-6 lg:hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className="h-6 w-6 rounded-full bg-[#0F2F42]" />
              <div className="h-2.5 w-11 rounded-full bg-[#0F2F42]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
