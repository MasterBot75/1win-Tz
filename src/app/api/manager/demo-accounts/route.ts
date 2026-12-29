import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import {
  affiliates,
  managerNotes,
  sessions,
  userProfiles,
  users,
  wallets,
  walletTransactions,
} from "@/db/schema";
import { generatePublicId, hashPassword } from "@/lib/auth/crypto";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { logManagerAction, requireManager } from "@/lib/manager/guard";
import { roundMoney } from "@/lib/utils";

function generateReadablePassword(): string {
  // High-entropy readable password suitable for sharing with partners
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(10);
  let raw = "";
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `1W-${raw.slice(0, 5)}-${raw.slice(5)}`;
}

function sanitizeUsernameSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
}

export async function GET(req: Request) {
  const guard = await requireManager("manager.demo_accounts.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const affiliateIdFilter = Number(url.searchParams.get("affiliateId") || 0);

  const db = await ensureDatabaseReady();

  const conditions = [eq(users.isPartnerDemo, true)];
  if (affiliateIdFilter > 0) {
    conditions.push(eq(users.demoPartnerAffiliateId, affiliateIdFilter));
  }

  const [demoUsers, affRows] = await Promise.all([
    db
      .select({
        id: users.id,
        publicId: users.publicId,
        username: users.username,
        email: users.email,
        status: users.status,
        demoLabel: users.demoLabel,
        demoPartnerAffiliateId: users.demoPartnerAffiliateId,
        demoRechargedTotal: users.demoRechargedTotal,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(...conditions))
      .orderBy(desc(users.createdAt)),
    db
      .select({
        id: affiliates.id,
        affiliateCode: affiliates.affiliateCode,
        companyName: affiliates.companyName,
        status: affiliates.status,
      })
      .from(affiliates)
      .orderBy(desc(affiliates.createdAt)),
  ]);

  const userIds = demoUsers.map((u) => u.id);
  const [profileRows, walletRows] =
    userIds.length > 0
      ? await Promise.all([
          db
            .select({
              userId: userProfiles.userId,
              currency: userProfiles.currency,
              countryCode: userProfiles.countryCode,
              fullName: userProfiles.fullName,
            })
            .from(userProfiles)
            .where(inArray(userProfiles.userId, userIds)),
          db
            .select({
              userId: wallets.userId,
              currency: wallets.currency,
              balance: wallets.balance,
              walletType: wallets.walletType,
            })
            .from(wallets)
            .where(and(inArray(wallets.userId, userIds), eq(wallets.walletType, "demo"))),
        ])
      : [[], []];

  const affMap = new Map(affRows.map((a) => [a.id, a]));
  const profileMap = new Map(profileRows.map((p) => [p.userId, p]));
  const walletMap = new Map<string, number>();
  for (const w of walletRows) {
    walletMap.set(`${w.userId}:${w.currency.toUpperCase()}`, roundMoney(parseFloat(w.balance)));
  }

  const accounts = demoUsers
    .map((u) => {
      const prof = profileMap.get(u.id);
      const curr = (prof?.currency || "TZS").toUpperCase();
      const aff = u.demoPartnerAffiliateId ? affMap.get(u.demoPartnerAffiliateId) : null;
      return {
        id: u.id,
        publicId: u.publicId,
        username: u.username,
        email: u.email,
        status: u.status,
        label: u.demoLabel || prof?.fullName || "Partner Demo",
        currency: curr,
        countryCode: prof?.countryCode || "TZ",
        balance: walletMap.get(`${u.id}:${curr}`) ?? 0,
        totalRecharged: roundMoney(parseFloat(u.demoRechargedTotal || "0")),
        affiliateId: u.demoPartnerAffiliateId,
        partnerCode: aff?.affiliateCode || null,
        partnerName: aff?.companyName || null,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    })
    .filter((a) => {
      if (!q) return true;
      return [
        a.publicId,
        a.username,
        a.email,
        a.label,
        a.partnerCode || "",
        a.partnerName || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

  return NextResponse.json({
    accounts,
    partnersList: affRows,
    summary: {
      total: accounts.length,
      active: accounts.filter((a) => a.status === "active").length,
      totalBalance: roundMoney(accounts.reduce((s, a) => s + a.balance, 0)),
      totalRecharged: roundMoney(accounts.reduce((s, a) => s + a.totalRecharged, 0)),
    },
  });
}

const createSchema = z.object({
  affiliateId: z.number().int().positive().nullable().optional(),
  label: z.string().trim().max(100).optional(),
  currency: z.enum(["TZS", "KES", "UGX"]).default("TZS"),
  initialBalance: z.number().min(0).max(500_000_000).default(500_000),
  username: z.string().trim().min(3).max(32).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(6).max(100).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.demo_accounts.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid demo account request." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const { affiliateId, currency, label } = parsed.data;
  const initialBalance = roundMoney(parsed.data.initialBalance);
  const countryCode = currency === "KES" ? "KE" : currency === "UGX" ? "UG" : "TZ";

  let partnerRow: { id: number; companyName: string; affiliateCode: string } | null = null;
  if (affiliateId) {
    const [aff] = await db
      .select({
        id: affiliates.id,
        companyName: affiliates.companyName,
        affiliateCode: affiliates.affiliateCode,
      })
      .from(affiliates)
      .where(eq(affiliates.id, affiliateId))
      .limit(1);
    if (!aff) {
      return NextResponse.json({ error: "Selected partner not found." }, { status: 404 });
    }
    partnerRow = aff;
  }

  const suffix = crypto.randomBytes(3).toString("hex");
  const partnerSlug = partnerRow ? sanitizeUsernameSlug(partnerRow.affiliateCode) : "partner";
  // Use partner registry name as default username (no "demo_" prefix)
  const partnerRegistryBase = partnerRow
    ? partnerRow.companyName
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 32)
    : "";
  let username = parsed.data.username
    ? parsed.data.username.trim().replace(/\s+/g, "_")
    : partnerRegistryBase || `${partnerSlug}_${suffix}`;
  // Ensure unique username cleanly if partner already has a demo login
  if (!parsed.data.username && partnerRegistryBase) {
    let attempt = 1;
    let candidate = username;
    while (attempt <= 20) {
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, candidate))
        .limit(1);
      if (!existing) {
        username = candidate;
        break;
      }
      attempt += 1;
      candidate = `${partnerRegistryBase} ${attempt}`.slice(0, 36);
    }
  }
  const emailSlug = username.toLowerCase().replace(/[^a-z0-9]/g, "") || partnerSlug;
  const email = (
    parsed.data.email || `${emailSlug}_${suffix}@1win.tz`
  ).toLowerCase();
  const plainPassword = parsed.data.password || generateReadablePassword();

  // Check collisions cleanly
  const [dupUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (dupUser) {
    return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
  }
  const [dupName] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  if (dupName) {
    return NextResponse.json({ error: "Username is already taken." }, { status: 409 });
  }

  const displayLabel =
    label?.trim() || (partnerRow ? partnerRow.companyName : username);

  const created = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const [u] = await dbTx
      .insert(users)
      .values({
        publicId: generatePublicId("pdemo"),
        username,
        email,
        passwordHash: hashPassword(plainPassword),
        status: "active",
        emailVerifiedAt: new Date(),
        ageVerified: true,
        isPartnerDemo: true,
        demoPartnerAffiliateId: partnerRow?.id ?? null,
        demoCreatedByUserId: guard.user.id,
        demoLabel: displayLabel,
        demoRechargedTotal: initialBalance.toFixed(2),
      })
      .returning();

    await dbTx.insert(userProfiles).values({
      userId: u.id,
      fullName: displayLabel,
      countryCode,
      currency,
      locale: "en",
    });

    const [w] = await dbTx
      .insert(wallets)
      .values({
        userId: u.id,
        walletType: "demo",
        currency,
        balance: initialBalance.toFixed(2),
      })
      .returning();

    if (initialBalance > 0) {
      await dbTx.insert(walletTransactions).values({
        walletId: w.id,
        userId: u.id,
        txType: "manager_demo_recharge",
        amount: initialBalance.toFixed(2),
        balanceBefore: "0.00",
        balanceAfter: initialBalance.toFixed(2),
        referenceType: "partner_demo",
        referenceId: u.publicId,
        idempotencyKey: `pdemo_init_${u.id}_${crypto.randomUUID()}`,
        description: `Initial partner demo balance provisioned by ${guard.user.username}`,
        metadata: {
          managerUserId: guard.user.id,
          affiliateId: partnerRow?.id ?? null,
          partnerDemo: true,
        },
      });
    }

    if (partnerRow) {
      await dbTx.insert(managerNotes).values({
        affiliateId: partnerRow.id,
        authorUserId: guard.user.id,
        category: "demo_account",
        noteText: `Generated partner demo login ${username} (${email}) with initial balance ${currency} ${initialBalance.toLocaleString()}. Deposits & withdrawals disabled.`,
      });
    }

    return u;
  });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: "manager.demo_account.created",
    targetType: "user",
    targetId: String(created.id),
    summary: `Generated partner demo login ${created.username} (${currency} ${initialBalance.toLocaleString()})${partnerRow ? ` for ${partnerRow.companyName}` : ""}`,
    afterState: {
      publicId: created.publicId,
      username: created.username,
      email: created.email,
      currency,
      initialBalance,
      affiliateId: partnerRow?.id ?? null,
      depositsBlocked: true,
      withdrawalsBlocked: true,
    },
    req,
  });

  return NextResponse.json({
    ok: true,
    credentials: {
      id: created.id,
      publicId: created.publicId,
      username: created.username,
      email: created.email,
      password: plainPassword,
      currency,
      balance: initialBalance,
      partnerName: partnerRow?.companyName || null,
      partnerCode: partnerRow?.affiliateCode || null,
      label: displayLabel,
    },
  });
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("recharge"),
    userId: z.number().int().positive(),
    amount: z.number().positive().max(500_000_000),
    reason: z.string().trim().max(240).optional(),
  }),
  z.object({
    action: z.literal("set_balance"),
    userId: z.number().int().positive(),
    amount: z.number().min(0).max(500_000_000),
    reason: z.string().trim().max(240).optional(),
  }),
  z.object({
    action: z.literal("reset_password"),
    userId: z.number().int().positive(),
    newPassword: z.string().min(6).max(100).optional(),
  }),
  z.object({
    action: z.literal("set_status"),
    userId: z.number().int().positive(),
    status: z.enum(["active", "suspended"]),
  }),
]);

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const guard = await requireManager("manager.demo_accounts.manage");
  if (guard.errorResponse) return guard.errorResponse;

  const body = await req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid demo account action." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const [target] = await db
    .select()
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);

  if (!target || !target.isPartnerDemo) {
    return NextResponse.json(
      { error: "Partner demo account not found." },
      { status: 404 }
    );
  }

  if (parsed.data.action === "reset_password") {
    const plainPassword = parsed.data.newPassword || generateReadablePassword();
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: hashPassword(plainPassword), updatedAt: new Date() })
        .where(eq(users.id, target.id));
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.userId, target.id));
    });
    await logManagerAction({
      managerUserId: guard.user.id,
      action: "manager.demo_account.password_reset",
      targetType: "user",
      targetId: String(target.id),
      summary: `Reset password for partner demo account ${target.username}`,
      req,
    });
    return NextResponse.json({
      ok: true,
      credentials: {
        id: target.id,
        username: target.username,
        email: target.email,
        password: plainPassword,
      },
    });
  }

  if (parsed.data.action === "set_status") {
    const newStatus = parsed.data.status;
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ status: newStatus, updatedAt: new Date() })
        .where(eq(users.id, target.id));
      if (newStatus === "suspended") {
        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(eq(sessions.userId, target.id));
      }
    });
    await logManagerAction({
      managerUserId: guard.user.id,
      action: "manager.demo_account.status",
      targetType: "user",
      targetId: String(target.id),
      summary: `Set partner demo account ${target.username} status to ${newStatus}`,
      beforeState: { status: target.status },
      afterState: { status: newStatus },
      req,
    });
    return NextResponse.json({ ok: true, status: newStatus });
  }

  // Recharge or exact set_balance atomically on the user's active demo wallet
  const [prof] = await db
    .select({ currency: userProfiles.currency })
    .from(userProfiles)
    .where(eq(userProfiles.userId, target.id))
    .limit(1);
  const currency = (prof?.currency || "TZS").toUpperCase();
  const actionType = parsed.data.action;
  const reqAmount = roundMoney(parsed.data.amount);
  const reason = parsed.data.reason?.trim() || "";

  const result = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    let [w] = await dbTx
      .select()
      .from(wallets)
      .where(
        and(
          eq(wallets.userId, target.id),
          eq(wallets.walletType, "demo"),
          eq(wallets.currency, currency)
        )
      )
      .limit(1);

    if (!w) {
      const [createdW] = await dbTx
        .insert(wallets)
        .values({
          userId: target.id,
          walletType: "demo",
          currency,
          balance: "0.00",
        })
        .returning();
      w = createdW;
    }

    const locked = await dbTx.execute(
      sql`SELECT id, balance FROM wallets WHERE id = ${w.id} FOR UPDATE`
    );
    const row = (locked.rows as Array<{ id: number; balance: string }>)[0];
    const before = roundMoney(parseFloat(row.balance));
    const after =
      actionType === "recharge" ? roundMoney(before + reqAmount) : reqAmount;
    const delta = roundMoney(after - before);

    await dbTx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, row.id));

    await dbTx.insert(walletTransactions).values({
      walletId: row.id,
      userId: target.id,
      txType: "manager_demo_recharge",
      amount: delta.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "partner_demo",
      referenceId: target.publicId,
      idempotencyKey: `pdemo_${actionType}_${target.id}_${crypto.randomUUID()}`,
      description:
        reason ||
        (actionType === "recharge"
          ? `Recharged by manager ${guard.user.username}`
          : `Balance set by manager ${guard.user.username}`),
      metadata: {
        managerUserId: guard.user.id,
        action: actionType,
        partnerDemo: true,
      },
    });

    if (delta > 0) {
      const prevTotal = parseFloat(target.demoRechargedTotal || "0");
      await dbTx
        .update(users)
        .set({
          demoRechargedTotal: roundMoney(prevTotal + delta).toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(users.id, target.id));
    }

    if (target.demoPartnerAffiliateId) {
      await dbTx.insert(managerNotes).values({
        affiliateId: target.demoPartnerAffiliateId,
        authorUserId: guard.user.id,
        category: "demo_account",
        noteText: `${actionType === "recharge" ? "Recharged" : "Set balance on"} demo login ${target.username}: ${currency} ${before.toLocaleString()} → ${after.toLocaleString()}${reason ? ` (${reason})` : ""}.`,
      });
    }

    return { before, after, delta };
  });

  await logManagerAction({
    managerUserId: guard.user.id,
    action: `manager.demo_account.${actionType}`,
    targetType: "user",
    targetId: String(target.id),
    summary: `${actionType === "recharge" ? "Recharged" : "Set balance on"} ${target.username}: ${currency} ${result.before.toLocaleString()} → ${result.after.toLocaleString()}`,
    beforeState: { balance: result.before },
    afterState: { balance: result.after, delta: result.delta, reason },
    req,
  });

  return NextResponse.json({
    ok: true,
    currency,
    balanceBefore: result.before,
    balanceAfter: result.after,
    delta: result.delta,
  });
}
