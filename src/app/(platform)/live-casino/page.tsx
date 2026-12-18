import React from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { getCasinoLobbyData } from "@/lib/providers/casino";
import { CasinoLobbyClient } from "@/components/casino/CasinoLobbyClient";

export const dynamic = "force-dynamic";

export default async function LiveCasinoPage() {
  const user = await getCurrentUser();
  const data = await getCasinoLobbyData({ liveOnly: true, userId: user?.id ?? null });

  return (
    <CasinoLobbyClient
      categories={data.categories}
      providers={data.providers}
      initialGames={data.games}
      initialFavorites={data.favoriteGameIds}
      liveOnly
    />
  );
}
