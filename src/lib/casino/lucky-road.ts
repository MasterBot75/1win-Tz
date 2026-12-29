export type SupportedCurrency = "TZS" | "KES" | "UGX";
export type LuckyRoadDifficulty = "easy" | "medium" | "hard" | "hardcore";

export const LUCKY_ROAD_STEPS = 20;

export interface DifficultyConfig {
  key: LuckyRoadDifficulty;
  label: string;
  maxMultiplier: number;
  /** Per-step survival probability (RTP ~ 96%) */
  stepSurvivalProb: number;
  /** 20-step multiplier ladder */
  multipliers: number[];
}

export const LUCKY_ROAD_DIFFICULTIES: Record<LuckyRoadDifficulty, DifficultyConfig> = {
  easy: {
    key: "easy",
    label: "Easy",
    maxMultiplier: 25,
    stepSurvivalProb: 0.90,
    // Matches exact 1win Lucky Road Easy ladder from video: 1.01, 1.06, 1.12, 1.18, 1.24, 1.31, 1.37, 1.45 ... 25
    multipliers: [
      1.01, 1.06, 1.12, 1.18, 1.24, 1.31, 1.37, 1.45, 1.56, 1.72,
      1.95, 2.28, 2.75, 3.45, 4.45, 5.9, 8.1, 11.5, 16.8, 25.0,
    ],
  },
  medium: {
    key: "medium",
    label: "Medium",
    maxMultiplier: 50,
    stepSurvivalProb: 0.84,
    multipliers: [
      1.09, 1.24, 1.42, 1.64, 1.9, 2.22, 2.6, 3.08, 3.68, 4.45,
      5.45, 6.75, 8.45, 10.7, 13.8, 17.9, 23.5, 31.0, 40.5, 50.0,
    ],
  },
  hard: {
    key: "hard",
    label: "Hard",
    maxMultiplier: 100,
    stepSurvivalProb: 0.78,
    multipliers: [
      1.18, 1.45, 1.8, 2.25, 2.84, 3.6, 4.6, 5.9, 7.6, 9.85,
      12.8, 16.8, 22.0, 29.0, 38.5, 50.5, 64.0, 78.0, 90.0, 100.0,
    ],
  },
  hardcore: {
    key: "hardcore",
    label: "Hardcore",
    maxMultiplier: 1000,
    stepSurvivalProb: 0.68,
    multipliers: [
      1.35, 1.92, 2.76, 3.98, 5.8, 8.5, 12.6, 18.8, 28.5, 43.0,
      65.0, 98.0, 148.0, 220.0, 325.0, 460.0, 620.0, 780.0, 900.0, 1000.0,
    ],
  },
};

export const LUCKY_ROAD_STAKE_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; demoStart: number }
> = {
  TZS: { min: 500, max: 5_000_000, defaultStake: 1_300, demoStart: 100_000 },
  KES: { min: 25, max: 250_000, defaultStake: 50, demoStart: 5_000 },
  UGX: { min: 1_000, max: 7_000_000, defaultStake: 2_000, demoStart: 150_000 },
};

export function getLuckyRoadStepMultiplier(
  difficulty: LuckyRoadDifficulty,
  step: number
): number {
  const cfg = LUCKY_ROAD_DIFFICULTIES[difficulty] || LUCKY_ROAD_DIFFICULTIES.easy;
  if (step <= 0) return 1.0;
  return cfg.multipliers[Math.min(cfg.multipliers.length - 1, step - 1)];
}
