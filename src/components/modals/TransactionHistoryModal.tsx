"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Clock, Wallet, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { MobileMoneyCardLogo } from "@/components/payments/MobileMoneyLogos";
import type { SnippeMobileNetwork } from "@/lib/payments/snippe";
import { cn, formatMoney } from "@/lib/utils";

interface TransactionHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

type HistoryTab = "all" | "deposits" | "withdrawals";

interface TransactionItem {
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

const KNOWN_MOBILE_CHANNELS = new Set<string>([
  "mixx_by_yas",
  "mpesa",
  "airtel_money",
  "halopesa",
  "mpesa_ke",
  "airtel_money_ke",
  "mtn_momo_ug",
  "airtel_money_ug",
]);

function formatTxDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Dar_es_Salaam",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function formatTxTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

/**
 * Exact 1win Transaction History modal (mobile bottom-sheet + desktop centered dialog):
 * - Header: "Transaction history" + close button
 * - 3-tab segmented switcher: All | Deposits | Withdrawals (white ring on active tab)
 * - Empty state: "No transactions", subtitle, blue "Deposit" button
 * - Populated rows: provider logo / blue partner wallet icon, title, optional masked email,
 *   compact status indicator + label, right-aligned signed amount + date + time.
 */
export function TransactionHistoryModal({
  open,
  onClose,
}: TransactionHistoryModalProps) {
  const { user } = useAuth();
  const { openDepositModal } = useModal();
  const [tab, setTab] = useState<HistoryTab>("all");
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTransactions = useCallback(async (selectedTab: HistoryTab) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/wallet/transactions?filter=${selectedTab}`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) {
        setItems([]);
        return;
      }
      const data = (await res.json()) as { transactions?: TransactionItem[] };
      setItems(Array.isArray(data.transactions) ? data.transactions : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !user) return;
    void loadTransactions(tab);
  }, [open, user, tab, loadTransactions]);

  useEffect(() => {
    if (!open) setTab("all");
  }, [open]);

  if (!open || !user) return null;

  const tabs: Array<{ id: HistoryTab; label: string }> = [
    { id: "all", label: "All" },
    { id: "deposits", label: "Deposits" },
    { id: "withdrawals", label: "Withdrawals" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] min-h-[580px] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-white/[0.08] bg-[#0A1E2B] px-5 pt-4 pb-6 shadow-2xl sm:min-h-[650px] sm:max-w-[420px] sm:rounded-2xl sm:border">
        {/* Top Close Row */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction history"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Title */}
        <h2 className="text-[26px] font-bold tracking-tight text-white">
          Transaction history
        </h2>

        {/* Segmented Tabs: All | Deposits | Withdrawals */}
        <div className="mt-4 grid grid-cols-3 rounded-xl bg-[#0D2535] p-0.5 ring-1 ring-white/[0.04]">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "h-[38px] rounded-[10px] text-[13.5px] font-semibold transition cursor-pointer",
                  active
                    ? "bg-[#173B50] text-white ring-1 ring-white/90"
                    : "text-[#C5D8E4] hover:text-white"
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content Area */}
        <div className="mt-4 flex flex-1 flex-col overflow-y-auto pr-0.5">
          {loading ? (
            <div className="space-y-3 pt-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 py-3 border-b border-white/[0.05]"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-[#153548]" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-24 animate-pulse rounded bg-[#153548]" />
                      <div className="h-2.5 w-16 animate-pulse rounded bg-[#122E3E]" />
                    </div>
                  </div>
                  <div className="space-y-1.5 text-right">
                    <div className="ml-auto h-3.5 w-20 animate-pulse rounded bg-[#153548]" />
                    <div className="ml-auto h-2.5 w-14 animate-pulse rounded bg-[#122E3E]" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            /* Exact 1win Empty State */
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <h3 className="text-[22px] font-bold tracking-tight text-white">
                No transactions
              </h3>
              <p className="mt-2 max-w-[270px] text-[14px] leading-snug text-[#9AB4C3]">
                {tab === "withdrawals"
                  ? "You have not made any withdrawals yet"
                  : "Deposit into your account to track your payment history"}
              </p>
              <button
                type="button"
                onClick={() => openDepositModal()}
                className="mt-6 flex h-[44px] min-w-[144px] items-center justify-center rounded-xl bg-[#0075FF] px-8 text-[14.5px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.98] cursor-pointer"
              >
                Deposit
              </button>
            </div>
          ) : (
            /* Populated Transaction Rows (matching video) */
            <div className="divide-y divide-white/[0.06]">
              {items.map((tx) => {
                const isPartner = tx.kind === "partner";
                const isMobileLogo = KNOWN_MOBILE_CHANNELS.has(tx.channel);
                const sign = tx.direction === "in" ? "+" : "-";

                return (
                  <div
                    key={tx.id}
                    className="flex items-start justify-between gap-3 py-3.5"
                  >
                    {/* Left Icon + Details */}
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center">
                        {isPartner ? (
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0075FF] text-white">
                            <Wallet className="h-4 w-4 fill-white/15" />
                          </div>
                        ) : isMobileLogo ? (
                          <MobileMoneyCardLogo
                            network={tx.channel as SnippeMobileNetwork}
                            className="h-6 w-auto max-w-[34px] object-contain"
                          />
                        ) : (
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#163B50] text-[#9AB4C3]">
                            <Wallet className="h-4 w-4" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-bold leading-tight text-white">
                          {tx.title}
                        </p>

                        {tx.subtitle && (
                          <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#7F9CAC]">
                            {tx.subtitle}
                          </p>
                        )}

                        <div className="mt-1 flex items-center gap-1.5">
                          {tx.status === "successful" ? (
                            <>
                              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#1ED760] text-[#081922]">
                                <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                              </span>
                              <span className="text-[12.5px] font-medium text-[#C5D8E4]">
                                {tx.statusLabel}
                              </span>
                            </>
                          ) : tx.status === "pending" ||
                            tx.status === "pending_approval" ? (
                            <>
                              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
                                <Clock className="h-2.5 w-2.5 stroke-[2.5]" />
                              </span>
                              <span className="text-[12.5px] font-medium text-amber-300">
                                {tx.statusLabel}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#FF3B6B] text-white">
                                <X className="h-2.5 w-2.5 stroke-[3.5]" />
                              </span>
                              <span className="text-[12.5px] font-medium text-[#FF7A9A]">
                                {tx.statusLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right Amount + Date + Time */}
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-[15px] font-bold leading-tight text-white">
                        {sign}
                        {formatMoney(tx.amount, tx.currency)}
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium text-[#7F9CAC]">
                        {formatTxDate(tx.createdAt)}
                      </p>
                      <p className="text-[12px] font-medium text-[#7F9CAC]">
                        {formatTxTime(tx.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
