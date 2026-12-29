import { and, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { userProfiles, users, wallets, walletTransactions } from "@/db/schema";
import { isDemoEmail } from "@/lib/auth/demo";
import { formatMoney, roundMoney } from "@/lib/utils";

export type WalletTxType =
  | "demo_credit_grant"
  | "demo_deposit"
  | "snippe_deposit"
  | "deposit"
  | "withdrawal"
  | "withdrawal_refund"
  | "bonus_credit"
  | "bet_stake"
  | "bet_payout"
  | "bet_void_refund";

export class WalletError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = "WalletError";
  }
}

export interface WalletMutationInput {
  userId: number;
  walletId?: number;
  currency?: string;
  amount: number; // positive amount
  direction: "credit" | "debit";
  txType: WalletTxType;
  idempotencyKey: string;
  description: string;
  referenceType?: string;
  referenceId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Executes a wallet credit or debit inside an existing or new PostgreSQL transaction
 * using SELECT ... FOR UPDATE row locking and an immutable wallet_transactions ledger.
 */
export async function mutateDemoWalletTx(
  tx: AppDatabase,
  input: WalletMutationInput
): Promise<{
  walletId: number;
  currency: string;
  balanceBefore: number;
  balanceAfter: number;
  duplicate: boolean;
}> {
  const safeAmount = roundMoney(input.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new WalletError("Amount must be a positive number", 400);
  }

  // Idempotency check: never apply the same ledger key twice
  const [existingTx] = await tx
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existingTx) {
    const [existingWallet] = await tx
      .select({ currency: wallets.currency })
      .from(wallets)
      .where(eq(wallets.id, existingTx.walletId))
      .limit(1);
    return {
      walletId: existingTx.walletId,
      currency: (existingWallet?.currency || input.currency || "TZS").toUpperCase(),
      balanceBefore: parseFloat(existingTx.balanceBefore),
      balanceAfter: parseFloat(existingTx.balanceAfter),
      duplicate: true,
    };
  }

  // Determine active wallet type & selected currency for the user
  const [userRow] = await tx
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);
  const preferredType = isDemoEmail(userRow?.email) ? "demo" : "real";

  let targetCurrency = input.currency?.trim().toUpperCase() || null;
  if (!targetCurrency) {
    const [profileRow] = await tx
      .select({ currency: userProfiles.currency, countryCode: userProfiles.countryCode })
      .from(userProfiles)
      .where(eq(userProfiles.userId, input.userId))
      .limit(1);
    targetCurrency =
      profileRow?.currency?.trim().toUpperCase() ||
      (profileRow?.countryCode === "KE"
        ? "KES"
        : profileRow?.countryCode === "UG"
        ? "UGX"
        : "TZS");
  }

  // Lock the exact requested wallet (if walletId provided), else lock the user's selected currency wallet
  let lockedRows =
    input.walletId && input.walletId > 0
      ? await tx.execute(
          sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE id = ${input.walletId} AND user_id = ${input.userId} LIMIT 1 FOR UPDATE`
        )
      : { rows: [] as Record<string, unknown>[] };

  if (lockedRows.rows.length === 0 && targetCurrency) {
    lockedRows = await tx.execute(
      sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE user_id = ${input.userId} AND wallet_type = ${preferredType} AND UPPER(currency) = ${targetCurrency} LIMIT 1 FOR UPDATE`
    );
  }

  if (lockedRows.rows.length === 0) {
    lockedRows = await tx.execute(
      sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE user_id = ${input.userId} AND wallet_type = ${preferredType} ORDER BY balance DESC, id ASC LIMIT 1 FOR UPDATE`
    );
  }

  if (lockedRows.rows.length === 0) {
    lockedRows = await tx.execute(
      sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE user_id = ${input.userId} ORDER BY balance DESC, id ASC LIMIT 1 FOR UPDATE`
    );
  }

  const row = lockedRows.rows[0] as
    | { id: number | string; balance: string; currency?: string; wallet_type?: string }
    | undefined;
  if (!row) {
    throw new WalletError("Wallet not found for user", 404);
  }

  const walletId = Number(row.id);
  const walletCurrency = (row.currency || targetCurrency || "TZS").toUpperCase();
  const balanceBefore = roundMoney(parseFloat(row.balance));
  const delta = input.direction === "credit" ? safeAmount : -safeAmount;
  const balanceAfter = roundMoney(balanceBefore + delta);

  if (balanceAfter < 0) {
    throw new WalletError(
      `Insufficient balance. Available: ${formatMoney(balanceBefore, walletCurrency)}`,
      400
    );
  }

  await tx
    .update(wallets)
    .set({
      balance: balanceAfter.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(wallets.id, walletId));

  await tx.insert(walletTransactions).values({
    walletId,
    userId: input.userId,
    txType: input.txType,
    amount: delta.toFixed(2),
    balanceBefore: balanceBefore.toFixed(2),
    balanceAfter: balanceAfter.toFixed(2),
    referenceType: input.referenceType ?? null,
    referenceId: input.referenceId ?? null,
    idempotencyKey: input.idempotencyKey,
    description: input.description,
    metadata: input.metadata ?? null,
  });

  return { walletId, currency: walletCurrency, balanceBefore, balanceAfter, duplicate: false };
}

export async function demoDepositCredits(
  userId: number,
  amount: number,
  idempotencyKey: string
) {
  const db = await ensureDatabaseReady();
  const safeAmount = roundMoney(amount);
  if (safeAmount < 1000 || safeAmount > 5_000_000) {
    throw new WalletError("Demo top-up must be between TZS 1,000 and TZS 5,000,000", 400);
  }

  return await db.transaction(async (tx) => {
    return await mutateDemoWalletTx(tx as unknown as AppDatabase, {
      userId,
      amount: safeAmount,
      direction: "credit",
      txType: "demo_deposit",
      idempotencyKey,
      description: "Demo Top-Up (DEMO CREDITS — NO REAL MONEY)",
      referenceType: "demo_deposit",
      metadata: { demoOnly: true, realMoney: false },
    });
  });
}

export async function getUserWalletAndTransactions(userId: number, limit = 50) {
  const db = await ensureDatabaseReady();
  const [userRow] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const preferredType = isDemoEmail(userRow?.email) ? "demo" : "real";

  const [profileRow] = await db
    .select({ currency: userProfiles.currency, countryCode: userProfiles.countryCode })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  const activeCurrency =
    profileRow?.currency?.trim().toUpperCase() ||
    (profileRow?.countryCode === "KE"
      ? "KES"
      : profileRow?.countryCode === "UG"
      ? "UGX"
      : "TZS");

  const userWallets = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.walletType, preferredType)));

  let wallet =
    userWallets.find((w) => w.currency.toUpperCase() === activeCurrency) ??
    userWallets[0] ??
    null;

  if (!wallet) {
    const [fallback] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    wallet = fallback ?? null;
  }

  if (!wallet) return null;

  const txs = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.walletId, wallet.id))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(limit);

  return {
    wallet: {
      id: wallet.id,
      walletType: wallet.walletType,
      currency: wallet.currency,
      balance: parseFloat(wallet.balance),
    },
    transactions: txs.map((t) => ({
      id: t.id,
      txType: t.txType,
      amount: parseFloat(t.amount),
      balanceBefore: parseFloat(t.balanceBefore),
      balanceAfter: parseFloat(t.balanceAfter),
      referenceType: t.referenceType,
      referenceId: t.referenceId,
      description: t.description,
      createdAt: t.createdAt.toISOString(),
    })),
  };
}
