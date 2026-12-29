export type ManagerDatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_month"
  | "last_month"
  | "this_year"
  | "all"
  | "custom";

export interface DateWindow {
  preset: ManagerDatePreset;
  start: Date | null;
  end: Date | null;
  prevStart: Date | null;
  prevEnd: Date | null;
  label: string;
}

export function resolveDateWindow(
  presetRaw: string | null,
  customFrom?: string | null,
  customTo?: string | null
): DateWindow {
  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const endOfToday = new Date(startOfToday.getTime() + 86400_000 - 1);

  const preset = (presetRaw || "30d") as ManagerDatePreset;

  if (preset === "today") {
    const prevStart = new Date(startOfToday.getTime() - 86400_000);
    const prevEnd = new Date(startOfToday.getTime() - 1);
    return { preset, start: startOfToday, end: endOfToday, prevStart, prevEnd, label: "Today" };
  }

  if (preset === "yesterday") {
    const start = new Date(startOfToday.getTime() - 86400_000);
    const end = new Date(startOfToday.getTime() - 1);
    const prevStart = new Date(start.getTime() - 86400_000);
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end, prevStart, prevEnd, label: "Yesterday" };
  }

  if (preset === "7d") {
    const start = new Date(startOfToday.getTime() - 6 * 86400_000);
    const prevStart = new Date(start.getTime() - 7 * 86400_000);
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end: endOfToday, prevStart, prevEnd, label: "Last 7 Days" };
  }

  if (preset === "30d") {
    const start = new Date(startOfToday.getTime() - 29 * 86400_000);
    const prevStart = new Date(start.getTime() - 30 * 86400_000);
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end: endOfToday, prevStart, prevEnd, label: "Last 30 Days" };
  }

  if (preset === "this_month") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end: endOfToday, prevStart, prevEnd, label: "This Month" };
  }

  if (preset === "last_month") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1);
    const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end, prevStart, prevEnd, label: "Last Month" };
  }

  if (preset === "this_year") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const prevStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const prevEnd = new Date(start.getTime() - 1);
    return { preset, start, end: endOfToday, prevStart, prevEnd, label: "This Year" };
  }

  if (preset === "custom" && customFrom && customTo) {
    const start = new Date(customFrom);
    const end = new Date(customTo);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      end.setUTCHours(23, 59, 59, 999);
      const span = Math.max(86400_000, end.getTime() - start.getTime());
      const prevStart = new Date(start.getTime() - span);
      const prevEnd = new Date(start.getTime() - 1);
      return {
        preset: "custom",
        start,
        end,
        prevStart,
        prevEnd,
        label: `${customFrom} → ${customTo}`,
      };
    }
  }

  return { preset: "all", start: null, end: null, prevStart: null, prevEnd: null, label: "All Time" };
}

export function inWindow(dateVal: Date | string | null | undefined, start: Date | null, end: Date | null): boolean {
  if (!dateVal) return false;
  const t = new Date(dateVal).getTime();
  if (Number.isNaN(t)) return false;
  if (start && t < start.getTime()) return false;
  if (end && t > end.getTime()) return false;
  return true;
}

export function calcPctChange(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}
