import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type SupportedCurrency = "TZS" | "KES" | "UGX";

export function normalizeCurrency(code?: string | null): SupportedCurrency {
  const upper = (code || "TZS").toUpperCase();
  if (upper === "KES" || upper === "KSH") return "KES";
  if (upper === "UGX" || upper === "USH") return "UGX";
  return "TZS";
}

export function getCurrencyShortBadge(currency?: string | null): string {
  const curr = normalizeCurrency(currency);
  if (curr === "KES") return "KSh";
  if (curr === "UGX") return "USh";
  return "TSh";
}

export function getCurrencyPrefix(currency?: string | null): string {
  const curr = normalizeCurrency(currency);
  if (curr === "KES") return "KSh";
  if (curr === "UGX") return "UGX";
  return "TZS";
}

export function formatMoney(
  amount: number | string,
  currency: string | null | undefined = "TZS",
  compact = false
): string {
  const curr = normalizeCurrency(currency);
  const prefix = getCurrencyPrefix(curr);
  const value = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(value)) return `${prefix} 0`;

  if (compact && Math.abs(value) >= 1_000_000) {
    return `${prefix} ${(value / 1_000_000).toFixed(2)}M`;
  }

  return `${prefix} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export function formatTZS(amount: number | string, compact = false): string {
  return formatMoney(amount, "TZS", compact);
}

export function formatOdds(odds: number | string): string {
  const value = typeof odds === "string" ? parseFloat(odds) : odds;
  if (!Number.isFinite(value)) return "1.00";
  return value.toFixed(2);
}

export function formatEATDateTime(iso: string | Date, locale: "en" | "sw" = "en"): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    timeZone: "Africa/Dar_es_Salaam",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatEATTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-TZ", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function roundOdds(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

/**
 * Sanitizes an East Africa (TZ/KE/UG) local mobile number input to strictly 9 digits.
 * Strips non-digits, optional pasted country dial code (+255/254/256), and leading zeros.
 */
export function sanitizeEastAfricaLocalPhone(raw: string, dial: string): string {
  const dialDigits = dial.replace(/[^0-9]/g, "");
  let digits = raw.replace(/[^0-9]/g, "");
  if (dialDigits && digits.startsWith(dialDigits) && digits.length > 9) {
    digits = digits.slice(dialDigits.length);
  }
  digits = digits.replace(/^0+/, "");
  return digits.slice(0, 9);
}

export const BETTING_WINNINGS_TAX_RATE = 0.1;

export interface BettingTaxConfig {
  country: "TZ" | "KE" | "UG";
  authority: "TRA Tax" | "KRA Tax" | "URA Tax";
  label: string;
  rate: number;
}

export function getBettingTaxConfig(currency?: string | null): BettingTaxConfig {
  const curr = normalizeCurrency(currency);
  if (curr === "KES") {
    return { country: "KE", authority: "KRA Tax", label: "KRA Tax (10%)", rate: BETTING_WINNINGS_TAX_RATE };
  }
  if (curr === "UGX") {
    return { country: "UG", authority: "URA Tax", label: "URA Tax (10%)", rate: BETTING_WINNINGS_TAX_RATE };
  }
  return { country: "TZ", authority: "TRA Tax", label: "TRA Tax (10%)", rate: BETTING_WINNINGS_TAX_RATE };
}

/**
 * Computes East Africa 10% withholding tax on net football bet winnings (grossReturn - stake).
 * Never taxes returned stake or void refunds.
 */
export function calculateWinningTax(
  stake: number,
  grossReturn: number,
  currency?: string | null
): {
  grossReturn: number;
  netWinnings: number;
  taxAmount: number;
  netPayout: number;
} & BettingTaxConfig {
  const cfg = getBettingTaxConfig(currency);
  const safeStake = Math.max(0, Number.isFinite(stake) ? stake : 0);
  const safeGross = Math.max(0, Number.isFinite(grossReturn) ? grossReturn : 0);
  const netWinnings = Math.max(0, roundMoney(safeGross - safeStake));
  const taxAmount = roundMoney(netWinnings * cfg.rate);
  const netPayout = roundMoney(Math.max(0, safeGross - taxAmount));
  return {
    ...cfg,
    grossReturn: roundMoney(safeGross),
    netWinnings,
    taxAmount,
    netPayout,
  };
}
