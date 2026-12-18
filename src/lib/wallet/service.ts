import { and, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { users, wallets, walletTransactions } from "@/db/schema";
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
    return {
      walletId: existingTx.walletId,
      balanceBefore: parseFloat(existingTx.balanceBefore),
      balanceAfter: parseFloat(existingTx.balanceAfter),
      duplicate: true,
    };
  }

  // Determine active wallet type based on email (demo emails use demo wallet; real accounts use real wallet)
  const [userRow] = await tx
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);
  const preferredType = isDemoEmail(userRow?.email) ? "demo" : "real";

  // Lock the user's active wallet row using SELECT ... FOR UPDATE (supports TZS, KES, UGX)
  let lockedRows = await tx.execute(
    sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE user_id = ${input.userId} AND wallet_type = ${preferredType} LIMIT 1 FOR UPDATE`
  );
  if (lockedRows.rows.length === 0) {
    lockedRows = await tx.execute(
      sql`SELECT id, balance, currency, wallet_type FROM wallets WHERE user_id = ${input.userId} LIMIT 1 FOR UPDATE`
    );
  }

  const row = lockedRows.rows[0] as
    | { id: number | string; balance: string; currency?: string; wallet_type?: string }
    | undefined;
  if (!row) {
    throw new WalletError("Wallet not found for user", 404);
  }

  const walletId = Number(row.id);
  const walletCurrency = row.currency || "TZS";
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

  return { walletId, balanceBefore, balanceAfter, duplicate: false };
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

  let [wallet] = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.walletType, preferredType)))
    .limit(1);

  if (!wallet) {
    [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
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
