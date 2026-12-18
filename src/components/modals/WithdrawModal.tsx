"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn, formatMoney } from "@/lib/utils";
import type {
  EastAfricaCountryCode,
  SnippeMobileNetwork,
} from "@/lib/payments/snippe";
import {
  EastAfricaFlagSvg,
  MobileMoneyLogo,
} from "@/components/payments/MobileMoneyLogos";

interface WithdrawModalProps {
  open: boolean;
  onClose: () => void;
}

const COUNTRY_CONFIG: Array<{
  code: EastAfricaCountryCode;
  name: string;
  dial: string;
  localCurrency: "TZS" | "KES" | "UGX";
  currencyLabel: string;
  minLocal: number;
  maxLocal: number;
  stepLocal: number;
  defaultLocal: number;
  quickLocal: number[];
  flowLabel: string;
  placeholder: string;
  defaultPhone: string;
  networks: Array<{ code: SnippeMobileNetwork; short: string }>;
}> = [
  {
    code: "TZ",
    name: "Tanzania",
    dial: "+255",
    localCurrency: "TZS",
    currencyLabel: "TZS",
    minLocal: 1000,
    maxLocal: 3000000,
    stepLocal: 500,
    defaultLocal: 5000,
    quickLocal: [2000, 5000, 10000, 25000, 50000],
    flowLabel: "Instant Mobile Money Payout · TZS",
    placeholder: "0754 123 456 or +255 754 123 456",
    defaultPhone: "0754",
    networks: [
      { code: "mpesa", short: "M-Pesa TZ" },
      { code: "airtel_money", short: "Airtel TZ" },
      { code: "mixx_by_yas", short: "Mixx / Tigo" },
      { code: "halopesa", short: "HaloPesa" },
    ],
  },
  {
    code: "KE",
    name: "Kenya",
    dial: "+254",
    localCurrency: "KES",
    currencyLabel: "KSh",
    minLocal: 50,
    maxLocal: 150000,
    stepLocal: 50,
    defaultLocal: 500,
    quickLocal: [100, 250, 500, 1000, 2500],
    flowLabel: "Mobile Money Payout · Safaricom M-Pesa / Airtel KE (KSh)",
    placeholder: "0712 345 678 or +254 712 345 678",
    defaultPhone: "0712",
    networks: [
      { code: "mpesa_ke", short: "Safaricom M-Pesa" },
      { code: "airtel_money_ke", short: "Airtel Money KE" },
    ],
  },
  {
    code: "UG",
    name: "Uganda",
    dial: "+256",
    localCurrency: "UGX",
    currencyLabel: "UGX",
    minLocal: 1500,
    maxLocal: 4200000,
    stepLocal: 500,
    defaultLocal: 10000,
    quickLocal: [3000, 10000, 25000, 50000, 100000],
    flowLabel: "Mobile Money Payout · MTN MoMo / Airtel UG (UGX)",
    placeholder: "0772 123 456 or +256 772 123 456",
    defaultPhone: "0772",
    networks: [
      { code: "mtn_momo_ug", short: "MTN MoMo" },
      { code: "airtel_money_ug", short: "Airtel Money UG" },
    ],
  },
];

function detectNetwork(raw: string, country: EastAfricaCountryCode): SnippeMobileNetwork | null {
  const digits = raw.replace(/[^0-9]/g, "");
  let prefix = "";
  const dial = country === "KE" ? "254" : country === "UG" ? "256" : "255";
  if (digits.startsWith(dial) && digits.length >= 5) prefix = digits.slice(3, 5);
  else if (digits.startsWith("0") && digits.length >= 3) prefix = digits.slice(1, 3);
  else if (digits.length >= 2) prefix = digits.slice(0, 2);

  if (country === "TZ") {
    if (["74", "75", "76"].includes(prefix)) return "mpesa";
    if (["68", "69", "78", "79"].includes(prefix)) return "airtel_money";
    if (["65", "67", "71", "77"].includes(prefix)) return "mixx_by_yas";
    if (["61", "62"].includes(prefix)) return "halopesa";
    return null;
  }
  if (country === "KE") {
    if (["73", "75", "78", "10"].includes(prefix)) return "airtel_money_ke";
    if (["70", "71", "72", "74", "79", "11"].includes(prefix)) return "mpesa_ke";
    return null;
  }
  if (["70", "74", "75"].includes(prefix)) return "airtel_money_ug";
  if (["76", "77", "78", "39"].includes(prefix)) return "mtn_momo_ug";
  return null;
}

interface ActiveWithdrawal {
  withdrawalId: number;
  providerReference: string | null;
  status: string;
  amount: number;
  currency: string;
  message: string;
}

interface WithdrawalHistoryItem {
  id: number;
  channel: string;
  phoneNumber: string;
  amount: number;
  currency: string;
  status: string;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
}

export function WithdrawModal({ open, onClose }: WithdrawModalProps) {
  const { user, refreshUser } = useAuth();
  const country: EastAfricaCountryCode =
    user?.profile.countryCode === "KE"
      ? "KE"
      : user?.profile.countryCode === "UG"
      ? "UG"
      : "TZ";
  const countryCfg = COUNTRY_CONFIG.find((c) => c.code === country) || COUNTRY_CONFIG[0];

  const [network, setNetwork] = useState<SnippeMobileNetwork>(countryCfg.networks[0].code);
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState(countryCfg.defaultPhone);
  const [amount, setAmount] = useState<number>(countryCfg.minLocal);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [activeWd, setActiveWd] = useState<ActiveWithdrawal | null>(null);
  const [history, setHistory] = useState<WithdrawalHistoryItem[]>([]);

  useEffect(() => {
    if (!open || !user) return;
    setError(null);
    setStatusNote(null);
    const initialPhone = user.profile.phone || countryCfg.defaultPhone;
    const detected = detectNetwork(initialPhone, country);
    setNetwork(detected || countryCfg.networks[0].code);
    setPhone(initialPhone);
    setRecipientName(user.profile.fullName || user.username || "");
    const maxAvail = Math.floor(user.wallet.balance);
    setAmount(
      maxAvail >= countryCfg.minLocal
        ? Math.min(countryCfg.defaultLocal, maxAvail)
        : countryCfg.minLocal
    );

    fetch("/api/wallet/snippe/withdraw", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { updatedCount?: number; withdrawals?: WithdrawalHistoryItem[] } | null) => {
        if (data?.withdrawals) setHistory(data.withdrawals.slice(0, 4));
        if (data?.updatedCount && data.updatedCount > 0) {
          await refreshUser();
        }
      })
      .catch(() => {});
  }, [open, country, countryCfg, user, refreshUser]);

  // Auto-poll pending/processing withdrawal status every 4 seconds
  useEffect(() => {
    if (!open || !activeWd || !["pending", "processing"].includes(activeWd.status)) return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/wallet/snippe/withdraw/verify?withdrawalId=${activeWd.withdrawalId}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data.status === "completed") {
          setActiveWd((prev) => (prev ? { ...prev, status: "completed" } : null));
          setStatusNote("Withdrawal completed! Funds have been sent to your Mobile Money wallet.");
          await refreshUser();
        } else if (data.status === "failed" || data.status === "reversed") {
          setActiveWd((prev) => (prev ? { ...prev, status: data.status } : null));
          setError(`Withdrawal ${data.status}. Your balance has been refunded.`);
          await refreshUser();
        }
      } catch {
        // ignore transient errors
      }
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [open, activeWd, refreshUser]);

  if (!open || !user) return null;

  const isDemoAccount = user.wallet.walletType === "demo";
  const availableBalance = user.wallet.balance;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusNote(null);
    setActiveWd(null);

    if (isDemoAccount) {
      setError("Withdrawals are only available on real accounts, not demo accounts.");
      return;
    }
    if (amount > availableBalance) {
      setError(
        `Insufficient balance. Available: ${formatMoney(availableBalance, countryCfg.localCurrency)}.`
      );
      return;
    }
    if (amount < countryCfg.minLocal) {
      setError(
        `Minimum withdrawal is ${formatMoney(countryCfg.minLocal, countryCfg.localCurrency)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/wallet/snippe/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: phone.trim(),
          recipientName: recipientName.trim(),
          amount,
          network,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not process withdrawal.");
        await refreshUser();
        return;
      }
      const wd = data.withdrawal as ActiveWithdrawal;
      setActiveWd(wd);
      setStatusNote(wd.message);
      await refreshUser();
      const histRes = await fetch("/api/wallet/snippe/withdraw", { cache: "no-store" });
      if (histRes.ok) {
        const histJson = await histRes.json();
        if (histJson.withdrawals) setHistory(histJson.withdrawals.slice(0, 4));
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify() {
    if (!activeWd) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet/snippe/withdraw/verify?withdrawalId=${activeWd.withdrawalId}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not verify withdrawal status.");
        return;
      }
      setActiveWd((prev) => (prev ? { ...prev, status: data.status } : null));
      if (data.status === "completed") {
        await refreshUser();
        setStatusNote("Withdrawal completed! Funds have been sent to your Mobile Money wallet.");
      } else if (data.status === "failed" || data.status === "reversed") {
        await refreshUser();
        setError(`Withdrawal ${data.status}. Your balance has been automatically refunded.`);
      } else {
        setStatusNote(`Status is currently "${data.status}". Please check again shortly.`);
      }
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-[430px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B2331] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1ED760]/15 text-[#1ED760]">
              <ArrowDownToLine className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white">Withdraw</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1ED760]/15 px-2 py-0.5 text-[9px] font-black text-[#1ED760]">
                  <ShieldCheck className="h-3 w-3" /> INSTANT
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-[#8EA8B8]">
                {countryCfg.name} Mobile Money · {countryCfg.currencyLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdraw modal"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#153547] hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {isDemoAccount && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
              Demo accounts use virtual demo credits and cannot withdraw real funds. Register a real
              account to deposit and withdraw via Mobile Money.
            </div>
          )}

          {/* Registered Country Badge */}
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#071822] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <EastAfricaFlagSvg country={countryCfg.code} className="h-4 w-6" />
              <div>
                <p className="text-xs font-extrabold text-white">{countryCfg.name}</p>
                <p className="text-[10.5px] font-medium text-[#7F9CAC]">{countryCfg.flowLabel}</p>
              </div>
            </div>
            <span className="rounded-lg bg-[#13354A] px-2.5 py-1 text-[11px] font-black text-[#1ED760]">
              {countryCfg.currencyLabel}
            </span>
          </div>

          {/* Mobile Money Network Selector */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold tracking-wide text-[#9AB4C3] uppercase">
              Mobile Money Network
            </label>
            <div className="grid grid-cols-2 gap-2">
              {countryCfg.networks.map((net) => {
                const active = network === net.code;
                return (
                  <button
                    key={net.code}
                    type="button"
                    onClick={() => setNetwork(net.code)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border p-2 text-left transition",
                      active
                        ? "border-[#1ED760] bg-[#13354A] text-white shadow-[0_0_0_1px_rgba(30,215,96,0.4)]"
                        : "border-white/[0.07] bg-[#0F2A3A] text-[#B6CCD9] hover:border-white/20 hover:text-white"
                    )}
                  >
                    <MobileMoneyLogo network={net.code} />
                    <span className="truncate text-xs font-extrabold">{net.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipient Full Name */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold tracking-wide text-[#9AB4C3] uppercase">
              Account Holder Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
              <input
                type="text"
                required
                minLength={2}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Full name registered on Mobile Money"
                className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-3.5 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none focus:border-[#1ED760]"
              />
            </div>
          </div>

          {/* Phone Number */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold tracking-wide text-[#9AB4C3] uppercase">
              {countryCfg.name} Mobile Number ({countryCfg.dial})
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  const val = e.target.value;
                  setPhone(val);
                  const detected = detectNetwork(val, country);
                  if (detected) setNetwork(detected);
                }}
                placeholder={countryCfg.placeholder}
                className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-3.5 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none focus:border-[#1ED760]"
              />
            </div>
          </div>

          {/* Amount Input & MAX / Quick Chips */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[11px] font-bold tracking-wide text-[#9AB4C3] uppercase">
                Amount ({countryCfg.currencyLabel})
              </label>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#7F9CAC]">
                <span>
                  Bal:{" "}
                  <strong className="text-white">
                    {formatMoney(availableBalance, user.wallet.currency)}
                  </strong>
                </span>
                {availableBalance >= countryCfg.minLocal && !isDemoAccount && (
                  <button
                    type="button"
                    onClick={() => setAmount(Math.floor(availableBalance))}
                    className="rounded bg-[#1ED760]/15 px-1.5 py-0.5 text-[10px] font-black text-[#1ED760] hover:bg-[#1ED760]/25"
                  >
                    MAX
                  </button>
                )}
              </div>
            </div>

            <input
              type="number"
              min={countryCfg.minLocal}
              max={countryCfg.maxLocal}
              step={countryCfg.stepLocal}
              required
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-xl border border-white/10 bg-[#081A25] px-3.5 py-3 text-sm font-black text-white tabular-nums outline-none focus:border-[#1ED760]"
            />

            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {countryCfg.quickLocal.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  className={cn(
                    "rounded-lg py-1.5 text-[10.5px] font-extrabold tabular-nums transition",
                    amount === val
                      ? "bg-[#1ED760] text-[#071822]"
                      : "bg-[#123041] text-[#9AB4C3] hover:bg-[#193F55] hover:text-white"
                  )}
                >
                  {val >= 1000 ? `${val / 1000}k` : val}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3 py-2 text-xs font-semibold text-[#FF7A9A]">
              {error}
            </div>
          )}

          {statusNote && (
            <div className="space-y-2.5 rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 p-3 text-xs text-[#A7F3D0]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1ED760]" />
                <div>
                  <p className="font-bold text-white">{statusNote}</p>
                  {activeWd?.providerReference && (
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#8EA8B8]">
                      Ref: {activeWd.providerReference}
                    </p>
                  )}
                </div>
              </div>

              {activeWd && ["pending", "processing"].includes(activeWd.status) && (
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleVerify}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#13354A] py-2 text-[11px] font-extrabold text-white transition hover:bg-[#1A455F] disabled:opacity-60"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", verifying && "animate-spin")} />
                  {verifying ? "Checking Status..." : "Check Withdrawal Status"}
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || isDemoAccount || availableBalance < countryCfg.minLocal}
            className="w-full rounded-xl bg-[#1ED760] py-3.5 text-sm font-black text-[#071822] shadow-[0_6px_22px_rgba(30,215,96,0.35)] transition hover:bg-[#2CE46E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? "Processing Withdrawal..."
              : `Withdraw ${formatMoney(amount, countryCfg.localCurrency)}`}
          </button>

          {history.length > 0 && (
            <div className="border-t border-white/[0.07] pt-3">
              <p className="mb-2 text-[10.5px] font-bold tracking-wide text-[#8EA8B8] uppercase">
                Recent Withdrawals
              </p>
              <div className="space-y-1.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl bg-[#071822] px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-white tabular-nums">
                        {formatMoney(item.amount, item.currency)}
                      </p>
                      <p className="truncate text-[10px] text-[#7F9CAC]">
                        {item.phoneNumber}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10px] font-black uppercase",
                        item.status === "completed"
                          ? "bg-[#1ED760]/15 text-[#1ED760]"
                          : item.status === "failed" || item.status === "reversed"
                          ? "bg-[#FF3B6B]/15 text-[#FF7A9A]"
                          : "bg-amber-400/15 text-amber-300"
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
