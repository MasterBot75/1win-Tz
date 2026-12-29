import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/db";
import { adminActivityLogs, managerNotifications } from "@/db/schema";
import { getCurrentUser, hasManagerRole, hasPermission } from "@/lib/auth/session";
import { getClientIp } from "@/lib/auth/rate-limit";
import type { AuthUserDTO } from "@/types/sportsbook";

export const MANAGER_PERMISSION_CODES = [
  "manager.overview.read",
  "manager.partners.read",
  "manager.partners.manage",
  "manager.applications.read",
  "manager.applications.review",
  "manager.hierarchy.manage",
  "manager.players.investigate",
  "manager.analytics.read",
  "manager.campaigns.read",
  "manager.campaigns.manage",
  "manager.finance.read",
  "manager.finance.manage",
  "manager.reports.export",
  "manager.notifications.manage",
  "manager.settings.manage",
  "manager.audit.read",
  "manager.rbac.manage",
  "manager.demo_accounts.manage",
] as const;

export type ManagerPermission = (typeof MANAGER_PERMISSION_CODES)[number];

export async function requireManager(
  permissionCode?: ManagerPermission
): Promise<
  | { user: AuthUserDTO; errorResponse?: never }
  | { user?: never; errorResponse: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Manager authentication required" },
        { status: 401 }
      ),
    };
  }

  if (!hasManagerRole(user)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Access denied. Authorised manager role required." },
        { status: 403 }
      ),
    };
  }

  if (permissionCode && !hasPermission(user, permissionCode)) {
    return {
      errorResponse: NextResponse.json(
        { error: `Missing manager permission: ${permissionCode}` },
        { status: 403 }
      ),
    };
  }

  return { user };
}

export async function logManagerAction(params: {
  managerUserId: number;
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
    adminUserId: params.managerUserId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId !== undefined ? String(params.targetId) : null,
    summary: params.summary,
    beforeState: params.beforeState ?? null,
    afterState: params.afterState ?? null,
    ipAddress: params.req ? getClientIp(params.req) : null,
  });
}

export async function createManagerNotification(params: {
  notificationType: string;
  severity?: "info" | "success" | "warning" | "critical";
  title: string;
  message: string;
  entityType?: string;
  entityId?: string | number;
}) {
  try {
    const db = await ensureDatabaseReady();
    await db.insert(managerNotifications).values({
      notificationType: params.notificationType,
      severity: params.severity ?? "info",
      title: params.title,
      message: params.message,
      entityType: params.entityType ?? null,
      entityId: params.entityId !== undefined ? String(params.entityId) : null,
    });
  } catch {
    // Non-blocking notification write
  }
}

export function getIntegrationWebhookSecret(): string {
  return (
    process.env.MANAGER_WEBHOOK_SECRET ||
    process.env.SESSION_SECRET ||
    "1win-manager-webhook-dev-secret"
  );
}

export function signIntegrationPayload(rawBody: string, secret?: string): string {
  return crypto
    .createHmac("sha256", secret ?? getIntegrationWebhookSecret())
    .update(rawBody)
    .digest("hex");
}

export function verifyIntegrationSignature(
  rawBody: string,
  providedSignature: string | null
): boolean {
  if (!providedSignature) return false;
  const cleaned = providedSignature.trim().replace(/^sha256=/i, "");
  const expected = signIntegrationPayload(rawBody);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(cleaned, "hex"),
      Buffer.from(expected, "hex")
    );
  } catch {
    return false;
  }
}

export function getManagerRoleLabel(roles: string[]): string {
  if (roles.includes("super_admin")) return "Super Admin";
  if (roles.includes("manager")) return "Affiliate Manager";
  if (roles.includes("finance_manager")) return "Finance Manager";
  if (roles.includes("administrator")) return "Administrator";
  return "Staff";
}
