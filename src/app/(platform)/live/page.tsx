import React from "react";
import { getMatches } from "@/lib/sports/queries";
import { LiveCenterClient } from "@/components/sportsbook/LiveCenterClient";

export const dynamic = "force-dynamic";

export default async function LivePage() {
  const liveMatches = await getMatches({ status: "live", onlyWithMarkets: true, limit: 40 });
  return <LiveCenterClient initialMatches={liveMatches} />;
}
