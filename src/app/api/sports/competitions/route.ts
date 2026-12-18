import { NextResponse } from "next/server";
import { getCompetitionsList } from "@/lib/sports/queries";

export async function GET() {
  const competitions = await getCompetitionsList();
  return NextResponse.json({ competitions });
}
