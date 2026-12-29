import crypto from "node:crypto";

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
    // Exact 1win video ladder: x1.28, x1.71, x2.28, x3.03, x4.05, x5.39, x7.19, x9.59, x12.79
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

/** Generate a 9-floor board (row 0 = bottom Step 1, row 8 = top Step 9) */
export function generateTowersBoard(
  difficulty: TowersDifficulty,
  useCrypto = true
): TowersCellState[][] {
  const spec = TOWERS_DIFFICULTIES[difficulty];
  const board: TowersCellState[][] = [];
  for (let r = 0; r < TOWERS_FLOORS; r++) {
    const row: TowersCellState[] = Array.from({ length: spec.cols }, () => "diamond");
    const chosenFlames = new Set<number>();
    while (chosenFlames.size < spec.flamesPerRow) {
      const idx = useCrypto
        ? crypto.randomInt(0, spec.cols)
        : Math.floor(Math.random() * spec.cols);
      chosenFlames.add(idx);
    }
    for (const fIdx of chosenFlames) {
      row[fIdx] = "flame";
    }
    board.push(row);
  }
  return board;
}

export interface SignedTowersState {
  roundId: string;
  userId: number;
  stake: number;
  difficulty: TowersDifficulty;
  board: TowersCellState[][];
  picks: number[]; // column picked per floor starting from floor 0
  clearedFloors: number;
  settled: boolean;
  iat: number;
}

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    "1win-tz-towers-fallback-secret"
  );
}

export function signTowersState(state: SignedTowersState): string {
  const payload = Buffer.from(JSON.stringify(state), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTowersState(token: string): SignedTowersState | null {
  try {
    const [payload, sig] = token.split(".");
    if (!payload || !sig) return null;
    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payload)
      .digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as SignedTowersState;
    if (
      !parsed ||
      typeof parsed.userId !== "number" ||
      !Array.isArray(parsed.board) ||
      !Array.isArray(parsed.picks)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
