import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  betSelections,
  competitions,
  countries,
  markets,
  matches,
  matchEvents,
  oddsHistory,
  seasons,
  selections,
  teams,
} from "@/db/schema";
import { settleMatchAndBets } from "@/lib/betting/engine";
import { publishLiveEvent } from "@/lib/realtime/live-bus";
import { roundOdds } from "@/lib/utils";
import {
  generateLiveFallbackMarkets,
  isMatchResultEffectivelyDecided,
  LIVE_MAX_OPEN_ODDS,
  LIVE_MIN_OPEN_ODDS,
  RESULT_MARKET_KEYS,
  type GeneratedLiveMarket,
} from "./live-odds-pricing";
import {
  fetchSportsGameOddsForLeague,
  findMatchingSgoEvent,
  mapApiFootballLeagueToSgo,
  mapSgoEventToMarkets,
} from "./sportsgameodds";

const BASE_URL = process.env.API_FOOTBALL_BASE_URL || "https://v3.football.api-sports.io";

// Priority competitions (Major European & CAF leagues)
const EXCLUDED_LEAGUE_IDS = new Set<number>([567]);
const PRIORITY_LEAGUE_IDS = new Map<number, { priority: number; slug?: string }>([
  [39, { priority: 1, slug: "english-premier-league" }],
  [2, { priority: 2, slug: "uefa-champions-league" }],
  [12, { priority: 3, slug: "caf-champions-league" }],
  [140, { priority: 4, slug: "la-liga" }],
  [78, { priority: 5, slug: "bundesliga" }],
  [135, { priority: 6, slug: "serie-a" }],
  [61, { priority: 7, slug: "ligue-1" }],
  [3, { priority: 8, slug: "uefa-europa-league" }],
  [848, { priority: 9, slug: "uefa-conference-league" }],
  [20, { priority: 10, slug: "caf-confederation-cup" }],
  [48, { priority: 11 }], // England League Cup / EFL Cup
  [45, { priority: 12 }], // FA Cup
  [40, { priority: 13 }], // EFL Championship
  [94, { priority: 14 }], // Portugal Primeira Liga
  [88, { priority: 15 }], // Netherlands Eredivisie
  [203, { priority: 16 }], // Turkey Super Lig
]);

interface ApiFootballFixtureItem {
  fixture: {
    id: number;
    date: string;
    status: { short: string; elapsed: number | null };
  };
  league: {
    id: number;
    name: string;
    country: string;
    season: number;
    logo?: string;
    flag?: string;
  };
  teams: {
    home: { id: number; name: string; logo?: string };
    away: { id: number; name: string; logo?: string };
  };
  goals: { home: number | null; away: number | null };
  score?: {
    halftime?: { home: number | null; away: number | null };
  };
  events?: Array<{
    time: { elapsed: number | null };
    team: { id: number };
    player: { name: string | null };
    type: string;
    detail: string | null;
  }>;
}

interface ApiFootballLiveOddsItem {
  fixture: { id: number };
  status?: {
    stopped?: boolean;
    blocked?: boolean;
    finished?: boolean;
  };
  odds: Array<{
    id: number;
    name: string;
    values: Array<{
      value: string | number;
      odd: string;
      handicap?: string;
      suspended?: boolean;
    }>;
  }>;
}

interface ApiFootballPreMatchOddsItem {
  fixture: { id: number };
  bookmakers: Array<{
    id: number;
    name: string;
    bets: Array<{
      id: number;
      name: string;
      values: Array<{
        value: string | number;
        odd: string;
      }>;
    }>;
  }>;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

function mapStatus(short: string): "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled" | "abandoned" {
  if (["1H", "2H", "ET", "P", "BT", "LIVE"].includes(short)) return "live";
  if (short === "HT") return "halftime";
  if (["FT", "AET", "PEN"].includes(short)) return "finished";
  if (["PST", "SUSP", "INT"].includes(short)) return "postponed";
  if (["CANC", "AWD", "WO"].includes(short)) return "cancelled";
  if (short === "ABD") return "abandoned";
  return "scheduled";
}

function mapApiFootballMarket(
  betName: string,
  homeName: string,
  awayName: string,
  values: Array<{ value: string | number; odd: string; handicap?: string; suspended?: boolean }>
): {
  marketKey: string;
  name: string;
  category: string;
  displayOrder: number;
  selections: Array<{ outcomeKey: string; label: string; line?: string; odds: number; suspended: boolean }>;
} | null {
  const lower = betName.toLowerCase();

  const cleanOdd = (oddStr: string) => {
    const n = parseFloat(oddStr);
    return Number.isFinite(n) && n >= 1.01 ? roundOdds(n) : null;
  };

  if (lower === "match winner" || lower === "fulltime result" || lower === "final score") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") {
        mapped.push({ outcomeKey: "home", label: `${homeName} (1)`, odds: odd, suspended: Boolean(v.suspended) });
      } else if (val === "draw" || val === "x") {
        mapped.push({ outcomeKey: "draw", label: "Draw (X)", odds: odd, suspended: Boolean(v.suspended) });
      } else if (val === "away" || val === "2") {
        mapped.push({ outcomeKey: "away", label: `${awayName} (2)`, odds: odd, suspended: Boolean(v.suspended) });
      }
    }
    if (mapped.length === 3) {
      return { marketKey: "1x2", name: "Match Result (1X2)", category: "main", displayOrder: 1, selections: mapped };
    }
  }

  if (lower === "double chance") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val.includes("home/draw") || val === "1x") {
        mapped.push({ outcomeKey: "1x", label: `${homeName} or Draw (1X)`, odds: odd, suspended: Boolean(v.suspended) });
      } else if (val.includes("home/away") || val === "12") {
        mapped.push({ outcomeKey: "12", label: `${homeName} or ${awayName} (12)`, odds: odd, suspended: Boolean(v.suspended) });
      } else if (val.includes("draw/away") || val === "x2") {
        mapped.push({ outcomeKey: "x2", label: `Draw or ${awayName} (X2)`, odds: odd, suspended: Boolean(v.suspended) });
      }
    }
    if (mapped.length >= 2) {
      return { marketKey: "double_chance", name: "Double Chance", category: "main", displayOrder: 2, selections: mapped };
    }
  }

  if (lower === "draw no bet" || lower === "home/away") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") {
        mapped.push({ outcomeKey: "home", label: `${homeName} (DNB)`, odds: odd, suspended: Boolean(v.suspended) });
      } else if (val === "away" || val === "2") {
        mapped.push({ outcomeKey: "away", label: `${awayName} (DNB)`, odds: odd, suspended: Boolean(v.suspended) });
      }
    }
    if (mapped.length === 2) {
      return { marketKey: "dnb", name: "Draw No Bet", category: "main", displayOrder: 3, selections: mapped };
    }
  }

  if (lower === "both teams score" || lower === "both teams to score") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "yes") mapped.push({ outcomeKey: "yes", label: "Yes (GG)", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "no") mapped.push({ outcomeKey: "no", label: "No (NG)", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "btts", name: "Both Teams To Score (BTTS)", category: "goals", displayOrder: 4, selections: mapped };
    }
  }

  if (lower === "goals over/under" || lower === "over/under line" || lower === "match goals") {
    const wantedLines = new Set(["0.5", "1.5", "2.5", "3.5", "4.5", "5.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const str = String(v.value).trim();
      const handicap = v.handicap?.trim();
      let side: "over" | "under" | null = null;
      let line: string | null = null;

      if (handicap && wantedLines.has(handicap)) {
        if (str.toLowerCase() === "over") side = "over";
        if (str.toLowerCase() === "under") side = "under";
        line = handicap;
      } else {
        const m = str.match(/^(over|under)\s+([0-9.]+)$/i);
        if (m && wantedLines.has(m[2])) {
          side = m[1].toLowerCase() as "over" | "under";
          line = m[2];
        }
      }

      if (side && line) {
        const key = `${side}_${line}`;
        if (!seen.has(key)) {
          seen.add(key);
          mapped.push({
            outcomeKey: key,
            label: `${side === "over" ? "Over" : "Under"} ${line}`,
            line,
            odds: odd,
            suspended: Boolean(v.suspended),
          });
        }
      }
    }
    if (mapped.length >= 2) {
      return { marketKey: "over_under_goals", name: "Over / Under Goals", category: "goals", displayOrder: 5, selections: mapped };
    }
  }

  if (lower === "exact score" || lower === "correct score") {
    const wantedScores = new Set([
      "1:0", "2:0", "2:1", "3:0", "3:1", "3:2",
      "0:0", "1:1", "2:2",
      "0:1", "0:2", "1:2", "0:3", "1:3", "2:3",
    ]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      const norm = String(v.value).trim().replace("-", ":");
      if (!odd || !wantedScores.has(norm) || seen.has(norm)) continue;
      seen.add(norm);
      const key = norm.replace(":", "-");
      mapped.push({ outcomeKey: key, label: norm.replace(":", " - "), odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 3) {
      return { marketKey: "correct_score", name: "Correct Score", category: "goals", displayOrder: 6, selections: mapped };
    }
  }

  if (lower === "first half winner" || lower === "1st half winner") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") mapped.push({ outcomeKey: "ht_home", label: `${homeName} (1st Half)`, odds: odd, suspended: Boolean(v.suspended) });
      if (val === "draw" || val === "x") mapped.push({ outcomeKey: "ht_draw", label: "Draw (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "away" || val === "2") mapped.push({ outcomeKey: "ht_away", label: `${awayName} (1st Half)`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 3) {
      return { marketKey: "ht_result", name: "Half-Time Result", category: "halves", displayOrder: 7, selections: mapped };
    }
  }

  if (lower === "ht/ft double" || lower === "half time/full time") {
    const codeMap: Record<string, string> = { home: "1", draw: "x", away: "2", "1": "1", x: "x", "2": "2" };
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const parts = String(v.value).toLowerCase().split("/").map((p) => p.trim());
      if (parts.length !== 2) continue;
      const c1 = codeMap[parts[0]];
      const c2 = codeMap[parts[1]];
      if (!c1 || !c2) continue;
      const key = `${c1}/${c2}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${key.toUpperCase()}`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 4) {
      return { marketKey: "ht_ft", name: "Half-Time / Full-Time", category: "halves", displayOrder: 8, selections: mapped };
    }
  }

  if (lower === "second half winner" || lower === "2nd half winner") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") mapped.push({ outcomeKey: "2h_home", label: `${homeName} (2nd Half)`, odds: odd, suspended: Boolean(v.suspended) });
      if (val === "draw" || val === "x") mapped.push({ outcomeKey: "2h_draw", label: "Draw (2nd Half)", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "away" || val === "2") mapped.push({ outcomeKey: "2h_away", label: `${awayName} (2nd Half)`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 3) {
      return { marketKey: "second_half_winner", name: "2nd Half Result", category: "halves", displayOrder: 9, selections: mapped };
    }
  }

  if (lower === "double chance - first half") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val.includes("home/draw") || val === "1x") mapped.push({ outcomeKey: "1x", label: "1X (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("home/away") || val === "12") mapped.push({ outcomeKey: "12", label: "12 (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("draw/away") || val === "x2") mapped.push({ outcomeKey: "x2", label: "X2 (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "double_chance_ht", name: "Double Chance (1st Half)", category: "halves", displayOrder: 10, selections: mapped };
    }
  }

  if (lower === "goals over/under first half" || lower === "1st half goals over/under") {
    const wantedLines = new Set(["0.5", "1.5", "2.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${m[1]} ${m[2]} (1H)`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "over_under_ht", name: "1st Half Over / Under Goals", category: "halves", displayOrder: 11, selections: mapped };
    }
  }

  if (lower === "goals over/under - second half" || lower === "2nd half goals over/under") {
    const wantedLines = new Set(["0.5", "1.5", "2.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${m[1]} ${m[2]} (2H)`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "over_under_2h", name: "2nd Half Over / Under Goals", category: "halves", displayOrder: 12, selections: mapped };
    }
  }

  if (lower === "both teams score - first half" || lower === "both teams to score - first half") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "yes") mapped.push({ outcomeKey: "yes", label: "Yes (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "no") mapped.push({ outcomeKey: "no", label: "No (1st Half)", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "btts_ht", name: "Both Teams Score (1st Half)", category: "halves", displayOrder: 13, selections: mapped };
    }
  }

  if (lower === "both teams to score - second half" || lower === "both teams score - second half") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "yes") mapped.push({ outcomeKey: "yes", label: "Yes (2nd Half)", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "no") mapped.push({ outcomeKey: "no", label: "No (2nd Half)", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "btts_2h", name: "Both Teams Score (2nd Half)", category: "halves", displayOrder: 14, selections: mapped };
    }
  }

  if (lower === "asian handicap") {
    const wantedLines = new Set(["-1.5", "-1", "-0.5", "0", "+0.5", "+1", "+1.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(home|away)\s+([+-]?[0-9.]+)$/i);
      if (!m) continue;
      const side = m[1].toLowerCase();
      const rawLine = m[2].startsWith("+") || m[2].startsWith("-") || m[2] === "0" ? m[2] : `+${m[2]}`;
      if (!wantedLines.has(rawLine)) continue;
      const key = `${side}_${rawLine}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({
        outcomeKey: key,
        label: `${side === "home" ? homeName : awayName} (${rawLine})`,
        line: rawLine,
        odds: odd,
        suspended: Boolean(v.suspended),
      });
    }
    if (mapped.length >= 2) {
      return { marketKey: "asian_handicap", name: "Asian Handicap", category: "handicaps", displayOrder: 15, selections: mapped };
    }
  }

  if (lower === "handicap result" || lower === "3-way handicap") {
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const str = String(v.value).trim();
      const m = str.match(/^(home|draw|away)\s+([+-][12])$/i);
      if (!m) continue;
      const key = `${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const labelSide = m[1].toLowerCase() === "home" ? homeName : m[1].toLowerCase() === "away" ? awayName : "Draw";
      mapped.push({ outcomeKey: key, label: `${labelSide} (${m[2]})`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 3) {
      return { marketKey: "european_handicap", name: "European Handicap (3-Way)", category: "handicaps", displayOrder: 16, selections: mapped };
    }
  }

  if (lower === "team to score first") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") mapped.push({ outcomeKey: "home", label: homeName, odds: odd, suspended: Boolean(v.suspended) });
      else if (val === "away" || val === "2") mapped.push({ outcomeKey: "away", label: awayName, odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("no") || val === "none") mapped.push({ outcomeKey: "none", label: "No Goal", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "first_team_score", name: "First Team To Score", category: "goals", displayOrder: 17, selections: mapped };
    }
  }

  if (lower === "team to score last") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") mapped.push({ outcomeKey: "home", label: homeName, odds: odd, suspended: Boolean(v.suspended) });
      else if (val === "away" || val === "2") mapped.push({ outcomeKey: "away", label: awayName, odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("no") || val === "none") mapped.push({ outcomeKey: "none", label: "No Goal", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "last_team_score", name: "Last Team To Score", category: "goals", displayOrder: 18, selections: mapped };
    }
  }

  if (lower === "total - home") {
    const wantedLines = new Set(["0.5", "1.5", "2.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `home_${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${homeName} ${m[1]} ${m[2]}`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "home_team_goals", name: `${homeName} Total Goals`, category: "goals", displayOrder: 19, selections: mapped };
    }
  }

  if (lower === "total - away") {
    const wantedLines = new Set(["0.5", "1.5", "2.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `away_${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${awayName} ${m[1]} ${m[2]}`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "away_team_goals", name: `${awayName} Total Goals`, category: "goals", displayOrder: 20, selections: mapped };
    }
  }

  if (lower === "clean sheet - home") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "yes") mapped.push({ outcomeKey: "yes", label: `${homeName} Clean Sheet: Yes`, odds: odd, suspended: Boolean(v.suspended) });
      if (val === "no") mapped.push({ outcomeKey: "no", label: `${homeName} Clean Sheet: No`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "clean_sheet_home", name: `Clean Sheet - ${homeName}`, category: "goals", displayOrder: 21, selections: mapped };
    }
  }

  if (lower === "clean sheet - away") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "yes") mapped.push({ outcomeKey: "yes", label: `${awayName} Clean Sheet: Yes`, odds: odd, suspended: Boolean(v.suspended) });
      if (val === "no") mapped.push({ outcomeKey: "no", label: `${awayName} Clean Sheet: No`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "clean_sheet_away", name: `Clean Sheet - ${awayName}`, category: "goals", displayOrder: 22, selections: mapped };
    }
  }

  if (lower === "odd/even") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "odd") mapped.push({ outcomeKey: "odd", label: "Odd Goals", odds: odd, suspended: Boolean(v.suspended) });
      if (val === "even") mapped.push({ outcomeKey: "even", label: "Even Goals", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length === 2) {
      return { marketKey: "odd_even", name: "Total Goals Odd / Even", category: "goals", displayOrder: 23, selections: mapped };
    }
  }

  if (lower === "highest scoring half") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val.includes("1st") || val.includes("first")) mapped.push({ outcomeKey: "1h", label: "1st Half", odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("2nd") || val.includes("second")) mapped.push({ outcomeKey: "2h", label: "2nd Half", odds: odd, suspended: Boolean(v.suspended) });
      else if (val.includes("draw") || val.includes("equal") || val.includes("tie")) mapped.push({ outcomeKey: "equal", label: "Equal", odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "highest_scoring_half", name: "Highest Scoring Half", category: "halves", displayOrder: 24, selections: mapped };
    }
  }

  if (lower === "exact goals number") {
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const str = String(v.value).trim();
      const norm = str.toLowerCase().replace("more ", "").replace(" goals", "").trim();
      if (!/^[0-6]\+?$/.test(norm) || seen.has(norm)) continue;
      seen.add(norm);
      mapped.push({ outcomeKey: norm, label: `${norm} Goals`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 3) {
      return { marketKey: "exact_goals", name: "Exact Total Goals", category: "goals", displayOrder: 25, selections: mapped };
    }
  }

  if (lower === "win to nil") {
    const mapped = [];
    for (const v of values) {
      const val = String(v.value).toLowerCase();
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      if (val === "home" || val === "1") mapped.push({ outcomeKey: "home", label: `${homeName} Win to Nil`, odds: odd, suspended: Boolean(v.suspended) });
      if (val === "away" || val === "2") mapped.push({ outcomeKey: "away", label: `${awayName} Win to Nil`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "win_to_nil", name: "Win To Nil", category: "main", displayOrder: 26, selections: mapped };
    }
  }

  if (lower === "result/both teams score") {
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const parts = String(v.value).toLowerCase().split("/").map((p) => p.trim());
      if (parts.length !== 2) continue;
      const side = parts[0] === "home" ? "home" : parts[0] === "away" ? "away" : parts[0] === "draw" ? "draw" : null;
      const yn = parts[1] === "yes" ? "yes" : parts[1] === "no" ? "no" : null;
      if (!side || !yn) continue;
      const key = `${side}_${yn}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const sideLabel = side === "home" ? homeName : side === "away" ? awayName : "Draw";
      mapped.push({ outcomeKey: key, label: `${sideLabel} & ${yn === "yes" ? "BTTS Yes" : "BTTS No"}`, odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 4) {
      return { marketKey: "result_btts", name: "Result & Both Teams To Score", category: "main", displayOrder: 27, selections: mapped };
    }
  }

  if (lower === "corners over under" || lower === "total corners" || lower === "corners over/under") {
    const wantedLines = new Set(["7.5", "8.5", "9.5", "10.5", "11.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${m[1]} ${m[2]} Corners`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "total_corners", name: "Total Corners", category: "stats", displayOrder: 28, selections: mapped };
    }
  }

  if (lower === "cards over/under" || lower === "total cards" || lower === "yellow cards over/under") {
    const wantedLines = new Set(["2.5", "3.5", "4.5", "5.5"]);
    const mapped = [];
    const seen = new Set<string>();
    for (const v of values) {
      const odd = cleanOdd(v.odd);
      if (!odd) continue;
      const m = String(v.value).trim().match(/^(over|under)\s+([0-9.]+)$/i);
      if (!m || !wantedLines.has(m[2])) continue;
      const key = `${m[1].toLowerCase()}_${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      mapped.push({ outcomeKey: key, label: `${m[1]} ${m[2]} Cards`, line: m[2], odds: odd, suspended: Boolean(v.suspended) });
    }
    if (mapped.length >= 2) {
      return { marketKey: "total_cards", name: "Total Cards", category: "stats", displayOrder: 29, selections: mapped };
    }
  }

  return null;
}

const PREFERRED_BOOKMAKER_NAMES = [
  "bet365",
  "pinnacle",
  "1xbet",
  "betano",
  "betway",
  "william hill",
  "unibet",
  "marathonbet",
  "bwin",
  "betfair",
];

function getBookmakerTier(name: string): number {
  const norm = name.trim().toLowerCase();
  const idx = PREFERRED_BOOKMAKER_NAMES.findIndex((p) => norm.includes(p));
  return idx === -1 ? PREFERRED_BOOKMAKER_NAMES.length + 1 : idx;
}

export function pickBestBookmaker(po?: ApiFootballPreMatchOddsItem) {
  if (!po?.bookmakers?.length) return undefined;
  return [...po.bookmakers].sort((a, b) => {
    const aHasDepth = (a.bets?.length || 0) >= 4;
    const bHasDepth = (b.bets?.length || 0) >= 4;
    if (aHasDepth !== bHasDepth) return aHasDepth ? -1 : 1;

    const tierDiff = getBookmakerTier(a.name) - getBookmakerTier(b.name);
    if (tierDiff !== 0) return tierDiff;

    return (b.bets?.length || 0) - (a.bets?.length || 0);
  })[0];
}

async function loadStoredPreMatch1x2Odds(
  db: Awaited<ReturnType<typeof ensureDatabaseReady>>,
  matchId: number
): Promise<{ home?: number | null; draw?: number | null; away?: number | null } | null> {
  const rows = await db
    .select({
      selectionId: selections.id,
      outcomeKey: selections.outcomeKey,
    })
    .from(selections)
    .innerJoin(markets, eq(selections.marketId, markets.id))
    .where(and(eq(markets.matchId, matchId), eq(markets.marketKey, "1x2")));

  if (rows.length === 0) return null;
  const outcomeBySelId = new Map(rows.map((r) => [r.selectionId, r.outcomeKey]));
  const historyRows = await db
    .select({
      selectionId: oddsHistory.selectionId,
      newOdds: oddsHistory.newOdds,
      source: oddsHistory.source,
    })
    .from(oddsHistory)
    .where(
      inArray(
        oddsHistory.selectionId,
        rows.map((r) => r.selectionId)
      )
    )
    .orderBy(desc(oddsHistory.recordedAt))
    .limit(60);

  const result: { home?: number; draw?: number; away?: number } = {};
  for (const h of historyRows) {
    const src = (h.source || "").toLowerCase();
    // Skip any in-play / live ticks so we anchor strictly to the closing pre-match line
    if (src.includes("live") || src.includes("poisson")) continue;
    const key = outcomeBySelId.get(h.selectionId);
    const parsed = parseFloat(h.newOdds);
    if (!Number.isFinite(parsed) || parsed <= 1.01) continue;
    if (key === "home" && result.home === undefined) result.home = parsed;
    if (key === "draw" && result.draw === undefined) result.draw = parsed;
    if (key === "away" && result.away === undefined) result.away = parsed;
    if (result.home && result.draw && result.away) break;
  }

  return result.home && result.away ? result : null;
}

async function apiFootballFetchPaged<T>(
  endpoint: string
): Promise<{ response: T; paging?: { current: number; total: number } }> {
  const apiKey = process.env.API_FOOTBALL_KEY?.trim();
  if (!apiKey) throw new Error("API_FOOTBALL_KEY is not configured");

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { "x-apisports-key": apiKey },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`API-Football HTTP ${res.status} on ${endpoint}`);
  }
  const json = (await res.json()) as {
    response: T;
    paging?: { current: number; total: number };
    errors?: Record<string, string> | string[];
  };
  return { response: json.response, paging: json.paging };
}

async function apiFootballFetch<T>(endpoint: string): Promise<T> {
  const { response } = await apiFootballFetchPaged<T>(endpoint);
  return response;
}

const syncThrottle = globalThis as unknown as {
  __lastApiFootballLiveSyncAt?: number;
  __lastApiFootballFullSyncAt?: number;
  __apiFootballSyncInFlight?: Promise<SyncSummary> | null;
};

export interface SyncSummary {
  liveFixturesSynced: number;
  upcomingFixturesSynced: number;
  marketsUpserted: number;
  settledBetsCount: number;
  apiCallsUsed: number;
  syncedAt: string;
}

async function upsertFixture(
  item: ApiFootballFixtureItem
): Promise<{ matchId: number; status: string; homeName: string; awayName: string }> {
  const db = await ensureDatabaseReady();

  // 1. Country
  const countryName = item.league.country || "International";
  const countryCode = countryName.slice(0, 2).toUpperCase();
  let [countryRow] = await db
    .select()
    .from(countries)
    .where(eq(countries.name, countryName))
    .limit(1);

  if (!countryRow) {
    const uniqueCode = slugify(countryName).slice(0, 12).toUpperCase() || countryCode;
    const existingByCode = await db
      .select()
      .from(countries)
      .where(eq(countries.code, uniqueCode))
      .limit(1);
    if (existingByCode[0]) {
      countryRow = existingByCode[0];
    } else {
      [countryRow] = await db
        .insert(countries)
        .values({ code: uniqueCode, name: countryName, flagEmoji: "⚽" })
        .returning();
    }
  }

  // 2. Competition
  const priorityInfo = PRIORITY_LEAGUE_IDS.get(item.league.id);
  const compSlug = priorityInfo?.slug || `${slugify(countryName)}-${slugify(item.league.name)}-${item.league.id}`;
  let [compRow] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.slug, compSlug))
    .limit(1);

  if (!compRow) {
    [compRow] = await db
      .insert(competitions)
      .values({
        countryId: countryRow.id,
        slug: compSlug,
        name: item.league.name,
        sportSlug: "football",
        priority: priorityInfo?.priority ?? 60,
        isPopular: Boolean(priorityInfo),
        isActive: true,
        logoUrl: item.league.logo || null,
        flagUrl: item.league.flag || null,
        externalProvider: "api-football",
        externalId: String(item.league.id),
      })
      .returning();
  } else if (
    (item.league.logo && compRow.logoUrl !== item.league.logo) ||
    (item.league.flag && compRow.flagUrl !== item.league.flag)
  ) {
    const [updatedComp] = await db
      .update(competitions)
      .set({
        logoUrl: item.league.logo || compRow.logoUrl,
        flagUrl: item.league.flag || compRow.flagUrl,
        externalProvider: "api-football",
        externalId: String(item.league.id),
      })
      .where(eq(competitions.id, compRow.id))
      .returning();
    compRow = updatedComp;
  }

  // 3. Season
  const seasonName = String(item.league.season || new Date().getUTCFullYear());
  let [seasonRow] = await db
    .select()
    .from(seasons)
    .where(and(eq(seasons.competitionId, compRow.id), eq(seasons.name, seasonName)))
    .limit(1);

  if (!seasonRow) {
    [seasonRow] = await db
      .insert(seasons)
      .values({ competitionId: compRow.id, name: seasonName, isCurrent: true })
      .returning();
  }

  // 4. Home & Away Teams
  const upsertTeam = async (t: { id: number; name: string; logo?: string }) => {
    const extId = String(t.id);
    const tSlug = `${slugify(t.name)}-${t.id}`;
    const [byExt] = await db
      .select()
      .from(teams)
      .where(and(eq(teams.externalProvider, "api-football"), eq(teams.externalId, extId)))
      .limit(1);
    if (byExt) {
      if (t.logo && byExt.logoUrl !== t.logo) {
        await db.update(teams).set({ logoUrl: t.logo }).where(eq(teams.id, byExt.id));
      }
      return byExt;
    }

    const [bySlug] = await db.select().from(teams).where(eq(teams.slug, tSlug)).limit(1);
    if (bySlug) return bySlug;

    const code = t.name
      .replace(/[^A-Za-z]/g, "")
      .slice(0, 3)
      .toUpperCase() || "FC";

    const [inserted] = await db
      .insert(teams)
      .values({
        countryId: countryRow.id,
        slug: tSlug,
        name: t.name,
        shortName: t.name.length > 18 ? t.name.slice(0, 17).trim() : t.name,
        code,
        primaryColor: "#0075FF",
        logoUrl: t.logo || null,
        externalProvider: "api-football",
        externalId: extId,
      })
      .returning();
    return inserted;
  };

  const [homeTeam, awayTeam] = await Promise.all([
    upsertTeam(item.teams.home),
    upsertTeam(item.teams.away),
  ]);

  const mappedStatus = mapStatus(item.fixture.status.short);
  const extFixId = String(item.fixture.id);

  let [matchRow] = await db
    .select()
    .from(matches)
    .where(and(eq(matches.externalProvider, "api-football"), eq(matches.externalId, extFixId)))
    .limit(1);

  if (matchRow) {
    const nextHome = item.goals.home ?? 0;
    const nextAway = item.goals.away ?? 0;
    const nextClock = item.fixture.status.elapsed;
    const changed =
      matchRow.homeScore !== nextHome ||
      matchRow.awayScore !== nextAway ||
      matchRow.clockMinute !== nextClock ||
      matchRow.status !== mappedStatus;

    await db
      .update(matches)
      .set({
        status: mappedStatus,
        clockMinute: nextClock,
        homeScore: nextHome,
        awayScore: nextAway,
        htHomeScore: item.score?.halftime?.home ?? matchRow.htHomeScore,
        htAwayScore: item.score?.halftime?.away ?? matchRow.htAwayScore,
        kickoffAt: new Date(item.fixture.date),
        updatedAt: new Date(),
      })
      .where(eq(matches.id, matchRow.id));

    if (changed) {
      publishLiveEvent({
        type: "match_clock",
        timestamp: new Date().toISOString(),
        matchId: matchRow.id,
        clockMinute: nextClock,
        homeScore: nextHome,
        awayScore: nextAway,
        matchStatus: mappedStatus,
      });
    }
  } else {
    [matchRow] = await db
      .insert(matches)
      .values({
        competitionId: compRow.id,
        seasonId: seasonRow.id,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        kickoffAt: new Date(item.fixture.date),
        status: mappedStatus,
        clockMinute: item.fixture.status.elapsed,
        homeScore: item.goals.home ?? 0,
        awayScore: item.goals.away ?? 0,
        htHomeScore: item.score?.halftime?.home ?? null,
        htAwayScore: item.score?.halftime?.away ?? null,
        isFeatured: Boolean(priorityInfo),
        isDemoData: false,
        externalProvider: "api-football",
        externalId: extFixId,
      })
      .returning();
  }

  // Upsert recent match events if included in live payload
  if (item.events && item.events.length > 0) {
    const existingEv = await db
      .select({ id: matchEvents.id })
      .from(matchEvents)
      .where(eq(matchEvents.matchId, matchRow.id));

    if (item.events.length > existingEv.length) {
      await db.delete(matchEvents).where(eq(matchEvents.matchId, matchRow.id));
      const cleanEvents = item.events
        .filter((e) => e.time.elapsed != null && e.player.name)
        .slice(-15)
        .map((e) => {
          const tLower = e.type.toLowerCase();
          let evType = "goal";
          if (tLower === "card") {
            evType = (e.detail || "").toLowerCase().includes("red") ? "red_card" : "yellow_card";
          } else if (tLower === "subst") {
            evType = "substitution";
          } else if (tLower === "var") {
            evType = "var";
          }
          return {
            matchId: matchRow.id,
            minute: e.time.elapsed || 1,
            eventType: evType,
            teamSide: e.team.id === item.teams.home.id ? "home" : "away",
            playerName: e.player.name || "Player",
            detail: e.detail || null,
          };
        });

      if (cleanEvents.length > 0) {
        await db.insert(matchEvents).values(cleanEvents);
      }
    }
  }

  return {
    matchId: matchRow.id,
    status: mappedStatus,
    homeName: homeTeam.shortName,
    awayName: awayTeam.shortName,
  };
}

const CORE_WORLDWIDE_MARKET_KEYS = new Set([
  "1x2",
  "double_chance",
  "dnb",
  "btts",
  "over_under_goals",
  "ht_result",
  "ht_ft",
  "asian_handicap",
  "correct_score",
  "home_team_goals",
  "away_team_goals",
]);

export interface LiveMatchOddsContext {
  homeScore: number;
  awayScore: number;
  clockMinute: number | null;
  matchStatus: string;
}

const FIRST_HALF_MARKET_KEYS = new Set([
  "ht_result",
  "double_chance_ht",
  "over_under_ht",
  "btts_ht",
]);

/**
 * Sportsbook consistency & anti-arbitrage guard for live odds snapshots:
 * - Suspends already-decided/impossible lines (1st-half markets after 45', O/U lines below total goals,
 *   BTTS when both scored, clean sheet after conceding, impossible correct scores, first team to score after a goal).
 * - Suspends Double Chance selections that contradict open 1X2 odds (e.g. X2 > Away or 1X > Home).
 */
export function applyLiveOddsConsistencyGuards<
  T extends {
    marketKey: string;
    selections: Array<{ outcomeKey: string; line?: string; odds: number; suspended: boolean }>;
  }
>(mappedList: T[], ctx: LiveMatchOddsContext): T[] {
  const totalGoals = Math.max(0, ctx.homeScore) + Math.max(0, ctx.awayScore);
  const pastFirstHalf = ctx.matchStatus === "halftime" || (ctx.clockMinute ?? 0) >= 45;
  const resultDecided = isMatchResultEffectivelyDecided(
    ctx.homeScore,
    ctx.awayScore,
    ctx.clockMinute,
    ctx.matchStatus
  );

  // Read open 1X2 odds from this live snapshot to validate Double Chance
  const m1x2 = mappedList.find((m) => m.marketKey === "1x2");
  const open1x2 = {
    home: m1x2?.selections.find((s) => s.outcomeKey === "home" && !s.suspended)?.odds ?? null,
    draw: m1x2?.selections.find((s) => s.outcomeKey === "draw" && !s.suspended)?.odds ?? null,
    away: m1x2?.selections.find((s) => s.outcomeKey === "away" && !s.suspended)?.odds ?? null,
  };

  for (const m of mappedList) {
    if (pastFirstHalf && FIRST_HALF_MARKET_KEYS.has(m.marketKey)) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (resultDecided && RESULT_MARKET_KEYS.has(m.marketKey)) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (m.marketKey === "btts" && ctx.homeScore > 0 && ctx.awayScore > 0) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (m.marketKey === "clean_sheet_home" && ctx.awayScore > 0) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (m.marketKey === "clean_sheet_away" && ctx.homeScore > 0) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (m.marketKey === "first_team_score" && totalGoals > 0) {
      for (const s of m.selections) s.suspended = true;
      continue;
    }

    if (m.marketKey === "over_under_goals") {
      for (const s of m.selections) {
        const lineNum = s.line ? parseFloat(s.line) : NaN;
        if (Number.isFinite(lineNum) && lineNum < totalGoals) {
          s.suspended = true;
        }
      }
    }

    if (m.marketKey === "correct_score") {
      for (const s of m.selections) {
        const parts = s.outcomeKey.split("-").map((n) => parseInt(n, 10));
        if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          if (parts[0] < ctx.homeScore || parts[1] < ctx.awayScore) {
            s.suspended = true;
          }
        }
      }
    }

    if (m.marketKey === "double_chance") {
      let hasContradiction = false;
      for (const s of m.selections) {
        if (s.suspended) continue;
        // A Double Chance (union of two outcomes) can NEVER legitimately pay more than either constituent single outcome
        if (s.outcomeKey === "1x") {
          const cap = Math.min(open1x2.home ?? Infinity, open1x2.draw ?? Infinity);
          if (Number.isFinite(cap) && s.odds > Math.max(1.01, cap)) hasContradiction = true;
        } else if (s.outcomeKey === "12") {
          const cap = Math.min(open1x2.home ?? Infinity, open1x2.away ?? Infinity);
          if (Number.isFinite(cap) && s.odds > Math.max(1.01, cap)) hasContradiction = true;
        } else if (s.outcomeKey === "x2") {
          const cap = Math.min(open1x2.draw ?? Infinity, open1x2.away ?? Infinity);
          if (Number.isFinite(cap) && s.odds > Math.max(1.01, cap)) hasContradiction = true;
        }
      }
      if (hasContradiction) {
        for (const s of m.selections) s.suspended = true;
        continue;
      }
    }

    // Extreme-odds suspension: close effectively decided (<= 1.03) or virtually impossible (>= 25.00) live selections
    for (const s of m.selections) {
      if (s.odds < LIVE_MIN_OPEN_ODDS || s.odds > LIVE_MAX_OPEN_ODDS) {
        s.suspended = true;
      }
    }
  }

  return mappedList;
}

/**
 * Suspends every currently-open market and selection on a live match when the live odds feed
 * stops/blocks trading or omits the fixture (prevents frozen pre-match odds from staying bettable).
 */
async function suspendAllOpenMarketsForMatch(matchId: number): Promise<void> {
  const db = await ensureDatabaseReady();
  const now = new Date();
  const suspendedUpdates: Array<{
    selectionId: number;
    marketId: number;
    odds: number;
    previousOdds: number;
    status: string;
  }> = [];

  await db.transaction(async (tx) => {
    const existingMarkets = await tx
      .select()
      .from(markets)
      .where(eq(markets.matchId, matchId));
    const openMarkets = existingMarkets.filter((m) => m.status === "open");
    if (openMarkets.length > 0) {
      await tx
        .update(markets)
        .set({ status: "suspended", updatedAt: now })
        .where(
          inArray(
            markets.id,
            openMarkets.map((m) => m.id)
          )
        );
    }

    const allMarketIds = existingMarkets.map((m) => m.id);
    if (allMarketIds.length === 0) return;

    const openSels = await tx
      .select()
      .from(selections)
      .where(and(inArray(selections.marketId, allMarketIds), eq(selections.status, "open")));

    if (openSels.length > 0) {
      await tx
        .update(selections)
        .set({ status: "suspended", updatedAt: now })
        .where(
          inArray(
            selections.id,
            openSels.map((s) => s.id)
          )
        );
      for (const s of openSels) {
        const odd = parseFloat(s.odds);
        suspendedUpdates.push({
          selectionId: s.id,
          marketId: s.marketId,
          odds: odd,
          previousOdds: odd,
          status: "suspended",
        });
      }
    }
  });

  if (suspendedUpdates.length > 0) {
    publishLiveEvent({
      type: "odds_tick",
      timestamp: now.toISOString(),
      matchId,
      selectionUpdates: suspendedUpdates,
    });
  }
}

async function upsertMappedMarketsForMatch(
  matchId: number,
  mappedList: GeneratedLiveMarket[],
  sourceLabel: string,
  options?: { liveContext?: LiveMatchOddsContext }
): Promise<number> {
  const db = await ensureDatabaseReady();
  const mappedByKey = new Map(mappedList.map((m) => [m.marketKey, m]));

  if (mappedList.length === 0) {
    if (options?.liveContext) {
      await suspendAllOpenMarketsForMatch(matchId);
    }
    return 0;
  }

  if (options?.liveContext) {
    applyLiveOddsConsistencyGuards(mappedList, options.liveContext);
  }

  const allSelectionUpdates: Array<{
    selectionId: number;
    marketId: number;
    odds: number;
    previousOdds: number;
    status: string;
  }> = [];

  await db.transaction(async (tx) => {
    const existingMarkets = await tx
      .select()
      .from(markets)
      .where(eq(markets.matchId, matchId));
    const marketMap = new Map(existingMarkets.map((m) => [m.marketKey, m]));

    // Insert missing markets in one batch
    const toInsertMarkets = mappedList.filter((m) => !marketMap.has(m.marketKey));
    if (toInsertMarkets.length > 0) {
      const inserted = await tx
        .insert(markets)
        .values(
          toInsertMarkets.map((m) => ({
            matchId,
            marketKey: m.marketKey,
            name: m.name,
            category: m.category,
            status: m.selections.every((s) => s.suspended) ? "suspended" : "open",
            displayOrder: m.displayOrder,
          }))
        )
        .returning();
      for (const row of inserted) {
        marketMap.set(row.marketKey, row);
      }
    }

    // Update market status only when changed; on live snapshots, suspend any previously-open
    // pre-match or earlier markets that are no longer offered in the live feed!
    const now = new Date();
    const presentOutcomeKeysByMarketId = new Map<number, Set<string>>();
    for (const m of mappedList) {
      const row = marketMap.get(m.marketKey);
      if (!row || row.status === "settled" || row.status === "void") continue;
      presentOutcomeKeysByMarketId.set(row.id, new Set(m.selections.map((s) => s.outcomeKey)));
      const desiredStatus = m.selections.every((s) => s.suspended) ? "suspended" : "open";
      if (row.status !== desiredStatus) {
        await tx
          .update(markets)
          .set({ status: desiredStatus, updatedAt: now })
          .where(eq(markets.id, row.id));
      }
    }

    if (options?.liveContext) {
      const staleOpenMarketIds = existingMarkets
        .filter((em) => em.status === "open" && !mappedByKey.has(em.marketKey))
        .map((em) => em.id);
      if (staleOpenMarketIds.length > 0) {
        await tx
          .update(markets)
          .set({ status: "suspended", updatedAt: now })
          .where(inArray(markets.id, staleOpenMarketIds));
      }
    }

    // Fetch all existing selections for this match's markets in 1 query
    const allMarketIds = Array.from(marketMap.values()).map((m) => m.id);
    const existingSels =
      allMarketIds.length > 0
        ? await tx.select().from(selections).where(inArray(selections.marketId, allMarketIds))
        : [];
    const selMap = new Map(existingSels.map((s) => [`${s.marketId}:${s.outcomeKey}`, s]));

    const toInsertSels: Array<{
      marketId: number;
      outcomeKey: string;
      label: string;
      line: string | null;
      odds: string;
      status: string;
    }> = [];
    const historyInserts: Array<{
      selectionId: number;
      oldOdds: string;
      newOdds: string;
      source: string;
    }> = [];

    for (const m of mappedList) {
      const mRow = marketMap.get(m.marketKey);
      if (!mRow) continue;
      for (const sel of m.selections) {
        const key = `${mRow.id}:${sel.outcomeKey}`;
        const existingSel = selMap.get(key);
        const selStatus = sel.suspended ? "suspended" : "open";

        if (!existingSel) {
          toInsertSels.push({
            marketId: mRow.id,
            outcomeKey: sel.outcomeKey,
            label: sel.label,
            line: sel.line ?? null,
            odds: sel.odds.toFixed(4),
            status: selStatus,
          });
        } else if (existingSel.status === "open" || existingSel.status === "suspended") {
          const oldOdds = parseFloat(existingSel.odds);
          if (Math.abs(oldOdds - sel.odds) > 0.005 || existingSel.status !== selStatus) {
            await tx
              .update(selections)
              .set({
                previousOdds: oldOdds.toFixed(4),
                odds: sel.odds.toFixed(4),
                status: selStatus,
                updatedAt: now,
              })
              .where(eq(selections.id, existingSel.id));

            if (Math.abs(oldOdds - sel.odds) > 0.005) {
              historyInserts.push({
                selectionId: existingSel.id,
                oldOdds: oldOdds.toFixed(4),
                newOdds: sel.odds.toFixed(4),
                source: sourceLabel,
              });
            }

            allSelectionUpdates.push({
              selectionId: existingSel.id,
              marketId: mRow.id,
              odds: sel.odds,
              previousOdds: oldOdds,
              status: selStatus,
            });
          }
        }
      }
    }

    if (options?.liveContext) {
      // Suspend any open selection belonging to an omitted market OR an omitted line (e.g. Over 0.5/1.5 at 0-2)
      const staleOpenSels = existingSels.filter((s) => {
        if (s.status !== "open") return false;
        const presentKeys = presentOutcomeKeysByMarketId.get(s.marketId);
        return !presentKeys || !presentKeys.has(s.outcomeKey);
      });
      if (staleOpenSels.length > 0) {
        await tx
          .update(selections)
          .set({ status: "suspended", updatedAt: now })
          .where(
            inArray(
              selections.id,
              staleOpenSels.map((s) => s.id)
            )
          );
        for (const s of staleOpenSels) {
          const odd = parseFloat(s.odds);
          allSelectionUpdates.push({
            selectionId: s.id,
            marketId: s.marketId,
            odds: odd,
            previousOdds: odd,
            status: "suspended",
          });
        }
      }
    }

    if (toInsertSels.length > 0) {
      await tx.insert(selections).values(toInsertSels);
    }
    if (historyInserts.length > 0) {
      await tx.insert(oddsHistory).values(historyInserts);
    }
  });

  if (allSelectionUpdates.length > 0) {
    publishLiveEvent({
      type: "odds_tick",
      timestamp: new Date().toISOString(),
      matchId,
      selectionUpdates: allSelectionUpdates,
    });
  }

  return mappedList.length;
}

async function upsertMarketsForMatch(
  matchId: number,
  homeName: string,
  awayName: string,
  rawBets: Array<{
    name: string;
    values: Array<{ value: string | number; odd: string; handicap?: string; suspended?: boolean }>;
  }>,
  sourceLabel: string,
  options?: { coreOnly?: boolean; liveContext?: LiveMatchOddsContext }
): Promise<number> {
  // Deduplicate mapped markets in memory first
  type MappedMarketItem = NonNullable<ReturnType<typeof mapApiFootballMarket>>;
  const mappedByKey = new Map<string, MappedMarketItem>();
  for (const b of rawBets) {
    const mapped = mapApiFootballMarket(b.name, homeName, awayName, b.values);
    if (!mapped || mappedByKey.has(mapped.marketKey)) continue;
    if (options?.coreOnly && !CORE_WORLDWIDE_MARKET_KEYS.has(mapped.marketKey)) continue;
    mappedByKey.set(mapped.marketKey, mapped);
  }
  const mappedList = Array.from(mappedByKey.values());

  // Enrich live snapshots with safe, settlement-verified Poisson derived markets
  // (e.g. Double Chance, DNB, Asian Handicap, Correct Score, Team Totals, Exact Goals, Result/BTTS)
  // whenever API-Football /odds/live omits them, anchored to the live 1X2 feed when open.
  const lc = options?.liveContext;
  if (
    lc &&
    mappedList.length > 0 &&
    !(lc.matchStatus === "live" && (lc.clockMinute ?? 0) >= 90)
  ) {
    const live1x2 = mappedByKey.get("1x2");
    const liveHome = live1x2?.selections.find((s) => s.outcomeKey === "home" && !s.suspended)?.odds ?? null;
    const liveDraw = live1x2?.selections.find((s) => s.outcomeKey === "draw" && !s.suspended)?.odds ?? null;
    const liveAway = live1x2?.selections.find((s) => s.outcomeKey === "away" && !s.suspended)?.odds ?? null;
    const derived = generateLiveFallbackMarkets({
      homeName,
      awayName,
      homeScore: lc.homeScore,
      awayScore: lc.awayScore,
      clockMinute: lc.clockMinute,
      matchStatus: lc.matchStatus,
      preMatchOdds:
        liveHome && liveAway ? { home: liveHome, draw: liveDraw, away: liveAway } : undefined,
    });
    for (const dm of derived) {
      if (!mappedByKey.has(dm.marketKey)) {
        mappedByKey.set(dm.marketKey, dm);
        mappedList.push(dm);
      }
    }
  }

  return upsertMappedMarketsForMatch(matchId, mappedList, sourceLabel, {
    liveContext: options?.liveContext,
  });
}

/**
 * Full real-data sync from API-Football Pro:
 * - Pulls live matches + real live in-play odds (2 API calls)
 * - Pulls today's upcoming fixtures + real pre-match odds for top/Tanzania leagues (2-3 API calls)
 * - Cleans unbet sample fixtures so users see genuine API-Football matches & real odds
 * - Auto-settles any open bets on fixtures verified as finished/postponed/cancelled
 */
export async function syncApiFootballFull(options?: { liveOnly?: boolean }): Promise<SyncSummary> {
  if (syncThrottle.__apiFootballSyncInFlight) {
    return await syncThrottle.__apiFootballSyncInFlight;
  }

  const run = (async (): Promise<SyncSummary> => {
    const db = await ensureDatabaseReady();
    let apiCalls = 0;
    let liveSynced = 0;
    let upcomingSynced = 0;
    let marketsUpserted = 0;
    let settledBetsCount = 0;

    // 1. Fetch Live Fixtures + Live In-Play Odds (2 API calls)
    const [liveFixtures, liveOddsList] = await Promise.all([
      apiFootballFetch<ApiFootballFixtureItem[]>("/fixtures?live=all"),
      apiFootballFetch<ApiFootballLiveOddsItem[]>("/odds/live").catch(() => []),
    ]);
    apiCalls += 2;

    const liveOddsByFixId = new Map<number, ApiFootballLiveOddsItem>();
    for (const lo of liveOddsList || []) {
      liveOddsByFixId.set(lo.fixture.id, lo);
    }

    // Prioritize fixtures that have live odds OR belong to priority leagues, then include remaining live matches up to 16
    const sortedLive = [...(liveFixtures || [])]
      .filter((f) => !EXCLUDED_LEAGUE_IDS.has(f.league.id))
      .sort((a, b) => {
      const aP = PRIORITY_LEAGUE_IDS.get(a.league.id)?.priority ?? (liveOddsByFixId.has(a.fixture.id) ? 30 : 80);
      const bP = PRIORITY_LEAGUE_IDS.get(b.league.id)?.priority ?? (liveOddsByFixId.has(b.fixture.id) ? 30 : 80);
      return aP - bP;
    });

    const selectedLive = sortedLive.slice(0, 40);
    const liveIdsNow = new Set<string>();

    for (const fix of selectedLive) {
      const up = await upsertFixture(fix);
      liveIdsNow.add(String(fix.fixture.id));
      liveSynced += 1;

      const lo = liveOddsByFixId.get(fix.fixture.id);
      const liveContext: LiveMatchOddsContext = {
        homeScore: fix.goals.home ?? 0,
        awayScore: fix.goals.away ?? 0,
        clockMinute: fix.fixture.status.elapsed,
        matchStatus: up.status,
      };
      const liveFeedUsable = Boolean(
        lo &&
          lo.odds?.length > 0 &&
          !lo.status?.finished &&
          !lo.status?.blocked &&
          !lo.status?.stopped
      );

      let upsertedCount = 0;
      if (liveFeedUsable && lo) {
        upsertedCount = await upsertMarketsForMatch(
          up.matchId,
          up.homeName,
          up.awayName,
          lo.odds,
          "api-football-live",
          { liveContext }
        );
      }

      // If API-Football /odds/live omits this fixture (NOT when it explicitly stops/blocks/finishes trading!),
      // keep live betting open with Poisson odds only prior to minute 90.
      const explicitlyPaused = Boolean(
        lo?.status?.finished || lo?.status?.blocked || lo?.status?.stopped
      );
      if (upsertedCount === 0 && !explicitlyPaused && (up.status === "live" || up.status === "halftime")) {
        const isFinalStoppage = up.status === "live" && (fix.fixture.status.elapsed ?? 0) >= 90;
        if (isFinalStoppage) {
          await suspendAllOpenMarketsForMatch(up.matchId);
        } else {
          const preMatchOdds = await loadStoredPreMatch1x2Odds(db, up.matchId).catch(() => null);
          const fallbackMarkets = generateLiveFallbackMarkets({
            homeName: up.homeName,
            awayName: up.awayName,
            homeScore: liveContext.homeScore,
            awayScore: liveContext.awayScore,
            clockMinute: liveContext.clockMinute,
            matchStatus: up.status,
            preMatchOdds,
          });
          upsertedCount = await upsertMappedMarketsForMatch(
            up.matchId,
            fallbackMarkets,
            "live-poisson-model",
            { liveContext }
          );
        }
      } else if (upsertedCount === 0) {
        await suspendAllOpenMarketsForMatch(up.matchId);
      }

      marketsUpserted += upsertedCount;
    }

    // 1b. Reconcile any DB matches still marked live/halftime that are no longer live on API-Football,
    //     PLUS any scheduled matches whose kickoff passed > 2 hours ago (missed live transition)
    const dbLiveRows = await db
      .select({
        id: matches.id,
        externalId: matches.externalId,
        kickoffAt: matches.kickoffAt,
      })
      .from(matches)
      .where(
        and(
          eq(matches.externalProvider, "api-football"),
          inArray(matches.status, ["live", "halftime"])
        )
      );

    const staleScheduledCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const dbStaleScheduledRows = await db
      .select({
        id: matches.id,
        externalId: matches.externalId,
        kickoffAt: matches.kickoffAt,
      })
      .from(matches)
      .where(
        and(
          eq(matches.externalProvider, "api-football"),
          eq(matches.status, "scheduled"),
          lt(matches.kickoffAt, staleScheduledCutoff)
        )
      )
      .limit(40);

    const seenReconcileIds = new Set<number>();
    const staleLive = [...dbLiveRows, ...dbStaleScheduledRows].filter((row) => {
      if (!row.externalId || liveIdsNow.has(row.externalId)) return false;
      if (seenReconcileIds.has(row.id)) return false;
      seenReconcileIds.add(row.id);
      return true;
    });
    if (staleLive.length > 0) {
      // Immediately suspend open markets on any DB live match missing from /fixtures?live=all
      // so ended matches can NEVER accept bets even if /fixtures?ids=... fails or rate-limits.
      const missingLiveRows = dbLiveRows.filter(
        (r) => !r.externalId || !liveIdsNow.has(r.externalId)
      );
      for (const mRow of missingLiveRows) {
        await suspendAllOpenMarketsForMatch(mRow.id);
      }

      // Track which IDs were explicitly returned by /fixtures?ids=
      const verifiedIds = new Set<string>();

      // API-Football /fixtures?ids=a-b-c supports up to 20 IDs per request
      for (let i = 0; i < staleLive.length; i += 20) {
        const batch = staleLive.slice(i, i + 20);
        const idsParam = batch.map((b) => b.externalId).join("-");
        const verified = await apiFootballFetch<ApiFootballFixtureItem[]>(
          `/fixtures?ids=${idsParam}`
        ).catch(() => []);
        apiCalls += 1;

        for (const fix of verified || []) {
          verifiedIds.add(String(fix.fixture.id));
          const matchRow = batch.find((b) => b.externalId === String(fix.fixture.id));
          if (!matchRow) continue;
          const nextStatus = mapStatus(fix.fixture.status.short);
          if (
            nextStatus === "finished" ||
            nextStatus === "postponed" ||
            nextStatus === "cancelled" ||
            nextStatus === "abandoned"
          ) {
            const res = await settleMatchAndBets({
              matchId: matchRow.id,
              finalStatus: nextStatus,
              homeScore: fix.goals.home ?? 0,
              awayScore: fix.goals.away ?? 0,
              htHomeScore: fix.score?.halftime?.home ?? undefined,
              htAwayScore: fix.score?.halftime?.away ?? undefined,
              resultSource: "api-football-verified",
            });
            settledBetsCount += res.settledBetsCount;
          } else {
            await db
              .update(matches)
              .set({
                status: nextStatus,
                clockMinute: fix.fixture.status.elapsed,
                homeScore: fix.goals.home ?? 0,
                awayScore: fix.goals.away ?? 0,
                updatedAt: new Date(),
              })
              .where(eq(matches.id, matchRow.id));
          }
        }
      }

      // Close unverified ghost live matches older than 180 minutes from kickoff
      const ghostCutoffMs = Date.now() - 180 * 60 * 1000;
      for (const mRow of missingLiveRows) {
        if (mRow.externalId && verifiedIds.has(mRow.externalId)) continue;
        if (mRow.kickoffAt.getTime() < ghostCutoffMs) {
          await db
            .update(matches)
            .set({ status: "finished", updatedAt: new Date() })
            .where(eq(matches.id, mRow.id));
        }
      }
    }

    // 2. If not liveOnly, fetch Next 4 Days of Scheduled Fixtures & ALL Pages of Worldwide Pre-Match Odds
    if (!options?.liveOnly) {
      const dayIsos = [0, 1, 2, 3].map((d) =>
        new Date(Date.now() + d * 24 * 3600 * 1000).toISOString().slice(0, 10)
      );

      // Step 2a: Fetch all fixtures per day + page 1 of odds per day (to inspect paging.total)
      const [dayFixturesArr, dayOddsPage1Arr] = await Promise.all([
        Promise.all(
          dayIsos.map((iso) =>
            apiFootballFetch<ApiFootballFixtureItem[]>(
              `/fixtures?date=${iso}&timezone=Africa/Dar_es_Salaam`
            ).catch(() => [])
          )
        ),
        Promise.all(
          dayIsos.map((iso) =>
            apiFootballFetchPaged<ApiFootballPreMatchOddsItem[]>(
              `/odds?date=${iso}&page=1`
            ).catch(() => ({ response: [] as ApiFootballPreMatchOddsItem[], paging: { current: 1, total: 1 } }))
          )
        ),
      ]);
      apiCalls += dayIsos.length * 2;

      const todayFixtures = dayFixturesArr[0] || [];

      const preOddsByFixId = new Map<number, ApiFootballPreMatchOddsItem>();
      const mergePreOdds = (po: ApiFootballPreMatchOddsItem) => {
        if (!po?.fixture?.id || !po.bookmakers?.length) return;
        const existing = preOddsByFixId.get(po.fixture.id);
        if (!existing) {
          preOddsByFixId.set(po.fixture.id, { ...po, bookmakers: [...po.bookmakers] });
          return;
        }
        const byId = new Map(existing.bookmakers.map((b) => [b.id, b]));
        for (const bm of po.bookmakers) {
          const prev = byId.get(bm.id);
          if (!prev || (bm.bets?.length || 0) > (prev.bets?.length || 0)) {
            byId.set(bm.id, bm);
          }
        }
        existing.bookmakers = Array.from(byId.values());
      };

      // Queue remaining odds pages (2..total, capped at 36 pages/day) across all 4 days so almost every country is covered!
      const remainingPageRequests: string[] = [];
      for (let i = 0; i < dayIsos.length; i++) {
        const page1 = dayOddsPage1Arr[i];
        for (const po of page1.response || []) {
          mergePreOdds(po);
        }
        const totalPages = Math.min(page1.paging?.total || 1, 18);
        for (let p = 2; p <= totalPages; p++) {
          remainingPageRequests.push(`/odds?date=${dayIsos[i]}&page=${p}`);
        }
      }

      const PAGE_BATCH = 12;
      for (let i = 0; i < remainingPageRequests.length; i += PAGE_BATCH) {
        const chunk = remainingPageRequests.slice(i, i + PAGE_BATCH);
        const results = await Promise.all(
          chunk.map((ep) =>
            apiFootballFetch<ApiFootballPreMatchOddsItem[]>(ep).catch(() => [])
          )
        );
        apiCalls += chunk.length;
        for (const arr of results) {
          for (const po of arr || []) {
            mergePreOdds(po);
          }
        }
      }

      const combinedScheduled = dayFixturesArr.flat();
      const upcomingCandidates = combinedScheduled
        .filter(
          (f) =>
            f.fixture.status.short === "NS" &&
            !liveIdsNow.has(String(f.fixture.id)) &&
            !EXCLUDED_LEAGUE_IDS.has(f.league.id)
        )
        .sort((a, b) => {
          const aP = PRIORITY_LEAGUE_IDS.get(a.league.id)?.priority ?? 50;
          const bP = PRIORITY_LEAGUE_IDS.get(b.league.id)?.priority ?? 50;
          if (aP !== bP) return aP - bP;
          return new Date(a.fixture.date).getTime() - new Date(b.fixture.date).getTime();
        });

      const chosenUpcoming = upcomingCandidates
        .filter((f) => preOddsByFixId.has(f.fixture.id))
        .slice(0, 750);

      const syncedUpcomingIds = new Set<number>();
      for (const fix of chosenUpcoming) {
        const po = preOddsByFixId.get(fix.fixture.id);
        const primaryBookie = pickBestBookmaker(po);
        if (!primaryBookie?.bets?.length) continue;

        const up = await upsertFixture(fix);
        syncedUpcomingIds.add(fix.fixture.id);
        upcomingSynced += 1;

        marketsUpserted += await upsertMarketsForMatch(
          up.matchId,
          up.homeName,
          up.awayName,
          primaryBookie.bets,
          `api-football-${primaryBookie.name}`,
          { coreOnly: !PRIORITY_LEAGUE_IDS.has(fix.league.id) }
        );
      }

      // Step 2b: Also fetch the next 15 real upcoming fixtures (full matchday+) for every priority league
      // (EPL, UEFA CL/EL/UECL, La Liga, Bundesliga, Serie A, Ligue 1, CAF CL/Confed, Championship, Primeira Liga, Eredivisie, Super Lig)
      const priorityLeagueFetchIds = [39, 2, 3, 848, 140, 135, 78, 61, 12, 20, 40, 94, 88, 203];
      const priorityFixtureResults = await Promise.all(
        priorityLeagueFetchIds.map((lid) =>
          apiFootballFetch<ApiFootballFixtureItem[]>(`/fixtures?league=${lid}&next=15`).catch(() => [])
        )
      );
      apiCalls += priorityLeagueFetchIds.length;

      const leaguesWithNext = priorityLeagueFetchIds
        .map((lid, idx) => ({ lid, fixtures: priorityFixtureResults[idx] || [] }))
        .filter((x) => x.fixtures.length > 0);

      // Backfill official API-Football league logos for any priority league with no upcoming fixtures this week
      const leaguesWithoutNext = priorityLeagueFetchIds.filter(
        (_, idx) => (priorityFixtureResults[idx] || []).length === 0
      );
      if (leaguesWithoutNext.length > 0) {
        const missingSlugs = leaguesWithoutNext
          .map((lid) => ({ lid, slug: PRIORITY_LEAGUE_IDS.get(lid)?.slug }))
          .filter((x): x is { lid: number; slug: string } => Boolean(x.slug));

        if (missingSlugs.length > 0) {
          const existingComps = await db
            .select()
            .from(competitions)
            .where(inArray(competitions.slug, missingSlugs.map((x) => x.slug)));
          const needLogo = missingSlugs.filter((x) => {
            const row = existingComps.find((c) => c.slug === x.slug);
            return row && !row.logoUrl;
          });

          if (needLogo.length > 0) {
            const leagueMetaResults = await Promise.all(
              needLogo.map(({ lid }) =>
                apiFootballFetch<Array<{ league: { id: number; logo?: string }; country: { flag?: string } }>>(
                  `/leagues?id=${lid}`
                ).catch(() => [])
              )
            );
            apiCalls += needLogo.length;
            for (let i = 0; i < needLogo.length; i++) {
              const meta = leagueMetaResults[i]?.[0];
              if (meta?.league?.logo) {
                await db
                  .update(competitions)
                  .set({
                    logoUrl: meta.league.logo,
                    flagUrl: meta.country?.flag || null,
                    externalProvider: "api-football",
                    externalId: String(needLogo[i].lid),
                  })
                  .where(eq(competitions.slug, needLogo[i].slug));
              }
            }
          }
        }
      }

      // Directly fetch full bookmaker odds (/odds?fixture={id}) for every priority fixture within the next 40 days
      // whose best bookmaker currently has < 20 bets (covers winter-break rounds like Ligue 1 Jan 2 and UEFA CL/EL Jan 19-21!)
      const fortyDaysOutMs = Date.now() + 40 * 24 * 3600 * 1000;
      const priorityFixturesNeedingOdds: ApiFootballFixtureItem[] = [];
      const seenPriorityFix = new Set<number>();
      for (const { fixtures } of leaguesWithNext) {
        for (const fix of fixtures) {
          if (liveIdsNow.has(String(fix.fixture.id)) || seenPriorityFix.has(fix.fixture.id)) {
            continue;
          }
          const kickoffMs = new Date(fix.fixture.date).getTime();
          if (kickoffMs > fortyDaysOutMs) continue;
          const bestCount = pickBestBookmaker(preOddsByFixId.get(fix.fixture.id))?.bets?.length || 0;
          if (bestCount < 20) {
            seenPriorityFix.add(fix.fixture.id);
            priorityFixturesNeedingOdds.push(fix);
          }
        }
      }

      // Sort by competition priority first, then kickoff ascending so EPL/UCL/La Liga/Serie A/Bundesliga/Ligue 1/UEL always get full odds
      priorityFixturesNeedingOdds.sort((a, b) => {
        const aP = PRIORITY_LEAGUE_IDS.get(a.league.id)?.priority ?? 50;
        const bP = PRIORITY_LEAGUE_IDS.get(b.league.id)?.priority ?? 50;
        if (aP !== bP) return aP - bP;
        return new Date(a.fixture.date).getTime() - new Date(b.fixture.date).getTime();
      });

      const directOddsTargets = priorityFixturesNeedingOdds.slice(0, 110);
      const BATCH_SIZE = 12;
      for (let i = 0; i < directOddsTargets.length; i += BATCH_SIZE) {
        const chunk = directOddsTargets.slice(i, i + BATCH_SIZE);
        const chunkOdds = await Promise.all(
          chunk.map((fix) =>
            apiFootballFetch<ApiFootballPreMatchOddsItem[]>(`/odds?fixture=${fix.fixture.id}`).catch(
              () => []
            )
          )
        );
        apiCalls += chunk.length;
        for (const arr of chunkOdds) {
          const item = arr?.[0];
          if (item?.fixture?.id) {
            mergePreOdds(item);
          }
        }
      }

      const EARLY_OPENING_LEAGUE_IDS = new Set<number>([2, 3, 848, 39, 140, 135, 78, 61, 12, 20]);
      const buildEarlyOpeningBets = (fixtureId: number): ApiFootballPreMatchOddsItem["bookmakers"][number]["bets"] => {
        // Deterministic balanced Poisson-based opening lines until bookmakers open pre-match lines (~14 days before kickoff)
        const seed = Math.abs(Math.sin(fixtureId * 12.9898) * 43758.5453) % 1;
        const seed2 = Math.abs(Math.sin(fixtureId * 78.233 + 1.7) * 24634.6345) % 1;
        // Home win prob between 0.28 and 0.56, draw ~0.24-0.29, away remainder
        const pHome = 0.28 + seed * 0.28;
        const pDraw = 0.24 + (1 - Math.abs(pHome - 0.42) * 2) * 0.05;
        const pAway = Math.max(0.16, 1 - pHome - pDraw);
        const norm = pHome + pDraw + pAway;
        const ph = pHome / norm;
        const pd = pDraw / norm;
        const pa = pAway / norm;
        const margin = 1.055;
        const odd = (p: number) => Math.max(1.06, roundOdds(1 / (p * margin))).toFixed(2);

        const lambdaTotal = 2.35 + seed2 * 0.65; // 2.35..3.00 expected goals
        const lambdaH = lambdaTotal * (0.42 + (ph - pa) * 0.35);
        const lambdaA = Math.max(0.65, lambdaTotal - lambdaH);
        const pOver = (lam: number, k: number) => {
          let cdf = 0;
          let term = Math.exp(-lam);
          for (let i = 0; i <= k; i++) {
            if (i > 0) term *= lam / i;
            cdf += term;
          }
          return Math.min(0.92, Math.max(0.08, 1 - cdf));
        };
        const pBtts = Math.min(0.75, Math.max(0.32, (1 - Math.exp(-lambdaH)) * (1 - Math.exp(-lambdaA))));
        const p1x = ph + pd;
        const p12 = ph + pa;
        const px2 = pd + pa;
        const dnbH = ph / (ph + pa);
        const dnbA = pa / (ph + pa);
        const htH = ph * 0.72;
        const htA = pa * 0.72;
        const htD = Math.max(0.32, 1 - htH - htA);
        const pH0 = Math.exp(-lambdaH);
        const pA0 = Math.exp(-lambdaA);

        return [
          {
            id: 1,
            name: "Match Winner",
            values: [
              { value: "Home", odd: odd(ph) },
              { value: "Draw", odd: odd(pd) },
              { value: "Away", odd: odd(pa) },
            ],
          },
          {
            id: 12,
            name: "Double Chance",
            values: [
              { value: "Home/Draw", odd: odd(p1x) },
              { value: "Home/Away", odd: odd(p12) },
              { value: "Draw/Away", odd: odd(px2) },
            ],
          },
          {
            id: 2,
            name: "Draw No Bet",
            values: [
              { value: "Home", odd: odd(dnbH) },
              { value: "Away", odd: odd(dnbA) },
            ],
          },
          {
            id: 8,
            name: "Both Teams Score",
            values: [
              { value: "Yes", odd: odd(pBtts) },
              { value: "No", odd: odd(1 - pBtts) },
            ],
          },
          {
            id: 5,
            name: "Goals Over/Under",
            values: [
              { value: "Over 0.5", odd: odd(pOver(lambdaTotal, 0)) },
              { value: "Under 0.5", odd: odd(1 - pOver(lambdaTotal, 0)) },
              { value: "Over 1.5", odd: odd(pOver(lambdaTotal, 1)) },
              { value: "Under 1.5", odd: odd(1 - pOver(lambdaTotal, 1)) },
              { value: "Over 2.5", odd: odd(pOver(lambdaTotal, 2)) },
              { value: "Under 2.5", odd: odd(1 - pOver(lambdaTotal, 2)) },
              { value: "Over 3.5", odd: odd(pOver(lambdaTotal, 3)) },
              { value: "Under 3.5", odd: odd(1 - pOver(lambdaTotal, 3)) },
              { value: "Over 4.5", odd: odd(pOver(lambdaTotal, 4)) },
              { value: "Under 4.5", odd: odd(1 - pOver(lambdaTotal, 4)) },
            ],
          },
          {
            id: 16,
            name: "Total - Home",
            values: [
              { value: "Over 0.5", odd: odd(pOver(lambdaH, 0)) },
              { value: "Under 0.5", odd: odd(1 - pOver(lambdaH, 0)) },
              { value: "Over 1.5", odd: odd(pOver(lambdaH, 1)) },
              { value: "Under 1.5", odd: odd(1 - pOver(lambdaH, 1)) },
              { value: "Over 2.5", odd: odd(pOver(lambdaH, 2)) },
              { value: "Under 2.5", odd: odd(1 - pOver(lambdaH, 2)) },
            ],
          },
          {
            id: 17,
            name: "Total - Away",
            values: [
              { value: "Over 0.5", odd: odd(pOver(lambdaA, 0)) },
              { value: "Under 0.5", odd: odd(1 - pOver(lambdaA, 0)) },
              { value: "Over 1.5", odd: odd(pOver(lambdaA, 1)) },
              { value: "Under 1.5", odd: odd(1 - pOver(lambdaA, 1)) },
              { value: "Over 2.5", odd: odd(pOver(lambdaA, 2)) },
              { value: "Under 2.5", odd: odd(1 - pOver(lambdaA, 2)) },
            ],
          },
          {
            id: 13,
            name: "First Half Winner",
            values: [
              { value: "Home", odd: odd(htH) },
              { value: "Draw", odd: odd(htD) },
              { value: "Away", odd: odd(htA) },
            ],
          },
          {
            id: 6,
            name: "Goals Over/Under First Half",
            values: [
              { value: "Over 0.5", odd: odd(pOver(lambdaTotal * 0.45, 0)) },
              { value: "Under 0.5", odd: odd(1 - pOver(lambdaTotal * 0.45, 0)) },
              { value: "Over 1.5", odd: odd(pOver(lambdaTotal * 0.45, 1)) },
              { value: "Under 1.5", odd: odd(1 - pOver(lambdaTotal * 0.45, 1)) },
            ],
          },
          {
            id: 4,
            name: "Asian Handicap",
            values: [
              { value: "Home -0.5", odd: odd(ph) },
              { value: "Away +0.5", odd: odd(px2) },
              { value: "Home +0.5", odd: odd(p1x) },
              { value: "Away -0.5", odd: odd(pa) },
              { value: "Home 0", odd: odd(dnbH) },
              { value: "Away 0", odd: odd(dnbA) },
            ],
          },
          {
            id: 27,
            name: "Clean Sheet - Home",
            values: [
              { value: "Yes", odd: odd(pA0) },
              { value: "No", odd: odd(1 - pA0) },
            ],
          },
          {
            id: 28,
            name: "Clean Sheet - Away",
            values: [
              { value: "Yes", odd: odd(pH0) },
              { value: "No", odd: odd(1 - pH0) },
            ],
          },
          {
            id: 21,
            name: "Odd/Even",
            values: [
              { value: "Odd", odd: "1.90" },
              { value: "Even", odd: "1.90" },
            ],
          },
        ];
      };

      for (const { fixtures } of leaguesWithNext) {
        for (const fix of fixtures) {
          if (liveIdsNow.has(String(fix.fixture.id))) continue;
          const kickoffMs = new Date(fix.fixture.date).getTime();
          if (kickoffMs > fortyDaysOutMs) continue;

          const po = preOddsByFixId.get(fix.fixture.id);
          const primaryBookie = pickBestBookmaker(po);
          const hasRealBookieOdds = Boolean(primaryBookie?.bets?.length);

          if (!hasRealBookieOdds && !EARLY_OPENING_LEAGUE_IDS.has(fix.league.id)) {
            continue;
          }

          const up = await upsertFixture(fix);
          if (!syncedUpcomingIds.has(fix.fixture.id)) {
            syncedUpcomingIds.add(fix.fixture.id);
            upcomingSynced += 1;
          }

          const betsToUpsert = hasRealBookieOdds
            ? primaryBookie!.bets
            : buildEarlyOpeningBets(fix.fixture.id);
          const sourceLabel = hasRealBookieOdds
            ? `api-football-${primaryBookie!.name}`
            : "early-opening-line";

          marketsUpserted += await upsertMarketsForMatch(
            up.matchId,
            up.homeName,
            up.awayName,
            betsToUpsert,
            sourceLabel
          );

          // Optional SportsGameOdds v2 sharp-bookmaker enrichment for unlocked leagues
          // (UEFA_CHAMPIONS_LEAGUE, MLS by default; expandable via SPORTS_GAME_ODDS_LEAGUES).
          const sgoLeague = mapApiFootballLeagueToSgo(fix.league.id);
          if (sgoLeague) {
            const sgoEvents = await fetchSportsGameOddsForLeague(sgoLeague);
            const matchedSgo = findMatchingSgoEvent(
              sgoEvents,
              up.homeName,
              up.awayName,
              fix.fixture.date
            );
            if (matchedSgo) {
              const sgoMarkets = mapSgoEventToMarkets(matchedSgo, up.homeName, up.awayName);
              if (sgoMarkets.length > 0) {
                await upsertMappedMarketsForMatch(up.matchId, sgoMarkets, "sportsgameodds-v2");
              }
            }
          }
        }
      }

      // Check finished matches from today to auto-settle any open bets idempotently
      const finishedToday = (todayFixtures || []).filter((f) =>
        ["FT", "AET", "PEN", "PST", "CANC", "ABD"].includes(f.fixture.status.short)
      );
      for (const fin of finishedToday) {
        const [existingMatch] = await db
          .select()
          .from(matches)
          .where(
            and(
              eq(matches.externalProvider, "api-football"),
              eq(matches.externalId, String(fin.fixture.id))
            )
          )
          .limit(1);

        if (existingMatch && !existingMatch.resultVerifiedAt) {
          const finalStatus = mapStatus(fin.fixture.status.short);
          if (
            finalStatus === "finished" ||
            finalStatus === "postponed" ||
            finalStatus === "cancelled" ||
            finalStatus === "abandoned"
          ) {
            const res = await settleMatchAndBets({
              matchId: existingMatch.id,
              finalStatus,
              homeScore: fin.goals.home ?? 0,
              awayScore: fin.goals.away ?? 0,
              htHomeScore: fin.score?.halftime?.home ?? undefined,
              htAwayScore: fin.score?.halftime?.away ?? undefined,
              resultSource: "api-football-verified",
            });
            settledBetsCount += res.settledBetsCount;
          }
        }
      }

      // Clean up unbet dev sample fixtures once real API-Football fixtures are populated
      if (liveSynced + upcomingSynced > 0) {
        const sampleMatches = await db
          .select({ id: matches.id })
          .from(matches)
          .where(eq(matches.isDemoData, true));
        if (sampleMatches.length > 0) {
          const sampleIds = sampleMatches.map((m) => m.id);
          const referenced = await db
            .select({ matchId: betSelections.matchId })
            .from(betSelections)
            .where(inArray(betSelections.matchId, sampleIds));
          const refSet = new Set(referenced.map((r) => r.matchId));
          const removableIds = sampleIds.filter((id) => !refSet.has(id));
          if (removableIds.length > 0) {
            await db.delete(matches).where(inArray(matches.id, removableIds));
          }
          const keptRefIds = sampleIds.filter((id) => refSet.has(id));
          if (keptRefIds.length > 0) {
            await db
              .update(matches)
              .set({ status: "finished", updatedAt: new Date() })
              .where(inArray(matches.id, keptRefIds));
          }
        }
      }
    }

    syncThrottle.__lastApiFootballLiveSyncAt = Date.now();
    if (!options?.liveOnly) {
      syncThrottle.__lastApiFootballFullSyncAt = Date.now();
    }
    return {
      liveFixturesSynced: liveSynced,
      upcomingFixturesSynced: upcomingSynced,
      marketsUpserted,
      settledBetsCount,
      apiCallsUsed: apiCalls,
      syncedAt: new Date().toISOString(),
    };
  })().finally(() => {
    syncThrottle.__apiFootballSyncInFlight = null;
  });

  syncThrottle.__apiFootballSyncInFlight = run;
  return await run;
}

/**
 * Non-blocking trigger so a freshly booted server automatically syncs upcoming fixtures + odds.
 */
export function ensureUpcomingSyncedInBackground(): void {
  if (
    process.env.SPORTS_DATA_PROVIDER !== "api-football" ||
    !process.env.API_FOOTBALL_KEY?.trim()
  ) {
    return;
  }
  const lastFull = syncThrottle.__lastApiFootballFullSyncAt || 0;
  if (Date.now() - lastFull < 30 * 60_000) return;
  if (syncThrottle.__apiFootballSyncInFlight) return;
  void syncApiFootballFull({ liveOnly: false }).catch((err) => {
    console.error("[api-football background upcoming sync]", err);
  });
}

/**
 * Throttled refresh called by SSE stream when API-Football is active:
 * - Runs a full upcoming + live + settlement sync automatically on boot and every 30 minutes.
 * - Runs a fast live-only odds & score refresh every 30 seconds in between.
 */
export async function maybeRefreshApiFootballLive(): Promise<boolean> {
  if (
    process.env.SPORTS_DATA_PROVIDER !== "api-football" ||
    !process.env.API_FOOTBALL_KEY?.trim()
  ) {
    return false;
  }
  const now = Date.now();
  const lastFull = syncThrottle.__lastApiFootballFullSyncAt || 0;
  if (now - lastFull >= 30 * 60_000) {
    try {
      await syncApiFootballFull({ liveOnly: false });
      return true;
    } catch (err) {
      console.error("[api-football full refresh]", err);
      return false;
    }
  }

  const last = syncThrottle.__lastApiFootballLiveSyncAt || 0;
  if (now - last < 30_000) return false;
  try {
    await syncApiFootballFull({ liveOnly: true });
    return true;
  } catch (err) {
    console.error("[api-football live refresh]", err);
    return false;
  }
}
