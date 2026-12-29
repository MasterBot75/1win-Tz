import { and, asc, eq, inArray } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { userProfiles, users, wallets, walletTransactions } from "@/db/schema";
import { isDemoEmail } from "@/lib/auth/demo";
import { formatMoney, roundMoney } from "@/lib/utils";

export interface WageringRequirementStatus {
  currency: string;
  /** 100% deposit & bonus-code turnover target for the current active wagering cycle (0 when unlocked) */
  requiredAmount: number;
  /** Qualifying turnover completed in the current active cycle */
  wageredAmount: number;
  /** Remaining turnover required before withdrawals unlock */
  remainingAmount: number;
  /** Completion percentage (0..100) */
  progressPercent: number;
  /** True when remainingAmount === 0 and withdrawals are permitted */
  isUnlocked: boolean;
  /** Lifetime real deposits & bonus-code credits credited to this wallet */
  totalDeposited: number;
  /** Lifetime net qualifying stakes placed from this wallet */
  totalWagered: number;
}

export class WageringRequirementError extends Error {
  public readonly code = "WAGERING_REQUIRED" as const;
  public readonly statusCode = 400;

  constructor(public readonly wagering: WageringRequirementStatus) {
    const remainingText = formatMoney(wagering.remainingAmount, wagering.currency);
    super(
      `Withdrawal locked: you must wager ${remainingText} more (100% deposit & bonus turnover requirement) before withdrawing.`
    );
    this.name = "WageringRequirementError";
  }
}

export interface LedgerEntryForWagering {
  txType: string;
  amount: number | string;
  referenceType?: string | null;
}

const DEPOSIT_TX_TYPES = new Set(["snippe_deposit", "deposit"]);
const QUALIFYING_STAKE_TX_TYPES = new Set(["bet_stake"]);
const VOID_REFUND_TX_TYPES = new Set(["bet_void_refund"]);

function isWageringTargetCredit(entry: LedgerEntryForWagering, rawAmt: number): boolean {
  if (rawAmt <= 0) return false;
  if (DEPOSIT_TX_TYPES.has(entry.txType)) return true;
  // Bonus code vouchers require 100% (1x) turnover just like real deposits
  if (entry.txType === "bonus_credit" && entry.referenceType === "bonus_voucher") return true;
  return false;
}

/**
 * Pure, deterministic chronological replay of a wallet's immutable ledger.
 *
 * Rules enforced:
 * 1. Every real deposit and redeemed bonus code adds 100% of its amount to the active wagering requirement.
 * 2. Only qualifying bets (`bet_stake`) placed AFTER a deposit/bonus credit reduce that requirement.
 *    Surplus wagers before a deposit or bonus code NEVER pre-credit future deposits or bonuses.
 * 3. Cancelled or voided bets (`bet_void_refund`) reverse their turnover contribution so
 *    cancel-loops or voided tickets cannot be used to manipulate turnover.
 * 4. Once remaining turnover reaches 0, withdrawals unlock automatically.
 */
export function computeWageringStatusFromLedger(
  entries: LedgerEntryForWagering[],
  currency: string
): WageringRequirementStatus {
  const normCurr = (currency || "TZS").toUpperCase();

  let totalDeposited = 0;
  let totalWagered = 0;
  let cycleRequired = 0;
  let cycleWagered = 0;
  let remaining = 0;

  for (const entry of entries) {
    const rawAmt = typeof entry.amount === "number" ? entry.amount : parseFloat(entry.amount);
    if (!Number.isFinite(rawAmt) || rawAmt === 0) continue;
    const absAmt = roundMoney(Math.abs(rawAmt));

    if (isWageringTargetCredit(entry, rawAmt)) {
      totalDeposited = roundMoney(totalDeposited + absAmt);

      if (remaining <= 0) {
        // Fresh wagering cycle for the new deposit
        cycleRequired = absAmt;
        cycleWagered = 0;
        remaining = absAmt;
      } else {
        // Additional deposit while a previous cycle is still incomplete -> cumulative
        cycleRequired = roundMoney(cycleRequired + absAmt);
        remaining = roundMoney(Math.max(0, cycleRequired - cycleWagered));
      }
      continue;
    }

    if (QUALIFYING_STAKE_TX_TYPES.has(entry.txType)) {
      totalWagered = roundMoney(totalWagered + absAmt);
      if (remaining > 0) {
        const applied = Math.min(remaining, absAmt);
        cycleWagered = roundMoney(cycleWagered + applied);
        remaining = roundMoney(Math.max(0, cycleRequired - cycleWagered));
      }
      continue;
    }

    if (VOID_REFUND_TX_TYPES.has(entry.txType) && rawAmt > 0) {
      totalWagered = roundMoney(Math.max(0, totalWagered - absAmt));
      if (cycleRequired > 0 && cycleWagered > 0) {
        // Reverse turnover credit from cancelled/voided bet within the active cycle
        cycleWagered = roundMoney(Math.max(0, cycleWagered - absAmt));
        remaining = roundMoney(Math.max(0, cycleRequired - cycleWagered));
      }
    }
  }

  const isUnlocked = remaining <= 0;
  const effectiveRequired = isUnlocked ? 0 : cycleRequired;
  const effectiveWagered = isUnlocked ? 0 : cycleWagered;
  const progressPercent =
    isUnlocked
      ? 100
      : effectiveRequired > 0
      ? Math.min(100, Math.floor((effectiveWagered / effectiveRequired) * 100))
      : 100;

  return {
    currency: normCurr,
    requiredAmount: effectiveRequired,
    wageredAmount: effectiveWagered,
    remainingAmount: isUnlocked ? 0 : remaining,
    progressPercent,
    isUnlocked,
    totalDeposited,
    totalWagered,
  };
}

/**
 * Computes the strict 100% deposit wagering status inside an existing DB transaction
 * (called after `SELECT ... FROM wallets WHERE id = ... FOR UPDATE` during withdrawal).
 */
export async function getWalletWageringStatusTx(
  tx: AppDatabase,
  userId: number,
  walletId: number,
  currency: string
): Promise<WageringRequirementStatus> {
  const rows = await tx
    .select({
      txType: walletTransactions.txType,
      amount: walletTransactions.amount,
      referenceType: walletTransactions.referenceType,
    })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, userId),
        eq(walletTransactions.walletId, walletId),
        inArray(walletTransactions.txType, [
          "snippe_deposit",
          "deposit",
          "bonus_credit",
          "bet_stake",
          "bet_void_refund",
        ])
      )
    )
    .orderBy(asc(walletTransactions.createdAt), asc(walletTransactions.id));

  return computeWageringStatusFromLedger(rows, currency);
}

/**
 * Returns the live wagering status for a user's active real wallet (or specific currency).
 */
export async function getUserWageringStatus(
  userId: number,
  currency?: string
): Promise<WageringRequirementStatus> {
  const db = await ensureDatabaseReady();

  const [userRow] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  let targetCurrency = currency?.trim().toUpperCase() || null;
  if (!targetCurrency) {
    const [profileRow] = await db
      .select({ currency: userProfiles.currency, countryCode: userProfiles.countryCode })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    targetCurrency =
      profileRow?.currency?.trim().toUpperCase() ||
      (profileRow?.countryCode === "KE"
        ? "KES"
        : profileRow?.countryCode === "UG"
        ? "UGX"
        : "TZS");
  }

  if (isDemoEmail(userRow?.email)) {
    return {
      currency: targetCurrency,
      requiredAmount: 0,
      wageredAmount: 0,
      remainingAmount: 0,
      progressPercent: 100,
      isUnlocked: true,
      totalDeposited: 0,
      totalWagered: 0,
    };
  }

  const [walletRow] = await db
    .select({ id: wallets.id, currency: wallets.currency })
    .from(wallets)
    .where(
      and(
        eq(wallets.userId, userId),
        eq(wallets.walletType, "real"),
        eq(wallets.currency, targetCurrency)
      )
    )
    .limit(1);

  if (!walletRow) {
    return {
      currency: targetCurrency,
      requiredAmount: 0,
      wageredAmount: 0,
      remainingAmount: 0,
      progressPercent: 100,
      isUnlocked: true,
      totalDeposited: 0,
      totalWagered: 0,
    };
  }

  return getWalletWageringStatusTx(
    db as unknown as AppDatabase,
    userId,
    walletRow.id,
    walletRow.currency
  );
}
