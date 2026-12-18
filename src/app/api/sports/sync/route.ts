import { NextResponse } from "next/server";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";
import { syncApiFootballFull } from "@/lib/providers/sports/sync-service";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { tickDemoLiveOddsOnce } from "@/lib/realtime/live-bus";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const guard = await requireAdmin("sports.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const status = getActiveSportsProviderStatus();

  if (status.activeProviderCode === "api-football" && status.usingRealFeed) {
    try {
      const summary = await syncApiFootballFull({ liveOnly: false });
      await logAdminAction({
        adminUserId: guard.user.id,
        action: "sports.api_football_sync",
        targetType: "provider",
        targetId: "api-football",
        summary: `Synced ${summary.liveFixturesSynced} live & ${summary.upcomingFixturesSynced} upcoming fixtures, ${summary.marketsUpserted} real markets (${summary.apiCallsUsed} API calls), ${summary.settledBetsCount} bets auto-settled`,
        afterState: summary,
        req,
      });
      return NextResponse.json({
        ok: true,
        provider: "api-football",
        summary,
        message: `Synced ${summary.liveFixturesSynced} live & ${summary.upcomingFixturesSynced} upcoming real fixtures with ${summary.marketsUpserted} markets from API-Football.`,
      });
    } catch (err) {
      console.error("[api/sports/sync]", err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "API-Football sync failed" },
        { status: 502 }
      );
    }
  }

  const tick = await tickDemoLiveOddsOnce();
  await logAdminAction({
    adminUserId: guard.user.id,
    action: "sports.demo_tick",
    targetType: "provider",
    targetId: "sample",
    summary: "Triggered demo live odds tick (API_FOOTBALL_KEY not configured)",
    req,
  });

  return NextResponse.json({
    ok: true,
    provider: "sample",
    tick,
    message:
      "API_FOOTBALL_KEY not set — triggered live demo odds tick on sample matches.",
  });
}
