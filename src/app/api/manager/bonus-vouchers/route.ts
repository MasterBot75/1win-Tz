import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import {
  affiliates,
  bonusVoucherClaims,
  bonusVouchers,
  users,
} from "@/db/schema";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { logManagerAction, requireManager } from "@/lib/manager/guard";
import { roundMoney } from "@/lib/utils";

function generateVoucherCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  let raw = "";
  for (let i = 0; i < 10; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `1W-${raw}`;
}

const createSchema = z.object({
  affiliateId: z.number().int().positive().nullable().optional(),
  label: z.string().trim().max(80).optional(),
  amount: z.number().finite().min(100, "Amount must be at least 100.").max(5_000_000),
  currency: z.enum(["TZS", "KES", "UGX"]).default("TZS"),
  maxClaims: z.number().int().min(1, "At least 1 player.").max(10_000),
  customCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,24}$/, "Code must be 4-24 characters (A-Z, 0-9, hyphen).")
    .optional(),
  expiresAt: z.string().trim().optional(),
});

const patchSchema = z.object({
  voucherId: z.number().int().positive(),
  status: z.enum(["active", "disabled"]),
});

export async function GET(req: Request) {
  const guard = await requireManager("manager.partners.read");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const statusFilter = (url.searchParams.get("status") || "all").toLowerCase();

  const db = await ensureDatabaseReady();
  const [rows, affRows] = await Promise.all([
    db
      .select()
      .from(bonusVouchers)
      .orderBy(desc(bonusVouchers.createdAt))
      .limit(150),
    db
      .select({
        id: affiliates.id,
        companyName: affiliates.companyName,
        affiliateCode: affiliates.affiliateCode,
        status: affiliates.status,
      })
      .from(affiliates)
      .orderBy(desc(affiliates.createdAt))
      .limit(200),
  ]);

  const affMap = new Map(affRows.map((a) => [a.id, a]));
  const voucherIds = rows.map((r) => r.id);
  const claimsMap = new Map<
    number,
    Array<{ id: number; username: string; amount: number; currency: string; claimedAt: string }>
  >();

  if (voucherIds.length > 0) {
    const claimRows = await db
      .select({
        id: bonusVoucherClaims.id,
        voucherId: bonusVoucherClaims.voucherId,
        username: users.username,
        amountCredited: bonusVoucherClaims.amountCredited,
        currency: bonusVoucherClaims.currency,
        claimedAt: bonusVoucherClaims.claimedAt,
      })
      .from(bonusVoucherClaims)
      .innerJoin(users, eq(bonusVoucherClaims.userId, users.id))
      .where(inArray(bonusVoucherClaims.voucherId, voucherIds))
      .orderBy(desc(bonusVoucherClaims.claimedAt))
      .limit(300);

    for (const c of claimRows) {
      const list = claimsMap.get(c.voucherId) || [];
      if (list.length < 5) {
        list.push({
          id: c.id,
          username: c.username,
          amount: roundMoney(parseFloat(c.amountCredited)),
          currency: c.currency,
          claimedAt: c.claimedAt.toISOString(),
        });
        claimsMap.set(c.voucherId, list);
      }
    }
  }

  const nowMs = Date.now();
  const vouchers = rows
    .map((r) => {
      const aff = r.affiliateId ? affMap.get(r.affiliateId) ?? null : null;
      const isExpired = Boolean(r.expiresAt && r.expiresAt.getTime() < nowMs);
      const effectiveStatus =
        r.status === "disabled"
          ? "disabled"
          : r.claimsCount >= r.maxClaims
          ? "exhausted"
          : isExpired
          ? "expired"
          : r.status;
      return {
        id: r.id,
        code: r.code,
        label: r.label,
        amount: roundMoney(parseFloat(r.amount)),
        currency: r.currency,
        maxClaims: r.maxClaims,
        claimsCount: r.claimsCount,
        totalPool: roundMoney(parseFloat(r.amount) * r.maxClaims),
        status: effectiveStatus,
        expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        partner: aff
          ? { id: aff.id, companyName: aff.companyName, affiliateCode: aff.affiliateCode }
          : null,
        recentClaims: claimsMap.get(r.id) || [],
      };
    })
    .filter((v) => {
      if (statusFilter !== "all" && v.status !== statusFilter) return false;
      if (q) {
        const hay = [
          v.code,
          v.label || "",
          v.partner?.companyName || "",
          v.partner?.affiliateCode || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return NextResponse.json({
    vouchers,
    partners: affRows,
    summary: {
      total: rows.length,
      active: vouchers.filter((v) => v.status === "active").length,
      totalClaims: rows.reduce((s, r) => s + r.claimsCount, 0),
      totalIssuedPoolTzs: roundMoney(
        rows.reduce((s, r) => {
          const val = parseFloat(r.amount) * r.maxClaims;
          const tzs = r.currency === "KES" ? val * 20 : r.currency === "UGX" ? val * 0.7 : val;
          return s + tzs;
        }, 0)
      ),
    },
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.finance.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse({
    ...body,
    amount: Number(body.amount),
    maxClaims: Number(body.maxClaims),
    affiliateId: body.affiliateId ? Number(body.affiliateId) : null,
    customCode: body.customCode?.trim() ? String(body.customCode).trim().toUpperCase() : undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bonus card details." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  let partnerName: string | null = null;
  if (parsed.data.affiliateId) {
    const [aff] = await db
      .select({ id: affiliates.id, companyName: affiliates.companyName })
      .from(affiliates)
      .where(eq(affiliates.id, parsed.data.affiliateId))
      .limit(1);
    if (!aff) {
      return NextResponse.json({ error: "Selected partner not found." }, { status: 404 });
    }
    partnerName = aff.companyName;
  }

  let code = parsed.data.customCode || generateVoucherCode();
  if (parsed.data.customCode) {
    const exists = await db.execute(
      sql`SELECT id FROM bonus_vouchers WHERE UPPER(code) = ${code} LIMIT 1`
    );
    if (exists.rows.length > 0) {
      return NextResponse.json(
        { error: `Code "${code}" already exists. Choose a different code.` },
        { status: 409 }
      );
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const exists = await db.execute(
        sql`SELECT id FROM bonus_vouchers WHERE UPPER(code) = ${code} LIMIT 1`
      );
      if (exists.rows.length === 0) break;
      code = generateVoucherCode();
    }
  }

  let expiresAt: Date | null = null;
  if (parsed.data.expiresAt) {
    const d = new Date(parsed.data.expiresAt);
    if (!Number.isNaN(d.getTime())) expiresAt = d;
  }

  const [created] = await db
    .insert(bonusVouchers)
    .values({
      code,
      affiliateId: parsed.data.affiliateId ?? null,
      label: parsed.data.label || (partnerName ? `Bonus Card — ${partnerName}` : "Bonus Card"),
      amount: roundMoney(parsed.data.amount).toFixed(2),
      currency: parsed.data.currency,
      maxClaims: parsed.data.maxClaims,
      claimsCount: 0,
      status: "active",
      expiresAt,
      createdByUserId: guard.user.id,
    })
    .returning();

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.bonus_voucher.created",
    targetType: "bonus_voucher",
    targetId: String(created.id),
    summary: `Generated bonus card ${created.code} (${created.currency} ${parsed.data.amount} × ${parsed.data.maxClaims} players${partnerName ? ` · ${partnerName}` : ""})`,
    afterState: {
      code: created.code,
      amount: parsed.data.amount,
      currency: created.currency,
      maxClaims: parsed.data.maxClaims,
      affiliateId: created.affiliateId,
    },
    req,
  });

  return NextResponse.json({ ok: true, voucher: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.finance.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const [existing] = await db
    .select()
    .from(bonusVouchers)
    .where(eq(bonusVouchers.id, parsed.data.voucherId))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Bonus card not found." }, { status: 404 });
  }

  const nextStatus =
    parsed.data.status === "active" && existing.claimsCount >= existing.maxClaims
      ? "exhausted"
      : parsed.data.status;

  await db
    .update(bonusVouchers)
    .set({ status: nextStatus, updatedAt: new Date() })
    .where(eq(bonusVouchers.id, existing.id));

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.bonus_voucher.status_changed",
    targetType: "bonus_voucher",
    targetId: String(existing.id),
    summary: `Set bonus card ${existing.code} status to ${nextStatus}`,
    afterState: { status: nextStatus },
    req,
  });

  return NextResponse.json({ ok: true, status: nextStatus });
}
