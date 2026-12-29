import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  auditLogs,
  responsibleGamblingLimits,
  roles,
  userProfiles,
  userRoles,
  users,
  wallets,
  walletTransactions,
} from "@/db/schema";
import { generatePublicId, generateSecureToken, hashPassword } from "@/lib/auth/crypto";
import { isDemoEmail } from "@/lib/auth/demo";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import { createSessionForUser, getUserWithAuthDetails } from "@/lib/auth/session";
import { normalizeEastAfricaMsisdn } from "@/lib/payments/snippe";
import { attributeReferralOnRegistration } from "@/lib/affiliates/service";

const ALLOWED_COUNTRIES = ["TZ", "KE", "UG"] as const;
const COUNTRY_TIMEZONES: Record<(typeof ALLOWED_COUNTRIES)[number], string> = {
  TZ: "Africa/Dar_es_Salaam",
  KE: "Africa/Nairobi",
  UG: "Africa/Kampala",
};
const COUNTRY_CURRENCIES: Record<(typeof ALLOWED_COUNTRIES)[number], "TZS" | "KES" | "UGX"> = {
  TZ: "TZS",
  KE: "KES",
  UG: "UGX",
};

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(24, "Username must be at most 24 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores")
    .optional(),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  fullName: z.string().trim().min(2).max(80).optional(),
  country: z.enum(ALLOWED_COUNTRIES).default("TZ"),
  currency: z.enum(["TZS", "KES", "UGX"]).optional(),
  phone: z.string().trim().max(16, "Phone number is too long").optional(),
  promoCode: z.string().trim().max(40).optional(),
  refSlug: z.string().trim().max(60).optional(),
  confirmAge18: z.literal(true, {
    errorMap: () => ({
      message: "You must confirm that you agree with the 1WIN TZ User Agreement (18+).",
    }),
  }),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const { email, password, fullName, country, promoCode, refSlug: bodyRefSlug } = parsed.data;
    const displayCurrency = parsed.data.currency || COUNTRY_CURRENCIES[country];

    // Validate phone belongs strictly to Tanzania (+255), Kenya (+254), or Uganda (+256)
    let normalizedPhone: string | null = null;
    if (parsed.data.phone && parsed.data.phone.replace(/[^0-9]/g, "").length > 0) {
      const checkedPhone = normalizeEastAfricaMsisdn(parsed.data.phone, country);
      if (!checkedPhone.valid) {
        return NextResponse.json(
          { error: checkedPhone.error || "Only Tanzania, Kenya, and Uganda numbers are supported." },
          { status: 400 }
        );
      }
      normalizedPhone = `+${checkedPhone.msisdn}`;
    }

    const db = await ensureDatabaseReady();

    // Auto-derive a clean username when using Quick Registration
    let username = parsed.data.username;
    if (!username) {
      const base = email
        .split("@")[0]
        .replace(/[^a-zA-Z0-9_]/g, "")
        .slice(0, 16);
      const safeBase = base.length >= 3 ? base : `player_${country.toLowerCase()}`;
      const [taken] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, safeBase))
        .limit(1);
      username = taken ? `${safeBase.slice(0, 18)}_${Math.floor(1000 + Math.random() * 9000)}` : safeBase;
    }

    const existing = await db
      .select({ id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .limit(1);

    if (existing.length > 0) {
      const conflictField = existing[0].email === email ? "Email" : "Username";
      return NextResponse.json(
        { error: `${conflictField} is already registered.` },
        { status: 409 }
      );
    }

    const verifyToken = generateSecureToken(20);
    const [playerRole] = await db.select().from(roles).where(eq(roles.code, "player")).limit(1);

    const createdUserId = await db.transaction(async (tx) => {
      const [userRow] = await tx
        .insert(users)
        .values({
          publicId: generatePublicId("usr"),
          username,
          email,
          passwordHash: hashPassword(password),
          status: "active",
          emailVerifyToken: verifyToken,
          kycStatus: "not_started",
          ageVerified: false,
        })
        .returning();

      await tx.insert(userProfiles).values({
        userId: userRow.id,
        fullName: fullName || null,
        phone: normalizedPhone,
        countryCode: country,
        currency: displayCurrency,
        locale: "en",
        timezone: COUNTRY_TIMEZONES[country],
      });

      if (playerRole) {
        await tx.insert(userRoles).values({
          userId: userRow.id,
          roleId: playerRole.id,
        });
      }

      const demoAccount = isDemoEmail(email);
      const initialBalance = demoAccount ? "500000.00" : "0.00";

      const [walletRow] = await tx
        .insert(wallets)
        .values({
          userId: userRow.id,
          walletType: demoAccount ? "demo" : "real",
          currency: displayCurrency,
          balance: initialBalance,
        })
        .returning();

      if (demoAccount) {
        await tx.insert(walletTransactions).values({
          walletId: walletRow.id,
          userId: userRow.id,
          txType: "demo_credit_grant",
          amount: "500000.00",
          balanceBefore: "0.00",
          balanceAfter: "500000.00",
          referenceType: "registration",
          referenceId: String(userRow.id),
          idempotencyKey: `reg_welcome_demo_${userRow.id}`,
          description: "Welcome Demo Credits (Demo Account)",
        });
      }

      await tx.insert(responsibleGamblingLimits).values({
        userId: userRow.id,
        realityCheckMinutes: 60,
      });

      await tx.insert(auditLogs).values({
        userId: userRow.id,
        action: "auth.register",
        entityType: "user",
        entityId: String(userRow.id),
        ipAddress: ip,
        userAgent: req.headers.get("user-agent") || null,
        details: {
          country,
          currency: displayCurrency,
          promoCode: promoCode || null,
          demoWalletGranted: 500000,
        },
      });

      return userRow.id;
    });

    // Attribute referral cleanly if user signed up via affiliate promo code or tracking link cookie
    try {
      const cookieHeader = req.headers.get("cookie") || "";
      const refCookieMatch = cookieHeader.match(/(?:^|;\s*)1wintz_ref=([^;]+)/);
      const refSlug =
        (refCookieMatch ? decodeURIComponent(refCookieMatch[1]) : null) ||
        bodyRefSlug ||
        null;
      if (promoCode || refSlug) {
        await attributeReferralOnRegistration({
          referredUserId: createdUserId,
          countryCode: country,
          promoCode,
          refSlug,
        });
      }
    } catch {
      // Non-blocking attribution
    }

    await createSessionForUser(createdUserId, ip, req.headers.get("user-agent") || undefined);
    const user = await getUserWithAuthDetails(createdUserId);

    const isDemoAcct = isDemoEmail(email);
    return NextResponse.json(
      {
        ok: true,
        user,
        verificationTokenDemo: isDemoAcct ? verifyToken : undefined,
        message: isDemoAcct
          ? `Demo account created with ${displayCurrency} 500,000 virtual credits.`
          : `Account created (${displayCurrency}). Deposit to start betting.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
