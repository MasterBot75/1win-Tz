import { NextResponse } from "next/server";
import { eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, userProfiles, users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/crypto";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import { createSessionForUser, getUserWithAuthDetails } from "@/lib/auth/session";

const loginSchema = z.object({
  identifier: z.string().trim().min(2, "Enter your email, phone number, or username"),
  password: z.string().min(1, "Enter your password"),
});

function buildPhoneCandidates(raw: string): string[] {
  const cleaned = raw.trim().replace(/[\s\-()]/g, "");
  const digits = cleaned.replace(/[^0-9]/g, "");
  if (digits.length < 9) return [];

  const set = new Set<string>([cleaned, digits, `+${digits}`]);
  // Handle local 0XXXXXXXXX -> +255 / +254 / +256 variants
  if (digits.startsWith("0") && digits.length === 10) {
    const rest = digits.slice(1);
    for (const dial of ["255", "254", "256"]) {
      set.add(`${dial}${rest}`);
      set.add(`+${dial}${rest}`);
    }
  } else if (/^(255|254|256)\d{9}$/.test(digits)) {
    set.add(`0${digits.slice(3)}`);
  }
  return Array.from(set);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 20, 15 * 60 * 1000);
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

    const identifier = parsed.data.identifier.trim();
    const db = await ensureDatabaseReady();

    // 1. Lookup by case-insensitive email or username
    let [userRow] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, identifier.toLowerCase()), ilike(users.username, identifier)))
      .limit(1);

    // 2. Fallback lookup by phone number in user_profiles (TZ/KE/UG formats)
    if (!userRow) {
      const phoneCandidates = buildPhoneCandidates(identifier);
      if (phoneCandidates.length > 0) {
        const last9 = identifier.replace(/[^0-9]/g, "").slice(-9);
        const profileMatches = await db
          .select({ userId: userProfiles.userId, phone: userProfiles.phone })
          .from(userProfiles)
          .where(sql`regexp_replace(COALESCE(${userProfiles.phone}, ''), '[^0-9]', '', 'g') LIKE ${`%${last9}`}`)
          .limit(5);

        const exactMatch = profileMatches.find((p) => {
          if (!p.phone) return false;
          const pDigits = p.phone.replace(/[^0-9]/g, "");
          return phoneCandidates.some((c) => c.replace(/[^0-9]/g, "") === pDigits);
        });

        if (exactMatch) {
          const [foundByPhone] = await db
            .select()
            .from(users)
            .where(eq(users.id, exactMatch.userId))
            .limit(1);
          userRow = foundByPhone;
        }
      }
    }

    if (!userRow || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email, phone number, or password." },
        { status: 401 }
      );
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
