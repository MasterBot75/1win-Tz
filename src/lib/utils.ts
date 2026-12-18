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
