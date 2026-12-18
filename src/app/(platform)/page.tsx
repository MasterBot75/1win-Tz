import React from "react";
import { getCompetitionsList, getMatches } from "@/lib/sports/queries";
import { getCasinoLobbyData } from "@/lib/providers/casino";
import { HomepageFeed } from "@/components/sportsbook/HomepageFeed";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [matches, competitions, casinoData] = await Promise.all([
    getMatches({ status: "active", onlyWithMarkets: true, limit: 200 }),
    getCompetitionsList(),
    getCasinoLobbyData(),
  ]);

  const playableFeatured = casinoData.games
    .filter((g) => g.isDemoAvailable)
    .slice(0, 4);

  return (
    <HomepageFeed
      initialMatches={matches}
      competitions={competitions}
      featuredGames={playableFeatured.length > 0 ? playableFeatured : casinoData.games.slice(0, 4)}
      allGames={casinoData.games}
    />
  );
}
