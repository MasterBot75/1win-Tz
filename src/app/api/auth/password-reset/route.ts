import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, sessions, users } from "@/db/schema";
import { generateSecureToken, hashPassword } from "@/lib/auth/crypto";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import { isEmailProviderConfigured, sendPasswordRecoveryEmail } from "@/lib/email/mailer";

const OTP_MAX_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const GRANT_TTL_MS = 10 * 60 * 1000;

const PHONE_RECOVERY_UNAVAILABLE =
  "Password recovery via phone number is not available. Please use your email to reset your password";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

const ALLOWED_RECOVERY_EMAIL_RE =
  /^[a-z0-9._%+-]+@(gmail\.com|yahoo\.com|outlook\.com|icloud\.com)$/;

const requestSchema = z.object({
  action: z.literal("request"),
  channel: z.enum(["phone", "email"]).optional(),
  email: z
    .string()
    .trim()
    .regex(
      ALLOWED_RECOVERY_EMAIL_RE,
      "Enter a lowercase email ending with @gmail.com, @yahoo.com, @outlook.com, or @icloud.com."
    )
    .optional(),
  phone: z.string().trim().optional(),
});

const verifySchema = z.object({
  action: z.literal("verify"),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

const confirmSchema = z.object({
  action: z.literal("confirm"),
  token: z.string().min(10, "Verification session expired. Please request a new code."),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  confirmPassword: z.string().optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const body = await req.json().catch(() => ({}));

  // 1. Phone recovery is intentionally unavailable — show exact guidance banner
  if (body.action === "request" && body.channel === "phone") {
    return NextResponse.json(
      { error: PHONE_RECOVERY_UNAVAILABLE, code: "PHONE_RECOVERY_UNAVAILABLE" },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();

  // 2. REQUEST 6-DIGIT EMAIL VERIFICATION CODE
  if (body.action === "request") {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.email) {
      return NextResponse.json(
        { error: parsed.error?.issues[0]?.message || "Enter a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email;
    const rl = checkRateLimit(`pwreset:req:${ip}:${email}`, 6, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many code requests. Please wait before trying again." },
        { status: 429 }
      );
    }

    const isLiveMode = process.env.PLATFORM_MODE === "live";
    const emailConfigured = isEmailProviderConfigured();

    // If no email provider is configured on live production, report honestly instead of pretending to send
    if (isLiveMode && !emailConfigured) {
      return NextResponse.json(
        {
          error:
            "Email recovery service is temporarily unavailable. Please contact 24/7 support.",
          code: "EMAIL_PROVIDER_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const [userRow] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let demoResetCode: string | undefined;
    if (userRow) {
      const otpCode = crypto.randomInt(100000, 1000000).toString();
      const hashed = sha256Hex(otpCode);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);

      await db
        .update(users)
        .set({
          passwordResetToken: `otp:${hashed}:0`,
          passwordResetExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));

      if (emailConfigured) {
        const mailRes = await sendPasswordRecoveryEmail(userRow.email, otpCode);
        if (!mailRes.sent && isLiveMode) {
          return NextResponse.json(
            {
              error:
                mailRes.error ||
                "Could not send verification email right now. Please try again shortly.",
            },
            { status: 502 }
          );
        }
        if (!mailRes.sent && !isLiveMode) {
          demoResetCode = otpCode;
        }
      } else {
        // Non-live dev/demo fallback only
        demoResetCode = otpCode;
      }
    }

    return NextResponse.json({
      ok: true,
      email,
      cooldownSeconds: 60,
      message: "We sent a verification code to your email.",
      demoResetCode,
    });
  }

  // 3. VERIFY 6-DIGIT EMAIL CODE -> ISSUE SHORT-LIVED PASSWORD CHANGE GRANT
  if (body.action === "verify") {
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const { email, code } = parsed.data;
    const rl = checkRateLimit(`pwreset:ver:${ip}:${email}`, 12, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please request a new code." },
        { status: 429 }
      );
    }

    const [userRow] = await db
      .select({
        id: users.id,
        passwordResetToken: users.passwordResetToken,
        passwordResetExpiresAt: users.passwordResetExpiresAt,
      })
      .from(users)
      .where(
        and(eq(users.email, email), gt(users.passwordResetExpiresAt, new Date()))
      )
      .limit(1);

    if (!userRow || !userRow.passwordResetToken?.startsWith("otp:")) {
      return NextResponse.json(
        { error: "Verification code is invalid or expired." },
        { status: 400 }
      );
    }

    const parts = userRow.passwordResetToken.split(":");
    const storedHash = parts[1] || "";
    const attempts = Number.parseInt(parts[2] || "0", 10) || 0;

    if (attempts >= OTP_MAX_ATTEMPTS) {
      await db
        .update(users)
        .set({ passwordResetToken: null, passwordResetExpiresAt: null, updatedAt: new Date() })
        .where(eq(users.id, userRow.id));
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 }
      );
    }

    const submittedHash = sha256Hex(code);
    if (!timingSafeHexEqual(storedHash, submittedHash)) {
      const nextAttempts = attempts + 1;
      await db
        .update(users)
        .set({
          passwordResetToken:
            nextAttempts >= OTP_MAX_ATTEMPTS ? null : `otp:${storedHash}:${nextAttempts}`,
          passwordResetExpiresAt:
            nextAttempts >= OTP_MAX_ATTEMPTS ? null : userRow.passwordResetExpiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));

      return NextResponse.json(
        {
          error:
            nextAttempts >= OTP_MAX_ATTEMPTS
              ? "Too many incorrect attempts. Please request a new code."
              : "Invalid verification code. Please try again.",
        },
        { status: 400 }
      );
    }

    // Issue single-use short-lived password change grant
    const grantToken = generateSecureToken(24);
    const grantHash = sha256Hex(grantToken);
    await db
      .update(users)
      .set({
        passwordResetToken: `verified:${grantHash}`,
        passwordResetExpiresAt: new Date(Date.now() + GRANT_TTL_MS),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    return NextResponse.json({
      ok: true,
      resetGrant: grantToken,
    });
  }

  // 4. CONFIRM NEW PASSWORD
  const rl = checkRateLimit(`pwreset:cfm:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset attempts. Please try later." },
      { status: 429 }
    );
  }

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid reset payload" },
      { status: 400 }
    );
  }

  if (
    parsed.data.confirmPassword !== undefined &&
    parsed.data.confirmPassword !== parsed.data.newPassword
  ) {
    return NextResponse.json(
      { error: "Passwords do not match." },
      { status: 400 }
    );
  }

  const verifiedKey = `verified:${sha256Hex(parsed.data.token)}`;
  let [userRow] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.passwordResetToken, verifiedKey),
        gt(users.passwordResetExpiresAt, new Date())
      )
    )
    .limit(1);

  // Backwards-compatibility fallback for legacy direct token resets
  if (!userRow) {
    [userRow] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.passwordResetToken, parsed.data.token),
          gt(users.passwordResetExpiresAt, new Date())
        )
      )
      .limit(1);
  }

  if (!userRow) {
    return NextResponse.json(
      { error: "Reset session is invalid or expired. Please request a new code." },
      { status: 400 }
    );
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
