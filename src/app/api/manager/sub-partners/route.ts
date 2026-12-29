import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateHierarchyAudit,
  affiliateReferrals,
  affiliates,
  managerNotes,
  users,
} from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { logManagerAction, requireManager } from "@/lib/manager/guard";
import { roundMoney } from "@/lib/utils";

export async function GET() {
  const guard = await requireManager("manager.partners.read");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const [affRows, refRows, auditRows] = await Promise.all([
    db
      .select({
        id: affiliates.id,
        affiliateCode: affiliates.affiliateCode,
        companyName: affiliates.companyName,
        email: users.email,
        countryCode: affiliates.countryCode,
        partnerTier: affiliates.partnerTier,
        parentAffiliateId: affiliates.parentAffiliateId,
        status: affiliates.status,
        createdAt: affiliates.createdAt,
        activatedAt: affiliates.activatedAt,
      })
      .from(affiliates)
      .innerJoin(users, eq(affiliates.userId, users.id))
      .orderBy(desc(affiliates.createdAt)),
    db.select().from(affiliateReferrals),
    db
      .select({
        id: affiliateHierarchyAudit.id,
        affiliateId: affiliateHierarchyAudit.affiliateId,
        previousParentId: affiliateHierarchyAudit.previousParentId,
        newParentId: affiliateHierarchyAudit.newParentId,
        reason: affiliateHierarchyAudit.reason,
        createdAt: affiliateHierarchyAudit.createdAt,
        changedBy: users.username,
      })
      .from(affiliateHierarchyAudit)
      .innerJoin(users, eq(affiliateHierarchyAudit.changedByUserId, users.id))
      .orderBy(desc(affiliateHierarchyAudit.createdAt))
      .limit(30),
  ]);

  const metrics = new Map<number, { players: number; deposits: number; ngr: number }>();
  for (const r of refRows) {
    const m = metrics.get(r.affiliateId) || { players: 0, deposits: 0, ngr: 0 };
    m.players += 1;
    m.deposits += parseFloat(r.totalDeposits || "0");
    m.ngr += parseFloat(r.ngrTzs || "0");
    metrics.set(r.affiliateId, m);
  }

  const enriched = affRows.map((a) => {
    const m = metrics.get(a.id) || { players: 0, deposits: 0, ngr: 0 };
    return {
      ...a,
      playersCount: m.players,
      deposits: roundMoney(m.deposits),
      ngr: roundMoney(m.ngr),
    };
  });

  const subPartners = enriched.filter((a) => a.parentAffiliateId !== null);
  const masters = enriched
    .filter((a) => a.parentAffiliateId === null)
    .map((m) => ({
      ...m,
      children: enriched.filter((c) => c.parentAffiliateId === m.id),
    }));

  return NextResponse.json({
    tree: masters,
    subPartners,
    allPartners: enriched,
    auditHistory: auditRows,
  });
}

const reassignSchema = z.object({
  affiliateId: z.number().int().positive(),
  newParentAffiliateId: z.number().int().positive().nullable(),
  reason: z.string().trim().min(4, "Provide an audit reason for hierarchy changes.").max(300),
});

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.hierarchy.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = reassignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid hierarchy payload." },
      { status: 400 }
    );
  }

  const { affiliateId, newParentAffiliateId, reason } = parsed.data;
  if (newParentAffiliateId === affiliateId) {
    return NextResponse.json(
      { error: "A partner cannot be assigned as its own parent." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const all = await db.select().from(affiliates);
  const byId = new Map(all.map((a) => [a.id, a]));
  const target = byId.get(affiliateId);
  if (!target) {
    return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  }

  // Prevent circular relationships & inactive parent assignment
  if (newParentAffiliateId !== null) {
    const newParent = byId.get(newParentAffiliateId);
    if (!newParent) {
      return NextResponse.json({ error: "Selected parent partner not found." }, { status: 404 });
    }
    if (newParent.status !== "active") {
      return NextResponse.json(
        { error: "Only active partners can be assigned as a parent partner." },
        { status: 400 }
      );
    }

    // Walk upwards from newParent to detect cycles
    let cursor: number | null = newParent.id;
    const seen = new Set<number>();
    while (cursor !== null) {
      if (cursor === affiliateId) {
        return NextResponse.json(
          { error: "Circular partner hierarchy detected and blocked." },
          { status: 400 }
        );
      }
      if (seen.has(cursor)) break;
      seen.add(cursor);
      cursor = byId.get(cursor)?.parentAffiliateId ?? null;
    }
  }

  const prevParentId = target.parentAffiliateId ?? null;
  const newTier = newParentAffiliateId ? "sub_partner" : "master";

  await db.transaction(async (tx) => {
    await tx
      .update(affiliates)
      .set({
        parentAffiliateId: newParentAffiliateId,
        partnerTier: newTier,
        updatedAt: new Date(),
      })
      .where(eq(affiliates.id, affiliateId));

    await tx.insert(affiliateHierarchyAudit).values({
      affiliateId,
      previousParentId: prevParentId,
      newParentId: newParentAffiliateId,
      changedByUserId: guard.user.id,
      reason,
    });

    await tx.insert(managerNotes).values({
      affiliateId,
      authorUserId: guard.user.id,
      category: "hierarchy",
      noteText: `Parent reassigned (${prevParentId ?? "none"} → ${newParentAffiliateId ?? "master"}): ${reason}`,
    });
  });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.hierarchy.reassigned",
    targetType: "affiliate",
    targetId: String(affiliateId),
    summary: `Reassigned ${target.companyName} parent (${prevParentId ?? "none"} → ${newParentAffiliateId ?? "master"})`,
    beforeState: { parentAffiliateId: prevParentId },
    afterState: { parentAffiliateId: newParentAffiliateId, reason },
    req,
  });

  return NextResponse.json({ ok: true, partnerTier: newTier, parentAffiliateId: newParentAffiliateId });
}
