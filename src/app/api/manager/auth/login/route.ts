import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/crypto";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  createSessionForUser,
  getUserWithAuthDetails,
  hasManagerRole,
} from "@/lib/auth/session";
import { getManagerRoleLabel, logManagerAction } from "@/lib/manager/guard";

const loginSchema = z.object({
  email: z.string().trim().min(3),
  password: z.string().min(4),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`mgr-login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter valid email and password." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const ident = parsed.data.email.toLowerCase();
  const [userRow] = await db
    .select()
    .from(users)
    .where(sql`LOWER(${users.email}) = ${ident}`)
    .limit(1);

  if (!userRow || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
    return NextResponse.json({ error: "Invalid manager credentials." }, { status: 401 });
  }

  if (userRow.status !== "active") {
    return NextResponse.json({ error: "This manager account is suspended." }, { status: 403 });
  }

  // Only pro.theleveler@gmail.com is authorized as the sole Super Admin manager
  if (userRow.email.toLowerCase() !== "pro.theleveler@gmail.com") {
    return NextResponse.json(
      { error: "Access denied. This account does not have manager authorisation." },
      { status: 403 }
    );
  }

  // Ensure pro.theleveler@gmail.com receives super_admin immediately upon verified login
  // and no other account holds manager-level access.
  await db.execute(sql`
    DELETE FROM user_roles ur
    USING roles r
    WHERE ur.role_id = r.id
      AND r.code IN ('super_admin', 'administrator', 'manager', 'finance_manager')
      AND ur.user_id <> ${userRow.id}
  `);
  await db.execute(sql`
    INSERT INTO user_roles (user_id, role_id)
    SELECT ${userRow.id}, r.id
    FROM roles r
    WHERE r.code = 'super_admin'
    ON CONFLICT (user_id, role_id) DO NOTHING
  `);

  const detailed = await getUserWithAuthDetails(userRow.id);
  if (!detailed || !hasManagerRole(detailed)) {
    await db.insert(auditLogs).values({
      userId: userRow.id,
      action: "manager.login.denied",
      entityType: "user",
      entityId: String(userRow.id),
      ipAddress: ip,
      details: { reason: "Not an authorised manager role" },
    });
    return NextResponse.json(
      { error: "Access denied. This account does not have manager authorisation." },
      { status: 403 }
    );
  }

  await createSessionForUser(userRow.id, ip, req.headers.get("user-agent") || undefined);

  await db.insert(auditLogs).values({
    userId: userRow.id,
    action: "manager.login.success",
    entityType: "user",
    entityId: String(userRow.id),
    ipAddress: ip,
    userAgent: req.headers.get("user-agent") || null,
    details: { role: getManagerRoleLabel(detailed.roles) },
  });

  await logManagerAction({
    managerUserId: userRow.id,
    action: "manager.login",
    targetType: "session",
    targetId: String(userRow.id),
    summary: `Manager ${detailed.username} (${getManagerRoleLabel(detailed.roles)}) signed in`,
    req,
  });

  return NextResponse.json({
    ok: true,
    manager: {
      id: detailed.id,
      username: detailed.username,
      email: detailed.email,
      fullName: detailed.profile.fullName || detailed.username,
      roles: detailed.roles,
      roleLabel: getManagerRoleLabel(detailed.roles),
      permissions: detailed.permissions,
    },
  });
}
