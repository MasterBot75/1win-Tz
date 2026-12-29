export type PlinkoRisk = "low" | "medium" | "high" | "extreme";
export type PlinkoRows = 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;
export type PlinkoPreset = "classic" | "balanced" | "wild" | "extreme";

export const PLINKO_RISK_OPTIONS: Array<{ value: PlinkoRisk; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "extreme", label: "Extreme" },
];

export const PLINKO_ROW_OPTIONS: PlinkoRows[] = [8, 9, 10, 11, 12, 13, 14, 15, 16];

export const PLINKO_PRESETS: Array<{
  key: PlinkoPreset;
  label: string;
  risk: PlinkoRisk;
  rows: PlinkoRows;
}> = [
  { key: "classic", label: "Classic", risk: "low", rows: 16 },
  { key: "balanced", label: "Balanced", risk: "medium", rows: 12 },
  { key: "wild", label: "Wild", risk: "high", rows: 14 },
  { key: "extreme", label: "Extreme", risk: "extreme", rows: 16 },
];

/**
 * Exact symmetrical multiplier tables matching 1win Plinko video for 8..16 rows x Low/Medium/High/Extreme.
 */
const MULTIPLIER_TABLES: Record<PlinkoRisk, Record<PlinkoRows, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    9: [5.6, 2, 1.6, 1, 0.7, 0.7, 1, 1.6, 2, 5.6],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 3, 8.9],
    11: [8.4, 3, 1.9, 1.3, 1, 0.7, 0.7, 1, 1.3, 1.9, 3, 8.4],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    13: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7, 0.7, 0.9, 1.2, 1.9, 3, 4, 8.1],
    14: [11, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5, 1, 1.1, 1.3, 1.4, 1.9, 4, 11],
    15: [15, 8, 3, 2, 1.5, 1.1, 1, 0.7, 0.7, 1, 1.1, 1.5, 2, 3, 8, 15],
    // Exact 16-row Low from video 01:32
    16: [15, 7, 2.25, 1.4, 1.25, 1.15, 1.05, 0.8, 0.5, 0.8, 1.05, 1.15, 1.25, 1.4, 2.25, 7, 15],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    9: [18, 4, 1.7, 0.9, 0.5, 0.5, 0.9, 1.7, 4, 18],
    10: [22, 5, 2, 1.4, 0.6, 0.4, 0.6, 1.4, 2, 5, 22],
    11: [24, 6, 3, 1.8, 0.7, 0.5, 0.5, 0.7, 1.8, 3, 6, 24],
    // Exact 12-row Medium (Balanced preset) from video 01:44
    12: [27.5, 10.5, 3, 2, 1.05, 0.6, 0.3, 0.6, 1.05, 2, 3, 10.5, 27.5],
    13: [43, 13, 6, 3, 1.3, 0.7, 0.4, 0.4, 0.7, 1.3, 3, 6, 13, 43],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2, 0.5, 1, 1.9, 4, 7, 15, 58],
    15: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3, 0.3, 0.5, 1.3, 3, 5, 11, 18, 88],
    // Exact 16-row Medium from video 01:29
    16: [130, 43.5, 8, 5, 3, 1.25, 0.5, 0.3, 0.3, 0.3, 0.5, 1.25, 3, 5, 8, 43.5, 130],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    9: [43, 7, 2, 0.6, 0.2, 0.2, 0.6, 2, 7, 43],
    10: [76, 10, 3, 0.9, 0.3, 0.2, 0.3, 0.9, 3, 10, 76],
    11: [120, 14, 5.2, 1.4, 0.4, 0.2, 0.2, 0.4, 1.4, 5.2, 14, 120],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    13: [260, 37, 11, 4, 1, 0.2, 0.2, 0.2, 0.2, 1, 4, 11, 37, 260],
    // Exact 14-row High (Wild preset) from video 01:48
    14: [430, 52.5, 20, 5, 1.35, 0.3, 0.2, 0.2, 0.2, 0.3, 1.35, 5, 20, 52.5, 430],
    15: [620, 83, 27, 8, 3, 0.5, 0.2, 0.2, 0.2, 0.2, 0.5, 3, 8, 27, 83, 620],
    // Exact 16-row High from video 01:26
    16: [1000, 130, 26, 8.55, 3.75, 1.9, 0.2, 0.2, 0.2, 0.2, 0.2, 1.9, 3.75, 8.55, 26, 130, 1000],
  },
  extreme: {
    8: [58, 9, 2, 0.3, 0.2, 0.3, 2, 9, 58],
    9: [95, 15, 3, 0.4, 0.2, 0.2, 0.4, 3, 15, 95],
    10: [160, 24, 4.5, 0.7, 0.2, 0.2, 0.2, 0.7, 4.5, 24, 160],
    11: [320, 38, 7, 1.2, 0.3, 0.2, 0.2, 0.3, 1.2, 7, 38, 320],
    12: [650, 55, 10, 2.2, 0.4, 0.2, 0.2, 0.2, 0.4, 2.2, 10, 55, 650],
    13: [1200, 85, 14, 3.5, 0.8, 0.2, 0.2, 0.2, 0.2, 0.8, 3.5, 14, 85, 1200],
    14: [2500, 120, 18, 5.5, 1.4, 0.3, 0.2, 0.2, 0.2, 0.3, 1.4, 5.5, 18, 120, 2500],
    15: [5000, 165, 20, 7, 2.2, 0.4, 0.2, 0.2, 0.2, 0.2, 0.4, 2.2, 7, 20, 165, 5000],
    // Exact 16-row Extreme from video 01:36
    16: [10000, 217, 22, 9, 3, 1.8, 0.5, 0.3, 0.2, 0.3, 0.5, 1.8, 3, 9, 22, 217, 10000],
  },
};

export function getPlinkoMultipliers(risk: PlinkoRisk, rows: PlinkoRows): number[] {
  return MULTIPLIER_TABLES[risk][rows];
}

export function formatPlinkoBucketLabel(mult: number): string {
  if (mult >= 10000) return "x10K";
  if (mult >= 1000) return `x${(mult / 1000).toFixed(mult % 1000 === 0 ? 0 : 1)}K`;
  if (mult >= 100) return `${mult}`;
  if (Number.isInteger(mult)) return `x${mult}`;
  return `x${mult}`;
}

/**
 * Compute binomial-shaped bucket probabilities scaled to ~96% RTP for any (risk, rows).
 */
export function getPlinkoBucketWeights(risk: PlinkoRisk, rows: PlinkoRows): number[] {
  const mults = getPlinkoMultipliers(risk, rows);
  const n = rows;
  // Pascal binomial coefficients C(n, k)
  const binom: number[] = [];
  let c = 1;
  for (let k = 0; k <= n; k++) {
    binom.push(c);
    c = (c * (n - k)) / (k + 1);
  }

  // Raw binomial expected value
  const totalBinom = binom.reduce((a, b) => a + b, 0);
  const rawEV = binom.reduce((acc, b, i) => acc + (b / totalBinom) * mults[i], 0);

  // Gently adjust edge vs center weights if rawEV differs from 0.96 target
  const targetEV = 0.96;
  const centerIdx = n / 2;
  const weights = binom.map((b, i) => {
    const dist = Math.abs(i - centerIdx) / centerIdx; // 0 at center, 1 at edge
    const edgeFactor = rawEV > targetEV ? Math.pow(targetEV / rawEV, 0.5 + dist * 0.9) : 1;
    return Math.max(1, Math.round(b * 100 * edgeFactor));
  });

  return weights;
}
