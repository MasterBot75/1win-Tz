import { describe, expect, it } from "vitest";
import { ensureDatabaseReady } from "../src/db";
import { users } from "../src/db/schema";
import { generatePublicId, hashPassword } from "../src/lib/auth/crypto";
import {
  attributeReferralOnRegistration,
  createAffiliateAccount,
  createAffiliateTrackingLink,
  getAffiliateDashboardData,
  recordAffiliateDepositAndCpa,
  recordAffiliateRevShareForBet,
  requestAffiliatePayout,
  trackAffiliateLinkClick,
} from "../src/lib/affiliates/service";

describe("1WIN TZ Affiliate Program (RevShare, CPA & Hybrid Engine)", () => {
  it("tracks clicks, attributes referrals, calculates idempotent CPA & RevShare, and validates payouts", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now();

    const [partnerUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `partner_${ts}`,
        email: `partner_${ts}@1wintz.test`,
        passwordHash: hashPassword("PartnerPass!2026"),
        status: "active",
      })
      .returning();

    const [referredUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `refplayer_${ts}`,
        email: `refplayer_${ts}@1wintz.test`,
        passwordHash: hashPassword("PlayerPass!2026"),
        status: "active",
      })
      .returning();

    // 1. Enroll partner on Hybrid (30% RevShare + TZS 15,000 CPA)
    const aff = await createAffiliateAccount({
      userId: partnerUser.id,
      companyName: "Bongo Sports Media",
      countryCode: "TZ",
      trafficSource: "telegram_whatsapp",
      commissionModel: "hybrid",
      payoutMethod: "mpesa",
      payoutAccount: "+255754123456",
      preferredCode: `BONGO${String(ts).slice(-4)}`,
    });

    expect(aff.commissionModel).toBe("hybrid");
    expect(parseFloat(aff.revshareRate)).toBe(30);
    expect(parseFloat(aff.cpaAmountTzs)).toBe(15000);

    // 2. Create custom tracking link & simulate 2 clicks
    const link = await createAffiliateTrackingLink({
      affiliateId: aff.id,
      campaignName: "EPL Weekend Push",
      targetPath: "/football",
      promoCode: `EPL${String(ts).slice(-4)}`,
    });
    await trackAffiliateLinkClick(link.slug);
    await trackAffiliateLinkClick(link.slug);

    // 3. Block self-referral, allow real referral
    const selfRef = await attributeReferralOnRegistration({
      referredUserId: partnerUser.id,
      countryCode: "TZ",
      promoCode: link.promoCode,
    });
    expect(selfRef).toBeNull();

    const ref = await attributeReferralOnRegistration({
      referredUserId: referredUser.id,
      countryCode: "KE",
      promoCode: link.promoCode,
    });
    expect(ref?.affiliateId).toBe(aff.id);

    // 4. First qualifying deposit (TZS 20,000 >= TZS 10,000) awards TZS 15,000 CPA once
    const dep1 = await recordAffiliateDepositAndCpa({
      userId: referredUser.id,
      amountTzs: 20000,
      depositRef: `dep1_${ts}`,
    });
    expect(dep1?.cpaAwarded).toBe(15000);

    // Second deposit must NOT pay CPA twice!
    const dep2 = await recordAffiliateDepositAndCpa({
      userId: referredUser.id,
      amountTzs: 30000,
      depositRef: `dep2_${ts}`,
    });
    expect(dep2?.cpaAwarded).toBe(0);

    // 5. Settled lost bet (Stake 200,000, Payout 0 -> NGR 200,000 -> 30% = TZS 60,000 RevShare)
    const fakeBetId = Number(String(ts).slice(-7));
    const rs1 = await recordAffiliateRevShareForBet({
      userId: referredUser.id,
      betId: fakeBetId,
      stake: 200000,
      payout: 0,
      outcome: "lost",
    });
    expect(rs1?.commissionAmount).toBe(60000);

    // Duplicate settlement for same betId must be idempotent
    const rsDup = await recordAffiliateRevShareForBet({
      userId: referredUser.id,
      betId: fakeBetId,
      stake: 200000,
      payout: 0,
      outcome: "lost",
    });
    expect(rsDup?.duplicate).toBe(true);

    // 6. Verify dashboard stats (CPA 15,000 + RevShare 60,000 = 75,000 available)
    const dash = await getAffiliateDashboardData(partnerUser.id);
    expect(dash?.stats.totalClicks).toBe(2);
    expect(dash?.stats.totalRegistrations).toBe(1);
    expect(dash?.stats.qualifiedCpas).toBe(1);
    expect(dash?.stats.cpaEarned).toBe(15000);
    expect(dash?.stats.revshareEarned).toBe(60000);
    expect(dash?.stats.availableBalance).toBe(75000);

    // 7. Reject overdraft payout (> 75,000), accept valid payout (50,000)
    await expect(
      requestAffiliatePayout({
        userId: partnerUser.id,
        amount: 90000,
        payoutMethod: "mpesa",
        payoutAccount: "+255754123456",
      })
    ).rejects.toThrow(/Insufficient/);

    const payout = await requestAffiliatePayout({
      userId: partnerUser.id,
      amount: 50000,
      payoutMethod: "mpesa",
      payoutAccount: "+255754123456",
    });
    expect(parseFloat(payout.amount)).toBe(50000);

    const dashAfter = await getAffiliateDashboardData(partnerUser.id);
    expect(dashAfter?.stats.availableBalance).toBe(25000);
  });
});
