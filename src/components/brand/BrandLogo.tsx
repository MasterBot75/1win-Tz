"use client";

import React from "react";
import { useOptionalAuth } from "@/context/AuthContext";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "horizontal-dark" | "horizontal-light" | "compact" | "icon";
  country?: "TZ" | "KE" | "UG";
  className?: string;
}

/**
 * Original 1WIN brand wordmark dynamically paired with the logged-in user's
 * East Africa national flag (Kenya for KE, Uganda for UG, Tanzania default).
 */
export function BrandLogo({ variant = "horizontal-dark", country, className }: BrandLogoProps) {
  const auth = useOptionalAuth();
  const userCountry = auth?.user?.profile?.countryCode;
  const activeCountry: "TZ" | "KE" | "UG" =
    country ||
    (userCountry === "KE" || userCountry === "UG" || userCountry === "TZ"
      ? userCountry
      : "TZ");

  if (variant === "icon") {
    return (
      <img
        src="/brand/app-icon.svg?v=tzflag2"
        alt="1WIN"
        className={cn("h-9 w-9 select-none", className)}
      />
    );
  }

  const isLight = variant === "horizontal-light";
  const isCompact = variant === "compact";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 select-none",
        isCompact ? "h-7" : "h-9",
        className
      )}
    >
      {/* Bold Chunky 3D Forward-Italic 1win Wordmark */}
      <svg
        viewBox="0 0 118 42"
        className="h-full w-auto"
        fill="none"
        aria-label="1WIN"
      >
        <defs>
          <filter id="brand-3d-shadow" x="-8%" y="-8%" width="120%" height="125%">
            <feDropShadow
              dx="2"
              dy="2.5"
              stdDeviation="0"
              floodColor={isLight ? "#CBD5E1" : "#000000"}
              floodOpacity="0.85"
            />
          </filter>
        </defs>
        <text
          x="3"
          y="33"
          fill={isLight ? "#0B1220" : "#FFFFFF"}
          stroke={isLight ? "#0B1220" : "#040A10"}
          strokeWidth={isLight ? "0.8" : "2.4"}
          paintOrder="stroke fill"
          fontFamily="Inter, 'Segoe UI', Arial, sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="37"
          letterSpacing="-2"
          filter="url(#brand-3d-shadow)"
        >
          1win
        </text>
      </svg>

      {/* Dynamic Registered User National Flag (TZ / KE / UG) */}
      <EastAfricaFlagSvg
        country={activeCountry}
        className={cn(
          "shrink-0 rounded-[4px] shadow-sm ring-1",
          isLight ? "ring-slate-300" : "ring-white/25",
          isCompact ? "h-[16px] w-[23px]" : "h-[20px] w-[29px]"
        )}
      />
    </span>
  );
}
