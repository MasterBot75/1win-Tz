import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { roles, userProfiles, userRoles, users, wallets } from "@/db/schema";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET(req: Request) {
  const guard = await requireAdmin("users.read");
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";

  const db = await ensureDatabaseReady();
  const [userRows, profileRows, walletRows, userRoleRows, roleRows] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)).limit(100),
    db.select().from(userProfiles),
    db.select().from(wallets),
    db.select().from(userRoles),
    db.select().from(roles),
  ]);

  const profileMap = new Map(profileRows.map((p) => [p.userId, p]));
  const walletMap = new Map(walletRows.map((w) => [w.userId, w]));
  const roleNameMap = new Map(roleRows.map((r) => [r.id, r.code]));
  const rolesByUser = new Map<number, string[]>();
  for (const ur of userRoleRows) {
    const code = roleNameMap.get(ur.roleId);
    if (!code) continue;
    const arr = rolesByUser.get(ur.userId) || [];
    arr.push(code);
    rolesByUser.set(ur.userId, arr);
  }

  const list = userRows
    .map((u) => {
      const prof = profileMap.get(u.id);
      const w = walletMap.get(u.id);
      return {
        id: u.id,
        publicId: u.publicId,
        username: u.username,
        email: u.email,
        status: u.status,
        kycStatus: u.kycStatus,
        emailVerified: Boolean(u.emailVerifiedAt),
        roles: rolesByUser.get(u.id) || ["player"],
        fullName: prof?.fullName ?? null,
        phone: prof?.phone ?? null,
        countryCode: prof?.countryCode ?? "TZ",
        demoBalance: w ? parseFloat(w.balance) : 0,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
      };
    })
    .filter((u) => {
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.fullName || "").toLowerCase().includes(q)
      );
    });

  return NextResponse.json({ users: list, availableRoles: roleRows });
}

const patchUserSchema = z.object({
  userId: z.number().int().positive(),
  status: z.enum(["active", "suspended"]).optional(),
  roleCode: z.string().optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const guard = await requireAdmin("users.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update request" }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);

  if (!targetUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (parsed.data.status) {
    if (targetUser.id === guard.user.id && parsed.data.status === "suspended") {
      return NextResponse.json({ error: "You cannot suspend your own admin account." }, { status: 400 });
    }
    await db
      .update(users)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(users.id, targetUser.id));

    await logAdminAction({
      adminUserId: guard.user.id,
      action: `user.${parsed.data.status}`,
      targetType: "user",
      targetId: targetUser.id,
      summary: `Changed status of ${targetUser.username} from ${targetUser.status} to ${parsed.data.status}`,
      beforeState: { status: targetUser.status },
      afterState: { status: parsed.data.status },
      req,
    });
  }

  if (parsed.data.roleCode) {
    if (!guard.user.roles.includes("super_admin")) {
      return NextResponse.json({ error: "Only Super Admin can change roles." }, { status: 403 });
    }
    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.code, parsed.data.roleCode))
      .limit(1);
    if (!roleRow) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }
    await db.delete(userRoles).where(eq(userRoles.userId, targetUser.id));
    await db.insert(userRoles).values({ userId: targetUser.id, roleId: roleRow.id });

    await logAdminAction({
      adminUserId: guard.user.id,
      action: "user.role_updated",
      targetType: "user",
      targetId: targetUser.id,
      summary: `Assigned role ${roleRow.code} to ${targetUser.username}`,
      afterState: { role: roleRow.code },
      req,
    });
  }

  return NextResponse.json({ ok: true });
}
