import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { createAffiliateAccount } from "@/lib/affiliates/service";

const applySchema = z.object({
  companyName: z.string().trim().min(2, "Enter your brand, channel, or name").max(80),
  websiteUrl: z.string().trim().max(200).optional(),
  countryCode: z.enum(["TZ", "KE", "UG"]).default("TZ"),
  trafficSource: z
    .enum(["social_media", "telegram_whatsapp", "youtube_tiktok", "website_seo", "paid_ads", "tipster_community"])
    .default("social_media"),
  commissionModel: z.enum(["revshare", "cpa", "hybrid"]).default("revshare"),
  payoutMethod: z
    .enum(["mpesa", "airtel_money", "mixx_by_yas", "halopesa", "mpesa_ke", "mtn_momo_ug", "bank"])
    .default("mpesa"),
  payoutAccount: z.string().trim().max(80).default(""),
  preferredCode: z.string().trim().max(24).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in or register first to join 1WIN TZ Partners." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = applySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid partner application details." },
      { status: 400 }
    );
  }

  try {
    const aff = await createAffiliateAccount({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({
      ok: true,
      affiliate: {
        id: aff.id,
        affiliateCode: aff.affiliateCode,
        commissionModel: aff.commissionModel,
        revshareRate: parseFloat(aff.revshareRate),
        cpaAmountTzs: parseFloat(aff.cpaAmountTzs),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not create partner account.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
