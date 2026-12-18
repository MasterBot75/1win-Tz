import { asc, desc, eq, inArray } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  casinoCategories,
  casinoGameCategories,
  casinoGames,
  casinoProviders,
  userFavoriteGames,
} from "@/db/schema";
import type { CasinoGameDTO } from "@/types/sportsbook";

export interface CasinoLaunchRequest {
  gameSlug: string;
  userId?: number | null;
  mode: "demo" | "real";
  currency: "TZS";
  locale: "en" | "sw";
}

export interface CasinoLaunchResponse {
  authorized: boolean;
  mode: "demo";
  providerName: string;
  providerStatus: string;
  launchType: "internal_demo_sandbox" | "provider_iframe" | "unavailable_pending_agreement";
  launchUrl?: string;
  message: string;
}

/**
 * Provider-agnostic Casino Adapter Contract ready for authorized B2B aggregators
 * (SOFTSWISS, Slotegrator, EveryMatrix, Evolution, Pragmatic Play, Playtech, BGaming, Spribe).
 */
export interface CasinoProviderAdapter {
  readonly providerCode: string;
  launchGame(req: CasinoLaunchRequest): Promise<CasinoLaunchResponse>;
  verifySeamlessWalletSignature(rawBody: string, signature: string): boolean;
}

export async function getCasinoLobbyData(options?: {
  categorySlug?: string;
  providerCode?: string;
  search?: string;
  liveOnly?: boolean;
  userId?: number | null;
}) {
  const db = await ensureDatabaseReady();

  const [catRows, providerRows, gameRows, linkRows] = await Promise.all([
    db
      .select()
      .from(casinoCategories)
      .where(eq(casinoCategories.isActive, true))
      .orderBy(asc(casinoCategories.displayOrder)),
    db.select().from(casinoProviders).where(eq(casinoProviders.isActive, true)),
    db
      .select()
      .from(casinoGames)
      .where(eq(casinoGames.isActive, true))
      .orderBy(desc(casinoGames.isFeatured), desc(casinoGames.playCount)),
    db.select().from(casinoGameCategories),
  ]);

  const providerMap = new Map(providerRows.map((p) => [p.id, p]));
  const catSlugById = new Map(catRows.map((c) => [c.id, c.slug]));
  const catsByGameId = new Map<number, string[]>();

  for (const l of linkRows) {
    const slug = catSlugById.get(l.categoryId);
    if (!slug) continue;
    const arr = catsByGameId.get(l.gameId) || [];
    arr.push(slug);
    catsByGameId.set(l.gameId, arr);
  }

  let favoriteIds = new Set<number>();
  let recentlyPlayedIds: number[] = [];

  if (options?.userId) {
    const favRows = await db
      .select()
      .from(userFavoriteGames)
      .where(eq(userFavoriteGames.userId, options.userId));
    favoriteIds = new Set(favRows.map((f) => f.gameId));
    recentlyPlayedIds = favRows
      .filter((f) => f.lastPlayedAt)
      .sort((a, b) => (b.lastPlayedAt?.getTime() || 0) - (a.lastPlayedAt?.getTime() || 0))
      .map((f) => f.gameId);
  }

  const searchLower = options?.search?.trim().toLowerCase();

  const mappedGames: CasinoGameDTO[] = [];
  for (const g of gameRows) {
    const prov = providerMap.get(g.providerId);
    if (!prov) continue;
    const gCats = catsByGameId.get(g.id) || ["all"];

    if (options?.liveOnly && !g.isLiveDealer) continue;
    if (options?.categorySlug && options.categorySlug !== "all" && !gCats.includes(options.categorySlug)) {
      continue;
    }
    if (options?.providerCode && prov.code !== options.providerCode) continue;
    if (searchLower) {
      const hay = `${g.title} ${prov.name} ${gCats.join(" ")}`.toLowerCase();
      if (!hay.includes(searchLower)) continue;
    }

    mappedGames.push({
      id: g.id,
      slug: g.slug,
      title: g.title,
      providerCode: prov.code,
      providerName: prov.name,
      providerStatus: prov.integrationStatus as CasinoGameDTO["providerStatus"],
      categories: gCats,
      thumbnailGradient: g.thumbnailGradient,
      accentColor: g.accentColor,
      badgeText: g.badgeText,
      rtp: g.rtp,
      volatility: g.volatility,
      isDemoAvailable: g.isDemoAvailable && prov.integrationStatus === "authorized_demo",
      isFeatured: g.isFeatured,
      isNew: g.isNew,
      isLiveDealer: g.isLiveDealer,
      playCount: g.playCount,
      demoLaunchUrl: g.demoLaunchUrl,
    });
  }

  return {
    categories: catRows.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      iconName: c.iconName,
    })),
    providers: providerRows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      aggregatorName: p.aggregatorName,
      integrationStatus: p.integrationStatus,
      supportsTanzania: p.supportsTanzania,
      supportsTzs: p.supportsTzs,
      supportsDemoMode: p.supportsDemoMode,
      licenseNotes: p.licenseNotes,
    })),
    games: mappedGames,
    favoriteGameIds: Array.from(favoriteIds),
    recentlyPlayedIds,
  };
}

export async function authorizeCasinoGameLaunch(
  req: CasinoLaunchRequest
): Promise<CasinoLaunchResponse> {
  // Hard compliance block: real-money casino wagering is disabled until licensed
  if (req.mode === "real" || process.env.REAL_MONEY_ENABLED === "true") {
    return {
      authorized: false,
      mode: "demo",
      providerName: "Regulatory Guard",
      providerStatus: "disabled",
      launchType: "unavailable_pending_agreement",
      message:
        "Real-money casino play is disabled until Gaming Board of Tanzania (GBT) Internet Casino licensing and provider certification are complete.",
    };
  }

  const db = await ensureDatabaseReady();
  const [game] = await db
    .select()
    .from(casinoGames)
    .where(eq(casinoGames.slug, req.gameSlug))
    .limit(1);

  if (!game || !game.isActive) {
    return {
      authorized: false,
      mode: "demo",
      providerName: "Unknown",
      providerStatus: "disabled",
      launchType: "unavailable_pending_agreement",
      message: "Game not found or currently disabled.",
    };
  }

  const [provider] = await db
    .select()
    .from(casinoProviders)
    .where(eq(casinoProviders.id, game.providerId))
    .limit(1);

  if (!provider || provider.integrationStatus !== "authorized_demo" || !game.isDemoAvailable) {
    return {
      authorized: false,
      mode: "demo",
      providerName: provider?.name ?? "Provider",
      providerStatus: provider?.integrationStatus ?? "pending_agreement",
      launchType: "unavailable_pending_agreement",
      message: `${game.title} by ${provider?.name ?? "Provider"} is listed in our target partner catalog and remains unavailable until an authorized commercial provider/aggregator agreement and sandbox credentials are active.`,
    };
  }

  // Increment demo play counter
  await db
    .update(casinoGames)
    .set({ playCount: game.playCount + 1 })
    .where(eq(casinoGames.id, game.id));

  if (game.demoLaunchUrl) {
    return {
      authorized: true,
      mode: "demo",
      providerName: provider.name,
      providerStatus: provider.integrationStatus,
      launchType: "provider_iframe",
      launchUrl: game.demoLaunchUrl,
      message: "Authorized provider demo session created (DEMO CREDITS — NO REAL MONEY).",
    };
  }

  return {
    authorized: true,
    mode: "demo",
    providerName: provider.name,
    providerStatus: provider.integrationStatus,
    launchType: "internal_demo_sandbox",
    message: "Launching non-monetary interactive sandbox demo (DEMO CREDITS — NO REAL MONEY).",
  };
}

export async function getCasinoProvidersList() {
  const db = await ensureDatabaseReady();
  return await db.select().from(casinoProviders).orderBy(asc(casinoProviders.id));
}

export async function getGamesByIds(ids: number[]) {
  if (ids.length === 0) return [];
  const db = await ensureDatabaseReady();
  return await db.select().from(casinoGames).where(inArray(casinoGames.id, ids));
}
