import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { promotions } from "@/db/schema";

export async function GET() {
  const db = await ensureDatabaseReady();
  const list = await db
    .select()
    .from(promotions)
    .where(eq(promotions.isActive, true))
    .orderBy(desc(promotions.createdAt));

  return NextResponse.json({
    promotions: list.map((p) => ({
      ...p,
      startsAt: p.startsAt ? p.startsAt.toISOString() : null,
      endsAt: p.endsAt ? p.endsAt.toISOString() : null,
    })),
  });
}
