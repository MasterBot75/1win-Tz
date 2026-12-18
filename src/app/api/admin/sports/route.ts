import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { markets, matches } from "@/db/schema";
import { getCompetitionsList, getMatches } from "@/lib/sports/queries";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { settleMatchAndBets } from "@/lib/betting/engine";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET() {
  const guard = await requireAdmin("sports.read");
  if (guard.errorResponse) return guard.errorResponse;

  const [competitions, allMatches] = await Promise.all([
    getCompetitionsList(),
    getMatches({ status: "all", includeAllMarkets: false, limit: 50 }),
  ]);

  return NextResponse.json({
    competitions,
    matches: allMatches,
    providerStatus: getActiveSportsProviderStatus(),
  });
}

const sportsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_market"),
    marketId: z.number().int().positive(),
    status: z.enum(["open", "suspended"]),
  }),
  z.object({
    action: z.literal("settle_match"),
    matchId: z.number().int().positive(),
    finalStatus: z.enum(["finished", "postponed", "cancelled", "abandoned"]),
    homeScore: z.number().int().min(0).max(30),
    awayScore: z.number().int().min(0).max(30),
    resultSource: z.string().trim().min(3).max(80).default("verified-demo-result"),
  }),
  z.object({
    action: z.literal("update_match_status"),
    matchId: z.number().int().positive(),
    status: z.enum(["scheduled", "live", "halftime", "postponed", "cancelled"]),
    homeScore: z.number().int().min(0).max(30).optional(),
    awayScore: z.number().int().min(0).max(30).optional(),
    clockMinute: z.number().int().min(0).max(130).nullable().optional(),
  }),
]);

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireAdmin("sports.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = sportsActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid sports action" },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const data = parsed.data;

  if (data.action === "toggle_market") {
    const [existing] = await db
      .select()
      .from(markets)
      .where(eq(markets.id, data.marketId))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Market not found" }, { status: 404 });

    await db
      .update(markets)
      .set({ status: data.status, updatedAt: new Date() })
      .where(eq(markets.id, data.marketId));

    await logAdminAction({
      adminUserId: guard.user.id,
      action: `market.${data.status}`,
      targetType: "market",
      targetId: data.marketId,
      summary: `Set market #${data.marketId} (${existing.name}) status to ${data.status}`,
      beforeState: { status: existing.status },
      afterState: { status: data.status },
      req,
    });

    return NextResponse.json({ ok: true });
  }

  if (data.action === "update_match_status") {
    await db
      .update(matches)
      .set({
        status: data.status,
        homeScore: data.homeScore ?? undefined,
        awayScore: data.awayScore ?? undefined,
        clockMinute: data.clockMinute !== undefined ? data.clockMinute : undefined,
        updatedAt: new Date(),
      })
      .where(eq(matches.id, data.matchId));

    await logAdminAction({
      adminUserId: guard.user.id,
      action: "match.status_updated",
      targetType: "match",
      targetId: data.matchId,
      summary: `Updated match #${data.matchId} status to ${data.status}`,
      afterState: data,
      req,
    });

    return NextResponse.json({ ok: true });
  }

  // Verified settlement action
  const result = await settleMatchAndBets({
    matchId: data.matchId,
    finalStatus: data.finalStatus,
    homeScore: data.homeScore,
    awayScore: data.awayScore,
    resultSource: data.resultSource,
    settledByUserId: guard.user.id,
  });

  await logAdminAction({
    adminUserId: guard.user.id,
    action: "match.settled",
    targetType: "match",
    targetId: data.matchId,
    summary: `Settled match #${data.matchId} (${data.finalStatus} ${data.homeScore}-${data.awayScore}) — ${result.settledBetsCount} demo bets settled, TZS ${result.totalPayoutCredited.toLocaleString()} credited`,
    afterState: result,
    req,
  });

  return NextResponse.json({ ok: true, result });
}
