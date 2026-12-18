import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { affiliates } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { createAffiliateTrackingLink } from "@/lib/affiliates/service";

const createLinkSchema = z.object({
  campaignName: z.string().trim().min(2, "Enter a campaign name").max(80),
  targetPath: z.enum(["/", "/football", "/live", "/casino", "/promotions"]).default("/football"),
  promoCode: z.string().trim().max(24).optional(),
  customSlug: z.string().trim().max(40).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, user.id))
    .limit(1);
  if (!aff) {
    return NextResponse.json({ error: "Affiliate account not found. Enroll first." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid campaign details." },
      { status: 400 }
    );
  }

  try {
    const link = await createAffiliateTrackingLink({
      affiliateId: aff.id,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, link });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not create tracking link.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
