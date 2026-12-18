import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { generateSecureToken } from "@/lib/auth/crypto";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const db = await ensureDatabaseReady();
  const body = (await req.json().catch(() => ({}))) as { token?: string; action?: string };

  if (body.action === "resend") {
    const currentUser = await getCurrentUser();
    if (!currentUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const newToken = generateSecureToken(20);
    await db
      .update(users)
      .set({ emailVerifyToken: newToken, updatedAt: new Date() })
      .where(eq(users.id, currentUser.id));

    const isDemoMode = process.env.PLATFORM_MODE !== "live";
    return NextResponse.json({
      ok: true,
      message: "Verification token generated.",
      demoToken: isDemoMode ? newToken : undefined,
    });
  }

  if (!body.token) {
    return NextResponse.json({ error: "Verification token is required." }, { status: 400 });
  }

  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.emailVerifyToken, body.token))
    .limit(1);

  if (!userRow) {
    return NextResponse.json({ error: "Invalid or expired verification token." }, { status: 400 });
  }

  await db
    .update(users)
    .set({
      emailVerifiedAt: new Date(),
      emailVerifyToken: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userRow.id));

  await db.insert(auditLogs).values({
    userId: userRow.id,
    action: "auth.email_verified",
    entityType: "user",
    entityId: String(userRow.id),
  });

  return NextResponse.json({ ok: true, message: "Email verified successfully." });
}
