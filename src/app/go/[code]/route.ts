import { NextResponse } from "next/server";
import { trackAffiliateLinkClick } from "@/lib/affiliates/service";

/**
 * Affiliate Click Tracking Redirect (GET /go/[code])
 * Increments clicks_count, sets a 30-day `1wintz_ref` attribution cookie,
 * and redirects cleanly to the campaign's target landing page.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const link = await trackAffiliateLinkClick(code).catch(() => null);

  const origin = new URL(req.url).origin;
  const target = link?.targetPath && link.targetPath.startsWith("/") ? link.targetPath : "/";
  const dest = new URL(target, origin);

  const res = NextResponse.redirect(dest);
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
