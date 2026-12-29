import { describe, expect, it } from "vitest";
import {
  computeWageringStatusFromLedger,
  WageringRequirementError,
} from "@/lib/wallet/wagering";

describe("Strict 100% Deposit Wagering Requirement (1x Turnover)", () => {
  it("matches the exact 100,000 TZS deposit -> 40,000 wager -> 60,000 remaining -> 100,000 unlocked flow", () => {
    // 1. User deposits 100,000 TZS
    const afterDeposit = computeWageringStatusFromLedger(
      [{ txType: "snippe_deposit", amount: "100000.00" }],
      "TZS"
    );
    expect(afterDeposit.requiredAmount).toBe(100000);
    expect(afterDeposit.wageredAmount).toBe(0);
    expect(afterDeposit.remainingAmount).toBe(100000);
    expect(afterDeposit.progressPercent).toBe(0);
    expect(afterDeposit.isUnlocked).toBe(false);

    // 2. User places bets totaling 40,000 TZS
    const afterPartial = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "100000.00" },
        { txType: "bet_stake", amount: "-15000.00" },
        { txType: "bet_stake", amount: "-25000.00" },
      ],
      "TZS"
    );
    expect(afterPartial.requiredAmount).toBe(100000);
    expect(afterPartial.wageredAmount).toBe(40000);
    expect(afterPartial.remainingAmount).toBe(60000);
    expect(afterPartial.progressPercent).toBe(40);
    expect(afterPartial.isUnlocked).toBe(false);

    const err = new WageringRequirementError(afterPartial);
    expect(err.code).toBe("WAGERING_REQUIRED");
    expect(err.message).toContain("60,000");

    // 3. User places additional qualifying bets totaling 60,000 TZS -> automatically unlocked
    const afterComplete = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "100000.00" },
        { txType: "bet_stake", amount: "-15000.00" },
        { txType: "bet_stake", amount: "-25000.00" },
        { txType: "bet_stake", amount: "-60000.00" },
      ],
      "TZS"
    );
    expect(afterComplete.remainingAmount).toBe(0);
    expect(afterComplete.progressPercent).toBe(100);
    expect(afterComplete.isUnlocked).toBe(true);
    expect(afterComplete.totalDeposited).toBe(100000);
    expect(afterComplete.totalWagered).toBe(100000);
  });

  it("never allows past surplus wagers to pre-satisfy a future deposit", () => {
    const status = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "50000.00" },
        { txType: "bet_stake", amount: "-200000.00" }, // Huge surplus turnover from earlier session
        { txType: "snippe_deposit", amount: "100000.00" }, // Brand-new deposit
      ],
      "TZS"
    );
    expect(status.isUnlocked).toBe(false);
    expect(status.requiredAmount).toBe(100000);
    expect(status.wageredAmount).toBe(0);
    expect(status.remainingAmount).toBe(100000);
  });

  it("accumulates requirements across multiple deposits before turnover is complete", () => {
    const status = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "100000.00" },
        { txType: "bet_stake", amount: "-40000.00" },
        { txType: "snippe_deposit", amount: "50000.00" },
      ],
      "TZS"
    );
    expect(status.isUnlocked).toBe(false);
    expect(status.requiredAmount).toBe(150000);
    expect(status.wageredAmount).toBe(40000);
    expect(status.remainingAmount).toBe(110000);
  });

  it("prevents cancel/void manipulation by reversing bet_void_refund turnover", () => {
    const status = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "100000.00" },
        { txType: "bet_stake", amount: "-50000.00" },
        { txType: "bet_void_refund", amount: "50000.00" }, // Cancelled before takeoff or voided match
        { txType: "bet_stake", amount: "-50000.00" },
        { txType: "bet_void_refund", amount: "50000.00" }, // Repeated cancel attempt
      ],
      "TZS"
    );
    expect(status.isUnlocked).toBe(false);
    expect(status.wageredAmount).toBe(0);
    expect(status.remainingAmount).toBe(100000);
    expect(status.totalWagered).toBe(0);
  });

  it("ignores non-qualifying transaction types (payouts, withdrawals, rakeback bonuses)", () => {
    const status = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "100000.00" },
        { txType: "bonus_credit", amount: "20000.00", referenceType: "rakeback" },
        { txType: "bet_payout", amount: "150000.00" },
      ],
      "TZS"
    );
    expect(status.isUnlocked).toBe(false);
    expect(status.remainingAmount).toBe(100000);
  });

  it("enforces 100% wagering requirement on redeemed bonus code vouchers", () => {
    // Player redeems a 10,000 TZS bonus code voucher without depositing
    const afterRedeem = computeWageringStatusFromLedger(
      [{ txType: "bonus_credit", amount: "10000.00", referenceType: "bonus_voucher" }],
      "TZS"
    );
    expect(afterRedeem.isUnlocked).toBe(false);
    expect(afterRedeem.requiredAmount).toBe(10000);
    expect(afterRedeem.remainingAmount).toBe(10000);
    expect(afterRedeem.progressPercent).toBe(0);

    // Wagers 4,000 TZS -> 6,000 TZS still locked
    const partial = computeWageringStatusFromLedger(
      [
        { txType: "bonus_credit", amount: "10000.00", referenceType: "bonus_voucher" },
        { txType: "bet_stake", amount: "-4000.00" },
      ],
      "TZS"
    );
    expect(partial.isUnlocked).toBe(false);
    expect(partial.wageredAmount).toBe(4000);
    expect(partial.remainingAmount).toBe(6000);
    expect(partial.progressPercent).toBe(40);

    // Remaining 6,000 TZS wagered -> unlocked
    const completed = computeWageringStatusFromLedger(
      [
        { txType: "bonus_credit", amount: "10000.00", referenceType: "bonus_voucher" },
        { txType: "bet_stake", amount: "-4000.00" },
        { txType: "bet_stake", amount: "-6000.00" },
      ],
      "TZS"
    );
    expect(completed.isUnlocked).toBe(true);
    expect(completed.remainingAmount).toBe(0);
    expect(completed.progressPercent).toBe(100);
  });

  it("accumulates bonus code wagering with deposits and ignores prior surplus bets", () => {
    const status = computeWageringStatusFromLedger(
      [
        { txType: "snippe_deposit", amount: "20000.00" },
        { txType: "bet_stake", amount: "-50000.00" }, // prior surplus
        { txType: "bonus_credit", amount: "15000.00", referenceType: "bonus_voucher" },
        { txType: "snippe_deposit", amount: "5000.00" },
      ],
      "TZS"
    );
    expect(status.isUnlocked).toBe(false);
    expect(status.requiredAmount).toBe(20000);
    expect(status.remainingAmount).toBe(20000);
    expect(status.wageredAmount).toBe(0);
  });
});
