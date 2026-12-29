export type SupportedCurrency = "TZS" | "KES" | "UGX";

export const MINES_GRID_SIZE = 25;
export const MINES_RTP = 0.94; // Matches exact 1win Mines Classic table (e.g. 3 traps: X1.22, X1.40, X1.62, max X2162.00)

export const TRAP_OPTIONS = [1, 3, 5, 7] as const;
export type TrapOption = (typeof TRAP_OPTIONS)[number];

export const MINES_1WIN_TRAP_OPTIONS = [2, 3, 5, 7] as const;
export type Mines1winTrapOption = (typeof MINES_1WIN_TRAP_OPTIONS)[number];

const ALL_SUPPORTED_TRAPS = [1, 2, 3, 5, 7] as const;

export const MINES_STAKE_CONFIG: Record<
  SupportedCurrency,
  { min: number; max: number; defaultStake: number; stepSmall: number; stepMid: number; stepLarge: number; demoStart: number }
> = {
  TZS: {
    min: 500,
    max: 5_000_000,
    defaultStake: 500,
    stepSmall: 500,
    stepMid: 1000,
    stepLarge: 5000,
    demoStart: 100_000,
  },
  KES: {
    min: 25,
    max: 250_000,
    defaultStake: 50,
    stepSmall: 25,
    stepMid: 50,
    stepLarge: 250,
    demoStart: 5_000,
  },
  UGX: {
    min: 1_000,
    max: 7_000_000,
    defaultStake: 1_000,
    stepSmall: 1_000,
    stepMid: 2_000,
    stepLarge: 10_000,
    demoStart: 150_000,
  },
};

/**
 * Exact multiplier for revealing `revealedCount` safe stars with `traps` mines on a 5x5 board.
 * Formula: floor(RTP * Π_{i=0..k-1} (25 - i) / (25 - traps - i) * 100) / 100
 */
export function getMinesMultiplier(traps: number, revealedCount: number): number {
  const safeTraps = (ALL_SUPPORTED_TRAPS as readonly number[]).includes(traps) ? traps : 3;
  const maxSafe = MINES_GRID_SIZE - safeTraps;
  const k = Math.max(0, Math.min(maxSafe, Math.floor(revealedCount)));
  if (k === 0) return 1.0;

  let probInverse = 1;
  for (let i = 0; i < k; i++) {
    probInverse *= (MINES_GRID_SIZE - i) / (maxSafe - i);
  }
  const raw = MINES_RTP * probInverse;
  return Math.floor(raw * 100) / 100;
}

/** Pre-computed multiplier ladder [step 1 .. maxSafe] for UI display */
export function getMinesMultiplierLadder(traps: number): number[] {
  const safeTraps = (ALL_SUPPORTED_TRAPS as readonly number[]).includes(traps) ? traps : 3;
  const maxSafe = MINES_GRID_SIZE - safeTraps;
  const ladder: number[] = [];
  for (let k = 1; k <= maxSafe; k++) {
    ladder.push(getMinesMultiplier(safeTraps, k));
  }
  return ladder;
}

export function getMaxMinesWin(stake: number, traps: number): number {
  const safeTraps = (ALL_SUPPORTED_TRAPS as readonly number[]).includes(traps) ? traps : 3;
  const maxSafe = MINES_GRID_SIZE - safeTraps;
  const maxMult = getMinesMultiplier(safeTraps, maxSafe);
  return Math.round(stake * maxMult * 100) / 100;
}

export function getNextStake(current: number, dir: -1 | 1, currency: SupportedCurrency): number {
  const cfg = MINES_STAKE_CONFIG[currency];
  let step = cfg.stepSmall;
  if (current >= cfg.stepLarge * 4 || (dir === 1 && current >= cfg.stepLarge * 2)) {
    step = cfg.stepLarge;
  } else if (current >= cfg.stepMid * 2) {
    step = cfg.stepMid;
  }
  const next = current + dir * step;
  return Math.max(cfg.min, Math.min(cfg.max, Math.round(next)));
}
