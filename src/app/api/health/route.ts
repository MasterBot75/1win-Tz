import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await ensureDatabaseReady();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true,
      status: "healthy",
      appUrl: process.env.NEXT_PUBLIC_APP_URL || "https://1whf.cc",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Database unavailable";
    return NextResponse.json({ ok: false, status: "unhealthy", error: msg }, { status: 503 });
  }
}
