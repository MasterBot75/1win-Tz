import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  auditLogs,
  responsibleGamblingLimits,
  userProfiles,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserWalletAndTransactions } from "@/lib/wallet/service";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await ensureDatabaseReady();
  const [walletData, [rgLimits], [profileRow], activity] = await Promise.all([
    getUserWalletAndTransactions(user.id, 40),
    db
      .select()
      .from(responsibleGamblingLimits)
      .where(eq(responsibleGamblingLimits.userId, user.id))
      .limit(1),
    db.select().from(userProfiles).where(eq(userProfiles.userId, user.id)).limit(1),
    db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, user.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(20),
  ]);

  return NextResponse.json({
    user,
    profile: profileRow ?? null,
    wallet: walletData?.wallet ?? null,
    transactions: walletData?.transactions ?? [],
    responsibleGambling: rgLimits
      ? {
          dailyStakeLimit: rgLimits.dailyStakeLimit ? parseFloat(rgLimits.dailyStakeLimit) : null,
          weeklyStakeLimit: rgLimits.weeklyStakeLimit ? parseFloat(rgLimits.weeklyStakeLimit) : null,
          dailyLossLimit: rgLimits.dailyLossLimit ? parseFloat(rgLimits.dailyLossLimit) : null,
          sessionTimeLimitMinutes: rgLimits.sessionTimeLimitMinutes,
          realityCheckMinutes: rgLimits.realityCheckMinutes,
          selfExcludedUntil: rgLimits.selfExcludedUntil
            ? rgLimits.selfExcludedUntil.toISOString()
            : null,
        }
      : null,
    recentActivity: activity.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      ipAddress: a.ipAddress,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}

const patchProfileSchema = z.object({
  section: z.enum(["profile", "responsible_gambling", "password"]),
  fullName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(24).optional(),
  city: z.string().trim().max(60).optional(),
  locale: z.enum(["en", "sw"]).optional(),
  dailyStakeLimit: z.number().min(0).max(50_000_000).nullable().optional(),
  weeklyStakeLimit: z.number().min(0).max(200_000_000).nullable().optional(),
  dailyLossLimit: z.number().min(0).max(50_000_000).nullable().optional(),
  sessionTimeLimitMinutes: z.number().int().min(15).max(480).nullable().optional(),
  selfExcludeDays: z.number().int().min(0).max(365).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = patchProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const data = parsed.data;

  if (data.section === "profile") {
    await db
      .update(userProfiles)
      .set({
        fullName: data.fullName ?? undefined,
        phone: data.phone ?? undefined,
        city: data.city ?? undefined,
        locale: data.locale ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, user.id));

    await db.insert(auditLogs).values({
      userId: user.id,
      action: "profile.updated",
      entityType: "user_profile",
      entityId: String(user.id),
    });

    return NextResponse.json({ ok: true, message: "Profile updated." });
  }

  if (data.section === "responsible_gambling") {
    const selfExcludedUntil =
      data.selfExcludeDays && data.selfExcludeDays > 0
        ? new Date(Date.now() + data.selfExcludeDays * 24 * 3600 * 1000)
        : undefined;

    await db
      .insert(responsibleGamblingLimits)
      .values({
        userId: user.id,
        dailyStakeLimit:
          data.dailyStakeLimit !== undefined && data.dailyStakeLimit !== null
            ? data.dailyStakeLimit.toFixed(2)
            : null,
        weeklyStakeLimit:
          data.weeklyStakeLimit !== undefined && data.weeklyStakeLimit !== null
            ? data.weeklyStakeLimit.toFixed(2)
            : null,
        dailyLossLimit:
          data.dailyLossLimit !== undefined && data.dailyLossLimit !== null
            ? data.dailyLossLimit.toFixed(2)
            : null,
        sessionTimeLimitMinutes: data.sessionTimeLimitMinutes ?? null,
        selfExcludedUntil: selfExcludedUntil ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: responsibleGamblingLimits.userId,
        set: {
          dailyStakeLimit:
            data.dailyStakeLimit !== undefined
              ? data.dailyStakeLimit !== null
                ? data.dailyStakeLimit.toFixed(2)
                : null
              : undefined,
          weeklyStakeLimit:
            data.weeklyStakeLimit !== undefined
              ? data.weeklyStakeLimit !== null
                ? data.weeklyStakeLimit.toFixed(2)
                : null
              : undefined,
          dailyLossLimit:
            data.dailyLossLimit !== undefined
              ? data.dailyLossLimit !== null
                ? data.dailyLossLimit.toFixed(2)
                : null
              : undefined,
          sessionTimeLimitMinutes: data.sessionTimeLimitMinutes ?? undefined,
          selfExcludedUntil: selfExcludedUntil ?? undefined,
          updatedAt: new Date(),
        },
      });

    await db.insert(auditLogs).values({
      userId: user.id,
      action: "rg.limits_updated",
      entityType: "responsible_gambling_limits",
      entityId: String(user.id),
      details: { selfExcludeDays: data.selfExcludeDays ?? 0 },
    });

    return NextResponse.json({ ok: true, message: "Responsible gambling settings saved." });
  }

  // Password change
  if (!data.currentPassword || !data.newPassword) {
    return NextResponse.json(
      { error: "Current password and new password are required." },
      { status: 400 }
    );
  }

  const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!userRow || !verifyPassword(data.currentPassword, userRow.passwordHash)) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }

  await db
    .update(users)
    .set({ passwordHash: hashPassword(data.newPassword), updatedAt: new Date() })
    .where(eq(users.id, user.id));

  await db.insert(auditLogs).values({
    userId: user.id,
    action: "auth.password_changed",
    entityType: "user",
    entityId: String(user.id),
  });

  return NextResponse.json({ ok: true, message: "Password updated successfully." });
}
