import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { userFavoriteGames } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { authorizeCasinoGameLaunch, getCasinoLobbyData } from "@/lib/providers/casino";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const user = await getCurrentUser();

  const data = await getCasinoLobbyData({
    categorySlug: searchParams.get("category") || undefined,
    providerCode: searchParams.get("provider") || undefined,
    search: searchParams.get("q") || undefined,
    liveOnly: searchParams.get("live") === "true",
    userId: user?.id ?? null,
  });

  return NextResponse.json(data);
}

const casinoActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("launch"),
    gameSlug: z.string().min(2),
    mode: z.enum(["demo", "real"]).default("demo"),
    locale: z.enum(["en", "sw"]).default("en"),
  }),
  z.object({
    action: z.literal("toggle_favorite"),
    gameId: z.number().int().positive(),
  }),
]);

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = casinoActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid casino request" }, { status: 400 });
  }

  const user = await getCurrentUser();
  const data = parsed.data;

  if (data.action === "toggle_favorite") {
    if (!user) return NextResponse.json({ error: "Log in to save favorite games" }, { status: 401 });
    const db = await ensureDatabaseReady();
    const [existing] = await db
      .select()
      .from(userFavoriteGames)
      .where(
        and(eq(userFavoriteGames.userId, user.id), eq(userFavoriteGames.gameId, data.gameId))
      )
      .limit(1);

    if (existing) {
      await db
        .delete(userFavoriteGames)
        .where(
          and(eq(userFavoriteGames.userId, user.id), eq(userFavoriteGames.gameId, data.gameId))
        );
      return NextResponse.json({ ok: true, favorited: false });
    }

    await db.insert(userFavoriteGames).values({
      userId: user.id,
      gameId: data.gameId,
      lastPlayedAt: new Date(),
    });
    return NextResponse.json({ ok: true, favorited: true });
  }

  const result = await authorizeCasinoGameLaunch({
    gameSlug: data.gameSlug,
    userId: user?.id ?? null,
    mode: data.mode,
    currency: "TZS",
    locale: data.locale,
  });

  return NextResponse.json(result, { status: result.authorized ? 200 : 403 });
}
