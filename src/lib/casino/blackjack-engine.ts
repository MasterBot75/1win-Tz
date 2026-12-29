import crypto from "crypto";

export type BjSuit = "spades" | "hearts" | "diamonds" | "clubs";
export type BjRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface BjCard {
  rank: BjRank;
  suit: BjSuit;
}

export interface BjHandEval {
  total: number;
  soft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

export type BjHandOutcome = "playing" | "win" | "blackjack" | "lose" | "bust" | "push";

export interface BjPlayerHandState {
  cards: BjCard[];
  stake: number;
  doubled: boolean;
  stood: boolean;
  outcome: BjHandOutcome;
  payout: number;
}

export interface BjSideBetResult {
  perfectPairsStake: number;
  perfectPairsMultiplier: number;
  perfectPairsPayout: number;
  perfectPairsLabel: string | null;
  twentyOnePlusThreeStake: number;
  twentyOnePlusThreeMultiplier: number;
  twentyOnePlusThreePayout: number;
  twentyOnePlusThreeLabel: string | null;
}

export const BJ_SUITS: BjSuit[] = ["spades", "hearts", "diamonds", "clubs"];
export const BJ_RANKS: BjRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function formatBjRank(rank: BjRank): string {
  if (rank === 14) return "A";
  if (rank === 13) return "K";
  if (rank === 12) return "Q";
  if (rank === 11) return "J";
  return String(rank);
}

export function getBjSuitSymbol(suit: BjSuit): string {
  switch (suit) {
    case "hearts":
      return "♥";
    case "diamonds":
      return "♦";
    case "clubs":
      return "♣";
    default:
      return "♠";
  }
}

export function isBjRedSuit(suit: BjSuit): boolean {
  return suit === "hearts" || suit === "diamonds";
}

export function getBjCardPoint(rank: BjRank): number {
  if (rank === 14) return 11;
  if (rank >= 10) return 10;
  return rank;
}

export function evaluateBjHand(cards: BjCard[], isSplitHand = false): BjHandEval {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 14) {
      aces += 1;
      total += 11;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const soft = aces > 0 && total <= 21;
  const isBlackjack = !isSplitHand && cards.length === 2 && total === 21;
  const isBust = total > 21;
  return { total, soft, isBlackjack, isBust };
}

export function canSplitHand(cards: BjCard[]): boolean {
  if (cards.length !== 2) return false;
  return getBjCardPoint(cards[0].rank) === getBjCardPoint(cards[1].rank);
}

export function drawBjCardServer(): BjCard {
  const rank = BJ_RANKS[crypto.randomInt(0, BJ_RANKS.length)];
  const suit = BJ_SUITS[crypto.randomInt(0, BJ_SUITS.length)];
  return { rank, suit };
}

export function drawBjCardLocal(): BjCard {
  const rank = BJ_RANKS[Math.floor(Math.random() * BJ_RANKS.length)];
  const suit = BJ_SUITS[Math.floor(Math.random() * BJ_SUITS.length)];
  return { rank, suit };
}

export function evaluatePerfectPairs(
  c1: BjCard,
  c2: BjCard,
  stake: number
): { multiplier: number; payout: number; label: string | null } {
  if (stake <= 0 || c1.rank !== c2.rank) {
    return { multiplier: 0, payout: 0, label: null };
  }
  if (c1.suit === c2.suit) {
    return {
      multiplier: 26, // 25:1 + stake
      payout: Number((stake * 26).toFixed(2)),
      label: "Perfect Pair 25:1",
    };
  }
  if (isBjRedSuit(c1.suit) === isBjRedSuit(c2.suit)) {
    return {
      multiplier: 13, // 12:1 + stake
      payout: Number((stake * 13).toFixed(2)),
      label: "Colored Pair 12:1",
    };
  }
  return {
    multiplier: 7, // 6:1 + stake
    payout: Number((stake * 7).toFixed(2)),
    label: "Mixed Pair 6:1",
  };
}

export function evaluate21Plus3(
  p1: BjCard,
  p2: BjCard,
  dealerUp: BjCard,
  stake: number
): { multiplier: number; payout: number; label: string | null } {
  if (stake <= 0) return { multiplier: 0, payout: 0, label: null };
  const cards = [p1, p2, dealerUp];
  const sameSuit = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const sameRank = cards[0].rank === cards[1].rank && cards[1].rank === cards[2].rank;

  if (sameRank && sameSuit) {
    return {
      multiplier: 101,
      payout: Number((stake * 101).toFixed(2)),
      label: "Suited Trips 100:1",
    };
  }

  const ranksAsc = cards.map((c) => c.rank).sort((a, b) => a - b);
  const isNormalStraight =
    ranksAsc[1] === ranksAsc[0] + 1 && ranksAsc[2] === ranksAsc[1] + 1;
  const isLowAceStraight =
    ranksAsc[0] === 2 && ranksAsc[1] === 3 && ranksAsc[2] === 14;
  const isStraight = isNormalStraight || isLowAceStraight;

  if (isStraight && sameSuit) {
    return {
      multiplier: 41,
      payout: Number((stake * 41).toFixed(2)),
      label: "Straight Flush 40:1",
    };
  }
  if (sameRank) {
    return {
      multiplier: 31,
      payout: Number((stake * 31).toFixed(2)),
      label: "Three of a Kind 30:1",
    };
  }
  if (isStraight) {
    return {
      multiplier: 11,
      payout: Number((stake * 11).toFixed(2)),
      label: "Straight 10:1",
    };
  }
  if (sameSuit) {
    return {
      multiplier: 6,
      payout: Number((stake * 6).toFixed(2)),
      label: "Flush 5:1",
    };
  }
  return { multiplier: 0, payout: 0, label: null };
}

export function settleHandAgainstDealer(
  hand: BjPlayerHandState,
  dealerCards: BjCard[],
  isSplit: boolean
): BjPlayerHandState {
  const pEval = evaluateBjHand(hand.cards, isSplit);
  const dEval = evaluateBjHand(dealerCards, false);

  if (pEval.isBust) {
    return { ...hand, stood: true, outcome: "bust", payout: 0 };
  }
  if (pEval.isBlackjack && !dEval.isBlackjack) {
    return {
      ...hand,
      stood: true,
      outcome: "blackjack",
      payout: Number((hand.stake * 2.5).toFixed(2)),
    };
  }
  if (pEval.isBlackjack && dEval.isBlackjack) {
    return {
      ...hand,
      stood: true,
      outcome: "push",
      payout: Number(hand.stake.toFixed(2)),
    };
  }
  if (dEval.isBlackjack) {
    return { ...hand, stood: true, outcome: "lose", payout: 0 };
  }
  if (dEval.isBust || pEval.total > dEval.total) {
    return {
      ...hand,
      stood: true,
      outcome: "win",
      payout: Number((hand.stake * 2).toFixed(2)),
    };
  }
  if (pEval.total === dEval.total) {
    return {
      ...hand,
      stood: true,
      outcome: "push",
      payout: Number(hand.stake.toFixed(2)),
    };
  }
  return { ...hand, stood: true, outcome: "lose", payout: 0 };
}

export function playDealerToStand(
  dealerCards: BjCard[],
  drawFn: () => BjCard
): BjCard[] {
  const cards = [...dealerCards];
  while (evaluateBjHand(cards).total < 17) {
    cards.push(drawFn());
  }
  return cards;
}

export interface SignedBlackjackState {
  roundId: string;
  userId: number;
  dealerCards: BjCard[];
  hands: BjPlayerHandState[];
  activeHandIndex: number;
  isSplit: boolean;
  settled: boolean;
  sideBetPayout: number;
  iat: number;
}

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    "1win-tz-blackjack-fallback-secret"
  );
}

export function signBlackjackState(state: SignedBlackjackState): string {
  const payload = Buffer.from(JSON.stringify(state), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyBlackjackState(token: string): SignedBlackjackState | null {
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
    ) as SignedBlackjackState;
    if (!parsed || typeof parsed.userId !== "number" || !Array.isArray(parsed.hands)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
