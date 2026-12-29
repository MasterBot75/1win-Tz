import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { affiliateLinks, affiliates, managerNotes, users } from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  createManagerNotification,
  logManagerAction,
  requireManager,
} from "@/lib/manager/guard";

export async function GET(req: Request) {
  const guard = await requireManager("manager.applications.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const statusFilter = (url.searchParams.get("status") || "all").toLowerCase();
  const tierFilter = (url.searchParams.get("tier") || "all").toLowerCase();

  const db = await ensureDatabaseReady();
  const rows = await db
    .select({
      id: affiliates.id,
      userId: affiliates.userId,
      applicationId: affiliates.applicationId,
      affiliateCode: affiliates.affiliateCode,
      companyName: affiliates.companyName,
      contactName: affiliates.contactName,
      contactPhone: affiliates.contactPhone,
      email: users.email,
      username: users.username,
      websiteUrl: affiliates.websiteUrl,
      platformInfo: affiliates.platformInfo,
      countryCode: affiliates.countryCode,
      trafficSource: affiliates.trafficSource,
      commissionModel: affiliates.commissionModel,
      partnerTier: affiliates.partnerTier,
      parentAffiliateId: affiliates.parentAffiliateId,
      status: affiliates.status,
      reviewNotes: affiliates.reviewNotes,
      rejectionReason: affiliates.rejectionReason,
      reviewedAt: affiliates.reviewedAt,
      activatedAt: affiliates.activatedAt,
      createdAt: affiliates.createdAt,
    })
    .from(affiliates)
    .innerJoin(users, eq(affiliates.userId, users.id))
    .orderBy(desc(affiliates.createdAt));

  const byId = new Map(rows.map((r) => [r.id, r]));

  const filtered = rows
    .filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (tierFilter !== "all" && r.partnerTier !== tierFilter) return false;
      if (q) {
        const hay = [
          r.applicationId || "",
          r.affiliateCode,
          r.companyName,
          r.contactName || "",
          r.contactPhone || "",
          r.email,
          r.username,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((r) => {
      const parent = r.parentAffiliateId ? byId.get(r.parentAffiliateId) : null;
      return {
        ...r,
        applicationId: r.applicationId || `APP-${String(r.id).padStart(5, "0")}`,
        parentAffiliateCode: parent?.affiliateCode || null,
        parentCompanyName: parent?.companyName || null,
      };
    });

  return NextResponse.json({
    applications: filtered,
    counts: {
      total: rows.length,
      pending: rows.filter((r) => r.status === "pending").length,
      under_review: rows.filter((r) => r.status === "under_review").length,
      approved: rows.filter((r) => r.status === "approved" || r.status === "active").length,
      rejected: rows.filter((r) => r.status === "rejected").length,
      suspended: rows.filter((r) => r.status === "suspended").length,
    },
  });
}

const reviewSchema = z.object({
  affiliateId: z.number().int().positive(),
  decision: z.enum(["under_review", "approve", "reject"]),
  reviewNotes: z.string().trim().max(500).optional(),
  rejectionReason: z.string().trim().max(300).optional(),
  revshareRate: z.number().min(0).max(70).optional(),
  cpaAmountTzs: z.number().min(0).max(200000).optional(),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.applications.review");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid review payload." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.id, parsed.data.affiliateId))
    .limit(1);

  if (!aff) {
    return NextResponse.json({ error: "Partner application not found." }, { status: 404 });
  }

  const previousStatus = aff.status;
  const now = new Date();
  let newStatus = previousStatus;

  if (parsed.data.decision === "under_review") {
    newStatus = "under_review";
  } else if (parsed.data.decision === "approve") {
    // Validate parent is still active if sub-partner
    if (aff.parentAffiliateId) {
      const [parent] = await db
        .select({ status: affiliates.status })
        .from(affiliates)
        .where(eq(affiliates.id, aff.parentAffiliateId))
        .limit(1);
      if (!parent || parent.status !== "active") {
        return NextResponse.json(
          { error: "Cannot activate sub-partner while parent partner is inactive." },
          { status: 400 }
        );
      }
    }
    newStatus = "active";
  } else if (parsed.data.decision === "reject") {
    newStatus = "rejected";
  }

  await db.transaction(async (tx) => {
    const updates: Record<string, unknown> = {
      status: newStatus,
      reviewedByUserId: guard.user.id,
      reviewedAt: now,
      updatedAt: now,
    };
    if (parsed.data.reviewNotes !== undefined) {
      updates.reviewNotes = parsed.data.reviewNotes;
    }
    if (parsed.data.decision === "approve") {
      updates.activatedAt = aff.activatedAt ?? now;
      updates.rejectionReason = null;
      if (parsed.data.revshareRate !== undefined) {
        updates.revshareRate = parsed.data.revshareRate.toFixed(2);
      }
      if (parsed.data.cpaAmountTzs !== undefined) {
        updates.cpaAmountTzs = parsed.data.cpaAmountTzs.toFixed(2);
      }
    } else if (parsed.data.decision === "reject") {
      updates.rejectionReason =
        parsed.data.rejectionReason || "Did not meet affiliate qualification criteria.";
    }

    // Activate or deactivate the EXISTING partner record (never creates a duplicate!)
    await tx.update(affiliates).set(updates).where(eq(affiliates.id, aff.id));

    // Synchronize default referral links status
    if (parsed.data.decision === "approve") {
      await tx
        .update(affiliateLinks)
        .set({ status: "active", disabledReason: null })
        .where(eq(affiliateLinks.affiliateId, aff.id));
    } else if (parsed.data.decision === "reject") {
      await tx
        .update(affiliateLinks)
        .set({ status: "disabled", disabledReason: "Application rejected" })
        .where(eq(affiliateLinks.affiliateId, aff.id));
    }

    // Record private audit note automatically
    await tx.insert(managerNotes).values({
      affiliateId: aff.id,
      authorUserId: guard.user.id,
      category: "application_review",
      noteText:
        parsed.data.reviewNotes ||
        (parsed.data.decision === "approve"
          ? "Application approved and partner account activated."
          : parsed.data.decision === "reject"
          ? `Application rejected: ${parsed.data.rejectionReason || "No reason specified"}`
          : "Application moved to Under Review."),
      previousStatus,
      newStatus,
    });
  });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: `manager.application.${parsed.data.decision}`,
    targetType: "affiliate",
    targetId: String(aff.id),
    summary: `${parsed.data.decision.toUpperCase()} partner application ${aff.applicationId || aff.id} (${aff.companyName})`,
    beforeState: { status: previousStatus },
    afterState: { status: newStatus, reason: parsed.data.rejectionReason },
    req,
  });

  await createManagerNotification({
    notificationType:
      parsed.data.decision === "approve" ? "partner_activated" : "application_reviewed",
    severity: parsed.data.decision === "approve" ? "success" : "warning",
    title:
      parsed.data.decision === "approve"
        ? `Partner activated: ${aff.companyName}`
        : `Application ${newStatus}: ${aff.companyName}`,
    message: `${aff.applicationId || aff.affiliateCode} updated by ${guard.user.username} (${previousStatus} → ${newStatus}).`,
    entityType: "affiliate",
    entityId: String(aff.id),
  });

  return NextResponse.json({
    ok: true,
    affiliateId: aff.id,
    status: newStatus,
    affiliateCode: aff.affiliateCode,
  });
}
