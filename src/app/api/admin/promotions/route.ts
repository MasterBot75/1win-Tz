import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { promotions } from "@/db/schema";
import { logAdminAction, requireAdmin } from "@/lib/auth/admin-guard";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

export async function GET() {
  const guard = await requireAdmin("promotions.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const list = await db.select().from(promotions).orderBy(desc(promotions.createdAt));
  return NextResponse.json({ promotions: list });
}

const createPromoSchema = z.object({
  title: z.string().trim().min(3).max(120),
  subtitle: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(800),
  promoType: z.enum(["welcome", "sports", "casino", "free_bet", "tournament", "special_event"]),
  badgeLabel: z.string().trim().min(2).max(32).default("DEMO PREVIEW"),
  ctaLabel: z.string().trim().min(2).max(40).default("Explore"),
  ctaHref: z.string().trim().min(1).max(120).default("/football"),
  termsSummary: z.string().trim().min(10).max(500),
  isActive: z.boolean().default(true),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const guard = await requireAdmin("promotions.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = createPromoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid promotion fields" },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const slug =
    parsed.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    Date.now().toString(36);

  const [created] = await db
    .insert(promotions)
    .values({
      slug,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      description: parsed.data.description,
      promoType: parsed.data.promoType,
      badgeLabel: parsed.data.badgeLabel,
      ctaLabel: parsed.data.ctaLabel,
      ctaHref: parsed.data.ctaHref,
      termsSummary: parsed.data.termsSummary,
      isActive: parsed.data.isActive,
      isDemoOnly: true,
      requiresRegulatoryReview: true,
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      createdByUserId: guard.user.id,
    })
    .returning();

  await logAdminAction({
    adminUserId: guard.user.id,
    action: "promotion.created",
    targetType: "promotion",
    targetId: created.id,
    summary: `Created promotion "${created.title}" (${created.promoType})`,
    afterState: created,
    req,
  });

  return NextResponse.json({ ok: true, promotion: created }, { status: 201 });
}

const togglePromoSchema = z.object({
  id: z.number().int().positive(),
  isActive: z.boolean(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const guard = await requireAdmin("promotions.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = togglePromoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid promotion toggle payload" }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  await db
    .update(promotions)
    .set({ isActive: parsed.data.isActive, updatedAt: new Date() })
    .where(eq(promotions.id, parsed.data.id));

  await logAdminAction({
    adminUserId: guard.user.id,
    action: parsed.data.isActive ? "promotion.enabled" : "promotion.disabled",
    targetType: "promotion",
    targetId: parsed.data.id,
    summary: `${parsed.data.isActive ? "Enabled" : "Disabled"} promotion #${parsed.data.id}`,
    req,
  });

  return NextResponse.json({ ok: true });
}
