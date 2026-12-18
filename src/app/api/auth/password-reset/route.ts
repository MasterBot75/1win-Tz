import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, sessions, users } from "@/db/schema";
import { generateSecureToken, hashPassword } from "@/lib/auth/crypto";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";

const requestSchema = z.object({
  action: z.literal("request"),
  email: z.string().trim().email().toLowerCase(),
});

const confirmSchema = z.object({
  action: z.literal("confirm"),
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`pwreset:${ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many reset requests. Try later." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const db = await ensureDatabaseReady();

  if (body.action === "request") {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);

    let demoResetToken: string | undefined;
    if (userRow) {
      const token = generateSecureToken(24);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await db
        .update(users)
        .set({
          passwordResetToken: token,
          passwordResetExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));
      const isDemoMode = process.env.PLATFORM_MODE !== "live";
      demoResetToken = isDemoMode ? token : undefined;
    }

    return NextResponse.json({
      ok: true,
      message: "If an account matches that email, a password reset token has been issued.",
      demoResetToken,
    });
  }

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid reset payload" },
      { status: 400 }
    );
  }

  const [userRow] = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.passwordResetToken, parsed.data.token),
        gt(users.passwordResetExpiresAt, new Date())
      )
    )
    .limit(1);

  if (!userRow) {
    return NextResponse.json({ error: "Reset token is invalid or expired." }, { status: 400 });
  }

  await db
    .update(users)
    .set({
      passwordHash: hashPassword(parsed.data.newPassword),
      passwordResetToken: null,
      passwordResetExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userRow.id));

  // Revoke all existing sessions on password change
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.userId, userRow.id));

  await db.insert(auditLogs).values({
    userId: userRow.id,
    action: "auth.password_reset",
    entityType: "user",
    entityId: String(userRow.id),
    ipAddress: ip,
  });

  return NextResponse.json({
    ok: true,
    message: "Password updated successfully. You may now log in.",
  });
}
