import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  adminActivityLogs,
  bets,
  competitions,
  matches,
  teams,
  users,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";

export async function GET() {
  const guard = await requireAdmin("admin.overview");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();

  const [
    userStats,
    betStats,
    recentLogs,
    topCompetitions,
    recentMatches,
  ] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${users.status} = 'active')::int`,
      })
      .from(users),
    db
      .select({
        totalBets: sql<number>`count(*)::int`,
        openBets: sql<number>`count(*) filter (where ${bets.status} = 'open')::int`,
        totalStakes: sql<string>`coalesce(sum(${bets.stake}), 0)`,
        totalPayouts: sql<string>`coalesce(sum(${bets.payout}), 0)`,
      })
      .from(bets),
    db
      .select({
        id: adminActivityLogs.id,
        action: adminActivityLogs.action,
        targetType: adminActivityLogs.targetType,
        summary: adminActivityLogs.summary,
        createdAt: adminActivityLogs.createdAt,
        adminUsername: users.username,
      })
      .from(adminActivityLogs)
      .innerJoin(users, eq(adminActivityLogs.adminUserId, users.id))
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(12),
    db
      .select({
        id: competitions.id,
        name: competitions.name,
        slug: competitions.slug,
        priority: competitions.priority,
      })
      .from(competitions)
      .where(eq(competitions.isPopular, true))
      .orderBy(competitions.priority)
      .limit(6),
    db
      .select({
        id: matches.id,
        status: matches.status,
        homeScore: matches.homeScore,
        awayScore: matches.awayScore,
        kickoffAt: matches.kickoffAt,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
      })
      .from(matches)
      .orderBy(desc(matches.isFeatured), matches.kickoffAt)
      .limit(6),
  ]);

  const allTeams = await db.select().from(teams);
  const teamMap = new Map(allTeams.map((t) => [t.id, t.shortName]));

  return NextResponse.json({
    kpis: {
      totalUsers: userStats[0]?.total ?? 0,
      activeUsers: userStats[0]?.active ?? 0,
      totalDemoBets: betStats[0]?.totalBets ?? 0,
      openDemoBets: betStats[0]?.openBets ?? 0,
      totalDemoStakes: parseFloat(betStats[0]?.totalStakes || "0"),
      totalDemoPayouts: parseFloat(betStats[0]?.totalPayouts || "0"),
    },
    providerStatus: getActiveSportsProviderStatus(),
    popularCompetitions: topCompetitions,
    popularMatches: recentMatches.map((m) => ({
      id: m.id,
      title: `${teamMap.get(m.homeTeamId) ?? "Home"} vs ${teamMap.get(m.awayTeamId) ?? "Away"}`,
      status: m.status,
      score: `${m.homeScore} - ${m.awayScore}`,
      kickoffAt: m.kickoffAt.toISOString(),
    })),
    recentActivities: recentLogs.map((l) => ({
      id: l.id,
      action: l.action,
      targetType: l.targetType,
      summary: l.summary,
      adminUsername: l.adminUsername,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}
