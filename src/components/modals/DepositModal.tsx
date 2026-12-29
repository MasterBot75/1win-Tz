"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Coins,
  ExternalLink,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn, formatMoney, sanitizeEastAfricaLocalPhone } from "@/lib/utils";
import type {
  EastAfricaCountryCode,
  SnippeMobileNetwork,
  SnippeRuntimeStatus,
} from "@/lib/payments/snippe";
import {
  EastAfricaFlagSvg,
  MobileMoneyCardLogo,
} from "@/components/payments/MobileMoneyLogos";

interface DepositModalProps {
  open: boolean;
  onClose: () => void;
}

const COUNTRY_CONFIG: Array<{
  code: EastAfricaCountryCode;
  name: string;
  dial: string;
  localCurrency: "TZS" | "KES" | "UGX";
  coinBadge: string;
  coinBg: string;
  coinText: string;
  currencyFullName: string;
  currencyLabel: string;
  approxPerTzs: number;
  minLocal: number;
  maxLocal: number;
  defaultLocal: number;
  quickLocal: number[];
  placeholder: string;
  networks: Array<{ code: SnippeMobileNetwork; title: string; fast?: boolean }>;
}> = [
  {
    code: "TZ",
    name: "Tanzania",
    dial: "+255",
    localCurrency: "TZS",
    coinBadge: "TSh",
    coinBg: "bg-[#FACC15]",
    coinText: "text-[#081922]",
    currencyFullName: "Tanzanian shilling",
    currencyLabel: "TZS",
    approxPerTzs: 1,
    minLocal: 1000,
    maxLocal: 3000000,
    defaultLocal: 7000,
    quickLocal: [5500, 10000, 30000, 40000],
    placeholder: "000 000 000",
    networks: [
      { code: "mpesa", title: "Vodacom M-Pesa", fast: true },
      { code: "mixx_by_yas", title: "Mixx by Yas", fast: true },
      { code: "airtel_money", title: "Airtel", fast: true },
      { code: "halopesa", title: "HaloPesa", fast: true },
    ],
  },
  {
    code: "KE",
    name: "Kenya",
    dial: "+254",
    localCurrency: "KES",
    coinBadge: "KSh",
    coinBg: "bg-[#22C55E]",
    coinText: "text-[#041B0E]",
    currencyFullName: "Kenyan shilling",
    currencyLabel: "KSh",
    approxPerTzs: 0.05,
    minLocal: 50,
    maxLocal: 150000,
    defaultLocal: 500,
    quickLocal: [250, 500, 1500, 2000],
    placeholder: "700 000 000",
    networks: [
      { code: "mpesa_ke", title: "Safaricom M-Pesa", fast: true },
      { code: "airtel_money_ke", title: "Airtel Money", fast: true },
    ],
  },
  {
    code: "UG",
    name: "Uganda",
    dial: "+256",
    localCurrency: "UGX",
    coinBadge: "USh",
    coinBg: "bg-[#F59E0B]",
    coinText: "text-[#1E1302]",
    currencyFullName: "Ugandan shilling",
    currencyLabel: "UGX",
    approxPerTzs: 1.42,
    minLocal: 1500,
    maxLocal: 4200000,
    defaultLocal: 10000,
    quickLocal: [10000, 25000, 50000, 100000],
    placeholder: "700 000 000",
    networks: [
      { code: "mtn_momo_ug", title: "MTN MoMo", fast: true },
      { code: "airtel_money_ug", title: "Airtel Money", fast: true },
    ],
  },
];

interface PendingSnippeResult {
  intentId: number;
  providerReference: string | null;
  flow: "direct_ussd" | "hosted_checkout";
  checkoutUrl?: string | null;
  status: string;
  amount: number;
  message: string;
}

/**
 * 2-Step Native 1win Deposit Sheet (identical on mobile bottom-sheet & desktop modal):
 *  - Step 1: Fiat | Crypto toggle, Registered Country Currency pill, 2-col FAST Mobile Money cards
 *  - Step 2: < Back + Selected Method header, Phone input (+255 / +254 / +256), Amount box, quick pills & Deposit CTA
 */
export function DepositModal({ open, onClose }: DepositModalProps) {
  const { user, refreshUser } = useAuth();
  const [snippeStatus, setSnippeStatus] = useState<SnippeRuntimeStatus | null>(null);
  const activeWalletCurrency = (user?.wallet.currency || "TZS").toUpperCase();
  const country: EastAfricaCountryCode =
    activeWalletCurrency === "KES"
      ? "KE"
      : activeWalletCurrency === "UGX"
      ? "UG"
      : "TZ";
  const countryCfg = COUNTRY_CONFIG.find((c) => c.code === country) || COUNTRY_CONFIG[0];

  const [tab, setTab] = useState<"fiat" | "crypto">("fiat");
  const [selectedNetwork, setSelectedNetwork] = useState<SnippeMobileNetwork | null>(null);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [currencySearch, setCurrencySearch] = useState("");
  const [switchingCurrency, setSwitchingCurrency] = useState<string | null>(null);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [amountInput, setAmountInput] = useState<string>(String(countryCfg.defaultLocal));
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingTx, setPendingTx] = useState<PendingSnippeResult | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  // Only reset form state when the modal freshly opens (NOT when refreshUser() updates balance!)
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setTab("fiat");
    setSelectedNetwork(null);
    setCurrencySheetOpen(false);
    setCurrencySearch("");
    setError(null);
    setStatusNote(null);
    setPendingTx(null);
    setPhoneLocal("");
    setAmountInput(String(countryCfg.defaultLocal));

    fetch("/api/wallet/snippe/status", { cache: "no-store", credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { snippe?: SnippeRuntimeStatus; creditedCount?: number } | null) => {
        if (data?.snippe) setSnippeStatus(data.snippe);
        if (data?.creditedCount && data.creditedCount > 0) {
          await refreshUser();
          setStatusNote("Pending Mobile Money deposit confirmed and credited to your balance!");
        }
      })
      .catch(() => {});
  }, [open, countryCfg, refreshUser]);

  // Auto-poll pending deposit status every 4s until confirmed or failed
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
          setStatusNote(null);
          setError(
            data.failureReason
              ? `Deposit failed: ${data.failureReason}`
              : `Deposit status: ${data.status}. Please try again.`
          );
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
  const isDemoAccount = user.wallet.walletType === "demo" && !user.isPartnerDemo;
  const activeNetCfg = countryCfg.networks.find((n) => n.code === selectedNetwork) || null;
  const numericAmount = Number(amountInput.replace(/[^0-9.]/g, "")) || 0;

  const filteredCurrencies = COUNTRY_CONFIG.filter((c) => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.currencyFullName.toLowerCase().includes(q) ||
      c.localCurrency.toLowerCase().includes(q) ||
      c.currencyLabel.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q)
    );
  });

  async function handleSelectCurrency(targetCurrency: "TZS" | "KES" | "UGX") {
    if (targetCurrency === countryCfg.localCurrency) {
      setCurrencySheetOpen(false);
      return;
    }
    setSwitchingCurrency(targetCurrency);
    try {
      const res = await fetch("/api/wallet/switch", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currency: targetCurrency }),
      });
      if (res.ok) {
        const nextCfg = COUNTRY_CONFIG.find((c) => c.localCurrency === targetCurrency) || COUNTRY_CONFIG[0];
        setSelectedNetwork(null);
        setAmountInput(String(nextCfg.defaultLocal));
        setError(null);
        setStatusNote(null);
        setPendingTx(null);
        await refreshUser();
      }
    } finally {
      setSwitchingCurrency(null);
      setCurrencySheetOpen(false);
      setCurrencySearch("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNetwork) return;
    setError(null);
    setStatusNote(null);
    setPendingTx(null);

    if (numericAmount < countryCfg.minLocal || numericAmount > countryCfg.maxLocal) {
      setError(
        `Amount must be between ${formatMoney(countryCfg.minLocal, countryCfg.localCurrency)} and ${formatMoney(countryCfg.maxLocal, countryCfg.localCurrency)}.`
      );
      return;
    }

    const cleanDigits = phoneLocal.replace(/[^0-9]/g, "").replace(/^0+/, "");
    if (cleanDigits.length < 9) {
      setError(`Enter a valid ${countryCfg.name} mobile number.`);
      return;
    }
    const fullPhone = cleanDigits.startsWith(countryCfg.dial.slice(1))
      ? `+${cleanDigits}`
      : `${countryCfg.dial}${cleanDigits}`;

    setSubmitting(true);
    try {
      const amountInTzs = Math.max(1000, Math.round(numericAmount / countryCfg.approxPerTzs));

      if (isLiveReady || !isDemoAccount) {
        const res = await fetch("/api/wallet/snippe/deposit", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            country,
            phoneNumber: fullPhone,
            amount: amountInTzs,
            network: selectedNetwork,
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
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: amountInTzs }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not add virtual demo credits.");
          return;
        }
        await refreshUser();
        setStatusNote(
          `+${formatMoney(numericAmount, countryCfg.localCurrency)} demo credits added.`
        );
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
          `Deposit confirmed! ${formatMoney(numericAmount, countryCfg.localCurrency)} has been credited to your account.`
        );
      } else if (["failed", "cancelled", "voided", "expired"].includes(data.status)) {
        setStatusNote(null);
        setError(
          data.failureReason
            ? `Deposit failed: ${data.failureReason}`
            : `Deposit status: ${data.status}. Please try again.`
        );
      } else {
        setStatusNote(
          `Status is still "${data.status}". Complete the prompt on your phone, then check again.`
        );
      }
    } finally {
      setVerifying(false);
    }
  }

  const FiatCryptoToggle = (
    <div className="grid grid-cols-2 rounded-xl bg-[#06151E] p-1">
      <button
        type="button"
        onClick={() => setTab("fiat")}
        className={cn(
          "h-10 rounded-[10px] text-[14px] font-bold transition",
          tab === "fiat"
            ? "bg-[#1A4B63] text-white shadow-xs"
            : "text-[#C5D8E4] hover:text-white"
        )}
      >
        Fiat
      </button>
      <button
        type="button"
        onClick={() => setTab("crypto")}
        className={cn(
          "h-10 rounded-[10px] text-[14px] font-bold transition",
          tab === "crypto"
            ? "bg-[#1A4B63] text-white shadow-xs"
            : "text-[#C5D8E4] hover:text-white"
        )}
      >
        Crypto
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[93vh] min-h-[88vh] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-white/10 bg-[#0A1E2B] px-5 pt-5 pb-8 shadow-2xl sm:min-h-[540px] sm:max-w-[490px] sm:rounded-2xl sm:border sm:p-6">
        {/* Top Header */}
        <div className="mb-4 flex items-center justify-between">
          {selectedNetwork ? (
            <button
              type="button"
              onClick={() => {
                setSelectedNetwork(null);
                setError(null);
                setPendingTx(null);
                setStatusNote(null);
              }}
              className="inline-flex items-center gap-1.5 text-[15px] font-bold text-white transition hover:text-[#38BDF8]"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>Back</span>
            </button>
          ) : (
            <h2 className="text-[22px] font-bold tracking-tight text-white">Deposit</h2>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close deposit modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {!selectedNetwork ? (
            /* ================= STEP 1: PAYMENT METHOD PICKER ================= */
            <div className="space-y-4">
              {FiatCryptoToggle}

              {tab === "crypto" ? (
                <div className="rounded-2xl border border-white/10 bg-[#0E2736] p-6 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1A4B63]/50 text-[#38BDF8]">
                    <Coins className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-bold text-white">Crypto Deposits Coming Soon</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#8EA8B8]">
                    USDT (TRC-20 / ERC-20) and BTC deposits are being enabled for{" "}
                    {countryCfg.name}. Use instant Mobile Money under <strong>Fiat</strong> in the
                    meantime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("fiat")}
                    className="mt-4 rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1A88FF]"
                  >
                    Switch to Fiat
                  </button>
                </div>
              ) : (
                <>
                  {/* Clickable Currency Selector Pill — Opens Currency Bottom Sheet (TZS / KSh / UGX) */}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrencySearch("");
                      setCurrencySheetOpen(true);
                    }}
                    className="flex h-[50px] w-full items-center justify-between rounded-xl bg-[#163648] px-3.5 text-left ring-1 ring-white/[0.06] transition hover:bg-[#1B4257]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9.5px] font-black",
                          countryCfg.coinBg,
                          countryCfg.coinText
                        )}
                      >
                        {countryCfg.coinBadge}
                      </span>
                      <span className="text-[14.5px] font-semibold text-white">
                        {countryCfg.currencyFullName}
                      </span>
                    </div>
                    <ChevronDown className="h-4.5 w-4.5 text-[#9AB4C3]" />
                  </button>

                  {statusNote && (
                    <div className="rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 px-3.5 py-2.5 text-xs font-semibold text-[#A7F3D0]">
                      {statusNote}
                    </div>
                  )}

                  {/* Clear Pre-Deposit 100% Wagering Requirement Disclosure */}
                  <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-100/90">
                    <strong className="font-bold text-amber-300">100% Wagering Policy:</strong>{" "}
                    Every deposited amount must be wagered in full (1× turnover) on sports or
                    casino before withdrawing. Cancelled or voided bets do not count.
                  </div>

                  {/* 2-Column Mobile Money FAST Cards (Strictly Registered Country) */}
                  <div className="grid grid-cols-2 gap-3">
                    {countryCfg.networks.map((net) => (
                      <button
                        key={net.code}
                        type="button"
                        onClick={() => {
                          setSelectedNetwork(net.code);
                          setError(null);
                          setStatusNote(null);
                          setPendingTx(null);
                        }}
                        className="group relative flex min-h-[104px] flex-col justify-between overflow-hidden rounded-xl border border-[#1E72BE]/75 bg-[#123142] p-3.5 text-left shadow-sm transition hover:border-[#3898FF] hover:bg-[#173D52] active:scale-[0.99]"
                      >
                        {net.fast && (
                          <span className="absolute top-0 right-0 rounded-bl-lg bg-[#0075FF] px-2.5 py-0.5 text-[10px] font-black tracking-wide text-white uppercase">
                            FAST
                          </span>
                        )}

                        <div className="pt-1">
                          <MobileMoneyCardLogo network={net.code} className="h-8 max-w-full" />
                        </div>

                        <p className="mt-2.5 text-[13.5px] font-semibold text-white">
                          {net.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            /* ================= STEP 2: SELECTED METHOD DEPOSIT FORM ================= */
            <div className="space-y-4">
              {/* Selected Payment Brand Title Row (Exact Match to Screenshot 2) */}
              <div className="flex items-center gap-3 py-1">
                <MobileMoneyCardLogo network={selectedNetwork} className="h-9 w-auto" />
                <h3 className="text-[20px] font-bold tracking-tight text-white">
                  {activeNetCfg?.title}
                </h3>
              </div>

              {FiatCryptoToggle}

              {tab === "crypto" ? (
                <div className="rounded-2xl border border-white/10 bg-[#0E2736] p-6 text-center">
                  <p className="text-sm font-bold text-white">Crypto Deposits Coming Soon</p>
                  <p className="mt-1 text-xs text-[#8EA8B8]">
                    Switch back to <strong>Fiat</strong> to deposit via {activeNetCfg?.title}.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Phone Input with Round Flag + Chevron + Divider + Bold Dial Code */}
                  <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                    <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/10 px-3.5">
                      <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/20">
                        <EastAfricaFlagSvg country={countryCfg.code} className="h-5 w-7 rounded-none ring-0" />
                      </span>
                      <ChevronDown className="h-4 w-4 text-[#9AB4C3]" />
                    </div>
                    <span className="pl-3.5 text-[15px] font-semibold text-white select-none">
                      {countryCfg.dial}
                    </span>
                    <input
                      type="tel"
                      name="deposit-mobile-number"
                      inputMode="numeric"
                      maxLength={9}
                      required
                      autoComplete="off"
                      value={phoneLocal}
                      onChange={(e) =>
                        setPhoneLocal(
                          sanitizeEastAfricaLocalPhone(e.target.value, countryCfg.dial)
                        )
                      }
                      onPaste={(e) => {
                        e.preventDefault();
                        setPhoneLocal(
                          sanitizeEastAfricaLocalPhone(
                            e.clipboardData.getData("text"),
                            countryCfg.dial
                          )
                        );
                      }}
                      placeholder={countryCfg.placeholder}
                      className="h-full w-full bg-transparent pr-3.5 pl-2 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                    />
                  </div>

                  {/* Floating-Label Amount Box + Range Helper */}
                  <div>
                    <div className="rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-3.5 py-2 transition focus-within:border-[#0075FF]">
                      <label className="block text-[11px] font-medium text-[#8FA9B9]">
                        Amount
                      </label>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="text-[15px] font-bold text-white select-none">
                          {countryCfg.currencyLabel}
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={
                            numericAmount > 0
                              ? numericAmount.toLocaleString("en-US")
                              : ""
                          }
                          onChange={(e) => {
                            const digits = e.target.value.replace(/[^0-9]/g, "");
                            setAmountInput(digits);
                          }}
                          placeholder="0"
                          className="w-full bg-transparent text-[15px] font-bold text-white tabular-nums placeholder-[#6E8B9C] outline-none"
                        />
                      </div>
                    </div>
                    <p className="mt-1.5 text-[12px] font-medium text-[#8FA9B9]">
                      from {formatMoney(countryCfg.minLocal, countryCfg.localCurrency)} to{" "}
                      {formatMoney(countryCfg.maxLocal, countryCfg.localCurrency)}
                    </p>
                  </div>

                  {/* Centered Rounded-Pill Quick Amount Buttons (Exact Screenshot 2 layout) */}
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {countryCfg.quickLocal.map((val) => {
                      const active = numericAmount === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setAmountInput(String(val))}
                          className={cn(
                            "rounded-full px-4 py-2 text-[13px] font-bold tabular-nums transition",
                            active
                              ? "bg-[#0075FF] text-white"
                              : "bg-[#163B4E] text-white hover:bg-[#1E4F69]"
                          )}
                        >
                          {countryCfg.currencyLabel} {val.toLocaleString("en-US")}
                        </button>
                      );
                    })}
                  </div>

                  {error && (
                    <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
                      {error}
                    </div>
                  )}

                  {statusNote && (
                    <div className="space-y-2.5 rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 p-3.5 text-xs text-[#A7F3D0]">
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
                          Complete Deposit
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}

                      {pendingTx && pendingTx.status === "pending" && (
                        <button
                          type="button"
                          disabled={verifying}
                          onClick={handleVerifyStatus}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#13354A] py-2 text-[11px] font-extrabold text-white transition hover:bg-[#1A455F] disabled:opacity-60"
                        >
                          <RefreshCw className={cn("h-3.5 w-3.5", verifying && "animate-spin")} />
                          {verifying ? "Checking Status..." : "Check Deposit Status"}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Pre-Deposit Wagering Notice right before confirming Deposit */}
                  <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-100/90">
                    <strong className="font-bold text-amber-300">Withdrawal Rule:</strong>{" "}
                    Deposits require <strong>100% wagering turnover</strong> (
                    {numericAmount > 0
                      ? formatMoney(numericAmount, countryCfg.localCurrency)
                      : "full deposit amount"}
                    ) before withdrawal is unlocked.
                  </div>

                  {/* Full-width Royal Blue Deposit CTA */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
                  >
                    {submitting ? "Processing..." : "Deposit"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* ================= CURRENCY PICKER OVERLAY SHEET (TZS / KSh / UGX) ================= */}
        {currencySheetOpen && (
          <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/55 backdrop-blur-[1px]">
            <div className="flex max-h-[82%] min-h-[72%] w-full flex-col rounded-t-[26px] border-t border-white/10 bg-[#0B2230] px-5 pt-5 pb-6 shadow-2xl sm:rounded-2xl">
              {/* Sheet Header */}
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[20px] font-bold tracking-tight text-white">Currency</h3>
                <button
                  type="button"
                  onClick={() => setCurrencySheetOpen(false)}
                  aria-label="Close currency selector"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Search Input */}
              <div className="mb-4 flex h-[46px] items-center gap-2.5 rounded-xl border border-[#243E4F] bg-[#081A25] px-3.5 focus-within:border-[#0075FF]">
                <Search className="h-4 w-4 shrink-0 text-[#8FA9B9]" />
                <input
                  type="text"
                  value={currencySearch}
                  onChange={(e) => setCurrencySearch(e.target.value)}
                  placeholder="Search"
                  className="h-full w-full bg-transparent text-[14.5px] font-medium text-white placeholder-[#7F98A8] outline-none"
                />
              </div>

              {/* Currency Rows (Strictly TZS / KSh / UGX) */}
              <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
                {filteredCurrencies.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#8FA9B9]">
                    No matching currency. Supported: TZS, KSh (KES), and UGX.
                  </p>
                ) : (
                  filteredCurrencies.map((c) => {
                    const isSelected = c.localCurrency === countryCfg.localCurrency;
                    return (
                      <button
                        key={c.localCurrency}
                        type="button"
                        disabled={switchingCurrency !== null}
                        onClick={() => void handleSelectCurrency(c.localCurrency)}
                        className={cn(
                          "flex w-full items-center justify-between px-1 py-3.5 text-left transition hover:bg-white/[0.04]",
                          isSelected && "bg-white/[0.03]"
                        )}
                      >
                        <div className="flex items-center gap-3.5">
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-black",
                              c.coinBg,
                              c.coinText
                            )}
                          >
                            {c.coinBadge}
                          </span>
                          <div>
                            <p className="text-[14.5px] font-bold text-white">
                              {c.currencyFullName}
                            </p>
                            <p className="text-[12px] font-medium text-[#8FA9B9]">
                              {c.localCurrency === "KES" ? "KSh · KES" : c.localCurrency}
                            </p>
                          </div>
                        </div>

                        {switchingCurrency === c.localCurrency ? (
                          <span className="text-xs font-bold text-[#38BDF8]">...</span>
                        ) : isSelected ? (
                          <Check className="h-4.5 w-4.5 text-[#0075FF]" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
