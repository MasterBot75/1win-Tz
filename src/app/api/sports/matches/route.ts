import { NextResponse } from "next/server";
import { getCompetitionsList, getMatches } from "@/lib/sports/queries";
import { getActiveSportsProviderStatus } from "@/lib/providers/sports";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = (searchParams.get("status") || "all") as "live" | "upcoming" | "finished" | "active" | "all";
  const competitionSlug = searchParams.get("competition") || undefined;
  const search = searchParams.get("q") || undefined;
  const featuredOnly = searchParams.get("featured") === "true";
  const includeUnpriced = searchParams.get("includeUnpriced") === "true";

  const [matches, competitions] = await Promise.all([
    getMatches({
      status,
      competitionSlug,
      search,
      featuredOnly,
      onlyWithMarkets: !includeUnpriced && status !== "finished",
    }),
    getCompetitionsList(),
  ]);

  return NextResponse.json({
    matches,
    competitions,
    providerStatus: getActiveSportsProviderStatus(),
  });
}
