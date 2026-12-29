export type TowersDifficulty = "easy" | "medium" | "hard" | "expert" | "master";
export type TowersCellState = "diamond" | "flame";

export const TOWERS_FLOORS = 9;
export const TOWERS_RTP = 0.96;

export interface TowersDifficultySpec {
  key: TowersDifficulty;
  label: string;
  cols: number;
  safePerRow: number;
  flamesPerRow: number;
  multipliers: number[];
}

function buildMultipliers(cols: number, safePerRow: number): number[] {
  const factor = cols / safePerRow;
  const out: number[] = [];
  for (let floor = 1; floor <= TOWERS_FLOORS; floor++) {
    const raw = TOWERS_RTP * Math.pow(factor, floor);
    out.push(Number(raw.toFixed(2)));
  }
  return out;
}

export const TOWERS_DIFFICULTIES: Record<TowersDifficulty, TowersDifficultySpec> = {
  easy: {
    key: "easy",
    label: "Easy",
    cols: 4,
    safePerRow: 3,
    flamesPerRow: 1,
    multipliers: [1.28, 1.71, 2.28, 3.03, 4.05, 5.39, 7.19, 9.59, 12.79],
  },
  medium: {
    key: "medium",
    label: "Medium",
    cols: 3,
    safePerRow: 2,
    flamesPerRow: 1,
    multipliers: buildMultipliers(3, 2),
  },
  hard: {
    key: "hard",
    label: "Hard",
    cols: 2,
    safePerRow: 1,
    flamesPerRow: 1,
    multipliers: buildMultipliers(2, 1),
  },
  expert: {
    key: "expert",
    label: "Expert",
    cols: 3,
    safePerRow: 1,
    flamesPerRow: 2,
    multipliers: buildMultipliers(3, 1),
  },
  master: {
    key: "master",
    label: "Master",
    cols: 4,
    safePerRow: 1,
    flamesPerRow: 3,
    multipliers: buildMultipliers(4, 1),
  },
};

export function getTowersMultiplier(
  difficulty: TowersDifficulty,
  clearedFloors: number
): number {
  if (clearedFloors <= 0) return 1.0;
  const ladder = TOWERS_DIFFICULTIES[difficulty].multipliers;
  return ladder[Math.min(ladder.length - 1, clearedFloors - 1)];
}

/** Client-safe demo board generator (server uses crypto.randomInt in towers-engine.ts) */
export function generateDemoTowersBoard(difficulty: TowersDifficulty): TowersCellState[][] {
  const spec = TOWERS_DIFFICULTIES[difficulty];
  const board: TowersCellState[][] = [];
  for (let r = 0; r < TOWERS_FLOORS; r++) {
    const row: TowersCellState[] = Array.from({ length: spec.cols }, () => "diamond");
    const chosenFlames = new Set<number>();
    while (chosenFlames.size < spec.flamesPerRow) {
      chosenFlames.add(Math.floor(Math.random() * spec.cols));
    }
    for (const fIdx of chosenFlames) {
      row[fIdx] = "flame";
    }
    board.push(row);
  }
  return board;
}
