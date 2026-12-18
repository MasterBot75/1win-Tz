"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn, formatMoney } from "@/lib/utils";
import type {
  EastAfricaCountryCode,
  SnippeMobileNetwork,
  SnippeRuntimeStatus,
} from "@/lib/payments/snippe";
import {
  EastAfricaFlagSvg,
  MobileMoneyLogo,
} from "@/components/payments/MobileMoneyLogos";

interface DepositModalProps {
  open: boolean;
  onClose: () => void;
}

const COUNTRY_CONFIG: Array<{
  code: EastAfricaCountryCode;
  flag: string;
  name: string;
  dial: string;
  localCurrency: "TZS" | "KES" | "UGX";
  currencyLabel: string;
  approxPerTzs: number;
  minLocal: number;
  maxLocal: number;
  stepLocal: number;
  defaultLocal: number;
  quickLocal: number[];
  flowLabel: string;
  placeholder: string;
  defaultPhone: string;
  networks: Array<{ code: SnippeMobileNetwork; short: string; accent: string }>;
}> = [
  {
    code: "TZ",
    flag: "🇹🇿",
    name: "Tanzania",
    dial: "+255",
    localCurrency: "TZS",
    currencyLabel: "TZS",
    approxPerTzs: 1,
    minLocal: 1000,
    maxLocal: 3000000,
    stepLocal: 500,
    defaultLocal: 5000,
    quickLocal: [2000, 5000, 10000, 25000, 50000],
    flowLabel: "Instant Mobile Money · TZS",
    placeholder: "0754 123 456 or +255 754 123 456",
    defaultPhone: "0754",
    networks: [
      { code: "mpesa", short: "M-Pesa TZ", accent: "bg-[#E60000]" },
      { code: "airtel_money", short: "Airtel TZ", accent: "bg-[#ED1C24]" },
      { code: "mixx_by_yas", short: "Mixx / Tigo", accent: "bg-[#0066CC]" },
      { code: "halopesa", short: "HaloPesa", accent: "bg-[#FF6600]" },
    ],
  },
  {
    code: "KE",
    flag: "🇰🇪",
    name: "Kenya",
    dial: "+254",
    localCurrency: "KES",
    currencyLabel: "KSh",
    approxPerTzs: 0.05,
    minLocal: 50,
    maxLocal: 150000,
    stepLocal: 50,
    defaultLocal: 500,
    quickLocal: [100, 250, 500, 1000, 2500],
    flowLabel: "Mobile Money · Safaricom M-Pesa / Airtel KE (KSh)",
    placeholder: "0712 345 678 or +254 712 345 678",
    defaultPhone: "0712",
    networks: [
      { code: "mpesa_ke", short: "Safaricom M-Pesa", accent: "bg-[#16A34A]" },
      { code: "airtel_money_ke", short: "Airtel Money KE", accent: "bg-[#ED1C24]" },
    ],
  },
  {
    code: "UG",
    flag: "🇺🇬",
    name: "Uganda",
    dial: "+256",
    localCurrency: "UGX",
    currencyLabel: "UGX",
    approxPerTzs: 1.42,
    minLocal: 1500,
    maxLocal: 4200000,
    stepLocal: 500,
    defaultLocal: 10000,
    quickLocal: [3000, 10000, 25000, 50000, 100000],
    flowLabel: "Mobile Money · MTN MoMo / Airtel UG (UGX)",
    placeholder: "0772 123 456 or +256 772 123 456",
    defaultPhone: "0772",
    networks: [
      { code: "mtn_momo_ug", short: "MTN MoMo", accent: "bg-[#EAB308]" },
      { code: "airtel_money_ug", short: "Airtel Money UG", accent: "bg-[#ED1C24]" },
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

interface PendingSnippeResult {
  intentId: number;
  providerReference: string | null;
  flow: "direct_ussd" | "hosted_checkout";
  checkoutUrl?: string | null;
  status: string;
  amount: number;
  message: string;
}

export function DepositModal({ open, onClose }: DepositModalProps) {
  const { user, refreshUser } = useAuth();
  const [snippeStatus, setSnippeStatus] = useState<SnippeRuntimeStatus | null>(null);
  const country: EastAfricaCountryCode =
    user?.profile.countryCode === "KE"
      ? "KE"
      : user?.profile.countryCode === "UG"
      ? "UG"
      : "TZ";
  const countryCfg = COUNTRY_CONFIG.find((c) => c.code === country) || COUNTRY_CONFIG[0];
  const [network, setNetwork] = useState<SnippeMobileNetwork>(countryCfg.networks[0].code);
  const [phone, setPhone] = useState(countryCfg.defaultPhone);
  const [amount, setAmount] = useState<number>(countryCfg.defaultLocal);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingTx, setPendingTx] = useState<PendingSnippeResult | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStatusNote(null);
    const initialPhone = user?.profile.phone || countryCfg.defaultPhone;
    const detected = detectNetwork(initialPhone, country);
    setNetwork(detected || countryCfg.networks[0].code);
    setPhone(initialPhone);
    setAmount(countryCfg.defaultLocal);

    fetch("/api/wallet/snippe/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { snippe?: SnippeRuntimeStatus; creditedCount?: number } | null) => {
        if (data?.snippe) setSnippeStatus(data.snippe);
        if (data?.creditedCount && data.creditedCount > 0) {
          await refreshUser();
          setStatusNote("Pending Mobile Money deposit confirmed and credited to your balance!");
        }
      })
      .catch(() => {});
  }, [open, country, countryCfg, user?.profile.phone, refreshUser]);

  // Automatically poll pending deposit status every 4s until confirmed or failed
  useEffect(() => {
    if (!open || !pendingTx || pendingTx.status !== "pending") return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/wallet/snippe/verify?intentId=${pendingTx.intentId}`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data.status === "completed" || data.status === "already_completed") {
          setPendingTx((prev) => (prev ? { ...prev, status: "completed" } : null));
          await refreshUser();
          setStatusNote("Deposit confirmed and credited to your account!");
        } else if (["failed", "cancelled", "voided", "expired"].includes(data.status)) {
          setPendingTx((prev) => (prev ? { ...prev, status: data.status } : null));
          setError(`Deposit status: ${data.status}. Please try again.`);
        }
      } catch {
        // ignore transient polling errors
      }
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [open, pendingTx, refreshUser]);

  if (!open || !user) return null;

  const isLiveReady = Boolean(snippeStatus?.liveReady);
  const isDemoAccount = user.wallet.walletType === "demo";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusNote(null);
    setPendingTx(null);
    setSubmitting(true);

    try {
      const amountInTzs = Math.max(1000, Math.round(amount / countryCfg.approxPerTzs));

      if (isLiveReady || !isDemoAccount) {
        const res = await fetch("/api/wallet/snippe/deposit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            country,
            phoneNumber: phone.trim(),
            amount: amountInTzs,
            network,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not initiate deposit.");
          return;
        }
        const dep = data.deposit as PendingSnippeResult;
        setPendingTx(dep);
        setStatusNote(dep.message);
        await refreshUser();
      } else {
        const res = await fetch("/api/wallet/demo-deposit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: amountInTzs }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not add virtual demo credits.");
          return;
        }
        await refreshUser();
        setStatusNote(`+${formatMoney(amount, countryCfg.localCurrency)} demo credits added.`);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyStatus() {
    if (!pendingTx) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/snippe/verify?intentId=${pendingTx.intentId}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not check payment status.");
        return;
      }
      setPendingTx((prev) => (prev ? { ...prev, status: data.status } : null));
      if (data.status === "completed" || data.status === "already_completed") {
        await refreshUser();
        setStatusNote(
          `Deposit confirmed! ${formatMoney(amount, countryCfg.localCurrency)} has been credited to your account.`
        );
      } else if (["failed", "cancelled", "voided", "expired"].includes(data.status)) {
        setError(`Deposit status: ${data.status}. Please try again.`);
      } else {
        setStatusNote(
          `Status is still "${data.status}". Complete the prompt on your phone, then check again.`
        );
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
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0075FF]/20 text-[#38BDF8]">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white">Deposit</h2>
                {isLiveReady && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1ED760]/15 px-2 py-0.5 text-[9px] font-black text-[#1ED760]">
                    <ShieldCheck className="h-3 w-3" /> INSTANT
                  </span>
                )}
              </div>
              <p className="text-[10.5px] font-semibold text-[#8EA8B8]">
                {countryCfg.name} Mobile Money · {countryCfg.currencyLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close deposit modal"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#153547] hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Registered Account Country (locked to user's registration country) */}
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#071822] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <EastAfricaFlagSvg country={countryCfg.code} className="h-4 w-6" />
              <div>
                <p className="text-xs font-extrabold text-white">{countryCfg.name}</p>
                <p className="text-[10.5px] font-medium text-[#7F9CAC]">
                  {countryCfg.flowLabel}
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-[#13354A] px-2.5 py-1 text-[11px] font-black text-[#38BDF8]">
              {countryCfg.currencyLabel}
            </span>
          </div>

          {/* Country Mobile Money Network Selector */}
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
                        ? "border-[#0075FF] bg-[#13354A] text-white shadow-[0_0_0_1px_rgba(0,117,255,0.45)]"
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

          {/* Phone Number Input */}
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
                className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-3.5 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
              />
            </div>
          </div>

          {/* Amount Input & Quick Local Currency Chips */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[11px] font-bold tracking-wide text-[#9AB4C3] uppercase">
                Amount ({countryCfg.currencyLabel})
              </label>
              <span className="text-[11px] font-semibold text-[#7F9CAC]">
                Bal: <strong className="text-white">{formatMoney(user.wallet.balance, user.wallet.currency)}</strong>
              </span>
            </div>

            <input
              type="number"
              min={countryCfg.minLocal}
              max={countryCfg.maxLocal}
              step={countryCfg.stepLocal}
              required
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-xl border border-white/10 bg-[#081A25] px-3.5 py-3 text-sm font-black text-white tabular-nums outline-none focus:border-[#0075FF]"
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
                      ? "bg-[#0075FF] text-white"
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
                  {pendingTx?.providerReference && (
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#8EA8B8]">
                      Ref: {pendingTx.providerReference}
                    </p>
                  )}
                </div>
              </div>

              {pendingTx?.checkoutUrl && (
                <a
                  href={pendingTx.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0075FF] py-2.5 text-xs font-black text-white hover:bg-[#1A88FF]"
                >
                  <span>Complete Deposit</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {pendingTx && pendingTx.status !== "completed" && (
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => void handleVerifyStatus()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#163A4E] py-2 text-xs font-extrabold text-white transition hover:bg-[#1F4E68] disabled:opacity-60"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", verifying && "animate-spin")} />
                  <span>{verifying ? "Checking status..." : "Check Deposit Status"}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || amount < countryCfg.minLocal}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] py-3 text-sm font-black text-white shadow-[0_6px_22px_rgba(0,117,255,0.45)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
          >
            {submitting
              ? "Processing deposit..."
              : `Deposit ${formatMoney(amount, countryCfg.localCurrency)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
