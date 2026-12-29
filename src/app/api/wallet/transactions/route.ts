import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { paymentIntents, walletTransactions, withdrawals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { roundMoney } from "@/lib/utils";

export interface UnifiedTransactionItem {
  id: string;
  kind: "deposit" | "withdrawal" | "partner";
  channel: string;
  title: string;
  subtitle: string | null;
  direction: "in" | "out";
  amount: number;
  currency: string;
  status: "successful" | "pending" | "pending_approval" | "failed" | "rejected";
  statusLabel: string;
  createdAt: string;
}

const CHANNEL_TITLES: Record<string, string> = {
  mixx_by_yas: "Mixx by Yas",
  tigo_pesa: "Mixx by Yas",
  mpesa: "Vodacom M-Pesa",
  airtel_money: "Airtel",
  halopesa: "HaloPesa",
  mpesa_ke: "Safaricom M-Pesa",
  airtel_money_ke: "Airtel",
  mtn_momo_ug: "MTN MoMo",
  airtel_money_ug: "Airtel",
  partner: "partner",
};

function maskEmail(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  if (local.length <= 2) return `${local[0] || "*"}***${domain}`;
  return `${local[0]}***${local[local.length - 1]}${domain}`;
}

function normalizeDepositStatus(
  raw: string
): Pick<UnifiedTransactionItem, "status" | "statusLabel"> {
  const s = (raw || "").toLowerCase();
  if (["completed", "paid", "succeeded", "success"].includes(s)) {
    return { status: "successful", statusLabel: "Successful" };
  }
  if (["failed", "voided", "expired", "cancelled", "canceled"].includes(s)) {
    return { status: "failed", statusLabel: "Failed" };
  }
  return { status: "pending", statusLabel: "Pending" };
}

function normalizeWithdrawalStatus(
  raw: string
): Pick<UnifiedTransactionItem, "status" | "statusLabel"> {
  const s = (raw || "").toLowerCase();
  if (["completed", "paid", "succeeded", "success"].includes(s)) {
    return { status: "successful", statusLabel: "Successful" };
  }
  if (s === "awaiting_approval") {
    return { status: "pending_approval", statusLabel: "Pending approval" };
  }
  if (s === "rejected") {
    return { status: "rejected", statusLabel: "Rejected" };
  }
  if (["failed", "reversed", "cancelled", "canceled"].includes(s)) {
    return { status: "failed", statusLabel: "Failed" };
  }
  return { status: "pending", statusLabel: "Pending" };
}

/**
 * Returns unified Deposit, Withdrawal, and Partner transfer history for the signed-in player.
 * Strictly reads real DB records from `payment_intents`, `withdrawals`, and `wallet_transactions` (`affiliate_payout`).
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const url = new URL(req.url);
  const filter = (url.searchParams.get("filter") || "all").toLowerCase();

  const db = await ensureDatabaseReady();
  const isDemoWallet = user.wallet.walletType === "demo";

  const [depRows, wdRows, partnerRows] = await Promise.all([
    filter === "withdrawals"
      ? Promise.resolve([])
      : db
          .select({
            id: paymentIntents.id,
            channel: paymentIntents.channel,
            amount: paymentIntents.amount,
            currency: paymentIntents.currency,
            status: paymentIntents.status,
            isDemo: paymentIntents.isDemo,
            createdAt: paymentIntents.createdAt,
          })
          .from(paymentIntents)
          .where(
            and(
              eq(paymentIntents.userId, user.id),
              eq(paymentIntents.isDemo, isDemoWallet)
            )
          )
          .orderBy(desc(paymentIntents.createdAt))
          .limit(100),
    filter === "deposits" || isDemoWallet
      ? Promise.resolve([])
      : db
          .select({
            id: withdrawals.id,
            channel: withdrawals.channel,
            amount: withdrawals.amount,
            currency: withdrawals.currency,
            status: withdrawals.status,
            createdAt: withdrawals.createdAt,
          })
          .from(withdrawals)
          .where(eq(withdrawals.userId, user.id))
          .orderBy(desc(withdrawals.createdAt))
          .limit(100),
    filter === "withdrawals" || isDemoWallet
      ? Promise.resolve([])
      : db
          .select({
            id: walletTransactions.id,
            amount: walletTransactions.amount,
            metadata: walletTransactions.metadata,
            createdAt: walletTransactions.createdAt,
          })
          .from(walletTransactions)
          .where(
            and(
              eq(walletTransactions.userId, user.id),
              eq(walletTransactions.walletId, user.wallet.id),
              eq(walletTransactions.txType, "affiliate_payout")
            )
          )
          .orderBy(desc(walletTransactions.createdAt))
          .limit(100),
  ]);

  const items: UnifiedTransactionItem[] = [];

  for (const d of depRows) {
    const ch = (d.channel || "").toLowerCase();
    const norm = normalizeDepositStatus(d.status);
    items.push({
      id: `dep_${d.id}`,
      kind: "deposit",
      channel: ch,
      title: CHANNEL_TITLES[ch] || d.channel,
      subtitle: null,
      direction: "in",
      amount: roundMoney(Math.abs(parseFloat(d.amount))),
      currency: d.currency || user.wallet.currency || "TZS",
      status: norm.status,
      statusLabel: norm.statusLabel,
      createdAt: d.createdAt.toISOString(),
    });
  }

  for (const w of wdRows) {
    const ch = (w.channel || "").toLowerCase();
    const norm = normalizeWithdrawalStatus(w.status);
    items.push({
      id: `wd_${w.id}`,
      kind: "withdrawal",
      channel: ch,
      title: CHANNEL_TITLES[ch] || w.channel,
      subtitle: null,
      direction: "out",
      amount: roundMoney(Math.abs(parseFloat(w.amount))),
      currency: w.currency || user.wallet.currency || "TZS",
      status: norm.status,
      statusLabel: norm.statusLabel,
      createdAt: w.createdAt.toISOString(),
    });
  }

  for (const p of partnerRows) {
    const meta = (p.metadata ?? {}) as { targetEmail?: string };
    items.push({
      id: `prt_${p.id}`,
      kind: "partner",
      channel: "partner",
      title: "partner",
      subtitle: maskEmail(meta.targetEmail || user.email),
      direction: "in",
      amount: roundMoney(Math.abs(parseFloat(p.amount))),
      currency: user.wallet.currency || "TZS",
      status: "successful",
      statusLabel: "Successful",
      createdAt: p.createdAt.toISOString(),
    });
  }

  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return NextResponse.json({
    transactions: items.slice(0, 150),
    currency: user.wallet.currency || "TZS",
  });
}
