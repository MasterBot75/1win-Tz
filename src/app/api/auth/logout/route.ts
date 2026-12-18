import { NextResponse } from "next/server";
import { revokeCurrentSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  await revokeCurrentSession();
  return NextResponse.json({ ok: true });
}
