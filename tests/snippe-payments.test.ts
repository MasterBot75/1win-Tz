import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady, resetTestDbState } from "../src/db";
import { paymentIntents, users, wallets, walletTransactions, withdrawals } from "../src/db/schema";
import {
  getSnippeRuntimeStatus,
  initiateSnippeMobileDeposit,
  normalizeEastAfricaMsisdn,
  normalizeTanzaniaMsisdn,
  reconcileSnippePayoutWebhookEvent,
  reconcileSnippeWebhookEvent,
  verifySnippeWebhookSignature,
} from "../src/lib/payments/snippe";
import { RegulatoryPaymentLockError } from "../src/lib/payments/tanzania-stub";

describe("Snippe East Africa (TZ, KE, UG) Payment Adapter", () => {
  it("normalizes Tanzania, Kenya, and Uganda MSISDNs and detects networks", () => {
    // Tanzania
    expect(normalizeTanzaniaMsisdn("0754 123 456")).toEqual({
      valid: true,
      msisdn: "255754123456",
      network: "mpesa",
    });
    expect(normalizeTanzaniaMsisdn("+255 782 555 999")).toEqual({
      valid: true,
      msisdn: "255782555999",
      network: "airtel_money",
    });
    expect(normalizeTanzaniaMsisdn("255713111222")).toEqual({
      valid: true,
      msisdn: "255713111222",
      network: "mixx_by_yas",
    });
    expect(normalizeTanzaniaMsisdn("0621999888")).toEqual({
      valid: true,
      msisdn: "255621999888",
      network: "halopesa",
    });

    // Kenya
    expect(normalizeEastAfricaMsisdn("0712 345 678", "KE")).toEqual({
      valid: true,
      country: "KE",
      msisdn: "254712345678",
      network: "mpesa_ke",
    });
    expect(normalizeEastAfricaMsisdn("+254 733 111 222", "KE")).toEqual({
      valid: true,
      country: "KE",
      msisdn: "254733111222",
      network: "airtel_money_ke",
    });

    // Uganda
    expect(normalizeEastAfricaMsisdn("0772 123 456", "UG")).toEqual({
      valid: true,
      country: "UG",
      msisdn: "256772123456",
      network: "mtn_momo_ug",
    });
    expect(normalizeEastAfricaMsisdn("+256 752 999 888", "UG")).toEqual({
      valid: true,
      country: "UG",
      msisdn: "256752999888",
      network: "airtel_money_ug",
    });

    expect(normalizeEastAfricaMsisdn("12345", "TZ").valid).toBe(false);
    expect(normalizeEastAfricaMsisdn("12345", "KE").valid).toBe(false);
    expect(normalizeEastAfricaMsisdn("12345", "UG").valid).toBe(false);
  });

  it("verifies valid Snippe HMAC-SHA256 webhook signatures and rejects tampering or replays", () => {
    const secret = "whsec_test_snippe_secret_key";
    const nowSec = 1765960000;
    const rawBody = JSON.stringify({
      object: "event",
      event: "payment.completed",
      data: { id: "pay_123", amount: { currency: "TZS", value: 10000 } },
    });

    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${nowSec}.${rawBody}`, "utf8")
      .digest("hex");

    expect(
      verifySnippeWebhookSignature({
        rawBody,
        timestamp: String(nowSec),
        signature: validSig,
        secret,
        nowUnixSeconds: nowSec + 10,
      }).valid
    ).toBe(true);

    expect(
      verifySnippeWebhookSignature({
        rawBody: rawBody.replace("10000", "999999"),
        timestamp: String(nowSec),
        signature: validSig,
        secret,
        nowUnixSeconds: nowSec + 10,
      }).valid
    ).toBe(false);

    expect(
      verifySnippeWebhookSignature({
        rawBody,
        timestamp: String(nowSec - 600),
        signature: validSig,
        secret,
        nowUnixSeconds: nowSec,
      }).valid
    ).toBe(false);
  });

  it("blocks Snippe initiation when REAL_MONEY_ENABLED is false", async () => {
    const prev = process.env.REAL_MONEY_ENABLED;
    process.env.REAL_MONEY_ENABLED = "false";
    try {
      const status = getSnippeRuntimeStatus();
      expect(status.liveReady).toBe(false);

      await expect(
        initiateSnippeMobileDeposit({
          userId: 1,
          country: "TZ",
          phoneNumber: "0754123456",
          amountTzs: 10000,
        })
      ).rejects.toThrow(RegulatoryPaymentLockError);
    } finally {
      if (prev === undefined) delete process.env.REAL_MONEY_ENABLED;
      else process.env.REAL_MONEY_ENABLED = prev;
    }
  });

  it("idempotently reconciles payment.completed webhook into wallet_transactions (snippe_deposit)", async () => {
    resetTestDbState();
    const db = await ensureDatabaseReady();

    const [u] = await db
      .insert(users)
      .values({
        publicId: `usr_snippe_${Date.now()}`,
        username: `snippe_tester_${Date.now()}`,
        email: `snippe_tester_${Date.now()}@example.com`,
        passwordHash: "hash",
        status: "active",
      })
      .returning();

    const [w] = await db
      .insert(wallets)
      .values({
        userId: u.id,
        walletType: "real",
        currency: "TZS",
        balance: "0.00",
      })
      .returning();

    const ref = `SN_TEST_${Date.now()}`;
    const [intent] = await db
      .insert(paymentIntents)
      .values({
        userId: u.id,
        walletId: w.id,
        provider: "snippe",
        channel: "mpesa",
        phoneNumber: "255762239412",
        amount: "1000.00",
        currency: "TZS",
        idempotencyKey: `1wtz-test-${Date.now()}`,
        providerReference: ref,
        status: "pending",
        isDemo: false,
      })
      .returning();

    const first = await reconcileSnippeWebhookEvent({
      type: "payment.completed",
      data: {
        reference: ref,
        status: "completed",
        amount: { value: 1000, currency: "TZS" },
        metadata: { intent_id: String(intent.id) },
      },
    });
    expect(first.processed).toBe(true);
    expect(first.status).toBe("completed");

    const [updatedWallet] = await db.select().from(wallets).where(eq(wallets.id, w.id)).limit(1);
    expect(parseFloat(updatedWallet.balance)).toBe(1000);

    const ledgerRows = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.walletId, w.id));
    expect(ledgerRows.length).toBe(1);
    expect(ledgerRows[0].txType).toBe("snippe_deposit");

    // Second identical webhook must be idempotent (no double credit)
    const second = await reconcileSnippeWebhookEvent({
      type: "payment.completed",
      data: {
        reference: ref,
        status: "completed",
        amount: { value: 1000, currency: "TZS" },
        metadata: { intent_id: String(intent.id) },
      },
    });
    expect(second.duplicate).toBe(true);
    const [afterDupWallet] = await db.select().from(wallets).where(eq(wallets.id, w.id)).limit(1);
    expect(parseFloat(afterDupWallet.balance)).toBe(1000);
  });

  it("reconciles payout.completed and idempotently refunds wallet on payout.failed", async () => {
    resetTestDbState();
    const db = await ensureDatabaseReady();

    const [u] = await db
      .insert(users)
      .values({
        publicId: `usr_wd_${Date.now()}`,
        username: `wd_tester_${Date.now()}`,
        email: `wd_tester_${Date.now()}@example.com`,
        passwordHash: "hash",
        status: "active",
      })
      .returning();

    const [w] = await db
      .insert(wallets)
      .values({
        userId: u.id,
        walletType: "real",
        currency: "TZS",
        balance: "5000.00",
      })
      .returning();

    const refOk = `WD_OK_${Date.now()}`;
    const [wdOk] = await db
      .insert(withdrawals)
      .values({
        userId: u.id,
        walletId: w.id,
        provider: "snippe",
        countryCode: "TZ",
        channel: "mpesa",
        recipientName: "Test User",
        phoneNumber: "255762239412",
        amount: "2000.00",
        currency: "TZS",
        amountTzs: "2000.00",
        idempotencyKey: `1wwd-ok-${Date.now()}`,
        providerReference: refOk,
        status: "processing",
      })
      .returning();

    const resOk = await reconcileSnippePayoutWebhookEvent({
      type: "payout.completed",
      data: { reference: refOk, metadata: { withdrawal_id: String(wdOk.id) } },
    });
    expect(resOk.processed).toBe(true);
    expect(resOk.status).toBe("completed");

    // Simulate a second withdrawal that fails -> must refund 3000 once and only once
    const refFail = `WD_FAIL_${Date.now()}`;
    const [wdFail] = await db
      .insert(withdrawals)
      .values({
        userId: u.id,
        walletId: w.id,
        provider: "snippe",
        countryCode: "TZ",
        channel: "mpesa",
        recipientName: "Test User",
        phoneNumber: "255762239412",
        amount: "3000.00",
        currency: "TZS",
        amountTzs: "3000.00",
        idempotencyKey: `1wwd-fail-${Date.now()}`,
        providerReference: refFail,
        status: "processing",
      })
      .returning();

    const fail1 = await reconcileSnippePayoutWebhookEvent({
      type: "payout.failed",
      data: {
        reference: refFail,
        failure_reason: "MNO timeout",
        metadata: { withdrawal_id: String(wdFail.id) },
      },
    });
    expect(fail1.status).toBe("failed");

    const [afterRefund1] = await db.select().from(wallets).where(eq(wallets.id, w.id)).limit(1);
    expect(parseFloat(afterRefund1.balance)).toBe(8000);

    // Duplicate payout.failed webhook must NOT refund a second time
    const fail2 = await reconcileSnippePayoutWebhookEvent({
      type: "payout.failed",
      data: {
        reference: refFail,
        failure_reason: "MNO timeout",
        metadata: { withdrawal_id: String(wdFail.id) },
      },
    });
    expect(fail2.duplicate).toBe(true);
    const [afterRefund2] = await db.select().from(wallets).where(eq(wallets.id, w.id)).limit(1);
    expect(parseFloat(afterRefund2.balance)).toBe(8000);
  });
});
