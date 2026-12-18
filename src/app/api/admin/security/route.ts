import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  adminActivityLogs,
  auditLogs,
  permissions,
  rolePermissions,
  roles,
  users,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin-guard";

export async function GET() {
  const guard = await requireAdmin("security.read");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();

  const [roleRows, permRows, rpRows, adminLogs, securityAudit] = await Promise.all([
    db.select().from(roles),
    db.select().from(permissions),
    db.select().from(rolePermissions),
    db
      .select({
        id: adminActivityLogs.id,
        action: adminActivityLogs.action,
        targetType: adminActivityLogs.targetType,
        targetId: adminActivityLogs.targetId,
        summary: adminActivityLogs.summary,
        ipAddress: adminActivityLogs.ipAddress,
        createdAt: adminActivityLogs.createdAt,
        adminUsername: users.username,
      })
      .from(adminActivityLogs)
      .innerJoin(users, eq(adminActivityLogs.adminUserId, users.id))
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(40),
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        ipAddress: auditLogs.ipAddress,
        createdAt: auditLogs.createdAt,
        userId: auditLogs.userId,
      })
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(40),
  ]);

  const permMap = new Map(permRows.map((p) => [p.id, p.code]));
  const permsByRole = new Map<number, string[]>();
  for (const rp of rpRows) {
    const code = permMap.get(rp.permissionId);
    if (!code) continue;
    const arr = permsByRole.get(rp.roleId) || [];
    arr.push(code);
    permsByRole.set(rp.roleId, arr);
  }

  return NextResponse.json({
    roles: roleRows.map((r) => ({
      ...r,
      permissions: permsByRole.get(r.id) || [],
    })),
    adminActivityLogs: adminLogs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
    auditLogs: securityAudit.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}
