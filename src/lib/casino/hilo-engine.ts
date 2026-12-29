export type HiLoSuit = "spades" | "hearts" | "diamonds" | "clubs";
export type HiLoRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A
export type HiLoChoice = "high" | "low";

export interface HiLoCard {
  rank: HiLoRank;
  suit: HiLoSuit;
}

export const HILO_SUITS: HiLoSuit[] = ["spades", "hearts", "diamonds", "clubs"];
export const HILO_RANKS: HiLoRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const RTP = 0.94; // Exact match to 1win HiLo odds table (51 remaining cards)

export function formatHiLoRank(rank: HiLoRank): string {
  if (rank === 14) return "A";
  if (rank === 13) return "K";
  if (rank === 12) return "Q";
  if (rank === 11) return "J";
  return String(rank);
}

export function getHiLoSuitSymbol(suit: HiLoSuit): string {
  switch (suit) {
    case "spades":
      return "♠";
    case "hearts":
      return "♥";
    case "diamonds":
      return "♦";
    case "clubs":
      return "♣";
  }
}

export function isHiLoRedSuit(suit: HiLoSuit): boolean {
  return suit === "hearts" || suit === "diamonds";
}

export interface HiLoOdds {
  highLabel: "Higher or same" | "Same" | "Higher";
  lowLabel: "Lower or same" | "Lower" | "Same";
  highButtonLabel: "Bet High" | "Bet Same";
  lowButtonLabel: "Bet Low" | "Bet Same";
  highWinCount: number;
  lowWinCount: number;
  highProbPct: number;
  lowProbPct: number;
  highMultiplier: number;
  lowMultiplier: number;
}

/**
 * Computes exact probabilities and multipliers for the next card out of the 51 remaining cards.
 * - For Ace (14): High option = Same (3/51 = 5.88%, x15.98), Low option = Lower (48/51 = 94.12%, x0.99).
 * - For 2 (2): High option = Higher (48/51 = 94.12%, x0.99), Low option = Same (3/51 = 5.88%, x15.98).
 * - For 3..K: High option = Higher or same, Low option = Lower or same.
 */
export function getHiLoOdds(currentRank: HiLoRank): HiLoOdds {
  let highWinCount: number;
  let lowWinCount: number;
  let highLabel: HiLoOdds["highLabel"];
  let lowLabel: HiLoOdds["lowLabel"];
  let highButtonLabel: HiLoOdds["highButtonLabel"] = "Bet High";
  let lowButtonLabel: HiLoOdds["lowButtonLabel"] = "Bet Low";

  if (currentRank === 14) {
    highWinCount = 3; // remaining 3 Aces
    lowWinCount = 48; // all 2..K
    highLabel = "Same";
    lowLabel = "Lower";
    highButtonLabel = "Bet Same";
    lowButtonLabel = "Bet Low";
  } else if (currentRank === 2) {
    highWinCount = 48; // all 3..A
    lowWinCount = 3; // remaining 3 Twos
    highLabel = "Higher";
    lowLabel = "Same";
    highButtonLabel = "Bet High";
    lowButtonLabel = "Bet Same";
  } else {
    // 3 remaining cards of same rank + 4 * number of ranks strictly higher/lower
    highWinCount = 3 + (14 - currentRank) * 4;
    lowWinCount = 3 + (currentRank - 2) * 4;
    highLabel = "Higher or same";
    lowLabel = "Lower or same";
  }

  const highProb = highWinCount / 51;
  const lowProb = lowWinCount / 51;

  const highMultiplier = Math.floor((RTP / highProb) * 100) / 100;
  const lowMultiplier = Math.floor((RTP / lowProb) * 100) / 100;

  return {
    highLabel,
    lowLabel,
    highButtonLabel,
    lowButtonLabel,
    highWinCount,
    lowWinCount,
    highProbPct: Number((highProb * 100).toFixed(2)),
    lowProbPct: Number((lowProb * 100).toFixed(2)),
    highMultiplier,
    lowMultiplier,
  };
}

export function evaluateHiLoResult(
  currentRank: HiLoRank,
  nextRank: HiLoRank,
  choice: HiLoChoice
): boolean {
  if (currentRank === 14) {
    return choice === "high" ? nextRank === 14 : nextRank < 14;
  }
  if (currentRank === 2) {
    return choice === "high" ? nextRank > 2 : nextRank === 2;
  }
  return choice === "high" ? nextRank >= currentRank : nextRank <= currentRank;
}
