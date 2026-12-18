import React from "react";
import { notFound } from "next/navigation";
import { getMatchById } from "@/lib/sports/queries";
import { MatchDetailClient } from "@/components/sportsbook/MatchDetailClient";

export const dynamic = "force-dynamic";

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const matchId = Number(id);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    notFound();
  }

  const match = await getMatchById(matchId);
  if (!match) notFound();

  return <MatchDetailClient initialMatch={match} />;
}
