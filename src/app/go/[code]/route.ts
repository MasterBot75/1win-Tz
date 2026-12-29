import { NextResponse } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { sessions } from "@/db/schema";
import { hashToken } from "@/lib/auth/crypto";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { trackAffiliateLinkClick } from "@/lib/affiliates/service";

function resolvePublicOrigin(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();

  if (host && !host.startsWith("0.0.0.0") && !host.startsWith("[::]")) {
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const proto = forwardedProto || (isLocal ? "http" : "https");
    return `${proto}://${host}`;
  }

  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }

  return new URL(req.url).origin;
}

function readCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const re = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`);
  const m = cookieHeader.match(re);
  return m ? decodeURIComponent(m[1]) : null;
}

async function hasActiveSession(req: Request): Promise<boolean> {
  const rawToken = readCookieValue(req, SESSION_COOKIE_NAME);
  if (!rawToken) return false;
  try {
    const db = await ensureDatabaseReady();
    const tokenHash = hashToken(rawToken);
    const [row] = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date())
        )
      )
      .limit(1);
    return Boolean(row);
  } catch {
    return false;
  }
}

/**
 * Affiliate Click Tracking Redirect (GET /go/[code])
 * - Returning signed-in player: skips /auth/register and lands straight on `/` already signed in.
 * - New visitor: increments clicks_count, sets a 30-day `1wintz_ref` attribution cookie,
 *   and redirects to the campaign landing page (`/auth/register` by default) with `?ref=`/`?promo=`.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const origin = resolvePublicOrigin(req);
  const alreadySignedIn = await hasActiveSession(req);

  if (alreadySignedIn) {
    // User is already signed into their account on this browser — take them straight home!
    const dest = new URL("/", origin);
    return NextResponse.redirect(dest, 307);
  }

  const link = await trackAffiliateLinkClick(code).catch(() => null);
  // Route partner registration links to the unregistered home page (`/`) while keeping attribution
  const rawTarget = link?.targetPath;
  const target =
    rawTarget && rawTarget.startsWith("/") && rawTarget !== "/auth/register"
      ? rawTarget
      : "/";
  const dest = new URL(target, origin);

  if (link) {
    dest.searchParams.set("ref", link.slug);
    if (link.promoCode) {
      dest.searchParams.set("promo", link.promoCode);
    }
  }

  const res = NextResponse.redirect(dest, 307);
  if (link) {
    res.cookies.set("1wintz_ref", link.slug, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      maxAge: 60 * 60 * 24 * 30, // 30-day attribution window
      path: "/",
    });
  }
  return res;
}
