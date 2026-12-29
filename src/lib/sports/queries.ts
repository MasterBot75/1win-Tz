import { and, asc, desc, eq, gte, inArray, or } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  competitions,
  countries,
  markets,
  matches,
  matchEvents,
  selections,
  teams,
} from "@/db/schema";
import type {
  CompetitionDTO,
  MarketDTO,
  MatchDTO,
  MatchEventDTO,
  MatchStatsDTO,
  MatchStatus,
  MarketStatus,
  SelectionStatus,
} from "@/types/sportsbook";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";
import { ensureUpcomingSyncedInBackground } from "@/lib/providers/sports/sync-service";

export async function getCompetitionsList(): Promise<CompetitionDTO[]> {
  const db = await ensureDatabaseReady();
  const rows = await db
    .select({
      id: competitions.id,
      slug: competitions.slug,
      name: competitions.name,
      sportSlug: competitions.sportSlug,
      priority: competitions.priority,
      isPopular: competitions.isPopular,
      logoUrl: competitions.logoUrl,
      flagUrl: competitions.flagUrl,
      countryName: countries.name,
      countryCode: countries.code,
    })
    .from(competitions)
    .innerJoin(countries, eq(competitions.countryId, countries.id))
    .where(eq(competitions.isActive, true))
    .orderBy(asc(competitions.priority), asc(competitions.name));

  const usingRealFeed = getActiveSportsProviderStatus().usingRealFeed;
  const nowMs = Date.now();
  const scheduledCutoff = new Date(nowMs - 2 * 60 * 1000);
  const liveUpdatedCutoff = new Date(nowMs - 10 * 60 * 1000);
  const liveKickoffCutoff = new Date(nowMs - 165 * 60 * 1000);
  const liveFreshCondition = and(
    inArray(matches.status, ["live", "halftime"]),
    or(
      eq(matches.isDemoData, true),
      and(gte(matches.updatedAt, liveUpdatedCutoff), gte(matches.kickoffAt, liveKickoffCutoff))
    )
  );
  const activeVisibilityCondition = or(
    liveFreshCondition,
    and(eq(matches.status, "scheduled"), gte(matches.kickoffAt, scheduledCutoff))
  );
  const allMatches = await db
    .select({ id: matches.id, competitionId: matches.competitionId, status: matches.status })
    .from(matches)
    .where(
      usingRealFeed
        ? and(activeVisibilityCondition, eq(matches.isDemoData, false))
        : activeVisibilityCondition
    );

  const matchIds = allMatches.map((m) => m.id);
  const marketMatchRows =
    matchIds.length > 0
      ? await db
          .select({ matchId: markets.matchId })
          .from(markets)
          .where(inArray(markets.matchId, matchIds))
      : [];
  const pricedMatchIds = new Set(marketMatchRows.map((r) => r.matchId));

  const countMap = new Map<number, number>();
  for (const m of allMatches) {
    if (!pricedMatchIds.has(m.id)) continue;
    countMap.set(m.competitionId, (countMap.get(m.competitionId) || 0) + 1);
  }

  return rows
    .filter(
      (r) =>
        r.slug !== "tanzania-nbc-premier-league" &&
        !/nbc premier|ligi kuu bara/i.test(r.name)
    )
    .map((r) => ({
      ...r,
      matchCount: countMap.get(r.id) || 0,
    }));
}

export interface MatchQueryOptions {
  status?: "live" | "upcoming" | "finished" | "active" | "all";
  competitionSlug?: string;
  featuredOnly?: boolean;
  search?: string;
  includeAllMarkets?: boolean;
  onlyWithMarkets?: boolean;
  includeDemoData?: boolean;
  limit?: number;
}

export async function getMatches(options: MatchQueryOptions = {}): Promise<MatchDTO[]> {
  const db = await ensureDatabaseReady();
  const usingRealFeed = getActiveSportsProviderStatus().usingRealFeed;

  const conditions = [];
  if (usingRealFeed && !options.includeDemoData) {
    conditions.push(eq(matches.isDemoData, false));
  }
  const nowMs = Date.now();
  const scheduledCutoff = new Date(nowMs - 2 * 60 * 1000);
  const liveUpdatedCutoff = new Date(nowMs - 10 * 60 * 1000);
  const liveKickoffCutoff = new Date(nowMs - 165 * 60 * 1000);
  const liveFreshCondition = and(
    inArray(matches.status, ["live", "halftime"]),
    or(
      eq(matches.isDemoData, true),
      and(gte(matches.updatedAt, liveUpdatedCutoff), gte(matches.kickoffAt, liveKickoffCutoff))
    )
  );
  if (options.status === "live") {
    conditions.push(liveFreshCondition);
  } else if (options.status === "upcoming") {
    conditions.push(and(eq(matches.status, "scheduled"), gte(matches.kickoffAt, scheduledCutoff)));
  } else if (options.status === "active") {
    conditions.push(
      or(
        liveFreshCondition,
        and(eq(matches.status, "scheduled"), gte(matches.kickoffAt, scheduledCutoff))
      )
    );
  } else if (options.status === "finished") {
    conditions.push(eq(matches.status, "finished"));
  }

  if (options.featuredOnly) {
    conditions.push(eq(matches.isFeatured, true));
  }

  let compFilterId: number | null = null;
  if (options.competitionSlug) {
    const [comp] = await db
      .select({ id: competitions.id })
      .from(competitions)
      .where(eq(competitions.slug, options.competitionSlug))
      .limit(1);
    if (!comp) return [];
    compFilterId = comp.id;
    conditions.push(eq(matches.competitionId, compFilterId));
  }

  const matchRows = await db
    .select()
    .from(matches)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(matches.kickoffAt))
    .limit(options.limit ?? 1000);

  if (
    usingRealFeed &&
    (options.status === "upcoming" || options.status === "active" || !options.status)
  ) {
    const hasScheduled = matchRows.some((m) => m.status === "scheduled");
    if (!hasScheduled) {
      ensureUpcomingSyncedInBackground();
    }
  }

  if (matchRows.length === 0) return [];

  const matchIds = matchRows.map((m) => m.id);
  const compIds = Array.from(new Set(matchRows.map((m) => m.competitionId)));
  const teamIds = Array.from(
    new Set(matchRows.flatMap((m) => [m.homeTeamId, m.awayTeamId]))
  );

  const [compRows, teamRows, marketRows] = await Promise.all([
    db
      .select({
        id: competitions.id,
        slug: competitions.slug,
        name: competitions.name,
        sportSlug: competitions.sportSlug,
        priority: competitions.priority,
        isPopular: competitions.isPopular,
        logoUrl: competitions.logoUrl,
        flagUrl: competitions.flagUrl,
        countryName: countries.name,
        countryCode: countries.code,
      })
      .from(competitions)
      .innerJoin(countries, eq(competitions.countryId, countries.id))
      .where(inArray(competitions.id, compIds)),
    db.select().from(teams).where(inArray(teams.id, teamIds)),
    db
      .select()
      .from(markets)
      .where(inArray(markets.matchId, matchIds))
      .orderBy(asc(markets.displayOrder)),
  ]);

  const compMap = new Map(
    compRows
      .filter(
        (c) =>
          c.slug !== "tanzania-nbc-premier-league" &&
          !/nbc premier|ligi kuu bara/i.test(c.name)
      )
      .map((c) => [c.id, c])
  );
  const teamMap = new Map(teamRows.map((t) => [t.id, t]));

  const marketCountByMatch = new Map<number, number>();
  for (const mk of marketRows) {
    marketCountByMatch.set(mk.matchId, (marketCountByMatch.get(mk.matchId) || 0) + 1);
  }

  const targetMarkets = options.includeAllMarkets
    ? marketRows
    : marketRows.filter((mk) =>
        ["1x2", "double_chance", "over_under_goals", "btts"].includes(mk.marketKey)
      );

  const targetMarketIds = targetMarkets.map((m) => m.id);
  const selectionRows =
    targetMarketIds.length > 0
      ? await db
          .select()
          .from(selections)
          .where(inArray(selections.marketId, targetMarketIds))
          .orderBy(asc(selections.id))
      : [];

  const selByMarket = new Map<number, typeof selectionRows>();
  for (const s of selectionRows) {
    const arr = selByMarket.get(s.marketId) || [];
    arr.push(s);
    selByMarket.set(s.marketId, arr);
  }

  const marketsByMatch = new Map<number, MarketDTO[]>();
  for (const mk of targetMarkets) {
    const arr = marketsByMatch.get(mk.matchId) || [];
    arr.push({
      id: mk.id,
      matchId: mk.matchId,
      marketKey: mk.marketKey,
      name: mk.name,
      category: mk.category,
      status: mk.status as MarketStatus,
      displayOrder: mk.displayOrder,
      selections: (selByMarket.get(mk.id) || []).map((s) => ({
        id: s.id,
        marketId: s.marketId,
        outcomeKey: s.outcomeKey,
        label: s.label,
        line: s.line,
        odds: parseFloat(s.odds),
        previousOdds: s.previousOdds ? parseFloat(s.previousOdds) : null,
        status: s.status as SelectionStatus,
      })),
    });
    marketsByMatch.set(mk.matchId, arr);
  }

  const searchLower = options.search?.trim().toLowerCase();

  const results: MatchDTO[] = [];
  for (const m of matchRows) {
    const comp = compMap.get(m.competitionId);
    const home = teamMap.get(m.homeTeamId);
    const away = teamMap.get(m.awayTeamId);
    if (!comp || !home || !away) continue;

    if (searchLower) {
      const hay = `${home.name} ${away.name} ${comp.name} ${comp.countryName}`.toLowerCase();
      if (!hay.includes(searchLower)) continue;
    }

    const mCount = marketCountByMatch.get(m.id) || 0;
    if (options.onlyWithMarkets && mCount === 0) continue;

    results.push({
      id: m.id,
      competition: comp,
      homeTeam: {
        id: home.id,
        name: home.name,
        shortName: home.shortName,
        code: home.code,
        primaryColor: home.primaryColor,
        logoUrl: home.logoUrl,
      },
      awayTeam: {
        id: away.id,
        name: away.name,
        shortName: away.shortName,
        code: away.code,
        primaryColor: away.primaryColor,
        logoUrl: away.logoUrl,
      },
      kickoffAt: m.kickoffAt.toISOString(),
      status: m.status as MatchStatus,
      clockMinute: m.clockMinute,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      htHomeScore: m.htHomeScore,
      htAwayScore: m.htAwayScore,
      isFeatured: m.isFeatured,
      isDemoData: m.isDemoData,
      providerName: m.externalProvider,
      marketCount: mCount,
      stats: (m.statsJson as MatchStatsDTO | null) ?? null,
      markets: marketsByMatch.get(m.id) || [],
    });
  }

  // Sort live matches first, then featured, then kickoff ascending
  results.sort((a, b) => {
    const aLive = a.status === "live" || a.status === "halftime" ? 0 : 1;
    const bLive = b.status === "live" || b.status === "halftime" ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();
  });

  return results;
}

export async function getMatchById(matchId: number): Promise<MatchDTO | null> {
  const db = await ensureDatabaseReady();
  const [m] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!m) return null;

  const [compRows, teamRows, marketRows, eventRows] = await Promise.all([
    db
      .select({
        id: competitions.id,
        slug: competitions.slug,
        name: competitions.name,
        sportSlug: competitions.sportSlug,
        priority: competitions.priority,
        isPopular: competitions.isPopular,
        logoUrl: competitions.logoUrl,
        flagUrl: competitions.flagUrl,
        countryName: countries.name,
        countryCode: countries.code,
      })
      .from(competitions)
      .innerJoin(countries, eq(competitions.countryId, countries.id))
      .where(eq(competitions.id, m.competitionId)),
    db.select().from(teams).where(inArray(teams.id, [m.homeTeamId, m.awayTeamId])),
    db
      .select()
      .from(markets)
      .where(eq(markets.matchId, m.id))
      .orderBy(asc(markets.displayOrder)),
    db
      .select()
      .from(matchEvents)
      .where(eq(matchEvents.matchId, m.id))
      .orderBy(desc(matchEvents.minute)),
  ]);

  const comp = compRows[0];
  const home = teamRows.find((t) => t.id === m.homeTeamId);
  const away = teamRows.find((t) => t.id === m.awayTeamId);
  if (!comp || !home || !away) return null;

  const marketIds = marketRows.map((mk) => mk.id);
  const selectionRows =
    marketIds.length > 0
      ? await db
          .select()
          .from(selections)
          .where(inArray(selections.marketId, marketIds))
          .orderBy(asc(selections.id))
      : [];

  const selByMarket = new Map<number, typeof selectionRows>();
  for (const s of selectionRows) {
    const arr = selByMarket.get(s.marketId) || [];
    arr.push(s);
    selByMarket.set(s.marketId, arr);
  }

  const isStaleGhostLive =
    !m.isDemoData &&
    (m.status === "live" || m.status === "halftime") &&
    (Date.now() - m.updatedAt.getTime() > 10 * 60 * 1000 ||
      Date.now() - m.kickoffAt.getTime() > 165 * 60 * 1000);

  return {
    id: m.id,
    competition: comp,
    homeTeam: {
      id: home.id,
      name: home.name,
      shortName: home.shortName,
      code: home.code,
      primaryColor: home.primaryColor,
      logoUrl: home.logoUrl,
    },
    awayTeam: {
      id: away.id,
      name: away.name,
      shortName: away.shortName,
      code: away.code,
      primaryColor: away.primaryColor,
      logoUrl: away.logoUrl,
    },
    kickoffAt: m.kickoffAt.toISOString(),
    status: (isStaleGhostLive ? "finished" : m.status) as MatchStatus,
    clockMinute: isStaleGhostLive ? 90 : m.clockMinute,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    htHomeScore: m.htHomeScore,
    htAwayScore: m.htAwayScore,
    isFeatured: m.isFeatured,
    isDemoData: m.isDemoData,
    providerName: m.externalProvider,
    marketCount: marketRows.length,
    stats: (m.statsJson as MatchStatsDTO | null) ?? null,
    events: eventRows.map((ev) => ({
      id: ev.id,
      minute: ev.minute,
      eventType: ev.eventType as MatchEventDTO["eventType"],
      teamSide: ev.teamSide as "home" | "away",
      playerName: ev.playerName,
      detail: ev.detail,
    })),
    markets: marketRows.map((mk) => ({
      id: mk.id,
      matchId: mk.matchId,
      marketKey: mk.marketKey,
      name: mk.name,
      category: mk.category,
      status: (isStaleGhostLive ? "suspended" : mk.status) as MarketStatus,
      displayOrder: mk.displayOrder,
      selections: (selByMarket.get(mk.id) || []).map((s) => ({
        id: s.id,
        marketId: s.marketId,
        outcomeKey: s.outcomeKey,
        label: s.label,
        line: s.line,
        odds: parseFloat(s.odds),
        previousOdds: s.previousOdds ? parseFloat(s.previousOdds) : null,
        status: s.status as SelectionStatus,
      })),
    })),
  };
}
