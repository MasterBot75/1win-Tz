import React from "react";
import { getCompetitionsList, getMatches } from "@/lib/sports/queries";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";
import { FootballHubClient } from "@/components/sportsbook/FootballHubClient";

export const dynamic = "force-dynamic";

export default async function FootballPage({
  searchParams,
}: {
  searchParams: Promise<{ competition?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const [matches, competitions] = await Promise.all([
    getMatches({ status: "active", onlyWithMarkets: true, limit: 1000 }),
    getCompetitionsList(),
  ]);
  const provider = getActiveSportsProviderStatus();

  return (
    <FootballHubClient
      initialMatches={matches}
      competitions={competitions}
      initialCompetition={sp.competition || "all"}
      initialSearch={sp.q || ""}
      providerName={provider.activeProviderName}
      usingRealFeed={provider.usingRealFeed}
    />
  );
}
