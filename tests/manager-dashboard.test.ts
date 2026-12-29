import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady } from "../src/db";
import {
  affiliateHierarchyAudit,
  affiliateLinks,
  affiliates,
  managerNotes,
  managerNotifications,
  roles,
  userProfiles,
  userRoles,
  users,
  wallets,
} from "../src/db/schema";
import { generatePublicId, hashPassword } from "../src/lib/auth/crypto";
import { getUserWithAuthDetails, hasManagerRole, hasPermission } from "../src/lib/auth/session";
import {
  createAffiliateAccount,
  recordAffiliateDepositAndCpa,
  recordAffiliateRevShareForBet,
  trackAffiliateLinkClick,
} from "../src/lib/affiliates/service";
import { signIntegrationPayload, verifyIntegrationSignature } from "../src/lib/manager/guard";

describe("1WIN Manager Dashboard (RBAC, Approval Gate, Hierarchy & Webhook Signatures)", () => {
  it("seeds manager and finance_manager roles with granular RBAC permissions", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now();

    const [mgrRole] = await db.select().from(roles).where(eq(roles.code, "manager")).limit(1);
    const [finRole] = await db.select().from(roles).where(eq(roles.code, "finance_manager")).limit(1);
    expect(mgrRole).toBeTruthy();
    expect(finRole).toBeTruthy();

    const [finUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("mgr"),
        username: `fin_${ts}`,
        email: `fin_${ts}@1wintz.test`,
        passwordHash: hashPassword("FinancePass!2026"),
        status: "active",
      })
      .returning();

    await db.insert(userRoles).values({ userId: finUser.id, roleId: finRole.id });

    const detailed = await getUserWithAuthDetails(finUser.id);
    expect(detailed).toBeTruthy();
    expect(hasManagerRole(detailed!)).toBe(true);
    expect(hasPermission(detailed!, "manager.finance.read")).toBe(true);
    expect(hasPermission(detailed!, "manager.rbac.manage")).toBe(false);
    expect(hasPermission(detailed!, "manager.applications.review")).toBe(false);
  });

  it("enforces pending partner signup, activates existing record without duplication, and handles sub-partner hierarchy", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now();

    const [masterUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `master_${ts}`,
        email: `master_${ts}@1wintz.test`,
        passwordHash: hashPassword("MasterPass!2026"),
        status: "active",
      })
      .returning();

    // 1. Public registration starts as pending (no auto-activation!)
    const pendingAff = await createAffiliateAccount({
      userId: masterUser.id,
      companyName: "Simba Promoters TZ",
      contactName: "Juma Bakari",
      contactPhone: "+255712000111",
      countryCode: "TZ",
      trafficSource: "telegram_whatsapp",
      commissionModel: "revshare",
      payoutMethod: "mpesa",
      payoutAccount: "+255712000111",
      preferredCode: `SIMBA${String(ts).slice(-4)}`,
      initialStatus: "pending",
    });

    expect(pendingAff.status).toBe("pending");
    expect(pendingAff.applicationId).toMatch(/^APP-/);
    expect(pendingAff.activatedAt).toBeNull();

    // Link starts disabled while partner is pending
    const [masterLink] = await db
      .select()
      .from(affiliateLinks)
      .where(eq(affiliateLinks.affiliateId, pendingAff.id))
      .limit(1);
    expect(masterLink?.status).toBe("disabled");

    // Disabled link must not increment click count
    const clickWhilePending = await trackAffiliateLinkClick(masterLink.slug);
    expect(clickWhilePending).toBeNull();

    // Manager notification should be created for new partner application
    const notifs = await db
      .select()
      .from(managerNotifications)
      .where(eq(managerNotifications.entityId, String(pendingAff.id)));
    expect(notifs.length).toBeGreaterThanOrEqual(1);

    // 2. Pending partner CANNOT recruit a sub-partner
    const [subUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `sub_${ts}`,
        email: `sub_${ts}@1wintz.test`,
        passwordHash: hashPassword("SubPass!2026"),
        status: "active",
      })
      .returning();

    await expect(
      createAffiliateAccount({
        userId: subUser.id,
        companyName: "Junior Promoter",
        countryCode: "TZ",
        trafficSource: "instagram",
        commissionModel: "cpa",
        payoutMethod: "tigopesa",
        payoutAccount: "+255713000222",
        initialStatus: "pending",
        parentAffiliateCode: pendingAff.affiliateCode,
      })
    ).rejects.toThrow(/not active/i);

    // 3. Approve existing record (no duplicate row!)
    const now = new Date();
    await db
      .update(affiliates)
      .set({ status: "active", activatedAt: now, reviewedAt: now })
      .where(eq(affiliates.id, pendingAff.id));
    await db
      .update(affiliateLinks)
      .set({ status: "active" })
      .where(eq(affiliateLinks.affiliateId, pendingAff.id));

    const sameAff = await createAffiliateAccount({
      userId: masterUser.id,
      companyName: "Duplicate Attempt",
      countryCode: "TZ",
      trafficSource: "youtube",
      commissionModel: "revshare",
      payoutMethod: "mpesa",
      payoutAccount: "+255712000111",
      initialStatus: "pending",
    });
    expect(sameAff.id).toBe(pendingAff.id);

    // 4. Now sub-partner registration succeeds & links to parent master
    const subAff = await createAffiliateAccount({
      userId: subUser.id,
      companyName: "Junior Promoter",
      countryCode: "TZ",
      trafficSource: "instagram",
      commissionModel: "cpa",
      payoutMethod: "tigopesa",
      payoutAccount: "+255713000222",
      initialStatus: "pending",
      parentAffiliateCode: pendingAff.affiliateCode,
    });
    expect(subAff.partnerTier).toBe("sub_partner");
    expect(subAff.parentAffiliateId).toBe(pendingAff.id);
    expect(subAff.status).toBe("pending");

    // 5. Private manager notes & hierarchy audit records persist cleanly
    const [note] = await db
      .insert(managerNotes)
      .values({
        affiliateId: pendingAff.id,
        authorUserId: masterUser.id,
        category: "performance",
        noteText: "Internal review note — hidden from partner portal.",
      })
      .returning();
    expect(note.affiliateId).toBe(pendingAff.id);

    const [hAudit] = await db
      .insert(affiliateHierarchyAudit)
      .values({
        affiliateId: subAff.id,
        previousParentId: null,
        newParentId: pendingAff.id,
        changedByUserId: masterUser.id,
        reason: "Verified recruiting master link",
      })
      .returning();
    expect(hAudit.newParentId).toBe(pendingAff.id);
  });

  it("verifies HMAC-SHA256 webhook signatures strictly and rejects tampering", () => {
    const body = JSON.stringify({ eventId: "evt_001", eventType: "deposit.completed", payload: { userId: 42 } });
    const sig = signIntegrationPayload(body);

    expect(verifyIntegrationSignature(body, sig)).toBe(true);
    expect(verifyIntegrationSignature(body, `sha256=${sig}`)).toBe(true);
    expect(verifyIntegrationSignature(`${body} `, sig)).toBe(false);
    expect(verifyIntegrationSignature(body, "deadbeef")).toBe(false);
    expect(verifyIntegrationSignature(body, null)).toBe(false);
  });

  it("provisions partner demo accounts on demo wallet and blocks affiliate commission distortion", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now();

    const [demoUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("pdemo"),
        username: `demo_test_${ts}`,
        email: `demo_test_${ts}@demo.1win.tz`,
        passwordHash: hashPassword("1W-TestP-ass99"),
        status: "active",
        isPartnerDemo: true,
        demoLabel: "Unit Test Streamer Login",
        demoRechargedTotal: "250000.00",
      })
      .returning();

    await db.insert(userProfiles).values({
      userId: demoUser.id,
      fullName: "Unit Test Streamer Login",
      countryCode: "TZ",
      currency: "TZS",
    });

    await db.insert(wallets).values({
      userId: demoUser.id,
      walletType: "demo",
      currency: "TZS",
      balance: "250000.00",
    });

    const detailed = await getUserWithAuthDetails(demoUser.id);
    expect(detailed?.isPartnerDemo).toBe(true);
    expect(detailed?.isDemoAccount).toBe(true);
    expect(detailed?.wallet.walletType).toBe("demo");
    expect(detailed?.wallet.balance).toBe(250000);

    // Ensure partner demo accounts NEVER trigger real CPA or RevShare commissions
    const depRes = await recordAffiliateDepositAndCpa({
      userId: demoUser.id,
      amountTzs: 100000,
      depositRef: `pdemo_dep_${ts}`,
    });
    expect(depRes).toBeNull();

    const rsRes = await recordAffiliateRevShareForBet({
      userId: demoUser.id,
      betId: Number(String(ts).slice(-7)),
      stake: 50000,
      payout: 0,
      outcome: "lost",
    });
    expect(rsRes).toBeNull();
  });
});
