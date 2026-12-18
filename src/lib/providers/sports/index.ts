export interface NormalizedFixture {
  externalId: string;
  competitionExternalId: string;
  competitionName: string;
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string;
  status: "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled";
  clockMinute: number | null;
  homeScore: number;
  awayScore: number;
  isDemoData: boolean;
}

export interface SportsDataProvider {
  readonly code: string;
  readonly name: string;
  isConfigured(): boolean;
  fetchLiveFixtures(): Promise<NormalizedFixture[]>;
}

export interface ProviderEvaluationMeta {
  code: string;
  name: string;
  recommended: boolean;
  tanzaniaNbcCoverage: string;
  liveOddsIncluded: string;
  pricingSummary: string;
  rateLimits: string;
  commercialLicensingNotes: string;
  envVar: string;
}

export const SPORTS_PROVIDER_CATALOG: ProviderEvaluationMeta[] = [
  {
    code: "api-football",
    name: "API-Football (API-Sports v3)",
    recommended: true,
    tanzaniaNbcCoverage: "Yes — League ID 567 (Tanzania Ligi Kuu Bara) + 1,200+ competitions",
    liveOddsIncluded: "Yes — Pre-match & In-play odds included in standard plans",
    pricingSummary: "Free ($0/100 req/day), Pro ($16/mo · 7.5k/day), Ultra ($26/mo · 75k/day), Mega ($36/mo · 150k/day)",
    rateLimits: "Daily pool + per-minute burst cap depending on plan tier",
    commercialLicensingNotes:
      "Paid tiers permit commercial web/mobile usage; confirm real-money sportsbook redistribution terms before licensed launch.",
    envVar: "API_FOOTBALL_KEY",
  },
  {
    code: "sportmonks",
    name: "Sportmonks Football API v3",
    recommended: false,
    tanzaniaNbcCoverage: "Yes — 2,200+ global leagues including East Africa",
    liveOddsIncluded: "Paid Odds Add-on required (TXODDS/major bookmakers; variable niche live depth)",
    pricingSummary: "Base plans from €20–€30+/mo + separate Odds API add-on",
    rateLimits: "Requests per hour per entity endpoint (3,000+ req/hr on commercial plans)",
    commercialLicensingNotes:
      "Commercial sportsbook distribution requires an Enterprise/Bookmaker license agreement.",
    envVar: "SPORTMONKS_API_TOKEN",
  },
  {
    code: "the-odds-api",
    name: "The Odds API v4",
    recommended: false,
    tanzaniaNbcCoverage: "Limited — focuses primarily on European/US/AU mainstream leagues",
    liveOddsIncluded: "Yes for supported major leagues (multi-bookmaker comparison)",
    pricingSummary: "Free (500 credits/mo), 20K ($30/mo), 100K ($59/mo), Enterprise ($249+/mo)",
    rateLimits: "Credit-based per sport/region/market query",
    commercialLicensingNotes:
      "Aggregated bookmaker feeds; review commercial betting terms before using as primary trading feed.",
    envVar: "THE_ODDS_API_KEY",
  },
  {
    code: "sample",
    name: "Development Sample Provider (Demo Only)",
    recommended: false,
    tanzaniaNbcCoverage: "Seeded sample fixtures clearly flagged isDemoData = true",
    liveOddsIncluded: "Illustrative development odds only (never real market feeds)",
    pricingSummary: "Free (Local PostgreSQL seed)",
    rateLimits: "None (local database)",
    commercialLicensingNotes: "Strictly for local development, QA, and non-monetary demonstration.",
    envVar: "SPORTS_DATA_PROVIDER=sample",
  },
];

export class ApiFootballProvider implements SportsDataProvider {
  readonly code = "api-football";
  readonly name = "API-Football (v3)";

  isConfigured(): boolean {
    return Boolean(process.env.API_FOOTBALL_KEY?.trim());
  }

  async fetchLiveFixtures(): Promise<NormalizedFixture[]> {
    const apiKey = process.env.API_FOOTBALL_KEY?.trim();
    if (!apiKey) return [];
    const baseUrl = process.env.API_FOOTBALL_BASE_URL || "https://v3.football.api-sports.io";

    const res = await fetch(`${baseUrl}/fixtures?live=all`, {
      headers: { "x-apisports-key": apiKey },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`API-Football responded with HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      response?: Array<{
        fixture: { id: number; date: string; status: { short: string; elapsed: number | null } };
        league: { id: number; name: string };
        teams: { home: { name: string }; away: { name: string } };
        goals: { home: number | null; away: number | null };
      }>;
    };

    return (json.response || []).map((item) => {
      const short = item.fixture.status.short;
      let status: NormalizedFixture["status"] = "live";
      if (short === "HT") status = "halftime";
      else if (["FT", "AET", "PEN"].includes(short)) status = "finished";
      else if (["PST", "SUSP"].includes(short)) status = "postponed";
      else if (["CANC", "ABD"].includes(short)) status = "cancelled";

      return {
        externalId: String(item.fixture.id),
        competitionExternalId: String(item.league.id),
        competitionName: item.league.name,
        homeTeamName: item.teams.home.name,
        awayTeamName: item.teams.away.name,
        kickoffAt: item.fixture.date,
        status,
        clockMinute: item.fixture.status.elapsed,
        homeScore: item.goals.home ?? 0,
        awayScore: item.goals.away ?? 0,
        isDemoData: false,
      };
    });
  }
}

export class SportmonksProvider implements SportsDataProvider {
  readonly code = "sportmonks";
  readonly name = "Sportmonks Football v3";

  isConfigured(): boolean {
    return Boolean(process.env.SPORTMONKS_API_TOKEN?.trim());
  }

  async fetchLiveFixtures(): Promise<NormalizedFixture[]> {
    const token = process.env.SPORTMONKS_API_TOKEN?.trim();
    if (!token) return [];
    const baseUrl = process.env.SPORTMONKS_BASE_URL || "https://api.sportmonks.com/v3/football";
    const res = await fetch(`${baseUrl}/livescores/inplay?api_token=${encodeURIComponent(token)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Sportmonks responded with HTTP ${res.status}`);
    }
    return [];
  }
}

export class TheOddsApiProvider implements SportsDataProvider {
  readonly code = "the-odds-api";
  readonly name = "The Odds API v4";

  isConfigured(): boolean {
    return Boolean(process.env.THE_ODDS_API_KEY?.trim());
  }

  async fetchLiveFixtures(): Promise<NormalizedFixture[]> {
    if (!this.isConfigured()) return [];
    return [];
  }
}

export function getActiveSportsProviderStatus() {
  const configuredCode = process.env.SPORTS_DATA_PROVIDER || "sample";
  const apiFootball = new ApiFootballProvider();
  const sportmonks = new SportmonksProvider();
  const oddsApi = new TheOddsApiProvider();

  const providers = [apiFootball, sportmonks, oddsApi];
  const activeReal = providers.find((p) => p.code === configuredCode && p.isConfigured());

  return {
    activeProviderCode: activeReal ? activeReal.code : "sample",
    activeProviderName: activeReal ? activeReal.name : "Development Sample Provider (Demo Data)",
    usingRealFeed: Boolean(activeReal),
    catalog: SPORTS_PROVIDER_CATALOG.map((meta) => ({
      ...meta,
      configured:
        meta.code === "sample" ||
        (meta.code === "api-football" && apiFootball.isConfigured()) ||
        (meta.code === "sportmonks" && sportmonks.isConfigured()) ||
        (meta.code === "the-odds-api" && oddsApi.isConfigured()),
    })),
  };
}
