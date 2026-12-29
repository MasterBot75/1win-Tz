"use client";

import React from "react";
import { useOptionalAuth } from "@/context/AuthContext";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "horizontal-dark" | "horizontal-light" | "compact" | "icon";
  country?: "TZ" | "KE" | "UG";
  hideFlag?: boolean;
  className?: string;
}

/**
 * 1win brand logo using the user-provided transparent PNG wordmark,
 * dynamically paired with the logged-in user's East Africa national flag
 * (Kenya for KE, Uganda for UG, Tanzania default) unless hideFlag is set.
 */
export function BrandLogo({
  variant = "horizontal-dark",
  country,
  hideFlag = false,
  className,
}: BrandLogoProps) {
  const auth = useOptionalAuth();
  const userCountry = auth?.user?.profile?.countryCode;
  const activeCountry: "TZ" | "KE" | "UG" =
    country ||
    (userCountry === "KE" || userCountry === "UG" || userCountry === "TZ"
      ? userCountry
      : "TZ");

  if (variant === "icon" || hideFlag) {
    return (
      <img
        src="/brand/1win-logo.png"
        alt="1win"
        className={cn(
          "w-auto object-contain select-none",
          variant === "compact" ? "h-7" : variant === "icon" ? "h-7" : "h-9",
          className
        )}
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
      <img
        src="/brand/1win-logo.png"
        alt="1win"
        className="h-full w-auto object-contain"
      />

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
