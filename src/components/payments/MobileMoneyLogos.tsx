"use client";

import React from "react";
import type { EastAfricaCountryCode, SnippeMobileNetwork } from "@/lib/payments/snippe";
import { cn } from "@/lib/utils";

export function EastAfricaFlagSvg({
  country,
  className,
}: {
  country: EastAfricaCountryCode;
  className?: string;
}) {
  if (country === "TZ") {
    return (
      <svg
        viewBox="0 0 24 16"
        className={cn("h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/20", className)}
        aria-label="Tanzania"
      >
        <rect width="24" height="16" fill="#1EB53A" />
        <polygon points="0,16 24,0 24,16" fill="#00A3DD" />
        <line x1="-2" y1="17" x2="26" y2="-1" stroke="#FCD116" strokeWidth="5.8" />
        <line x1="-2" y1="17" x2="26" y2="-1" stroke="#000000" strokeWidth="3.8" />
      </svg>
    );
  }
  if (country === "KE") {
    return (
      <svg
        viewBox="0 0 24 16"
        className={cn("h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/20", className)}
        aria-label="Kenya"
      >
        <rect width="24" height="5" y="0" fill="#000000" />
        <rect width="24" height="1" y="5" fill="#FFFFFF" />
        <rect width="24" height="4" y="6" fill="#BB0000" />
        <rect width="24" height="1" y="10" fill="#FFFFFF" />
        <rect width="24" height="5" y="11" fill="#006600" />
        <ellipse cx="12" cy="8" rx="2.2" ry="3.8" fill="#BB0000" stroke="#FFFFFF" strokeWidth="0.6" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 16"
      className={cn("h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/20", className)}
      aria-label="Uganda"
    >
      <rect width="24" height="2.67" y="0" fill="#000000" />
      <rect width="24" height="2.67" y="2.67" fill="#FCDC04" />
      <rect width="24" height="2.67" y="5.34" fill="#D90000" />
      <rect width="24" height="2.67" y="8" fill="#000000" />
      <rect width="24" height="2.67" y="10.67" fill="#FCDC04" />
      <rect width="24" height="2.67" y="13.34" fill="#D90000" />
      <circle cx="12" cy="8" r="2.6" fill="#FFFFFF" />
      <circle cx="12" cy="8" r="1.2" fill="#D90000" />
    </svg>
  );
}

/**
 * Crisp retina SVG Mobile Money Network Brand Badges for Tanzania, Kenya & Uganda.
 */
export function MobileMoneyLogo({
  network,
  className,
}: {
  network: SnippeMobileNetwork;
  className?: string;
}) {
  // Vodacom M-Pesa Tanzania
  if (network === "mpesa") {
    return (
      <svg
        viewBox="0 0 72 36"
        className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
        aria-label="Vodacom M-Pesa"
      >
        <rect width="72" height="36" rx="7" fill="#E60000" />
        <rect x="0" y="28" width="72" height="8" rx="2" fill="#00A651" />
        <circle cx="14" cy="14" r="7" fill="#FFFFFF" />
        <path d="M14.5 9.5 C12 9.5 10.5 11.5 10.5 13.8 C10.5 16.5 12.6 18.2 15 17.8 C13.8 18.8 12.2 18.8 11.5 18.4" stroke="#E60000" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <circle cx="15.2" cy="12.5" r="2.1" fill="#E60000" />
        <text
          x="45"
          y="18.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="11.5"
          letterSpacing="-0.03em"
        >
          M-PESA
        </text>
        <text
          x="36"
          y="34.2"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="800"
          fontSize="5.8"
          letterSpacing="0.06em"
        >
          VODACOM TZ
        </text>
      </svg>
    );
  }

  // Safaricom M-Pesa Kenya
  if (network === "mpesa_ke") {
    return (
      <svg
        viewBox="0 0 72 36"
        className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
        aria-label="Safaricom M-Pesa Kenya"
      >
        <rect width="72" height="36" rx="7" fill="#00A651" />
        <rect x="0" y="28" width="72" height="8" rx="2" fill="#E60000" />
        <rect x="7" y="7" width="11" height="16" rx="2.5" fill="#FFFFFF" />
        <rect x="9" y="10" width="7" height="8" rx="1" fill="#00A651" />
        <text
          x="44"
          y="18.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="11.5"
          letterSpacing="-0.03em"
        >
          M-PESA
        </text>
        <text
          x="36"
          y="34.2"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="800"
          fontSize="5.6"
          letterSpacing="0.06em"
        >
          SAFARICOM KE
        </text>
      </svg>
    );
  }

  // Airtel Money (Tanzania, Kenya, Uganda)
  if (
    network === "airtel_money" ||
    network === "airtel_money_ke" ||
    network === "airtel_money_ug"
  ) {
    const tag = network === "airtel_money_ke" ? "KENYA" : network === "airtel_money_ug" ? "UGANDA" : "MONEY";
    return (
      <svg
        viewBox="0 0 72 36"
        className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
        aria-label="Airtel Money"
      >
        <rect width="72" height="36" rx="7" fill="#E40000" />
        {/* Iconic Airtel sweeping curve */}
        <path
          d="M12 20 C10 12, 22 6, 25 13 C27 18, 17 21, 15 16.5 C14 14, 19 12, 20 14.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
        <text
          x="47"
          y="17.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="12.5"
          letterSpacing="-0.03em"
        >
          airtel
        </text>
        <text
          x="47"
          y="27"
          textAnchor="middle"
          fill="#FFE4E4"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="800"
          fontSize="6.5"
          letterSpacing="0.08em"
        >
          {tag}
        </text>
      </svg>
    );
  }

  // Mixx by Yas (Tanzania — formerly Tigo Pesa)
  if (network === "mixx_by_yas") {
    return (
      <svg
        viewBox="0 0 72 36"
        className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
        aria-label="Mixx by Yas"
      >
        <rect width="72" height="36" rx="7" fill="#FFD100" />
        <rect x="0" y="26" width="72" height="10" rx="2" fill="#002D72" />
        <text
          x="36"
          y="20"
          textAnchor="middle"
          fill="#002D72"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="16"
          letterSpacing="-0.04em"
        >
          mixx
        </text>
        <text
          x="36"
          y="33.5"
          textAnchor="middle"
          fill="#FFD100"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="6.5"
          letterSpacing="0.1em"
        >
          BY YAS · TIGO
        </text>
      </svg>
    );
  }

  // HaloPesa (Halotel Tanzania)
  if (network === "halopesa") {
    return (
      <svg
        viewBox="0 0 72 36"
        className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
        aria-label="HaloPesa"
      >
        <rect width="72" height="36" rx="7" fill="#FF6600" />
        <path
          d="M10 15 A7 7 0 0 1 22 11"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
        <text
          x="36"
          y="20.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="12.5"
          letterSpacing="-0.03em"
        >
          HaloPesa
        </text>
        <text
          x="36"
          y="30.5"
          textAnchor="middle"
          fill="#FFF0E0"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="800"
          fontSize="6"
          letterSpacing="0.08em"
        >
          HALOTEL TZ
        </text>
      </svg>
    );
  }

  // MTN MoMo Uganda
  return (
    <svg
      viewBox="0 0 72 36"
      className={cn("h-8 w-14 shrink-0 rounded-lg shadow-xs", className)}
      aria-label="MTN MoMo Uganda"
    >
      <rect width="72" height="36" rx="7" fill="#FFCC00" />
      <rect x="6" y="5" width="60" height="26" rx="13" fill="#004F71" />
      <text
        x="36"
        y="19.5"
        textAnchor="middle"
        fill="#FFCC00"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="900"
        fontSize="12.5"
        letterSpacing="-0.02em"
      >
        MoMo
      </text>
      <text
        x="36"
        y="27.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="800"
        fontSize="5.6"
        letterSpacing="0.1em"
      >
        MTN UGANDA
      </text>
    </svg>
  );
}

/**
 * Transparent-background brand marks designed to sit directly inside dark petrol-blue
 * Deposit method cards (matching the 1win Fiat Deposit sheet).
 */
export function MobileMoneyCardLogo({
  network,
  className,
}: {
  network: SnippeMobileNetwork;
  className?: string;
}) {
  // Vodacom M-Pesa Tanzania
  if (network === "mpesa") {
    return (
      <svg
        viewBox="0 0 132 36"
        className={cn("h-8 w-auto shrink-0", className)}
        aria-label="Vodacom M-Pesa"
      >
        {/* Red Vodacom speech-mark circle */}
        <circle cx="17" cy="18" r="14" fill="#E60000" />
        <circle cx="17" cy="18" r="7.5" fill="#123142" />
        <path
          d="M19.5 7.5 C23.5 9.5 25 14 23.5 18.5 C22 22.5 18 24.5 14 24.5"
          stroke="#E60000"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Vertical divider */}
        <line x1="39" y1="6" x2="39" y2="30" stroke="#7A2228" strokeWidth="1.2" />
        {/* M-Pesa phone & wordmark */}
        <rect x="52" y="4" width="12" height="19" rx="2.5" fill="#E60000" />
        <rect x="54.2" y="6.8" width="7.6" height="10.2" rx="1" fill="#123142" />
        <path d="M51 14 L67 10 L65 15 L52 17 Z" fill="#1ED760" />
        <text
          x="58"
          y="32"
          textAnchor="middle"
          fill="#E60000"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="9.5"
          letterSpacing="-0.02em"
        >
          m-pesa
        </text>
      </svg>
    );
  }

  // Mixx by Yas (Tanzania)
  if (network === "mixx_by_yas") {
    return (
      <svg
        viewBox="0 0 110 36"
        className={cn("h-8 w-auto shrink-0", className)}
        aria-label="Mixx by Yas"
      >
        <ellipse cx="44" cy="18" rx="34" ry="15" fill="#003893" />
        <text
          x="42"
          y="23"
          textAnchor="middle"
          fill="#FFD100"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="16"
          letterSpacing="-0.03em"
        >
          Mixx
        </text>
        <circle cx="71" cy="25" r="7.5" fill="#FFD100" />
        <text
          x="71"
          y="27.2"
          textAnchor="middle"
          fill="#002D72"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="5.4"
        >
          Yas
        </text>
      </svg>
    );
  }

  // Airtel (TZ / KE / UG)
  if (
    network === "airtel_money" ||
    network === "airtel_money_ke" ||
    network === "airtel_money_ug"
  ) {
    return (
      <svg
        viewBox="0 0 120 36"
        className={cn("h-8 w-auto shrink-0", className)}
        aria-label="Airtel"
      >
        <path
          d="M12 24 C8 13, 24 4, 29 14 C32 21, 19 25, 16 19 C14.5 15.8, 21.5 13, 23 16.5"
          stroke="#E40000"
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
        <text
          x="36"
          y="25"
          fill="#E40000"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="21"
          letterSpacing="-0.03em"
        >
          airtel
        </text>
      </svg>
    );
  }

  // HaloPesa (Tanzania)
  if (network === "halopesa") {
    return (
      <svg
        viewBox="0 0 144 36"
        className={cn("h-8 w-auto shrink-0", className)}
        aria-label="HaloPesa"
      >
        <text
          x="2"
          y="25"
          fill="#F9841A"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="22"
          letterSpacing="-0.04em"
        >
          hal
        </text>
        <circle cx="48" cy="18.5" r="8.5" stroke="#F9841A" strokeWidth="3" fill="none" />
        <circle cx="48" cy="18.5" r="3" fill="#F9841A" />
        <rect x="60" y="9" width="66" height="19" rx="3" fill="#F9841A" />
        <text
          x="93"
          y="24"
          textAnchor="middle"
          fill="#123142"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="19"
          letterSpacing="-0.03em"
        >
          pesa
        </text>
      </svg>
    );
  }

  // Safaricom M-Pesa Kenya
  if (network === "mpesa_ke") {
    return (
      <svg
        viewBox="0 0 132 36"
        className={cn("h-8 w-auto shrink-0", className)}
        aria-label="Safaricom M-Pesa"
      >
        <rect x="4" y="5" width="16" height="25" rx="3" fill="#16A34A" />
        <rect x="7" y="9" width="10" height="13" rx="1.2" fill="#123142" />
        <path d="M2 18 L24 13 L22 18 L3 21 Z" fill="#E60000" />
        <text
          x="30"
          y="24"
          fill="#22C55E"
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="900"
          fontSize="18"
          letterSpacing="-0.03em"
        >
          M-PESA
        </text>
      </svg>
    );
  }

  // MTN MoMo Uganda
  return (
    <svg
      viewBox="0 0 120 36"
      className={cn("h-8 w-auto shrink-0", className)}
      aria-label="MTN MoMo"
    >
      <rect x="2" y="5" width="44" height="26" rx="13" fill="#FFCC00" />
      <text
        x="24"
        y="22.5"
        textAnchor="middle"
        fill="#004F71"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="900"
        fontSize="12"
      >
        MTN
      </text>
      <text
        x="54"
        y="24"
        fill="#FFCC00"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="900"
        fontSize="17"
        letterSpacing="-0.02em"
      >
        MoMo
      </text>
    </svg>
  );
}
