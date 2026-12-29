import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  affiliates,
  permissions,
  rolePermissions,
  roles,
  sessions,
  userProfiles,
  userRoles,
  users,
  wallets,
} from "@/db/schema";
import { generateSecureToken, hashToken } from "./crypto";
import { isDemoEmail } from "./demo";
import type { AuthUserDTO } from "@/types/sportsbook";

export const SESSION_COOKIE_NAME = "1wintz_session";

const ADMIN_ROLE_SET = new Set([
  "super_admin",
  "administrator",
  "support_agent",
  "sports_analyst",
  "casino_manager",
]);

const MANAGER_ROLE_SET = new Set([
  "super_admin",
  "administrator",
  "manager",
  "finance_manager",
]);

export async function createSessionForUser(
  userId: number,
  ipAddress?: string,
  userAgent?: string
): Promise<string> {
  const db = await ensureDatabaseReady();
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const ttlHours = Number(process.env.SESSION_TTL_HOURS || 168);
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    ipAddress: ipAddress || null,
    userAgent: userAgent || null,
    expiresAt,
  });

  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userId));

  const cookieStore = await cookies();
  const reqHeaders = await headers();
  const forwardedProto = reqHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const isHttps =
    forwardedProto === "https" ||
    process.env.COOKIE_SECURE === "true";
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(isHttps),
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const db = await ensureDatabaseReady();
    const tokenHash = hashToken(rawToken);
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.tokenHash, tokenHash));
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getUserWithAuthDetails(userId: number): Promise<AuthUserDTO | null> {
  const db = await ensureDatabaseReady();
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) return null;

  const [profileRow] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  const isPartnerDemo = Boolean(userRow.isPartnerDemo);
  const isDemoAccount = isDemoEmail(userRow.email) || isPartnerDemo;
  const expectedWalletType: "demo" | "real" = isDemoAccount ? "demo" : "real";
  const profileCountry = profileRow?.countryCode ?? "TZ";
  const profileCurrency =
    profileRow?.currency ||
    (profileCountry === "KE" ? "KES" : profileCountry === "UG" ? "UGX" : "TZS");

  const existingWallets = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.walletType, expectedWalletType)));

  let walletRow =
    existingWallets.find((w) => w.currency.toUpperCase() === profileCurrency.toUpperCase()) ??
    null;

  if (!walletRow) {
    // Auto-provision the user's real (0.00) or demo wallet matching their active currency
    const [created] = await db
      .insert(wallets)
      .values({
        userId,
        walletType: expectedWalletType,
        currency: profileCurrency,
        balance: expectedWalletType === "demo" ? "500000.00" : "0.00",
      })
      .returning();
    walletRow = created;
    existingWallets.push(created);
  }

  const eastAfricaCurrencies: Array<"TZS" | "KES" | "UGX"> = ["TZS", "KES", "UGX"];
  const walletBalances = eastAfricaCurrencies.map((curr) => {
    const found = existingWallets.find((w) => w.currency.toUpperCase() === curr);
    return {
      currency: curr,
      balance: found ? parseFloat(found.balance) : 0,
    };
  });

  const roleRows = await db
    .select({ roleId: roles.id, code: roles.code })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const roleCodes = roleRows.map((r) => r.code);
  const permSet = new Set<string>();

  for (const r of roleRows) {
    const pRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, r.roleId));
    for (const p of pRows) permSet.add(p.code);
  }

  let displayUsername = userRow.username;
  if (isPartnerDemo && userRow.demoPartnerAffiliateId) {
    const [affRow] = await db
      .select({ companyName: affiliates.companyName })
      .from(affiliates)
      .where(eq(affiliates.id, userRow.demoPartnerAffiliateId))
      .limit(1);
    if (affRow?.companyName?.trim()) {
      displayUsername = affRow.companyName.trim();
    }
  }

  return {
    id: userRow.id,
    username: displayUsername,
    email: userRow.email,
    status: userRow.status,
    emailVerified: Boolean(userRow.emailVerifiedAt),
    kycStatus: userRow.kycStatus,
    roles: roleCodes,
    permissions: Array.from(permSet),
    profile: {
      fullName: profileRow?.fullName ?? null,
      phone: profileRow?.phone ?? null,
      countryCode: profileRow?.countryCode ?? "TZ",
      currency: profileRow?.currency ?? "TZS",
      locale: (profileRow?.locale === "sw" ? "sw" : "en") as "en" | "sw",
      timezone: profileRow?.timezone ?? "Africa/Dar_es_Salaam",
    },
    wallet: {
      id: walletRow?.id ?? 0,
      currency: walletRow?.currency ?? profileCurrency,
      balance: walletRow ? parseFloat(walletRow.balance) : 0,
      walletType: expectedWalletType,
    },
    wallets: walletBalances,
    isDemoAccount,
    isPartnerDemo,
  };
}

export async function getCurrentUser(): Promise<AuthUserDTO | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;

    const db = await ensureDatabaseReady();
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const [sessionRow] = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now)
        )
      )
      .limit(1);

    if (!sessionRow) return null;
    return await getUserWithAuthDetails(sessionRow.userId);
  } catch {
    return null;
  }
}

export function hasAdminRole(user: AuthUserDTO | null): boolean {
  if (!user) return false;
  return user.roles.some((r) => ADMIN_ROLE_SET.has(r));
}

export function hasManagerRole(user: AuthUserDTO | null): boolean {
  if (!user) return false;
  return user.roles.some((r) => MANAGER_ROLE_SET.has(r));
}

export function hasPermission(user: AuthUserDTO | null, permissionCode: string): boolean {
  if (!user) return false;
  if (user.roles.includes("super_admin")) return true;
  return user.permissions.includes(permissionCode);
}
