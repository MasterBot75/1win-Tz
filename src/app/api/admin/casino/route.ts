import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { casinoCategories, casinoGames, casinoProviders } from "@/db/schema";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET() {
  const guard = await requireAdmin("casino.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [providers, categories, games] = await Promise.all([
    db.select().from(casinoProviders).orderBy(asc(casinoProviders.id)),
    db.select().from(casinoCategories).orderBy(asc(casinoCategories.displayOrder)),
    db.select().from(casinoGames).orderBy(desc(casinoGames.playCount)),
  ]);

  const provMap = new Map(providers.map((p) => [p.id, p]));

  return NextResponse.json({
    providers,
    categories,
    games: games.map((g) => ({
      ...g,
      providerName: provMap.get(g.providerId)?.name ?? "Unknown",
      providerStatus: provMap.get(g.providerId)?.integrationStatus ?? "pending_agreement",
    })),
  });
}

const casinoPatchSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("game"),
    id: z.number().int().positive(),
    isActive: z.boolean().optional(),
    isDemoAvailable: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
  }),
  z.object({
    entity: z.literal("provider"),
    id: z.number().int().positive(),
    integrationStatus: z.enum(["authorized_demo", "sandbox", "pending_agreement", "disabled"]),
  }),
]);

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const guard = await requireAdmin("casino.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = casinoPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid casino update payload" }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const data = parsed.data;

  if (data.entity === "game") {
    await db
      .update(casinoGames)
      .set({
        isActive: data.isActive ?? undefined,
        isDemoAvailable: data.isDemoAvailable ?? undefined,
        isFeatured: data.isFeatured ?? undefined,
      })
      .where(eq(casinoGames.id, data.id));

    await logAdminAction({
      adminUserId: guard.user.id,
      action: "casino.game_updated",
      targetType: "casino_game",
      targetId: data.id,
      summary: `Updated casino game #${data.id} settings`,
      afterState: data,
      req,
    });
  } else {
    await db
      .update(casinoProviders)
      .set({ integrationStatus: data.integrationStatus })
      .where(eq(casinoProviders.id, data.id));

    await logAdminAction({
      adminUserId: guard.user.id,
      action: "casino.provider_updated",
      targetType: "casino_provider",
      targetId: data.id,
      summary: `Updated casino provider #${data.id} status to ${data.integrationStatus}`,
      afterState: data,
      req,
    });
  }

  return NextResponse.json({ ok: true });
}
