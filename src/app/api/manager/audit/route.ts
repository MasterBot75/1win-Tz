import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  adminActivityLogs,
  affiliateHierarchyAudit,
  integrationEvents,
  users,
} from "@/db/schema";
import { requireManager } from "@/lib/manager/guard";

export async function GET() {
  const guard = await requireManager("manager.audit.read");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [activity, hierarchy, integrations] = await Promise.all([
    db
      .select({
        id: adminActivityLogs.id,
        action: adminActivityLogs.action,
        targetType: adminActivityLogs.targetType,
        targetId: adminActivityLogs.targetId,
        summary: adminActivityLogs.summary,
        ipAddress: adminActivityLogs.ipAddress,
        createdAt: adminActivityLogs.createdAt,
        actor: users.username,
      })
      .from(adminActivityLogs)
      .innerJoin(users, eq(adminActivityLogs.adminUserId, users.id))
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(80),
    db
      .select({
        id: affiliateHierarchyAudit.id,
        affiliateId: affiliateHierarchyAudit.affiliateId,
        previousParentId: affiliateHierarchyAudit.previousParentId,
        newParentId: affiliateHierarchyAudit.newParentId,
        reason: affiliateHierarchyAudit.reason,
        createdAt: affiliateHierarchyAudit.createdAt,
        actor: users.username,
      })
      .from(affiliateHierarchyAudit)
      .innerJoin(users, eq(affiliateHierarchyAudit.changedByUserId, users.id))
      .orderBy(desc(affiliateHierarchyAudit.createdAt))
      .limit(40),
    db
      .select()
      .from(integrationEvents)
      .orderBy(desc(integrationEvents.createdAt))
      .limit(40),
  ]);

  return NextResponse.json({
    activityLogs: activity,
    hierarchyAudit: hierarchy,
    integrationEvents: integrations,
  });
}
