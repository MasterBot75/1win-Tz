import { describe, expect, it } from "vitest";
import { applyLiveOddsConsistencyGuards, pickBestBookmaker } from "@/lib/providers/sports/sync-service";
import { generateLiveFallbackMarkets } from "@/lib/providers/sports/live-odds-pricing";

describe("Live Sportsbook Odds Consistency & Anti-Arbitrage Guards", () => {
  it("suspends stale Double Chance odds when X2 > Away on a live 0-2 87' match", () => {
    const markets = [
      {
        marketKey: "1x2",
        selections: [
          { outcomeKey: "home", odds: 101.0, suspended: false },
          { outcomeKey: "draw", odds: 26.0, suspended: false },
          { outcomeKey: "away", odds: 1.01, suspended: false },
        ],
      },
      {
        marketKey: "double_chance",
        selections: [
          { outcomeKey: "1x", odds: 1.67, suspended: false },
          { outcomeKey: "12", odds: 1.25, suspended: false },
          { outcomeKey: "x2", odds: 1.33, suspended: false },
        ],
      },
      {
        marketKey: "over_under_goals",
        selections: [
          { outcomeKey: "over_0.5", line: "0.5", odds: 1.05, suspended: false },
          { outcomeKey: "over_1.5", line: "1.5", odds: 1.28, suspended: false },
          { outcomeKey: "over_2.5", line: "2.5", odds: 3.4, suspended: false },
        ],
      },
      {
        marketKey: "ht_result",
        selections: [{ outcomeKey: "ht_away", odds: 1.9, suspended: false }],
      },
      {
        marketKey: "clean_sheet_home",
        selections: [
          { outcomeKey: "yes", odds: 2.8, suspended: false },
          { outcomeKey: "no", odds: 1.4, suspended: false },
        ],
      },
    ];

    applyLiveOddsConsistencyGuards(markets, {
      homeScore: 0,
      awayScore: 2,
      clockMinute: 87,
      matchStatus: "live",
    });

    const dc = markets.find((m) => m.marketKey === "double_chance")!;
    // All Double Chance selections must be suspended when out-of-sync with live 1X2 (X2 1.33 > Away 1.01)
    expect(dc.selections.every((s) => s.suspended)).toBe(true);

    const ou = markets.find((m) => m.marketKey === "over_under_goals")!;
    expect(ou.selections.find((s) => s.outcomeKey === "over_0.5")!.suspended).toBe(true);
    expect(ou.selections.find((s) => s.outcomeKey === "over_1.5")!.suspended).toBe(true);
    expect(ou.selections.find((s) => s.outcomeKey === "over_2.5")!.suspended).toBe(false);

    expect(markets.find((m) => m.marketKey === "ht_result")!.selections[0].suspended).toBe(true);
    expect(markets.find((m) => m.marketKey === "clean_sheet_home")!.selections.every((s) => s.suspended)).toBe(true);
  });

  it("generates open, arbitrage-free live markets for a 2-1 HT match when upstream live odds pause", () => {
    const generated = generateLiveFallbackMarkets({
      homeName: "Chapelton",
      awayName: "Montego Bay United",
      homeScore: 2,
      awayScore: 1,
      clockMinute: 45,
      matchStatus: "halftime",
    });

    // Must remain open after passing through live consistency guards
    applyLiveOddsConsistencyGuards(generated, {
      homeScore: 2,
      awayScore: 1,
      clockMinute: 45,
      matchStatus: "halftime",
    });

    const m1x2 = generated.find((m) => m.marketKey === "1x2")!;
    expect(m1x2.selections.every((s) => !s.suspended)).toBe(true);
    const homeOdd = m1x2.selections.find((s) => s.outcomeKey === "home")!.odds;
    const drawOdd = m1x2.selections.find((s) => s.outcomeKey === "draw")!.odds;
    const awayOdd = m1x2.selections.find((s) => s.outcomeKey === "away")!.odds;
    // Leading home team at 2-1 HT must have lower odds than draw & away
    expect(homeOdd).toBeLessThan(drawOdd);
    expect(drawOdd).toBeLessThan(awayOdd);

    // Double Chance: 1X is clamped to floor 1.02 so it is suspended; 12 & X2 stay open and satisfy DC <= min constituent 1X2
    const dc = generated.find((m) => m.marketKey === "double_chance")!;
    expect(dc.selections.find((s) => s.outcomeKey === "1x")!.suspended).toBe(true);
    expect(dc.selections.find((s) => s.outcomeKey === "12")!.suspended).toBe(false);
    expect(dc.selections.find((s) => s.outcomeKey === "x2")!.suspended).toBe(false);
    expect(dc.selections.find((s) => s.outcomeKey === "1x")!.odds).toBeLessThanOrEqual(homeOdd);
    expect(dc.selections.find((s) => s.outcomeKey === "x2")!.odds).toBeLessThanOrEqual(drawOdd);

    // BTTS must NOT be offered since both teams already scored (2-1)
    expect(generated.find((m) => m.marketKey === "btts")).toBeUndefined();

    // Total lines must all be strictly > 3 goals (e.g. 3.5, 4.5, 5.5) and open
    const ou = generated.find((m) => m.marketKey === "over_under_goals")!;
    expect(ou.selections.length).toBeGreaterThan(0);
    expect(ou.selections.every((s) => !s.suspended && parseFloat(s.line!) > 3)).toBe(true);
  });

  it("suspends 1X2, Double Chance (1X/12/X2), and DNB on a live 3-0 match at 79' while keeping undecided markets open", () => {
    const generated = generateLiveFallbackMarkets({
      homeName: "Pusamania Borneo",
      awayName: "Arema FC",
      homeScore: 3,
      awayScore: 0,
      clockMinute: 79,
      matchStatus: "live",
    });

    applyLiveOddsConsistencyGuards(generated, {
      homeScore: 3,
      awayScore: 0,
      clockMinute: 79,
      matchStatus: "live",
    });

    const m1x2 = generated.find((m) => m.marketKey === "1x2")!;
    expect(m1x2.selections.every((s) => s.suspended)).toBe(true);

    const dc = generated.find((m) => m.marketKey === "double_chance")!;
    expect(dc.selections.every((s) => s.suspended)).toBe(true);

    // BTTS stays open when odds are inside [1.04, 24.99] since Arema FC still has 0 goals
    const btts = generated.find((m) => m.marketKey === "btts")!;
    expect(btts.selections.every((s) => !s.suspended && s.odds >= 1.04 && s.odds <= 24.99)).toBe(true);

    // Ensure no open selection anywhere has extreme odds <= 1.03 or >= 25.00
    for (const market of generated) {
      for (const sel of market.selections) {
        if (!sel.suspended) {
          expect(sel.odds).toBeGreaterThanOrEqual(1.04);
          expect(sel.odds).toBeLessThanOrEqual(24.99);
        }
      }
    }
  });

  it("prioritizes sharp tier-1 bookmakers (Bet365 / Pinnacle / 1xBet) when market depth is sufficient", () => {
    const mkBets = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: `Market ${i + 1}`,
        values: [{ value: "Home", odd: "2.00" }],
      }));

    const picked = pickBestBookmaker({
      fixture: { id: 100 },
      bookmakers: [
        { id: 99, name: "Random Small Book", bets: mkBets(18) },
        { id: 8, name: "Bet365", bets: mkBets(10) },
        { id: 11, name: "1xBet", bets: mkBets(14) },
      ],
    });
    expect(picked?.name).toBe("Bet365");

    // Still avoids a tier-1 bookie with tiny/broken market coverage (< 4 markets)
    const fallbackPicked = pickBestBookmaker({
      fixture: { id: 101 },
      bookmakers: [
        { id: 8, name: "Bet365", bets: mkBets(2) },
        { id: 11, name: "1xBet", bets: mkBets(12) },
      ],
    });
    expect(fallbackPicked?.name).toBe("1xBet");
  });

  it("anchors live fallback odds to closing pre-match 1X2 team strength", () => {
    const heavyFav = generateLiveFallbackMarkets({
      homeName: "Man City",
      awayName: "Underdog FC",
      homeScore: 0,
      awayScore: 0,
      clockMinute: 20,
      matchStatus: "live",
      preMatchOdds: { home: 1.25, draw: 6.0, away: 11.0 },
    });
    const evenMatch = generateLiveFallbackMarkets({
      homeName: "Team A",
      awayName: "Team B",
      homeScore: 0,
      awayScore: 0,
      clockMinute: 20,
      matchStatus: "live",
      preMatchOdds: { home: 2.6, draw: 3.1, away: 2.7 },
    });

    const favHome = heavyFav.find((m) => m.marketKey === "1x2")!.selections.find((s) => s.outcomeKey === "home")!.odds;
    const evenHome = evenMatch.find((m) => m.marketKey === "1x2")!.selections.find((s) => s.outcomeKey === "home")!.odds;
    expect(favHome).toBeLessThan(evenHome);
  });

  it("generates rich settlement-verified derived live markets in first half (10+ open markets)", () => {
    const generated = generateLiveFallbackMarkets({
      homeName: "Arsenal",
      awayName: "Chelsea",
      homeScore: 0,
      awayScore: 0,
      clockMinute: 22,
      matchStatus: "live",
      preMatchOdds: { home: 1.9, draw: 3.5, away: 4.1 },
    });

    applyLiveOddsConsistencyGuards(generated, {
      homeScore: 0,
      awayScore: 0,
      clockMinute: 22,
      matchStatus: "live",
    });

    const openKeys = generated
      .filter((m) => m.selections.some((s) => !s.suspended))
      .map((m) => m.marketKey);

    expect(openKeys.length).toBeGreaterThanOrEqual(12);
    expect(openKeys).toContain("dnb");
    expect(openKeys).toContain("correct_score");
    expect(openKeys).toContain("exact_goals");
    expect(openKeys).toContain("result_btts");
    expect(openKeys).toContain("ht_result");
    expect(openKeys).toContain("clean_sheet_home");

    // Verify team goal outcome keys match settlement regex: /^(home|away)_(over|under)_([0-9.]+)$/
    const homeTotals = generated.find((m) => m.marketKey === "home_team_goals")!;
    const awayTotals = generated.find((m) => m.marketKey === "away_team_goals")!;
    expect(homeTotals.selections.every((s) => /^home_(over|under)_[0-9.]+$/.test(s.outcomeKey))).toBe(true);
    expect(awayTotals.selections.every((s) => /^away_(over|under)_[0-9.]+$/.test(s.outcomeKey))).toBe(true);
  });
});
