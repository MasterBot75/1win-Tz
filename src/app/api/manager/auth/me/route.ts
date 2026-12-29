import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { managerNotifications } from "@/db/schema";
import { getManagerRoleLabel, requireManager } from "@/lib/manager/guard";

export async function GET() {
  const guard = await requireManager();
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [unreadRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(managerNotifications)
    .where(eq(managerNotifications.isRead, false));

  const u = guard.user;
  return NextResponse.json({
    manager: {
      id: u.id,
      username: u.username,
      email: u.email,
      fullName: u.profile.fullName || u.username,
      roles: u.roles,
      roleLabel: getManagerRoleLabel(u.roles),
      permissions: u.permissions,
    },
    unreadNotifications: unreadRow?.count ?? 0,
  });
}
