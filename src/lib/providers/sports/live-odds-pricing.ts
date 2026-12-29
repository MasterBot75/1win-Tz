import { roundOdds } from "@/lib/utils";

export interface LivePricingInput {
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  clockMinute: number | null;
  matchStatus: string;
  /** Optional pre-match or live 1X2 odds to preserve team strength asymmetry during live play */
  preMatchOdds?: { home?: number | null; draw?: number | null; away?: number | null } | null;
}

export interface GeneratedLiveMarket {
  marketKey: string;
  name: string;
  category: string;
  displayOrder: number;
  selections: Array<{
    outcomeKey: string;
    label: string;
    line?: string;
    odds: number;
    suspended: boolean;
  }>;
}

export const LIVE_MIN_OPEN_ODDS = 1.04;
export const LIVE_MAX_OPEN_ODDS = 24.99;
export const RESULT_MARKET_KEYS = new Set(["1x2", "double_chance", "dnb", "result_btts", "win_to_nil"]);

/**
 * Returns true when a live match's final result (1X2 / Double Chance / DNB) is effectively decided
 * and real sportsbooks suspend those markets:
 * - 4+ goal lead at any minute
 * - 3+ goal lead from minute 60' onward
 * - 2+ goal lead from minute 78' onward
 */
export function isMatchResultEffectivelyDecided(
  homeScore: number,
  awayScore: number,
  clockMinute: number | null,
  matchStatus: string
): boolean {
  const lead = Math.abs(Math.max(0, homeScore) - Math.max(0, awayScore));
  const minute = matchStatus === "halftime" ? 45 : Math.max(0, clockMinute ?? 0);
  if (lead >= 4) return true;
  if (lead >= 3 && minute >= 60) return true;
  if (lead >= 2 && minute >= 78) return true;
  return false;
}

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / (FACTORIAL[k] || 1);
}

function probToOdds(prob: number, margin = 1.07): number {
  const clamped = Math.min(0.97, Math.max(0.018, prob));
  const raw = 1 / (clamped * margin);
  return roundOdds(Math.min(45, Math.max(1.02, raw)));
}

function isTradeable(odds: number): boolean {
  return odds >= LIVE_MIN_OPEN_ODDS && odds <= LIVE_MAX_OPEN_ODDS;
}

/**
 * Generates mathematically consistent, arbitrage-free, settlement-verified live football markets
 * from the current live score, match clock/halftime, and optional pre-match/live 1X2 strength.
 * Used both as fallback when `/odds/live` omits a fixture AND to fill safe missing derived markets.
 */
export function generateLiveFallbackMarkets(input: LivePricingInput): GeneratedLiveMarket[] {
  const hNow = Math.max(0, Math.floor(input.homeScore || 0));
  const aNow = Math.max(0, Math.floor(input.awayScore || 0));
  const totalNow = hNow + aNow;

  const effectiveMinute =
    input.matchStatus === "halftime"
      ? 45
      : Math.max(1, Math.min(89, input.clockMinute ?? 15));

  // Remaining match fraction (minimum 5% so late 88'-89' markets still have smooth odds)
  const remainingFrac = Math.max(0.05, (90 - effectiveMinute) / 90);

  // Estimate full-match expected goals from pre-match/live 1X2 if available, else balanced baseline
  let homeFullRate = 1.42;
  let awayFullRate = 1.18;
  const pm = input.preMatchOdds;
  if (pm?.home && pm?.away && pm.home > 1.01 && pm.away > 1.01) {
    const invH = 1 / pm.home;
    const invA = 1 / pm.away;
    const shareH = Math.min(0.74, Math.max(0.26, invH / (invH + invA)));
    const totalExpected = 2.65;
    homeFullRate = totalExpected * shareH;
    awayFullRate = totalExpected * (1 - shareH);
  }

  const lambdaH = Math.max(0.06, homeFullRate * remainingFrac);
  const lambdaA = Math.max(0.06, awayFullRate * remainingFrac);

  const MAX_G = 6;
  const pH = Array.from({ length: MAX_G + 1 }, (_, i) => poissonPmf(i, lambdaH));
  const pA = Array.from({ length: MAX_G + 1 }, (_, j) => poissonPmf(j, lambdaA));

  // Normalize tail probability into last bucket
  const sumH = pH.reduce((a, b) => a + b, 0);
  const sumA = pA.reduce((a, b) => a + b, 0);
  if (sumH > 0) for (let i = 0; i <= MAX_G; i++) pH[i] /= sumH;
  if (sumA > 0) for (let j = 0; j <= MAX_G; j++) pA[j] /= sumA;

  let probHome = 0;
  let probDraw = 0;
  let probAway = 0;
  let probOdd = 0;
  let probWinToNilHome = 0;
  let probWinToNilAway = 0;
  const resultBttsProbs = {
    home_yes: 0,
    home_no: 0,
    draw_yes: 0,
    draw_no: 0,
    away_yes: 0,
    away_no: 0,
  };
  const exactTotalProbs = new Map<number, number>();
  let exact6Plus = 0;
  const correctScoreProbs: Array<{ fh: number; fa: number; prob: number }> = [];

  for (let i = 0; i <= MAX_G; i++) {
    for (let j = 0; j <= MAX_G; j++) {
      const p = pH[i] * pA[j];
      const fh = hNow + i;
      const fa = aNow + j;
      const ft = fh + fa;
      const bttsHit = fh > 0 && fa > 0;

      if (fh > fa) {
        probHome += p;
        if (fa === 0) probWinToNilHome += p;
        if (bttsHit) resultBttsProbs.home_yes += p;
        else resultBttsProbs.home_no += p;
      } else if (fh === fa) {
        probDraw += p;
        if (bttsHit) resultBttsProbs.draw_yes += p;
        else resultBttsProbs.draw_no += p;
      } else {
        probAway += p;
        if (fh === 0) probWinToNilAway += p;
        if (bttsHit) resultBttsProbs.away_yes += p;
        else resultBttsProbs.away_no += p;
      }

      if (ft % 2 === 1) probOdd += p;

      if (ft >= 6) exact6Plus += p;
      else exactTotalProbs.set(ft, (exactTotalProbs.get(ft) || 0) + p);

      if (p >= 0.038) {
        correctScoreProbs.push({ fh, fa, prob: p });
      }
    }
  }

  const marketsList: GeneratedLiveMarket[] = [];

  // 1. Full time result (1X2)
  const oddHome = probToOdds(probHome, 1.07);
  const oddDraw = probToOdds(probDraw, 1.07);
  const oddAway = probToOdds(probAway, 1.07);

  marketsList.push({
    marketKey: "1x2",
    name: "Full time result",
    category: "main",
    displayOrder: 1,
    selections: [
      { outcomeKey: "home", label: input.homeName, odds: oddHome, suspended: false },
      { outcomeKey: "draw", label: "Draw", odds: oddDraw, suspended: false },
      { outcomeKey: "away", label: input.awayName, odds: oddAway, suspended: false },
    ],
  });

  // 2. Double Chance (mathematically guaranteed <= constituent 1X2 odds)
  const raw1X = probToOdds(probHome + probDraw, 1.07);
  const raw12 = probToOdds(probHome + probAway, 1.07);
  const rawX2 = probToOdds(probDraw + probAway, 1.07);

  const odd1X = roundOdds(Math.min(raw1X, Math.min(oddHome, oddDraw)));
  const odd12 = roundOdds(Math.min(raw12, Math.min(oddHome, oddAway)));
  const oddX2 = roundOdds(Math.min(rawX2, Math.min(oddDraw, oddAway)));

  marketsList.push({
    marketKey: "double_chance",
    name: "Double Chance",
    category: "main",
    displayOrder: 2,
    selections: [
      { outcomeKey: "1x", label: `${input.homeName} Or Draw`, odds: odd1X, suspended: false },
      { outcomeKey: "12", label: `${input.homeName} Or ${input.awayName}`, odds: odd12, suspended: false },
      { outcomeKey: "x2", label: `Draw Or ${input.awayName}`, odds: oddX2, suspended: false },
    ],
  });

  // 3. Draw No Bet (DNB)
  const nonDraw = probHome + probAway;
  if (nonDraw > 0.08) {
    const dnbHome = probToOdds(probHome / nonDraw, 1.07);
    const dnbAway = probToOdds(probAway / nonDraw, 1.07);
    if (isTradeable(dnbHome) || isTradeable(dnbAway)) {
      marketsList.push({
        marketKey: "dnb",
        name: "Draw No Bet",
        category: "main",
        displayOrder: 3,
        selections: [
          { outcomeKey: "home", label: input.homeName, odds: dnbHome, suspended: false },
          { outcomeKey: "away", label: input.awayName, odds: dnbAway, suspended: false },
        ],
      });
    }
  }

  // 4. Both Teams to Score (ONLY when not already settled by both teams scoring)
  if (hNow === 0 || aNow === 0) {
    const pHomeScoresMore = 1 - pH[0];
    const pAwayScoresMore = 1 - pA[0];
    const probBttsYes =
      hNow > 0
        ? pAwayScoresMore
        : aNow > 0
        ? pHomeScoresMore
        : pHomeScoresMore * pAwayScoresMore;
    const probBttsNo = Math.max(0.02, 1 - probBttsYes);

    marketsList.push({
      marketKey: "btts",
      name: "Both Teams to Score",
      category: "main",
      displayOrder: 4,
      selections: [
        { outcomeKey: "yes", label: "Yes", odds: probToOdds(probBttsYes, 1.07), suspended: false },
        { outcomeKey: "no", label: "No", odds: probToOdds(probBttsNo, 1.07), suspended: false },
      ],
    });
  }

  // 5. Total Goals (Over/Under) — only lines strictly above current total goals
  const totalSelections: GeneratedLiveMarket["selections"] = [];
  const totalLines = [totalNow + 0.5, totalNow + 1.5, totalNow + 2.5];
  for (const line of totalLines) {
    let pOver = 0;
    for (let i = 0; i <= MAX_G; i++) {
      for (let j = 0; j <= MAX_G; j++) {
        if (totalNow + i + j > line) pOver += pH[i] * pA[j];
      }
    }
    const pUnder = 1 - pOver;
    if (pOver < 0.04 || pUnder < 0.04) continue;
    const lineStr = line.toFixed(1);
    totalSelections.push(
      {
        outcomeKey: `under_${lineStr}`,
        label: `Under ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pUnder, 1.07),
        suspended: false,
      },
      {
        outcomeKey: `over_${lineStr}`,
        label: `Over ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pOver, 1.07),
        suspended: false,
      }
    );
  }
  if (totalSelections.length > 0) {
    marketsList.push({
      marketKey: "over_under_goals",
      name: "Total",
      category: "goals",
      displayOrder: 5,
      selections: totalSelections,
    });
  }

  // 6. Odd/Even Total Goals
  marketsList.push({
    marketKey: "odd_even",
    name: "Odd/Even",
    category: "goals",
    displayOrder: 6,
    selections: [
      { outcomeKey: "even", label: "Even", odds: probToOdds(1 - probOdd, 1.07), suspended: false },
      { outcomeKey: "odd", label: "Odd", odds: probToOdds(probOdd, 1.07), suspended: false },
    ],
  });

  // 7. Asian Handicap — lines centered on current score difference so both sides are competitive
  const diff = hNow - aNow;
  const hcpLines = [-diff - 0.5, -diff + 0.5];
  const hcpSelections: GeneratedLiveMarket["selections"] = [];
  for (const hLine of hcpLines) {
    let pHomeCover = 0;
    for (let i = 0; i <= MAX_G; i++) {
      for (let j = 0; j <= MAX_G; j++) {
        if (hNow + i + hLine > aNow + j) pHomeCover += pH[i] * pA[j];
      }
    }
    const pAwayCover = 1 - pHomeCover;
    if (pHomeCover < 0.05 || pAwayCover < 0.05) continue;
    const aLine = -hLine;
    const hStr = hLine > 0 ? `+${hLine.toFixed(1)}` : hLine.toFixed(1);
    const aStr = aLine > 0 ? `+${aLine.toFixed(1)}` : aLine.toFixed(1);
    hcpSelections.push(
      {
        outcomeKey: `home_${hStr}`,
        label: `${input.homeName} (${hStr})`,
        line: hStr,
        odds: probToOdds(pHomeCover, 1.07),
        suspended: false,
      },
      {
        outcomeKey: `away_${aStr}`,
        label: `${input.awayName} (${aStr})`,
        line: aStr,
        odds: probToOdds(pAwayCover, 1.07),
        suspended: false,
      }
    );
  }
  if (hcpSelections.length > 0) {
    marketsList.push({
      marketKey: "asian_handicap",
      name: "Handicap",
      category: "handicaps",
      displayOrder: 7,
      selections: hcpSelections,
    });
  }

  // 8. Home Team Total (matches settlement engine regex: /^(home|away)_(over|under)_([0-9.]+)$/)
  const homeTotalSels: GeneratedLiveMarket["selections"] = [];
  for (const line of [hNow + 0.5, hNow + 1.5]) {
    let pOver = 0;
    for (let i = 0; i <= MAX_G; i++) {
      if (hNow + i > line) pOver += pH[i];
    }
    const pUnder = 1 - pOver;
    if (pOver < 0.05 || pUnder < 0.05) continue;
    const lineStr = line.toFixed(1);
    homeTotalSels.push(
      {
        outcomeKey: `home_under_${lineStr}`,
        label: `Under ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pUnder, 1.07),
        suspended: false,
      },
      {
        outcomeKey: `home_over_${lineStr}`,
        label: `Over ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pOver, 1.07),
        suspended: false,
      }
    );
  }
  if (homeTotalSels.length > 0) {
    marketsList.push({
      marketKey: "home_team_goals",
      name: `${input.homeName} Total Goals`,
      category: "goals",
      displayOrder: 8,
      selections: homeTotalSels,
    });
  }

  // 9. Away Team Total (matches settlement engine regex: /^(home|away)_(over|under)_([0-9.]+)$/)
  const awayTotalSels: GeneratedLiveMarket["selections"] = [];
  for (const line of [aNow + 0.5, aNow + 1.5]) {
    let pOver = 0;
    for (let j = 0; j <= MAX_G; j++) {
      if (aNow + j > line) pOver += pA[j];
    }
    const pUnder = 1 - pOver;
    if (pOver < 0.05 || pUnder < 0.05) continue;
    const lineStr = line.toFixed(1);
    awayTotalSels.push(
      {
        outcomeKey: `away_under_${lineStr}`,
        label: `Under ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pUnder, 1.07),
        suspended: false,
      },
      {
        outcomeKey: `away_over_${lineStr}`,
        label: `Over ${lineStr}`,
        line: lineStr,
        odds: probToOdds(pOver, 1.07),
        suspended: false,
      }
    );
  }
  if (awayTotalSels.length > 0) {
    marketsList.push({
      marketKey: "away_team_goals",
      name: `${input.awayName} Total Goals`,
      category: "goals",
      displayOrder: 9,
      selections: awayTotalSels,
    });
  }

  // 10. Correct Score (only reachable scores >= current scoreline)
  const csSels = correctScoreProbs
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 12)
    .map(({ fh, fa, prob }) => ({
      outcomeKey: `${fh}-${fa}`,
      label: `${fh}:${fa}`,
      odds: probToOdds(prob, 1.12),
      suspended: false,
    }))
    .filter((s) => isTradeable(s.odds));
  if (csSels.length >= 2) {
    marketsList.push({
      marketKey: "correct_score",
      name: "Correct Score",
      category: "specials",
      displayOrder: 10,
      selections: csSels,
    });
  }

  // 11. Exact Total Goals (only reachable totals >= totalNow)
  const exactSels: GeneratedLiveMarket["selections"] = [];
  for (let g = totalNow; g <= 5; g++) {
    const p = exactTotalProbs.get(g) || 0;
    const odd = probToOdds(p, 1.09);
    if (isTradeable(odd)) {
      exactSels.push({ outcomeKey: String(g), label: `${g} Goals`, odds: odd, suspended: false });
    }
  }
  if (exact6Plus >= 0.04) {
    const odd = probToOdds(exact6Plus, 1.09);
    if (isTradeable(odd)) {
      exactSels.push({ outcomeKey: "6+", label: "6+ Goals", odds: odd, suspended: false });
    }
  }
  if (exactSels.length >= 2) {
    marketsList.push({
      marketKey: "exact_goals",
      name: "Exact Total Goals",
      category: "goals",
      displayOrder: 11,
      selections: exactSels,
    });
  }

  // 12. Result & BTTS (Combo)
  const rbEntries: Array<{ key: keyof typeof resultBttsProbs; label: string }> = [
    { key: "home_yes", label: `${input.homeName} & Yes` },
    { key: "home_no", label: `${input.homeName} & No` },
    { key: "draw_yes", label: "Draw & Yes" },
    { key: "draw_no", label: "Draw & No" },
    { key: "away_yes", label: `${input.awayName} & Yes` },
    { key: "away_no", label: `${input.awayName} & No` },
  ];
  const rbSels = rbEntries
    .filter(({ key }) => resultBttsProbs[key] >= 0.04)
    .map(({ key, label }) => ({
      outcomeKey: key,
      label,
      odds: probToOdds(resultBttsProbs[key], 1.1),
      suspended: false,
    }))
    .filter((s) => isTradeable(s.odds));
  if (rbSels.length >= 2) {
    marketsList.push({
      marketKey: "result_btts",
      name: "Result / Both Teams to Score",
      category: "combos",
      displayOrder: 12,
      selections: rbSels,
    });
  }

  // 13. Clean Sheet Home / Away & Win to Nil (only when team still has 0 conceded)
  if (aNow === 0) {
    const csHomeYes = pA[0];
    const csHomeNo = Math.max(0.02, 1 - csHomeYes);
    const oYes = probToOdds(csHomeYes, 1.07);
    const oNo = probToOdds(csHomeNo, 1.07);
    if (isTradeable(oYes) && isTradeable(oNo)) {
      marketsList.push({
        marketKey: "clean_sheet_home",
        name: `${input.homeName} Clean Sheet`,
        category: "specials",
        displayOrder: 13,
        selections: [
          { outcomeKey: "yes", label: "Yes", odds: oYes, suspended: false },
          { outcomeKey: "no", label: "No", odds: oNo, suspended: false },
        ],
      });
    }
  }
  if (hNow === 0) {
    const csAwayYes = pH[0];
    const csAwayNo = Math.max(0.02, 1 - csAwayYes);
    const oYes = probToOdds(csAwayYes, 1.07);
    const oNo = probToOdds(csAwayNo, 1.07);
    if (isTradeable(oYes) && isTradeable(oNo)) {
      marketsList.push({
        marketKey: "clean_sheet_away",
        name: `${input.awayName} Clean Sheet`,
        category: "specials",
        displayOrder: 14,
        selections: [
          { outcomeKey: "yes", label: "Yes", odds: oYes, suspended: false },
          { outcomeKey: "no", label: "No", odds: oNo, suspended: false },
        ],
      });
    }
  }
  const wtnSels: GeneratedLiveMarket["selections"] = [];
  if (aNow === 0 && probWinToNilHome >= 0.04) {
    const odd = probToOdds(probWinToNilHome, 1.09);
    if (isTradeable(odd)) {
      wtnSels.push({ outcomeKey: "home", label: `${input.homeName} to Win to Nil`, odds: odd, suspended: false });
    }
  }
  if (hNow === 0 && probWinToNilAway >= 0.04) {
    const odd = probToOdds(probWinToNilAway, 1.09);
    if (isTradeable(odd)) {
      wtnSels.push({ outcomeKey: "away", label: `${input.awayName} to Win to Nil`, odds: odd, suspended: false });
    }
  }
  if (wtnSels.length > 0) {
    marketsList.push({
      marketKey: "win_to_nil",
      name: "Win to Nil",
      category: "specials",
      displayOrder: 15,
      selections: wtnSels,
    });
  }

  // 14. First-Half Markets (ONLY during first half prior to 40')
  if (input.matchStatus === "live" && effectiveMinute < 40) {
    const rem1HFrac = Math.max(0.06, (45 - effectiveMinute) / 90);
    const lamH1 = Math.max(0.05, homeFullRate * rem1HFrac);
    const lamA1 = Math.max(0.05, awayFullRate * rem1HFrac);
    let p1H = 0;
    let p1D = 0;
    let p1A = 0;
    for (let i = 0; i <= 4; i++) {
      for (let j = 0; j <= 4; j++) {
        const p = poissonPmf(i, lamH1) * poissonPmf(j, lamA1);
        const fh = hNow + i;
        const fa = aNow + j;
        if (fh > fa) p1H += p;
        else if (fh === fa) p1D += p;
        else p1A += p;
      }
    }
    const sum1 = p1H + p1D + p1A;
    if (sum1 > 0) {
      p1H /= sum1;
      p1D /= sum1;
      p1A /= sum1;
    }
    const htH = probToOdds(p1H, 1.08);
    const htD = probToOdds(p1D, 1.08);
    const htA = probToOdds(p1A, 1.08);
    marketsList.push({
      marketKey: "ht_result",
      name: "1st Half Result",
      category: "halves",
      displayOrder: 16,
      selections: [
        { outcomeKey: "ht_home", label: input.homeName, odds: htH, suspended: false },
        { outcomeKey: "ht_draw", label: "Draw", odds: htD, suspended: false },
        { outcomeKey: "ht_away", label: input.awayName, odds: htA, suspended: false },
      ],
    });
    marketsList.push({
      marketKey: "double_chance_ht",
      name: "1st Half Double Chance",
      category: "halves",
      displayOrder: 17,
      selections: [
        { outcomeKey: "1x", label: `${input.homeName} Or Draw`, odds: roundOdds(Math.min(probToOdds(p1H + p1D, 1.08), Math.min(htH, htD))), suspended: false },
        { outcomeKey: "12", label: `${input.homeName} Or ${input.awayName}`, odds: roundOdds(Math.min(probToOdds(p1H + p1A, 1.08), Math.min(htH, htA))), suspended: false },
        { outcomeKey: "x2", label: `Draw Or ${input.awayName}`, odds: roundOdds(Math.min(probToOdds(p1D + p1A, 1.08), Math.min(htD, htA))), suspended: false },
      ],
    });
  }

  return marketsList;
}
