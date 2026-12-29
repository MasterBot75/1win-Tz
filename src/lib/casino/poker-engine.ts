export type PokerSuit = "spades" | "hearts" | "diamonds" | "clubs";
export type PokerRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface PokerCard {
  rank: PokerRank;
  suit: PokerSuit;
}

export type PokerHandRankId =
  | "royal_flush"
  | "straight_flush"
  | "four_of_a_kind"
  | "full_house"
  | "flush"
  | "straight"
  | "three_of_a_kind"
  | "two_pair"
  | "jacks_or_better"
  | "high_card";

export interface PokerPaytableItem {
  id: Exclude<PokerHandRankId, "high_card">;
  label: string;
  multiplier: number;
  highlightColor: "blue" | "red" | "emerald" | "amber";
}

export const POKER_MAX_HANDS = 25;

/**
 * Exact 3x3 paytable from 1win Video Poker (Jacks or Better).
 */
export const POKER_PAYTABLE: PokerPaytableItem[] = [
  { id: "royal_flush", label: "Royal Flush", multiplier: 800, highlightColor: "amber" },
  { id: "straight_flush", label: "Straight Flush", multiplier: 50, highlightColor: "amber" },
  { id: "four_of_a_kind", label: "4 Of a Kind", multiplier: 25, highlightColor: "emerald" },
  { id: "full_house", label: "Full House", multiplier: 8, highlightColor: "emerald" },
  { id: "flush", label: "Flush", multiplier: 6, highlightColor: "emerald" },
  { id: "straight", label: "Straight", multiplier: 4, highlightColor: "red" },
  { id: "three_of_a_kind", label: "3 Of a Kind", multiplier: 3, highlightColor: "red" },
  { id: "two_pair", label: "2 Pairs", multiplier: 2, highlightColor: "red" },
  { id: "jacks_or_better", label: "Jacks or Better", multiplier: 1, highlightColor: "blue" },
];

export const POKER_MULTIPLIER_BY_RANK: Record<PokerHandRankId, number> = {
  royal_flush: 800,
  straight_flush: 50,
  four_of_a_kind: 25,
  full_house: 8,
  flush: 6,
  straight: 4,
  three_of_a_kind: 3,
  two_pair: 2,
  jacks_or_better: 1,
  high_card: 0,
};

export const POKER_SUITS: PokerSuit[] = ["spades", "hearts", "diamonds", "clubs"];
export const POKER_RANKS: PokerRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function createStandardDeck(): PokerCard[] {
  const deck: PokerCard[] = [];
  for (const suit of POKER_SUITS) {
    for (const rank of POKER_RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function cardKey(c: PokerCard): string {
  return `${c.rank}-${c.suit}`;
}

export function formatCardRank(rank: PokerRank): string {
  if (rank === 14) return "A";
  if (rank === 13) return "K";
  if (rank === 12) return "Q";
  if (rank === 11) return "J";
  return String(rank);
}

export function getSuitSymbol(suit: PokerSuit): string {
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

export function isRedSuit(suit: PokerSuit): boolean {
  return suit === "hearts" || suit === "diamonds";
}

export function evaluatePokerHand(cards: PokerCard[]): {
  rankId: PokerHandRankId;
  multiplier: number;
} {
  if (cards.length !== 5) {
    return { rankId: "high_card", multiplier: 0 };
  }

  const counts = new Map<PokerRank, number>();
  const suits = new Set<PokerSuit>();
  const ranks: number[] = [];

  for (const c of cards) {
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    suits.add(c.suit);
    ranks.push(c.rank);
  }

  ranks.sort((a, b) => a - b);
  const isFlush = suits.size === 1;

  // Check straight (including wheel A-2-3-4-5)
  const uniqueRanks = Array.from(new Set(ranks));
  let isStraight = false;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[4] - uniqueRanks[0] === 4) {
      isStraight = true;
    } else if (
      uniqueRanks[0] === 2 &&
      uniqueRanks[1] === 3 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 5 &&
      uniqueRanks[4] === 14
    ) {
      isStraight = true;
    }
  }

  const isRoyal =
    isFlush &&
    isStraight &&
    uniqueRanks[0] === 10 &&
    uniqueRanks[4] === 14;

  if (isRoyal) {
    return { rankId: "royal_flush", multiplier: 800 };
  }
  if (isFlush && isStraight) {
    return { rankId: "straight_flush", multiplier: 50 };
  }

  const freqEntries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const topFreq = freqEntries[0][1];
  const secondFreq = freqEntries[1]?.[1] ?? 0;

  if (topFreq === 4) {
    return { rankId: "four_of_a_kind", multiplier: 25 };
  }
  if (topFreq === 3 && secondFreq === 2) {
    return { rankId: "full_house", multiplier: 8 };
  }
  if (isFlush) {
    return { rankId: "flush", multiplier: 6 };
  }
  if (isStraight) {
    return { rankId: "straight", multiplier: 4 };
  }
  if (topFreq === 3) {
    return { rankId: "three_of_a_kind", multiplier: 3 };
  }
  if (topFreq === 2 && secondFreq === 2) {
    return { rankId: "two_pair", multiplier: 2 };
  }
  if (topFreq === 2 && freqEntries[0][0] >= 11) {
    return { rankId: "jacks_or_better", multiplier: 1 };
  }

  return { rankId: "high_card", multiplier: 0 };
}

/**
 * Computes smart Jacks-or-Better Auto-Hold suggestions for a 5-card dealt hand.
 */
export function computeAutoHold(cards: PokerCard[]): boolean[] {
  if (cards.length !== 5) return [false, false, false, false, false];

  const evalRes = evaluatePokerHand(cards);

  // Made pat hands: hold all 5
  if (
    evalRes.rankId === "royal_flush" ||
    evalRes.rankId === "straight_flush" ||
    evalRes.rankId === "full_house" ||
    evalRes.rankId === "flush" ||
    evalRes.rankId === "straight"
  ) {
    return [true, true, true, true, true];
  }

  const rankCounts = new Map<PokerRank, number[]>();
  const suitCounts = new Map<PokerSuit, number[]>();
  cards.forEach((c, idx) => {
    rankCounts.set(c.rank, [...(rankCounts.get(c.rank) ?? []), idx]);
    suitCounts.set(c.suit, [...(suitCounts.get(c.suit) ?? []), idx]);
  });

  // 4 of a kind, 3 of a kind, 2 pairs, or any pair
  const held = [false, false, false, false, false];
  const groups = Array.from(rankCounts.entries()).filter(([, idxs]) => idxs.length >= 2);
  if (groups.length > 0) {
    for (const [, idxs] of groups) {
      for (const i of idxs) held[i] = true;
    }
    return held;
  }

  // 4 to a flush
  for (const [, idxs] of suitCounts.entries()) {
    if (idxs.length === 4) {
      for (const i of idxs) held[i] = true;
      return held;
    }
  }

  // 4 to an outside straight
  const sortedWithIdx = cards
    .map((c, idx) => ({ rank: c.rank, idx }))
    .sort((a, b) => a.rank - b.rank);
  for (let start = 0; start <= 1; start++) {
    const slice = sortedWithIdx.slice(start, start + 4);
    if (
      slice[1].rank === slice[0].rank + 1 &&
      slice[2].rank === slice[1].rank + 1 &&
      slice[3].rank === slice[2].rank + 1
    ) {
      for (const item of slice) held[item.idx] = true;
      return held;
    }
  }

  // High cards (J, Q, K, A) — up to 2 highest
  const highCards = cards
    .map((c, idx) => ({ rank: c.rank, idx }))
    .filter((x) => x.rank >= 11)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 2);

  if (highCards.length > 0) {
    for (const hc of highCards) held[hc.idx] = true;
    return held;
  }

  return held;
}
