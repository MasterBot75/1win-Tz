import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/db";
import { adminActivityLogs } from "@/db/schema";
import { getCurrentUser, hasAdminRole, hasPermission } from "@/lib/auth/session";
import { getClientIp } from "@/lib/auth/rate-limit";
import type { AuthUserDTO } from "@/types/sportsbook";

export async function requireAdmin(
  permissionCode?: string
): Promise<{ user: AuthUserDTO; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return { errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (!hasAdminRole(user)) {
    return { errorResponse: NextResponse.json({ error: "Admin role required" }, { status: 403 }) };
  }
  if (permissionCode && !hasPermission(user, permissionCode)) {
    return {
      errorResponse: NextResponse.json(
        { error: `Missing permission: ${permissionCode}` },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function logAdminAction(params: {
  adminUserId: number;
  action: string;
  targetType: string;
  targetId?: string | number;
  summary: string;
  beforeState?: unknown;
  afterState?: unknown;
  req?: Request;
}) {
  const db = await ensureDatabaseReady();
  await db.insert(adminActivityLogs).values({
    adminUserId: params.adminUserId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId !== undefined ? String(params.targetId) : null,
    summary: params.summary,
    beforeState: params.beforeState ?? null,
    afterState: params.afterState ?? null,
    ipAddress: params.req ? getClientIp(params.req) : null,
  });
}
