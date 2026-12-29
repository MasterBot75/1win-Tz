import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  competitions,
  markets,
  matches,
  selections,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { roundOdds } from "@/lib/utils";

export interface BetwaveLeg {
  selectionId: number;
  marketId: number;
  matchId: number;
  homeTeamName: string;
  homeTeamLogo: string | null;
  awayTeamName: string;
  awayTeamLogo: string | null;
  competitionName: string;
  sportName: string;
  kickoffAt: string;
  marketName: string;
  selectionLabel: string;
  odds: number;
}

export interface BetwavePredictionItem {
  id: string;
  isSystemAi: boolean;
  authorId: number | null;
  authorName: string;
  authorType: "pro" | "community" | "ai" | "celebrity";
  subscribersCount: number;
  subscribed: boolean;
  sportSlug: string;
  isMultiple: boolean;
  totalOdds: number;
  legs: BetwaveLeg[];
  likesCount: number;
  liked: boolean;
  placedBetsCount: number;
  createdAt: string;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  const db = await ensureDatabaseReady();

  const url = new URL(req.url);
  const filter = (url.searchParams.get("filter") || "all").toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const days = Math.max(1, Math.min(30, Number(url.searchParams.get("days") || "7") || 7));
  const minOdds = Math.max(1, Number(url.searchParams.get("minOdds") || "1.01") || 1.01);
  const maxOdds = Math.max(minOdds, Number(url.searchParams.get("maxOdds") || "500") || 500);
  const sort = (url.searchParams.get("sort") || "newest").toLowerCase();

  // 1. Load real community predictions from PostgreSQL
  const predRes = await db.execute(
    sql`SELECT p.id, p.author_user_id, p.author_type, p.sport_slug, p.total_odds, p.legs_json,
               p.likes_count, p.placed_bets_count, p.created_at,
               u.username AS author_name,
               (SELECT COUNT(*)::int FROM betwave_subscriptions s WHERE s.author_user_id = p.author_user_id) AS subs_count
        FROM betwave_predictions p
        INNER JOIN users u ON u.id = p.author_user_id
        ORDER BY p.created_at DESC
        LIMIT 40`
  );

  const likedSet = new Set<string>();
  const subSet = new Set<number>();
  if (user) {
    const [likesRes, subsRes] = await Promise.all([
      db.execute(
        sql`SELECT prediction_id FROM betwave_likes WHERE user_id = ${user.id}`
      ),
      db.execute(
        sql`SELECT author_user_id FROM betwave_subscriptions WHERE subscriber_user_id = ${user.id}`
      ),
    ]);
    for (const r of likesRes.rows as Array<{ prediction_id: number | string }>) {
      likedSet.add(String(r.prediction_id));
    }
    for (const r of subsRes.rows as Array<{ author_user_id: number | string }>) {
      subSet.add(Number(r.author_user_id));
    }
  }

  const predictions: BetwavePredictionItem[] = (
    predRes.rows as Array<{
      id: number | string;
      author_user_id: number;
      author_type: "pro" | "community" | "ai" | "celebrity";
      sport_slug: string;
      total_odds: string;
      legs_json: BetwaveLeg[];
      likes_count: number;
      placed_bets_count: number;
      created_at: string | Date;
      author_name: string;
      subs_count: number;
    }>
  ).map((r) => {
    const legs = Array.isArray(r.legs_json) ? r.legs_json : [];
    return {
      id: String(r.id),
      isSystemAi: false,
      authorId: Number(r.author_user_id),
      authorName: r.author_name,
      authorType: r.author_type || "community",
      subscribersCount: Number(r.subs_count || 0),
      subscribed: subSet.has(Number(r.author_user_id)),
      sportSlug: r.sport_slug || "soccer",
      isMultiple: legs.length > 1,
      totalOdds: roundOdds(parseFloat(r.total_odds)),
      legs,
      likesCount: Number(r.likes_count || 0),
      liked: likedSet.has(String(r.id)),
      placedBetsCount: Number(r.placed_bets_count || 0),
      createdAt: new Date(r.created_at).toISOString(),
    };
  });

  // 2. Pull real live/upcoming football matches to build AI prediction cards from genuine DB odds
  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const realMatches = await db
    .select({
      id: matches.id,
      kickoffAt: matches.kickoffAt,
      status: matches.status,
      competitionName: competitions.name,
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
    })
    .from(matches)
    .innerJoin(competitions, eq(matches.competitionId, competitions.id))
    .where(
      and(
        inArray(matches.status, ["scheduled", "live", "halftime"]),
        gte(matches.kickoffAt, new Date(now.getTime() - 2 * 60 * 60 * 1000)),
        sql`${matches.kickoffAt} <= ${cutoff}`
      )
    )
    .orderBy(matches.kickoffAt)
    .limit(18);

  const teamIds = Array.from(
    new Set(realMatches.flatMap((m) => [m.homeTeamId, m.awayTeamId]))
  );
  const teamMap = new Map<number, { name: string; logoUrl: string | null }>();
  if (teamIds.length > 0) {
    const teamRows = await db
      .select({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl })
      .from(teams)
      .where(inArray(teams.id, teamIds));
    for (const t of teamRows) {
      teamMap.set(t.id, { name: t.name, logoUrl: t.logoUrl });
    }
  }

  const matchIds = realMatches.map((m) => m.id);
  const legsPool: BetwaveLeg[] = [];
  if (matchIds.length > 0) {
    const mkRows = await db
      .select({
        marketId: markets.id,
        matchId: markets.matchId,
        marketName: markets.name,
        marketKey: markets.marketKey,
        status: markets.status,
      })
      .from(markets)
      .where(
        and(
          inArray(markets.matchId, matchIds),
          eq(markets.marketKey, "1x2"),
          eq(markets.status, "open")
        )
      );
    const mkByMatch = new Map(mkRows.map((mk) => [mk.matchId, mk]));
    const mkIds = mkRows.map((mk) => mk.marketId);

    if (mkIds.length > 0) {
      const selRows = await db
        .select({
          id: selections.id,
          marketId: selections.marketId,
          label: selections.label,
          odds: selections.odds,
          outcomeKey: selections.outcomeKey,
          status: selections.status,
        })
        .from(selections)
        .where(and(inArray(selections.marketId, mkIds), eq(selections.status, "open")));

      const selsByMk = new Map<number, typeof selRows>();
      for (const s of selRows) {
        const list = selsByMk.get(s.marketId) || [];
        list.push(s);
        selsByMk.set(s.marketId, list);
      }

      for (const m of realMatches) {
        const mk = mkByMatch.get(m.id);
        if (!mk) continue;
        const sels = selsByMk.get(mk.marketId) || [];
        if (sels.length === 0) continue;
        // Pick the favorite (lowest valid odd >= 1.15)
        const best = [...sels]
          .filter((s) => parseFloat(s.odds) >= 1.12)
          .sort((a, b) => parseFloat(a.odds) - parseFloat(b.odds))[0];
        if (!best) continue;
        const home = teamMap.get(m.homeTeamId);
        const away = teamMap.get(m.awayTeamId);
        if (!home || !away) continue;
        legsPool.push({
          selectionId: best.id,
          marketId: mk.marketId,
          matchId: m.id,
          homeTeamName: home.name,
          homeTeamLogo: home.logoUrl,
          awayTeamName: away.name,
          awayTeamLogo: away.logoUrl,
          competitionName: m.competitionName,
          sportName: "Soccer",
          kickoffAt: m.kickoffAt.toISOString(),
          marketName: "Full time result",
          selectionLabel: best.label,
          odds: roundOdds(parseFloat(best.odds)),
        });
      }
    }
  }

  // Group real upcoming selections into clean AI prediction cards (mix of multiples & singles)
  const aiPredictions: BetwavePredictionItem[] = [];
  if (legsPool.length >= 3) {
    const acc1 = legsPool.slice(0, 3);
    aiPredictions.push({
      id: `ai_multi_1`,
      isSystemAi: true,
      authorId: null,
      authorName: "1win AI Analyst",
      authorType: "ai",
      subscribersCount: 0,
      subscribed: false,
      sportSlug: "soccer",
      isMultiple: true,
      totalOdds: roundOdds(acc1.reduce((acc, l) => acc * l.odds, 1)),
      legs: acc1,
      likesCount: 0,
      liked: false,
      placedBetsCount: 0,
      createdAt: now.toISOString(),
    });
  }
  if (legsPool.length >= 5) {
    const acc2 = legsPool.slice(2, 4);
    aiPredictions.push({
      id: `ai_multi_2`,
      isSystemAi: true,
      authorId: null,
      authorName: "Betwave PRO",
      authorType: "pro",
      subscribersCount: 0,
      subscribed: false,
      sportSlug: "soccer",
      isMultiple: true,
      totalOdds: roundOdds(acc2.reduce((acc, l) => acc * l.odds, 1)),
      legs: acc2,
      likesCount: 0,
      liked: false,
      placedBetsCount: 0,
      createdAt: new Date(now.getTime() - 120_000).toISOString(),
    });
  }
  for (let i = 0; i < Math.min(4, legsPool.length); i++) {
    const leg = legsPool[i];
    aiPredictions.push({
      id: `ai_single_${leg.matchId}`,
      isSystemAi: true,
      authorId: null,
      authorName: i % 2 === 0 ? "1win AI Analyst" : "Betwave PRO",
      authorType: i % 2 === 0 ? "ai" : "pro",
      subscribersCount: 0,
      subscribed: false,
      sportSlug: "soccer",
      isMultiple: false,
      totalOdds: leg.odds,
      legs: [leg],
      likesCount: 0,
      liked: false,
      placedBetsCount: 0,
      createdAt: new Date(now.getTime() - (i + 3) * 180_000).toISOString(),
    });
  }

  let combined = [...predictions, ...aiPredictions];

  // Apply filters
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(startOfToday.getTime() + 86400_000);
  const endOfTomorrow = new Date(endOfToday.getTime() + 86400_000);

  combined = combined.filter((p) => {
    if (p.totalOdds < minOdds || p.totalOdds > maxOdds) return false;
    if (filter === "multiples" && !p.isMultiple) return false;
    if (filter === "today") {
      return p.legs.some((l) => {
        const ms = new Date(l.kickoffAt).getTime();
        return ms >= startOfToday.getTime() && ms < endOfToday.getTime();
      });
    }
    if (filter === "tomorrow") {
      return p.legs.some((l) => {
        const ms = new Date(l.kickoffAt).getTime();
        return ms >= endOfToday.getTime() && ms < endOfTomorrow.getTime();
      });
    }
    if (filter === "profile" && user && p.authorId !== user.id) return false;
    if (q) {
      const hay = [
        p.authorName,
        ...p.legs.flatMap((l) => [l.homeTeamName, l.awayTeamName, l.competitionName, l.selectionLabel]),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === "highest_odds") {
    combined.sort((a, b) => b.totalOdds - a.totalOdds);
  } else if (sort === "lowest_odds") {
    combined.sort((a, b) => a.totalOdds - b.totalOdds);
  } else {
    combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  return NextResponse.json({
    predictions: combined,
    counts: {
      all: combined.length,
      multiple: combined.filter((p) => p.isMultiple).length,
      soccer: combined.filter((p) => p.sportSlug === "soccer").length,
    },
    availableLegs: legsPool.slice(0, 12),
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    selectionIds: z.array(z.number().int().positive()).min(1).max(6),
  }),
  z.object({
    action: z.literal("like"),
    predictionId: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("subscribe"),
    authorUserId: z.number().int().positive(),
  }),
]);

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in to interact with Betwave." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Betwave action." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();

  if (parsed.data.action === "like") {
    const predId = parsed.data.predictionId;
    const exists = await db.execute(
      sql`SELECT 1 FROM betwave_likes WHERE prediction_id = ${predId} AND user_id = ${user.id} LIMIT 1`
    );
    if (exists.rows.length > 0) {
      await db.execute(
        sql`DELETE FROM betwave_likes WHERE prediction_id = ${predId} AND user_id = ${user.id}`
      );
      await db.execute(
        sql`UPDATE betwave_predictions SET likes_count = GREATEST(0, likes_count - 1) WHERE id = ${predId}`
      );
      return NextResponse.json({ ok: true, liked: false });
    }
    await db.execute(
      sql`INSERT INTO betwave_likes (prediction_id, user_id) VALUES (${predId}, ${user.id}) ON CONFLICT DO NOTHING`
    );
    await db.execute(
      sql`UPDATE betwave_predictions SET likes_count = likes_count + 1 WHERE id = ${predId}`
    );
    return NextResponse.json({ ok: true, liked: true });
  }

  if (parsed.data.action === "subscribe") {
    const authorId = parsed.data.authorUserId;
    if (authorId === user.id) {
      return NextResponse.json({ error: "You cannot subscribe to yourself." }, { status: 400 });
    }
    const exists = await db.execute(
      sql`SELECT 1 FROM betwave_subscriptions WHERE author_user_id = ${authorId} AND subscriber_user_id = ${user.id} LIMIT 1`
    );
    if (exists.rows.length > 0) {
      await db.execute(
        sql`DELETE FROM betwave_subscriptions WHERE author_user_id = ${authorId} AND subscriber_user_id = ${user.id}`
      );
      return NextResponse.json({ ok: true, subscribed: false });
    }
    await db.execute(
      sql`INSERT INTO betwave_subscriptions (author_user_id, subscriber_user_id) VALUES (${authorId}, ${user.id}) ON CONFLICT DO NOTHING`
    );
    return NextResponse.json({ ok: true, subscribed: true });
  }

  // Create new prediction from real open selections
  const selRows = await db
    .select({
      selectionId: selections.id,
      marketId: markets.id,
      matchId: matches.id,
      marketName: markets.name,
      selectionLabel: selections.label,
      odds: selections.odds,
      kickoffAt: matches.kickoffAt,
      competitionName: competitions.name,
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
    })
    .from(selections)
    .innerJoin(markets, eq(selections.marketId, markets.id))
    .innerJoin(matches, eq(markets.matchId, matches.id))
    .innerJoin(competitions, eq(matches.competitionId, competitions.id))
    .where(
      and(
        inArray(selections.id, parsed.data.selectionIds),
        eq(selections.status, "open"),
        eq(markets.status, "open")
      )
    );

  if (selRows.length === 0) {
    return NextResponse.json({ error: "Selected outcomes are no longer open." }, { status: 400 });
  }

  const teamIds = Array.from(new Set(selRows.flatMap((r) => [r.homeTeamId, r.awayTeamId])));
  const teamRows = await db
    .select({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl })
    .from(teams)
    .where(inArray(teams.id, teamIds));
  const teamMap = new Map(teamRows.map((t) => [t.id, t]));

  const legs: BetwaveLeg[] = selRows.map((r) => ({
    selectionId: r.selectionId,
    marketId: r.marketId,
    matchId: r.matchId,
    homeTeamName: teamMap.get(r.homeTeamId)?.name || "Home",
    homeTeamLogo: teamMap.get(r.homeTeamId)?.logoUrl ?? null,
    awayTeamName: teamMap.get(r.awayTeamId)?.name || "Away",
    awayTeamLogo: teamMap.get(r.awayTeamId)?.logoUrl ?? null,
    competitionName: r.competitionName,
    sportName: "Soccer",
    kickoffAt: r.kickoffAt.toISOString(),
    marketName: r.marketName,
    selectionLabel: r.selectionLabel,
    odds: roundOdds(parseFloat(r.odds)),
  }));

  const totalOdds = roundOdds(legs.reduce((acc, l) => acc * l.odds, 1));
  const inserted = await db.execute(
    sql`INSERT INTO betwave_predictions (author_user_id, author_type, sport_slug, total_odds, legs_json)
        VALUES (${user.id}, 'community', 'soccer', ${totalOdds.toFixed(4)}, ${JSON.stringify(legs)}::jsonb)
        RETURNING id`
  );
  const newId = (inserted.rows[0] as { id: number | string })?.id;

  // Ensure users table import isn't tree-shaken unexpectedly
  void users;
  return NextResponse.json({ ok: true, id: String(newId), totalOdds });
}
