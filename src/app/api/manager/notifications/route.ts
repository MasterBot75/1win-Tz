import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { managerNotifications } from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { requireManager } from "@/lib/manager/guard";

export async function GET() {
  const guard = await requireManager("manager.notifications.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(managerNotifications)
    .orderBy(desc(managerNotifications.createdAt))
    .limit(60);

  return NextResponse.json({
    notifications: rows,
    unreadCount: rows.filter((n) => !n.isRead).length,
  });
}

const markSchema = z.object({
  id: z.number().int().positive().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.notifications.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = markSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  if (parsed.data.markAll) {
    await db
      .update(managerNotifications)
      .set({ isRead: true, readByUserId: guard.user.id, readAt: new Date() })
      .where(eq(managerNotifications.isRead, false));
  } else if (parsed.data.id) {
    await db
      .update(managerNotifications)
      .set({ isRead: true, readByUserId: guard.user.id, readAt: new Date() })
      .where(eq(managerNotifications.id, parsed.data.id));
  }

  return NextResponse.json({ ok: true });
}
