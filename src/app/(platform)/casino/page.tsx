import React from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { getCasinoLobbyData } from "@/lib/providers/casino";
import { CasinoLobbyClient } from "@/components/casino/CasinoLobbyClient";

export const dynamic = "force-dynamic";

export default async function CasinoPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; launch?: string }>;
}) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const data = await getCasinoLobbyData({ userId: user?.id ?? null });

  return (
    <CasinoLobbyClient
      categories={data.categories}
      providers={data.providers}
      initialGames={data.games}
      initialFavorites={data.favoriteGameIds}
      initialCategory={sp.category || "all"}
      initialLaunchSlug={sp.launch}
    />
  );
}
