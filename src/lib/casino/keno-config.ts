export type KenoRisk = "low" | "medium" | "high";

export const KENO_TOTAL_CELLS = 40;
export const KENO_DRAW_COUNT = 10;
export const KENO_MAX_PICKS = 10;

export const KENO_RISK_OPTIONS: Array<{ value: KenoRisk; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

/**
 * Multiplier tables indexed by [risk][picksCount][hits].
 * Low-risk tables match the 1win Keno mobile gameplay reference exactly.
 */
const KENO_MULTIPLIERS: Record<KenoRisk, Record<number, number[]>> = {
  low: {
    1: [0.65, 1.8],
    2: [0, 1.9, 3.6],
    3: [0, 1.1, 1.2, 23.85],
    4: [0, 0, 2.05, 7.7, 85],
    5: [0, 0, 1.45, 4, 12, 270],
    6: [0, 0, 1.1, 1.5, 3, 12, 400],
    7: [0, 0, 1.1, 1.4, 2.1, 4, 24, 500],
    8: [0, 0, 1, 1.1, 1.3, 1.85, 4, 35, 600],
    9: [0, 0, 1, 1.05, 1.25, 1.7, 3.5, 15, 80, 750],
    10: [0, 0, 1, 1.05, 1.2, 1.6, 3, 10, 50, 200, 1000],
  },
  medium: {
    1: [0.4, 2.75],
    2: [0, 1.8, 5.1],
    3: [0, 0, 2.8, 50],
    4: [0, 0, 1.7, 10, 100],
    5: [0, 0, 1.4, 4, 14, 390],
    6: [0, 0, 0, 3, 9, 180, 710],
    7: [0, 0, 0, 2, 7, 30, 400, 800],
    8: [0, 0, 0, 2, 4, 11, 67, 400, 900],
    9: [0, 0, 0, 2, 2.5, 5, 15, 100, 500, 1000],
    10: [0, 0, 0, 1.6, 2, 4, 7, 26, 100, 500, 1000],
  },
  high: {
    1: [0, 3.96],
    2: [0, 0, 17.1],
    3: [0, 0, 0, 81.5],
    4: [0, 0, 0, 10, 259],
    5: [0, 0, 0, 4.5, 48, 450],
    6: [0, 0, 0, 0, 11, 350, 710],
    7: [0, 0, 0, 0, 7, 90, 400, 800],
    8: [0, 0, 0, 0, 5, 20, 270, 600, 900],
    9: [0, 0, 0, 0, 4, 11, 56, 500, 800, 1000],
    10: [0, 0, 0, 0, 3.5, 8, 13, 63, 500, 800, 1000],
  },
};

export function getKenoMultipliers(risk: KenoRisk, picksCount: number): number[] {
  const clamped = Math.max(1, Math.min(KENO_MAX_PICKS, Math.round(picksCount)));
  return KENO_MULTIPLIERS[risk]?.[clamped] ?? KENO_MULTIPLIERS.low[clamped];
}

export function formatKenoMultiplier(mult: number): string {
  if (mult >= 100) return `x${mult.toFixed(0)}`;
  return `x${mult.toFixed(2)}`;
}

export function formatKenoToastMultiplier(mult: number): string {
  if (Number.isInteger(mult)) return `x${mult}`;
  const trimmed = mult.toFixed(2).replace(/0$/, "");
  return `x${trimmed}`;
}
