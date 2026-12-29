/**
 * Optional SportsGameOdds v2 Enricher (https://sportsgameodds.com/docs)
 *
 * Designed to respect free/amateur tier limits (2,500 entities/month, 10 req/min)
 * while automatically unlocking more leagues when `SPORTS_GAME_ODDS_LEAGUES` is expanded
 * after upgrading the SportsGameOdds plan.
 *
 * Always fails soft (returns empty/null) if unconfigured, rate-limited, or out of credits,
 * so API-Football remains the reliable primary feed.
 */

import { roundOdds } from "@/lib/utils";
import type { GeneratedLiveMarket } from "./live-odds-pricing";

interface SgoBookmakerQuote {
  odds?: string;
  overUnder?: string;
  spread?: string;
  available?: boolean;
}

interface SgoOddItem {
  oddID?: string;
  statID?: string;
  periodID?: string;
  betTypeID?: string;
  sideID?: string;
  bookOdds?: string;
  fairOdds?: string;
  byBookmaker?: Record<string, SgoBookmakerQuote>;
}

interface SgoEvent {
  eventID?: string;
  leagueID?: string;
  teams?: {
    home?: { names?: { long?: string; medium?: string; short?: string } };
    away?: { names?: { long?: string; medium?: string; short?: string } };
  };
  status?: {
    startsAt?: string;
    live?: boolean;
    ended?: boolean;
  };
  odds?: Record<string, SgoOddItem>;
}

const DEFAULT_BOOKIE_PRIORITY = [
  "williamhill",
  "unibet",
  "draftkings",
  "fanduel",
  "betmgm",
  "bovada",
  "espnbet",
];

// Cache snapshots for 20 minutes per league to preserve amateur monthly entity quota (2,500/mo)
const CACHE_TTL_MS = 20 * 60 * 1000;
const cacheByLeague = new Map<string, { fetchedAt: number; events: SgoEvent[] }>();

function americanToDecimal(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null) return null;
  const num = Number(String(raw).trim());
  if (!Number.isFinite(num) || num === 0) return null;
  if (Math.abs(num) < 100) {
    // Already decimal if small positive number
    return num > 1.01 ? roundOdds(num) : null;
  }
  const dec = num > 0 ? 1 + num / 100 : 1 + 100 / Math.abs(num);
  if (dec < 1.02 || dec > 100) return null;
  return roundOdds(dec);
}

function pickBestSgoQuote(item: SgoOddItem): { decimal: number; line?: string } | null {
  const byBook = item.byBookmaker || {};
  for (const book of DEFAULT_BOOKIE_PRIORITY) {
    const q = byBook[book];
    if (q && q.available !== false && q.odds) {
      const dec = americanToDecimal(q.odds);
      if (dec) return { decimal: dec, line: q.overUnder || q.spread };
    }
  }
  // Fallback to any available bookmaker or composite bookOdds
  for (const q of Object.values(byBook)) {
    if (q && q.available !== false && q.odds) {
      const dec = americanToDecimal(q.odds);
      if (dec) return { decimal: dec, line: q.overUnder || q.spread };
    }
  }
  const fallbackDec = americanToDecimal(item.bookOdds);
  return fallbackDec ? { decimal: fallbackDec } : null;
}

export function normalizeTeamKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|club|united|city)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");
}

function getConfiguredLeagues(): string[] {
  const raw = process.env.SPORTS_GAME_ODDS_LEAGUES?.trim();
  if (!raw) return ["UEFA_CHAMPIONS_LEAGUE", "MLS"];
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

export function mapApiFootballLeagueToSgo(leagueId: number): string | null {
  if (leagueId === 2) return "UEFA_CHAMPIONS_LEAGUE";
  if (leagueId === 253) return "MLS";
  if (leagueId === 39) return "EPL";
  if (leagueId === 140) return "LA_LIGA";
  if (leagueId === 135) return "SERIE_A";
  if (leagueId === 78) return "BUNDESLIGA";
  if (leagueId === 61) return "LIGUE_1";
  if (leagueId === 3) return "UEFA_EUROPA_LEAGUE";
  return null;
}

export async function fetchSportsGameOddsForLeague(leagueId: string): Promise<SgoEvent[]> {
  const apiKey = process.env.SPORTS_GAME_ODDS_API_KEY?.trim();
  if (!apiKey) return [];

  const allowedLeagues = getConfiguredLeagues();
  if (!allowedLeagues.includes(leagueId.toUpperCase())) return [];

  const cached = cacheByLeague.get(leagueId);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.events;
  }

  try {
    const url = `https://api.sportsgameodds.com/v2/events?leagueID=${encodeURIComponent(
      leagueId
    )}&oddsAvailable=true&limit=10`;
    const res = await fetch(url, {
      headers: { "x-api-key": apiKey },
      cache: "no-store",
    });
    if (!res.ok) {
      // Cache empty result briefly on 4xx/429 so we don't burn quota or spam logs
      cacheByLeague.set(leagueId, { fetchedAt: Date.now(), events: [] });
      return [];
    }
    const json = (await res.json()) as { success?: boolean; data?: SgoEvent[] };
    const events = Array.isArray(json.data) ? json.data : [];
    cacheByLeague.set(leagueId, { fetchedAt: Date.now(), events });
    return events;
  } catch {
    return [];
  }
}

export function findMatchingSgoEvent(
  events: SgoEvent[],
  homeName: string,
  awayName: string,
  kickoffIso?: string
): SgoEvent | null {
  const hNorm = normalizeTeamKey(homeName);
  const aNorm = normalizeTeamKey(awayName);
  const kickoffMs = kickoffIso ? new Date(kickoffIso).getTime() : 0;

  for (const ev of events) {
    if (ev.status?.ended) continue;
    const eh = normalizeTeamKey(
      ev.teams?.home?.names?.medium || ev.teams?.home?.names?.long || ""
    );
    const ea = normalizeTeamKey(
      ev.teams?.away?.names?.medium || ev.teams?.away?.names?.long || ""
    );
    if (!eh || !ea) continue;

    const teamsMatch =
      (eh.includes(hNorm) || hNorm.includes(eh)) &&
      (ea.includes(aNorm) || aNorm.includes(ea));
    if (!teamsMatch) continue;

    if (kickoffMs && ev.status?.startsAt) {
      const evMs = new Date(ev.status.startsAt).getTime();
      if (Math.abs(evMs - kickoffMs) > 36 * 60 * 60 * 1000) continue;
    }
    return ev;
  }
  return null;
}

/**
 * Extracts normalized, settlement-verified betting markets from a SportsGameOdds v2 event.
 * Keeps `1x2`, `btts`, `over_under_goals`, and `odd_even` anchored to sharp bookmakers.
 */
export function mapSgoEventToMarkets(
  ev: SgoEvent,
  homeName: string,
  awayName: string
): GeneratedLiveMarket[] {
  const odds = Object.values(ev.odds || {});
  if (odds.length === 0) return [];

  const result: GeneratedLiveMarket[] = [];

  // Full-time regulation 1X2 (ml3way)
  let home1x2: number | null = null;
  let draw1x2: number | null = null;
  let away1x2: number | null = null;
  let bttsYes: number | null = null;
  let bttsNo: number | null = null;
  let oddGoal: number | null = null;
  let evenGoal: number | null = null;
  const ouByLine = new Map<string, { over?: number; under?: number }>();

  for (const item of odds) {
    const period = (item.periodID || "").toLowerCase();
    if (period !== "reg" && period !== "game") continue;

    const quote = pickBestSgoQuote(item);
    if (!quote) continue;
    const betType = (item.betTypeID || "").toLowerCase();
    const side = (item.sideID || "").toLowerCase();
    const stat = (item.statID || "").toLowerCase();
    const oid = (item.oddID || "").toLowerCase();

    if (betType === "ml3way" && stat === "points") {
      if (side === "home" && !home1x2) home1x2 = quote.decimal;
      if (side === "draw" && !draw1x2) draw1x2 = quote.decimal;
      if (side === "away" && !away1x2) away1x2 = quote.decimal;
    } else if (betType === "yn" && oid.includes("btts")) {
      if (side === "yes" && !bttsYes) bttsYes = quote.decimal;
      if (side === "no" && !bttsNo) bttsNo = quote.decimal;
    } else if (betType === "eo" && stat === "points" && oid.includes("all")) {
      if (side === "odd" && !oddGoal) oddGoal = quote.decimal;
      if (side === "even" && !evenGoal) evenGoal = quote.decimal;
    } else if (betType === "ou" && stat === "points" && oid.includes("all")) {
      const lineNum = Number(quote.line);
      if (Number.isFinite(lineNum) && lineNum % 1 === 0.5 && lineNum >= 0.5 && lineNum <= 6.5) {
        const lineStr = lineNum.toFixed(1);
        const cur = ouByLine.get(lineStr) || {};
        if (side === "over" && !cur.over) cur.over = quote.decimal;
        if (side === "under" && !cur.under) cur.under = quote.decimal;
        ouByLine.set(lineStr, cur);
      }
    }
  }

  if (home1x2 && draw1x2 && away1x2) {
    result.push({
      marketKey: "1x2",
      name: "Full time result",
      category: "main",
      displayOrder: 1,
      selections: [
        { outcomeKey: "home", label: homeName, odds: home1x2, suspended: false },
        { outcomeKey: "draw", label: "Draw", odds: draw1x2, suspended: false },
        { outcomeKey: "away", label: awayName, odds: away1x2, suspended: false },
      ],
    });
  }

  if (bttsYes && bttsNo) {
    result.push({
      marketKey: "btts",
      name: "Both Teams to Score",
      category: "main",
      displayOrder: 4,
      selections: [
        { outcomeKey: "yes", label: "Yes", odds: bttsYes, suspended: false },
        { outcomeKey: "no", label: "No", odds: bttsNo, suspended: false },
      ],
    });
  }

  const ouSels: GeneratedLiveMarket["selections"] = [];
  for (const [lineStr, pair] of [...ouByLine.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
    if (pair.under && pair.over) {
      ouSels.push(
        { outcomeKey: `under_${lineStr}`, label: `Under ${lineStr}`, line: lineStr, odds: pair.under, suspended: false },
        { outcomeKey: `over_${lineStr}`, label: `Over ${lineStr}`, line: lineStr, odds: pair.over, suspended: false }
      );
    }
  }
  if (ouSels.length > 0) {
    result.push({
      marketKey: "over_under_goals",
      name: "Total",
      category: "goals",
      displayOrder: 5,
      selections: ouSels,
    });
  }

  if (oddGoal && evenGoal) {
    result.push({
      marketKey: "odd_even",
      name: "Odd/Even",
      category: "goals",
      displayOrder: 6,
      selections: [
        { outcomeKey: "even", label: "Even", odds: evenGoal, suspended: false },
        { outcomeKey: "odd", label: "Odd", odds: oddGoal, suspended: false },
      ],
    });
  }

  return result;
}
