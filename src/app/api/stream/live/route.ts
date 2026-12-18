import { subscribeLiveEvents, tickDemoLiveOddsOnce } from "@/lib/realtime/live-bus";
import { maybeRefreshApiFootballLive } from "@/lib/providers/sports/sync-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const encoder = new TextEncoder();
  const usingRealApiFootball =
    process.env.SPORTS_DATA_PROVIDER === "api-football" &&
    Boolean(process.env.API_FOOTBALL_KEY?.trim());

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream already closed
        }
      };

      send({
        type: "heartbeat",
        timestamp: new Date().toISOString(),
        provider: usingRealApiFootball ? "api-football" : "sample",
      });

      const unsubscribe = subscribeLiveEvents((event) => {
        send(event);
      });

      // When API-Football is active, poll real live scores & odds safely (throttled to 60s globally).
      // Otherwise gently tick sample demo matches.
      const interval = setInterval(() => {
        if (usingRealApiFootball) {
          void maybeRefreshApiFootballLive();
        } else {
          void tickDemoLiveOddsOnce();
        }
      }, usingRealApiFootball ? 15000 : 4000);

      const heartbeat = setInterval(() => {
        send({ type: "heartbeat", timestamp: new Date().toISOString() });
      }, 25000);

      req.signal.addEventListener("abort", () => {
        clearInterval(interval);
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
