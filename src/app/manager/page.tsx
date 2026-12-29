import React from "react";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { managerNotifications } from "@/db/schema";
import { getCurrentUser, hasManagerRole } from "@/lib/auth/session";
import { getManagerRoleLabel } from "@/lib/manager/guard";
import ManagerDashboardClient from "@/components/manager/ManagerDashboardClient";

export const dynamic = "force-dynamic";

export default async function ManagerDashboardPage() {
  const user = await getCurrentUser();
  if (!user || !hasManagerRole(user)) {
    redirect("/manager/login");
  }

  const db = await ensureDatabaseReady();
  const [unreadRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(managerNotifications)
    .where(eq(managerNotifications.isRead, false));

  return (
    <ManagerDashboardClient
      initialManager={{
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.profile.fullName || user.username,
        roles: user.roles,
        roleLabel: getManagerRoleLabel(user.roles),
        permissions: user.permissions,
      }}
      initialUnreadCount={unreadRow?.count ?? 0}
    />
  );
}
