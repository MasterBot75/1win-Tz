import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/crypto";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import { createSessionForUser, getUserWithAuthDetails } from "@/lib/auth/session";

const loginSchema = z.object({
  identifier: z.string().trim().min(2, "Enter your email or username"),
  password: z.string().min(1, "Enter your password"),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait before trying again." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const identifier = parsed.data.identifier;
    const db = await ensureDatabaseReady();

    const [userRow] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, identifier.toLowerCase()), eq(users.username, identifier)))
      .limit(1);

    if (!userRow || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      return NextResponse.json({ error: "Invalid email/username or password." }, { status: 401 });
    }

    if (userRow.status === "suspended") {
      return NextResponse.json(
        { error: "This account has been suspended. Contact support." },
        { status: 403 }
      );
    }

    await createSessionForUser(userRow.id, ip, req.headers.get("user-agent") || undefined);

    await db.insert(auditLogs).values({
      userId: userRow.id,
      action: "auth.login",
      entityType: "user",
      entityId: String(userRow.id),
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") || null,
    });

    const user = await getUserWithAuthDetails(userRow.id);
    return NextResponse.json({ ok: true, user });
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
