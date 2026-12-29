import { describe, expect, it } from "vitest";
import { ensureDatabaseReady } from "../src/db";
import { users, wallets, walletTransactions } from "../src/db/schema";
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

  it("allows negative 50% RevShare income and balance when players win more than they lose and blocks withdrawals", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now() + 77;

    const [partnerUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `negpartner_${ts}`,
        email: `negpartner_${ts}@1wintz.test`,
        passwordHash: hashPassword("PartnerPass!2026"),
        status: "active",
      })
      .returning();

    const [referredUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `negplayer_${ts}`,
        email: `negplayer_${ts}@1wintz.test`,
        passwordHash: hashPassword("PlayerPass!2026"),
        status: "active",
      })
      .returning();

    const aff = await createAffiliateAccount({
      userId: partnerUser.id,
      companyName: "Neg RevShare Media",
      countryCode: "TZ",
      trafficSource: "telegram_whatsapp",
      commissionModel: "revshare",
      payoutMethod: "gaming_account",
      payoutAccount: partnerUser.email,
      preferredCode: `NEGRS${String(ts).slice(-4)}`,
    });
    expect(parseFloat(aff.revshareRate)).toBe(50);

    await attributeReferralOnRegistration({
      referredUserId: referredUser.id,
      countryCode: "TZ",
      promoCode: aff.affiliateCode,
    });

    // Player bets 100,000 TZS and wins 300,000 TZS -> NGR = -200,000 TZS -> 50% RevShare = -100,000 TZS (-$40.00)
    const rs = await recordAffiliateRevShareForBet({
      userId: referredUser.id,
      betId: Number(String(ts).slice(-7)),
      stake: 100000,
      payout: 300000,
      outcome: "won",
    });
    expect(rs?.commissionAmount).toBe(-100000);

    const dash = await getAffiliateDashboardData(partnerUser.id);
    expect(dash?.stats.revshareEarned).toBe(-100000);
    expect(dash?.stats.totalEarned).toBe(-100000);
    expect(dash?.stats.availableBalance).toBe(-100000);

    await expect(
      requestAffiliatePayout({
        userId: partnerUser.id,
        amount: 1000,
        payoutMethod: "gaming_account",
        payoutAccount: partnerUser.email,
      })
    ).rejects.toThrow(/Negative partner commission balance/);
  });

  it("includes real-wallet casino wins and losses in 50% RevShare idempotently and excludes demo wallets", async () => {
    const db = await ensureDatabaseReady();
    const ts = Date.now() + 199;

    const [partnerUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `caspartner_${ts}`,
        email: `caspartner_${ts}@1wintz.test`,
        passwordHash: hashPassword("PartnerPass!2026"),
        status: "active",
      })
      .returning();

    const [referredUser] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: `casplayer_${ts}`,
        email: `casplayer_${ts}@1wintz.test`,
        passwordHash: hashPassword("PlayerPass!2026"),
        status: "active",
      })
      .returning();

    const aff = await createAffiliateAccount({
      userId: partnerUser.id,
      companyName: "Casino RevShare Media",
      countryCode: "TZ",
      trafficSource: "telegram_whatsapp",
      commissionModel: "revshare",
      payoutMethod: "gaming_account",
      payoutAccount: partnerUser.email,
      preferredCode: `CASRS${String(ts).slice(-4)}`,
    });

    await attributeReferralOnRegistration({
      referredUserId: referredUser.id,
      countryCode: "TZ",
      promoCode: aff.affiliateCode,
    });

    const [realWallet] = await db
      .insert(wallets)
      .values({ userId: referredUser.id, walletType: "real", currency: "TZS", balance: "100000.00" })
      .returning();
    const [demoWallet] = await db
      .insert(wallets)
      .values({ userId: referredUser.id, walletType: "demo", currency: "TZS", balance: "500000.00" })
      .returning();

    // Real casino round: player stakes 10,000, wins 25,000 -> NGR = -15,000 -> 50% RevShare = -7,500
    await db.insert(walletTransactions).values([
      {
        walletId: realWallet.id,
        userId: referredUser.id,
        txType: "bet_stake",
        amount: "-10000.00",
        balanceBefore: "100000.00",
        balanceAfter: "90000.00",
        referenceType: "mines_classic",
        referenceId: `mc_${ts}`,
        idempotencyKey: `cas_stake_${ts}`,
        description: "Mines Classic stake",
      },
      {
        walletId: realWallet.id,
        userId: referredUser.id,
        txType: "bet_payout",
        amount: "25000.00",
        balanceBefore: "90000.00",
        balanceAfter: "115000.00",
        referenceType: "mines_classic",
        referenceId: `mc_${ts}`,
        idempotencyKey: `cas_pay_${ts}`,
        description: "Mines Classic payout",
      },
      // Refunded crash round (must net to 0)
      {
        walletId: realWallet.id,
        userId: referredUser.id,
        txType: "bet_stake",
        amount: "-5000.00",
        balanceBefore: "115000.00",
        balanceAfter: "110000.00",
        referenceType: "crash",
        referenceId: `cr_${ts}`,
        idempotencyKey: `cas_cr_stake_${ts}`,
        description: "Crash stake",
      },
      {
        walletId: realWallet.id,
        userId: referredUser.id,
        txType: "bet_void_refund",
        amount: "5000.00",
        balanceBefore: "110000.00",
        balanceAfter: "115000.00",
        referenceType: "crash",
        referenceId: `cr_${ts}`,
        idempotencyKey: `cas_cr_ref_${ts}`,
        description: "Crash refund",
      },
      // Demo wallet round (must be completely ignored)
      {
        walletId: demoWallet.id,
        userId: referredUser.id,
        txType: "bet_stake",
        amount: "-200000.00",
        balanceBefore: "500000.00",
        balanceAfter: "300000.00",
        referenceType: "lucky_jet",
        referenceId: `lj_demo_${ts}`,
        idempotencyKey: `cas_demo_stake_${ts}`,
        description: "Demo Lucky Jet stake",
      },
    ]);

    const dash1 = await getAffiliateDashboardData(partnerUser.id);
    expect(dash1?.stats.revshareEarned).toBe(-7500);
    expect(dash1?.stats.availableBalance).toBe(-7500);

    // Calling dashboard a second time must be 100% idempotent (no double-counting!)
    const dash2 = await getAffiliateDashboardData(partnerUser.id);
    expect(dash2?.stats.revshareEarned).toBe(-7500);
    expect(dash2?.stats.availableBalance).toBe(-7500);
  });
});
