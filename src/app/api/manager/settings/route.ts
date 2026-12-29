import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { managerSettings, roles, userProfiles, userRoles, users } from "@/db/schema";
import { generatePublicId, hashPassword } from "@/lib/auth/crypto";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { hasPermission } from "@/lib/auth/session";
import { logManagerAction, requireManager } from "@/lib/manager/guard";

export async function GET() {
  const guard = await requireManager("manager.settings.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [settingsRows, managerRoleRows] = await Promise.all([
    db.select().from(managerSettings),
    db
      .select()
      .from(roles)
      .where(inArray(roles.code, ["super_admin", "administrator", "manager", "finance_manager"])),
  ]);

  const roleIds = managerRoleRows.map((r) => r.id);
  const assignedUsers =
    roleIds.length > 0
      ? await db
          .select({
            userId: users.id,
            username: users.username,
            email: users.email,
            status: users.status,
            lastLoginAt: users.lastLoginAt,
            roleCode: roles.code,
            roleName: roles.name,
          })
          .from(userRoles)
          .innerJoin(users, eq(userRoles.userId, users.id))
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(inArray(userRoles.roleId, roleIds))
      : [];

  const thresholds = settingsRows.find((s) => s.key === "alert_thresholds")?.valueJson || {
    inactivityDays: 14,
    declinePercent: 25,
    growthPercent: 40,
    lowActivityPlayers: 2,
    attributionPolicy: "first_click_30d",
  };

  return NextResponse.json({
    thresholds,
    managers: assignedUsers,
    canManageRbac: hasPermission(guard.user, "manager.rbac.manage"),
  });
}

const updateSettingsSchema = z.object({
  inactivityDays: z.number().int().min(1).max(180),
  declinePercent: z.number().min(5).max(95),
  growthPercent: z.number().min(5).max(500),
  lowActivityPlayers: z.number().int().min(0).max(100),
  attributionPolicy: z.enum(["first_click_30d", "last_click_30d", "lifetime_first_click"]),
});

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.settings.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid threshold settings." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  await db
    .insert(managerSettings)
    .values({
      key: "alert_thresholds",
      valueJson: parsed.data,
      updatedByUserId: guard.user.id,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: managerSettings.key,
      set: {
        valueJson: parsed.data,
        updatedByUserId: guard.user.id,
        updatedAt: new Date(),
      },
    });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.settings.updated",
    targetType: "settings",
    targetId: "alert_thresholds",
    summary: "Updated manager alert thresholds and attribution policy",
    afterState: parsed.data,
    req,
  });

  return NextResponse.json({ ok: true, thresholds: parsed.data });
}

const createManagerSchema = z.object({
  username: z.string().trim().min(3).max(32),
  email: z.string().trim().email(),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(100),
  roleCode: z.enum(["manager", "finance_manager", "super_admin"]),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.rbac.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = createManagerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid manager account payload." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const emailLower = parsed.data.email.toLowerCase();
  const [exists] = await db.select().from(users).where(eq(users.email, emailLower)).limit(1);
  if (exists) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const [roleRow] = await db
    .select()
    .from(roles)
    .where(eq(roles.code, parsed.data.roleCode))
    .limit(1);
  if (!roleRow) {
    return NextResponse.json({ error: "Manager role not configured." }, { status: 400 });
  }

  const created = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        publicId: generatePublicId("mgr"),
        username: parsed.data.username,
        email: emailLower,
        passwordHash: hashPassword(parsed.data.password),
        status: "active",
        emailVerifiedAt: new Date(),
      })
      .returning();

    await tx.insert(userProfiles).values({
      userId: u.id,
      fullName: parsed.data.fullName,
      countryCode: "TZ",
      currency: "TZS",
    });

    await tx.insert(userRoles).values({
      userId: u.id,
      roleId: roleRow.id,
    });

    return u;
  });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.account.created",
    targetType: "user",
    targetId: String(created.id),
    summary: `Created ${parsed.data.roleCode} account ${created.email}`,
    req,
  });

  return NextResponse.json({
    ok: true,
    manager: { id: created.id, email: created.email, roleCode: parsed.data.roleCode },
  });
}
