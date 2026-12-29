"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  CreditCard,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn, formatMoney, sanitizeEastAfricaLocalPhone } from "@/lib/utils";
import type {
  EastAfricaCountryCode,
  SnippeMobileNetwork,
} from "@/lib/payments/snippe";
import {
  EastAfricaFlagSvg,
  MobileMoneyCardLogo,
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
  coinBadge: string;
  coinBg: string;
  coinText: string;
  currencyFullName: string;
  currencyLabel: string;
  minLocal: number;
  maxLocal: number;
  defaultLocal: number;
  quickLocal: number[];
  placeholder: string;
  networks: Array<{ code: SnippeMobileNetwork; title: string }>;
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
    minLocal: 5000,
    maxLocal: 3000000,
    defaultLocal: 5000,
    quickLocal: [5000, 10000, 30000, 50000],
    placeholder: "000 000 000",
    networks: [
      { code: "mixx_by_yas", title: "Mixx by Yas" },
      { code: "mpesa", title: "Vodacom M-Pesa" },
      { code: "airtel_money", title: "Airtel" },
      { code: "halopesa", title: "HaloPesa" },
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
    minLocal: 250,
    maxLocal: 150000,
    defaultLocal: 500,
    quickLocal: [250, 500, 1500, 2500],
    placeholder: "700 000 000",
    networks: [
      { code: "mpesa_ke", title: "Safaricom M-Pesa" },
      { code: "airtel_money_ke", title: "Airtel Money" },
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
    minLocal: 7100,
    maxLocal: 4200000,
    defaultLocal: 10000,
    quickLocal: [10000, 25000, 50000, 100000],
    placeholder: "700 000 000",
    networks: [
      { code: "mtn_momo_ug", title: "MTN MoMo" },
      { code: "airtel_money_ug", title: "Airtel Money" },
    ],
  },
];

interface SavedDetailItem {
  id: number;
  countryCode: string;
  channel: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  maskedPhone: string;
  last4: string;
  verifiedAt: string | null;
  lastUsedAt: string;
}

interface ActiveWithdrawal {
  withdrawalId: number;
  providerReference: string | null;
  status: string;
  amount: number;
  currency: string;
  message: string;
}

interface WageringSummary {
  totalDeposited: number;
  totalWagered: number;
  requiredTurnover: number;
  remainingAmount: number;
  progressPercent: number;
  isUnlocked: boolean;
  currency: string;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function stripLocalFromE164(rawDigits: string, dial: string): string {
  const clean = rawDigits.replace(/[^0-9]/g, "");
  const dialDigits = dial.replace(/[^0-9]/g, "");
  if (dialDigits && clean.startsWith(dialDigits)) return clean.slice(dialDigits.length).slice(0, 9);
  return clean.replace(/^0+/, "").slice(0, 9);
}

/**
 * Native 1win Withdrawal Sheet with:
 *  - Step 1: Currency/Balance picker + Mobile Money provider cards
 *  - Step 2 ("form"): Saved credential pills (••last4 | Add | All), First name, Last name,
 *                     9-digit phone (never auto-filled), Amount (TZS 5,000 – 3,000,000),
 *                     "Save for future withdrawals" checkbox, Withdraw CTA
 *  - Step 2 ("otp"): 6-digit email verification code ONLY for new/changed details
 *  - Step 2 ("manage"): "Payment details" screen listing & deleting saved credentials
 *                       (prevents deleting the sole credential for a withdrawal method)
 */
export function WithdrawModal({ open, onClose }: WithdrawModalProps) {
  const { user, refreshUser } = useAuth();
  const activeWalletCurrency = (user?.wallet.currency || "TZS").toUpperCase();
  const country: EastAfricaCountryCode =
    activeWalletCurrency === "KES"
      ? "KE"
      : activeWalletCurrency === "UGX"
      ? "UG"
      : "TZ";
  const countryCfg = COUNTRY_CONFIG.find((c) => c.code === country) || COUNTRY_CONFIG[0];

  const [selectedNetwork, setSelectedNetwork] = useState<SnippeMobileNetwork | null>(null);
  const [subView, setSubView] = useState<"form" | "otp" | "manage">("form");
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [currencySearch, setCurrencySearch] = useState("");
  const [switchingCurrency, setSwitchingCurrency] = useState<string | null>(null);

  const [savedDetails, setSavedDetails] = useState<SavedDetailItem[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState<number | "new">("new");
  const [deletingSavedId, setDeletingSavedId] = useState<number | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [saveForFuture, setSaveForFuture] = useState(true);
  const [amountInput, setAmountInput] = useState<string>(String(countryCfg.minLocal));

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [activeWd, setActiveWd] = useState<ActiveWithdrawal | null>(null);
  const [wagering, setWagering] = useState<WageringSummary | null>(null);
  const wasOpenRef = useRef(false);

  const fetchSavedDetails = React.useCallback(async () => {
    try {
      const res = await fetch("/api/wallet/saved-details", {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { details?: SavedDetailItem[] };
      if (Array.isArray(data.details)) setSavedDetails(data.details);
    } catch {
      // non-blocking
    }
  }, []);

  const fetchWithdrawState = React.useCallback(async () => {
    try {
      const res = await fetch("/api/wallet/snippe/withdraw", {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        updatedCount?: number;
        wagering?: WageringSummary;
      };
      if (data?.wagering) setWagering(data.wagering);
      if (data?.updatedCount && data.updatedCount > 0) {
        await refreshUser();
      }
    } catch {
      // non-blocking
    }
  }, [refreshUser]);

  // Reset form state only when the modal freshly opens
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current || !user) return;
    wasOpenRef.current = true;

    setSelectedNetwork(null);
    setSubView("form");
    setCurrencySheetOpen(false);
    setCurrencySearch("");
    setError(null);
    setStatusNote(null);
    setActiveWd(null);
    setSelectedSavedId("new");
    setFirstName("");
    setLastName("");
    setPhoneLocal("");
    setSaveForFuture(true);
    setOtpDigits(["", "", "", "", "", ""]);
    setOtpCooldown(0);
    setDemoOtpHint(null);
    setAmountInput(String(countryCfg.minLocal));

    void Promise.all([fetchWithdrawState(), fetchSavedDetails()]);
  }, [open, countryCfg, user, fetchWithdrawState, fetchSavedDetails]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  useEffect(() => {
    if (subView === "otp") {
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
    }
  }, [subView]);

  // Auto-poll pending/processing withdrawal status every 4 seconds
  useEffect(() => {
    if (!open || !activeWd || !["pending", "processing"].includes(activeWd.status)) return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/wallet/snippe/withdraw/verify?withdrawalId=${activeWd.withdrawalId}`,
          { cache: "no-store", credentials: "include" }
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

  const channelSavedDetails = useMemo(
    () =>
      selectedNetwork
        ? savedDetails.filter((d) => d.channel === selectedNetwork)
        : [],
    [savedDetails, selectedNetwork]
  );

  // Check if manually entered details match an already-verified saved credential -> skip OTP!
  const matchedSavedByFields = useMemo(() => {
    if (!selectedNetwork || selectedSavedId !== "new") return null;
    const cleanPhone = sanitizeEastAfricaLocalPhone(phoneLocal, countryCfg.dial);
    if (cleanPhone.length !== 9) return null;
    const fullDigits = `${countryCfg.dial.slice(1)}${cleanPhone}`;
    const fn = firstName.trim().toLowerCase();
    const ln = lastName.trim().toLowerCase();
    if (!fn || !ln) return null;
    return (
      channelSavedDetails.find(
        (d) =>
          d.phoneNumber === fullDigits &&
          d.firstName.trim().toLowerCase() === fn &&
          d.lastName.trim().toLowerCase() === ln
      ) || null
    );
  }, [selectedNetwork, selectedSavedId, phoneLocal, countryCfg.dial, firstName, lastName, channelSavedDetails]);

  if (!open || !user) return null;

  const isDemoAccount = user.wallet.walletType === "demo" && !user.isPartnerDemo;
  const availableBalance = user.wallet.balance;
  const activeNetCfg = countryCfg.networks.find((n) => n.code === selectedNetwork) || null;
  const numericAmount = Number(amountInput.replace(/[^0-9.]/g, "")) || 0;

  const cleanLocalDigits = sanitizeEastAfricaLocalPhone(phoneLocal, countryCfg.dial);
  const fullPhone =
    cleanLocalDigits.length === 9 ? `${countryCfg.dial}${cleanLocalDigits}` : "";

  const isFormReady =
    firstName.trim().length >= 2 &&
    lastName.trim().length >= 2 &&
    cleanLocalDigits.length === 9 &&
    numericAmount >= countryCfg.minLocal &&
    numericAmount <= countryCfg.maxLocal &&
    !isDemoAccount &&
    !(wagering && !wagering.isUnlocked);

  const filteredCurrencies = COUNTRY_CONFIG.filter((c) => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.currencyFullName.toLowerCase().includes(q) ||
      c.localCurrency.toLowerCase().includes(q) ||
      c.coinBadge.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q)
    );
  });

  function getWalletBalanceForCurrency(curr: "TZS" | "KES" | "UGX"): number {
    if (curr === user?.wallet.currency) return user.wallet.balance;
    const match = user?.wallets?.find((w) => w.currency === curr);
    return match ? match.balance : 0;
  }

  function applySavedCredential(detail: SavedDetailItem) {
    setSelectedSavedId(detail.id);
    setFirstName(detail.firstName);
    setLastName(detail.lastName);
    setPhoneLocal(stripLocalFromE164(detail.phoneNumber, countryCfg.dial));
    setError(null);
  }

  function startAddNewCredential() {
    setSelectedSavedId("new");
    setFirstName("");
    setLastName("");
    setPhoneLocal("");
    setSaveForFuture(true);
    setError(null);
  }

  function handleSelectNetwork(code: SnippeMobileNetwork) {
    setSelectedNetwork(code);
    setSubView("form");
    setError(null);
    setStatusNote(null);
    setActiveWd(null);
    const matches = savedDetails.filter((d) => d.channel === code);
    if (matches.length > 0) {
      applySavedCredential(matches[0]);
    } else {
      startAddNewCredential();
    }
  }

  async function handleSelectCurrency(targetCurr: "TZS" | "KES" | "UGX") {
    if (targetCurr === countryCfg.localCurrency) {
      setCurrencySheetOpen(false);
      return;
    }
    setSwitchingCurrency(targetCurr);
    try {
      const res = await fetch("/api/wallet/switch", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletType: user?.wallet.walletType === "demo" ? "demo" : "real",
          currency: targetCurr,
        }),
      });
      if (res.ok) {
        await refreshUser();
        const nextCfg =
          COUNTRY_CONFIG.find((c) => c.localCurrency === targetCurr) || COUNTRY_CONFIG[0];
        setAmountInput(String(nextCfg.minLocal));
        setSelectedNetwork(null);
        setSubView("form");
        setCurrencySheetOpen(false);
        void fetchWithdrawState();
      }
    } finally {
      setSwitchingCurrency(null);
    }
  }

  async function submitWithdrawalRequest(opts: {
    savedDetailId?: number;
    verificationCode?: string;
  }) {
    if (!selectedNetwork) return;
    setSubmitting(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await fetch("/api/wallet/snippe/withdraw", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          network: selectedNetwork,
          amount: numericAmount,
          ...(opts.savedDetailId
            ? { savedDetailId: opts.savedDetailId }
            : {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                phoneNumber: fullPhone,
                saveForFuture,
                verificationCode: opts.verificationCode,
              }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.wagering) setWagering(data.wagering as WageringSummary);
        setError(data.error || "Could not process withdrawal.");
        if (opts.verificationCode) {
          setOtpDigits(["", "", "", "", "", ""]);
          window.setTimeout(() => otpRefs.current[0]?.focus(), 40);
        }
        await refreshUser();
        return;
      }

      const wd = data.withdrawal as ActiveWithdrawal;
      setActiveWd(wd);
      setStatusNote(wd.message);
      setDemoOtpHint(null);
      setSubView("form");
      await Promise.all([refreshUser(), fetchWithdrawState(), fetchSavedDetails()]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function requestWithdrawalOtp() {
    if (!selectedNetwork || !fullPhone) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/saved-details", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_otp",
          channel: selectedNetwork,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phoneNumber: fullPhone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not send verification code.");
        return;
      }
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpCooldown(typeof data.cooldownSeconds === "number" ? data.cooldownSeconds : 60);
      setDemoOtpHint(data.demoCode || null);
      setSubView("otp");
    } catch {
      setError("Network error while sending verification code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNetwork) return;
    setError(null);
    setStatusNote(null);
    setActiveWd(null);

    if (isDemoAccount) {
      setError("Withdrawals are only available on real accounts, not demo accounts.");
      return;
    }
    if (wagering && !wagering.isUnlocked) {
      setError(
        `Withdrawal locked: wager ${formatMoney(wagering.remainingAmount, wagering.currency)} more (100% deposit & bonus turnover) to unlock withdrawals.`
      );
      return;
    }
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setError("Enter both your first name and last name.");
      return;
    }
    if (cleanLocalDigits.length !== 9) {
      setError(`Enter a valid 9-digit ${countryCfg.name} mobile number.`);
      return;
    }
    if (numericAmount < countryCfg.minLocal || numericAmount > countryCfg.maxLocal) {
      setError(
        `Amount must be between ${formatMoney(countryCfg.minLocal, countryCfg.localCurrency)} and ${formatMoney(countryCfg.maxLocal, countryCfg.localCurrency)}.`
      );
      return;
    }
    if (numericAmount > availableBalance) {
      setError(
        `Insufficient balance. Available: ${formatMoney(availableBalance, countryCfg.localCurrency)}.`
      );
      return;
    }

    // Use saved verified credential directly -> NO email OTP needed!
    const directSavedId =
      typeof selectedSavedId === "number"
        ? selectedSavedId
        : matchedSavedByFields?.id;

    if (directSavedId) {
      await submitWithdrawalRequest({ savedDetailId: directSavedId });
      return;
    }

    // New or changed details -> send 6-digit email verification code first!
    await requestWithdrawalOtp();
  }

  function handleOtpChange(index: number, raw: string) {
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (digits.length > 1) {
      const chars = digits.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((ch, i) => {
        next[i] = ch;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(5, chars.length)]?.focus();
      if (chars.length === 6) {
        void submitWithdrawalRequest({ verificationCode: chars.join("") });
      }
      return;
    }
    const next = [...otpDigits];
    next[index] = digits;
    setOtpDigits(next);
    if (index < 5) otpRefs.current[index + 1]?.focus();
    const full = next.join("");
    if (full.length === 6 && !next.includes("")) {
      void submitWithdrawalRequest({ verificationCode: full });
    }
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  async function handleDeleteSaved(detail: SavedDetailItem) {
    if (channelSavedDetails.length <= 1 || deletingSavedId !== null) return;
    setDeletingSavedId(detail.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet/saved-details?id=${detail.id}&channel=${encodeURIComponent(detail.channel)}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to delete the only credential for this withdrawal method");
        return;
      }
      await fetchSavedDetails();
      if (selectedSavedId === detail.id) {
        const remaining = channelSavedDetails.filter((d) => d.id !== detail.id);
        if (remaining.length > 0) applySavedCredential(remaining[0]);
        else startAddNewCredential();
      }
    } finally {
      setDeletingSavedId(null);
    }
  }

  async function handleVerify() {
    if (!activeWd) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet/snippe/withdraw/verify?withdrawalId=${activeWd.withdrawalId}`,
        { cache: "no-store", credentials: "include" }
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
    } catch {
      setError("Network error while verifying status.");
    } finally {
      setVerifying(false);
    }
  }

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
                setError(null);
                if (subView === "otp" || subView === "manage") {
                  setSubView("form");
                } else {
                  setSelectedNetwork(null);
                  setStatusNote(null);
                  setActiveWd(null);
                }
              }}
              className="inline-flex items-center gap-1.5 text-[15px] font-bold text-white transition hover:text-[#38BDF8] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>Back</span>
            </button>
          ) : (
            <h2 className="text-[22px] font-bold tracking-tight text-white">Withdrawal</h2>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdrawal modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <>
              {/* Live 100% Deposit Wagering Requirement Status Banner */}
              {!isDemoAccount && wagering && !wagering.isUnlocked && subView === "form" && (
                <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-400/[0.08] p-3.5 text-xs">
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <div className="flex-1 space-y-1.5">
                      <p className="font-bold text-amber-200">
                        100% Wagering Requirement Active
                      </p>
                      <p className="text-[11px] leading-snug text-amber-100/85">
                        You must wager{" "}
                        <strong className="text-white">
                          {formatMoney(wagering.remainingAmount, wagering.currency)}
                        </strong>{" "}
                        more before withdrawing funds.
                      </p>
                      <div className="space-y-1 pt-0.5">
                        <div className="flex justify-between text-[10px] font-bold text-amber-200/90 tabular-nums">
                          <span>
                            Wagered: {formatMoney(wagering.totalWagered, wagering.currency)} /{" "}
                            {formatMoney(wagering.requiredTurnover, wagering.currency)}
                          </span>
                          <span>{wagering.progressPercent}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#081922]">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-300"
                            style={{ width: `${wagering.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!selectedNetwork ? (
                /* ================= STEP 1: WITHDRAWAL METHOD PICKER ================= */
                <div className="space-y-4">
                  {isDemoAccount && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
                      Demo accounts use virtual credits and cannot withdraw real funds.
                    </div>
                  )}

                  {/* Clickable Currency + Live Balance Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrencySearch("");
                      setCurrencySheetOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-xl bg-[#163648] px-4 py-3 text-left ring-1 ring-white/[0.06] transition hover:bg-[#1B4257] cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-black",
                          countryCfg.coinBg,
                          countryCfg.coinText
                        )}
                      >
                        {countryCfg.coinBadge}
                      </span>
                      <div>
                        <p className="text-[14.5px] font-bold text-white">
                          {countryCfg.currencyFullName}
                        </p>
                        <p className="text-[12px] font-medium text-[#8FA9B9]">
                          {countryCfg.localCurrency}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-bold text-white tabular-nums">
                        {new Intl.NumberFormat("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }).format(availableBalance)}
                      </span>
                      <ChevronDown className="h-4.5 w-4.5 text-[#9AB4C3]" />
                    </div>
                  </button>

                  {/* 2-Column Mobile Money Provider Cards */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {countryCfg.networks.map((net) => {
                      const savedCount = savedDetails.filter((d) => d.channel === net.code).length;
                      return (
                        <button
                          key={net.code}
                          type="button"
                          onClick={() => handleSelectNetwork(net.code)}
                          className="group relative flex min-h-[112px] flex-col items-start justify-between rounded-[16px] bg-[#163648] p-4 text-left ring-1 ring-white/[0.06] transition hover:bg-[#1D465E] hover:ring-[#0075FF]/60 active:scale-[0.98] cursor-pointer"
                        >
                          <div className="flex w-full items-center justify-between">
                            <MobileMoneyCardLogo network={net.code} className="h-9 w-auto" />
                            {savedCount > 0 && (
                              <span className="rounded-full bg-[#0A1E2B]/80 px-2 py-0.5 text-[10px] font-bold text-[#7FB8FF]">
                                {savedCount} saved
                              </span>
                            )}
                          </div>
                          <span className="mt-3 text-[15px] font-bold tracking-tight text-white">
                            {net.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : subView === "manage" ? (
                /* ================= PAYMENT DETAILS MANAGEMENT SCREEN (Screenshot 3) ================= */
                <div className="space-y-4">
                  <div>
                    <h3 className="text-[22px] font-bold tracking-tight text-white">
                      Payment details
                    </h3>
                    {channelSavedDetails.length <= 1 && (
                      <p className="mt-1.5 text-[13px] leading-snug text-[#8FA9B9]">
                        Unable to delete the only credential for this withdrawal method
                      </p>
                    )}
                  </div>

                  {error && (
                    <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    {channelSavedDetails.map((detail) => {
                      const canDelete = channelSavedDetails.length > 1;
                      return (
                        <div
                          key={detail.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#0E2736] px-3.5 py-3 ring-1 ring-white/[0.06]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <MobileMoneyCardLogo
                              network={detail.channel as SnippeMobileNetwork}
                              className="h-7 w-auto shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-mono text-[15px] font-bold text-white tracking-wide">
                                {detail.maskedPhone}
                              </p>
                              <p className="truncate text-[11.5px] text-[#8FA9B9]">
                                {detail.firstName} {detail.lastName}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canDelete || deletingSavedId === detail.id}
                            onClick={() => void handleDeleteSaved(detail)}
                            title={
                              canDelete
                                ? "Delete saved credential"
                                : "Unable to delete the only credential for this withdrawal method"
                            }
                            aria-label="Delete saved payment detail"
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
                              canDelete
                                ? "bg-[#1A394C] text-[#CFE0EA] hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                                : "bg-[#132C3C] text-[#4C6A7D] cursor-not-allowed opacity-75"
                            )}
                          >
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSubView("form");
                    }}
                    className="mt-4 h-[50px] w-full rounded-xl bg-white text-[15px] font-bold text-[#0A1E2B] transition hover:bg-[#E5EDF2] active:scale-[0.99] cursor-pointer"
                  >
                    Continue
                  </button>
                </div>
              ) : subView === "otp" ? (
                /* ================= EMAIL VERIFICATION CODE STEP (6-Digit OTP) ================= */
                <div className="space-y-5">
                  <div>
                    <h3 className="text-[22px] font-bold tracking-tight text-white">
                      Confirm withdrawal
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#9AB4C3]">
                      We sent a 6-digit verification code to{" "}
                      <strong className="text-white break-all">{user.email}</strong>. Once
                      verified, these details won&apos;t require a code again if saved.
                    </p>
                  </div>

                  {demoOtpHint && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-200">
                      Dev/demo code:{" "}
                      <strong className="font-mono tracking-widest">{demoOtpHint}</strong>
                    </div>
                  )}

                  {error && (
                    <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
                      {error}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          otpRefs.current[i] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={i === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        disabled={submitting}
                        value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        aria-label={`Verification digit ${i + 1}`}
                        className="h-[52px] w-[46px] rounded-xl border border-[#243E4F] bg-[#0A1E2B] text-center text-[20px] font-bold text-white tabular-nums outline-none transition focus:border-[#0075FF] focus:bg-[#0D2535] disabled:opacity-50 sm:h-[54px] sm:w-[50px]"
                      />
                    ))}
                  </div>

                  <div className="text-[13.5px]">
                    {otpCooldown > 0 ? (
                      <span className="font-medium text-[#2F80ED]/65 tabular-nums">
                        Request another code in: {formatCountdown(otpCooldown)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void requestWithdrawalOtp()}
                        className="font-semibold text-[#2F80ED] transition hover:text-[#60AFFF] disabled:opacity-50 cursor-pointer"
                      >
                        Request another code
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={submitting || otpDigits.join("").length !== 6}
                    onClick={() =>
                      void submitWithdrawalRequest({
                        verificationCode: otpDigits.join(""),
                      })
                    }
                    className="h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "Verifying & Withdrawing..." : "Confirm & Withdraw"}
                  </button>
                </div>
              ) : (
                /* ================= STEP 2: SELECTED WITHDRAWAL FORM (Screenshots 1 & 2) ================= */
                <div className="space-y-4">
                  {/* Selected Brand Header */}
                  <div className="flex items-center gap-3 py-0.5">
                    <MobileMoneyCardLogo network={selectedNetwork} className="h-9 w-auto" />
                    <h3 className="text-[20px] font-bold tracking-tight text-white">
                      {activeNetCfg?.title}
                    </h3>
                  </div>

                  {/* Saved Credentials Row (Screenshot 2: [logo ••0016] [Add] [All]) */}
                  {channelSavedDetails.length > 0 && (
                    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
                      {channelSavedDetails.map((detail) => {
                        const active =
                          selectedSavedId === detail.id ||
                          matchedSavedByFields?.id === detail.id;
                        return (
                          <button
                            key={detail.id}
                            type="button"
                            onClick={() => applySavedCredential(detail)}
                            className={cn(
                              "inline-flex h-[38px] shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold transition cursor-pointer",
                              active
                                ? "bg-[#1A4B63] text-white ring-1.5 ring-white"
                                : "bg-[#163648] text-[#CFE0EA] ring-1 ring-white/[0.08] hover:bg-[#1D465E]"
                            )}
                          >
                            <MobileMoneyCardLogo
                              network={detail.channel as SnippeMobileNetwork}
                              className="h-4.5 w-auto shrink-0"
                            />
                            <span className="font-mono tracking-wider">••{detail.last4}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={startAddNewCredential}
                        className={cn(
                          "inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition cursor-pointer",
                          selectedSavedId === "new" && !matchedSavedByFields
                            ? "bg-[#0A1E2B] text-white ring-1.5 ring-white"
                            : "bg-[#163648] text-[#CFE0EA] ring-1 ring-white/[0.08] hover:bg-[#1D465E]"
                        )}
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>Add</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSubView("manage");
                        }}
                        className="inline-flex h-[38px] shrink-0 items-center justify-center rounded-full bg-[#163648] px-4 text-[13px] font-bold text-[#CFE0EA] ring-1 ring-white/[0.08] transition hover:bg-[#1D465E] hover:text-white cursor-pointer"
                      >
                        All
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-3">
                    {/* First name */}
                    <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                      <input
                        type="text"
                        name="withdraw-first-name"
                        required
                        minLength={2}
                        autoComplete="off"
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value);
                          if (selectedSavedId !== "new") setSelectedSavedId("new");
                        }}
                        placeholder="First name"
                        className="h-full w-full bg-transparent px-4 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                      />
                    </div>

                    {/* Last name */}
                    <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                      <input
                        type="text"
                        name="withdraw-last-name"
                        required
                        minLength={2}
                        autoComplete="off"
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value);
                          if (selectedSavedId !== "new") setSelectedSavedId("new");
                        }}
                        placeholder="Last name"
                        className="h-full w-full bg-transparent px-4 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                      />
                    </div>

                    {/* Phone Input (never auto-filled, strictly 9 digits) */}
                    <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                      <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/10 px-3.5">
                        <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/20">
                          <EastAfricaFlagSvg
                            country={countryCfg.code}
                            className="h-5 w-7 rounded-none ring-0"
                          />
                        </span>
                        <ChevronDown className="h-4 w-4 text-[#9AB4C3]" />
                      </div>
                      <span className="pl-3.5 text-[15px] font-semibold text-white select-none">
                        {countryCfg.dial}
                      </span>
                      <input
                        type="tel"
                        name="withdraw-mobile-number"
                        inputMode="numeric"
                        maxLength={9}
                        required
                        autoComplete="off"
                        value={phoneLocal}
                        onChange={(e) => {
                          setPhoneLocal(
                            sanitizeEastAfricaLocalPhone(e.target.value, countryCfg.dial)
                          );
                          if (selectedSavedId !== "new") setSelectedSavedId("new");
                        }}
                        onPaste={(e) => {
                          e.preventDefault();
                          setPhoneLocal(
                            sanitizeEastAfricaLocalPhone(
                              e.clipboardData.getData("text"),
                              countryCfg.dial
                            )
                          );
                          if (selectedSavedId !== "new") setSelectedSavedId("new");
                        }}
                        placeholder={countryCfg.placeholder}
                        className="h-full w-full bg-transparent pr-3.5 pl-2 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                      />
                    </div>

                    {/* Floating-Label Amount Box + MAX */}
                    <div>
                      <div className="rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-3.5 py-2 transition focus-within:border-[#0075FF]">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-medium text-[#8FA9B9]">
                            Amount
                          </label>
                          {availableBalance >= countryCfg.minLocal && !isDemoAccount && (
                            <button
                              type="button"
                              onClick={() => setAmountInput(String(Math.floor(availableBalance)))}
                              className="rounded bg-[#163B4E] px-2 py-0.5 text-[10px] font-black text-[#38BDF8] hover:bg-[#1E4F69] cursor-pointer"
                            >
                              MAX
                            </button>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="text-[15px] font-bold text-white select-none">
                            {countryCfg.currencyLabel}
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={
                              numericAmount > 0 ? numericAmount.toLocaleString("en-US") : ""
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
                      <div className="mt-1.5 flex items-center justify-between text-[12px] font-medium text-[#8FA9B9]">
                        <span>
                          from {formatMoney(countryCfg.minLocal, countryCfg.localCurrency)} to{" "}
                          {formatMoney(countryCfg.maxLocal, countryCfg.localCurrency)}
                        </span>
                        <span>
                          Bal:{" "}
                          <strong className="text-white">
                            {formatMoney(availableBalance, countryCfg.localCurrency)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Save for future withdrawals checkbox (Screenshots 1 & 2) */}
                    {selectedSavedId === "new" && !matchedSavedByFields && (
                      <label className="flex cursor-pointer items-center gap-2.5 pt-0.5 text-[13.5px] font-medium text-white select-none">
                        <input
                          type="checkbox"
                          checked={saveForFuture}
                          onChange={(e) => setSaveForFuture(e.target.checked)}
                          className="h-4.5 w-4.5 rounded accent-white"
                        />
                        <span>Save for future withdrawals</span>
                      </label>
                    )}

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
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#13354A] py-2 text-[11px] font-extrabold text-white transition hover:bg-[#1A455F] disabled:opacity-60 cursor-pointer"
                          >
                            <RefreshCw className={cn("h-3.5 w-3.5", verifying && "animate-spin")} />
                            {verifying ? "Checking Status..." : "Check Withdrawal Status"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Withdraw Button: neutral light-slate when incomplete, royal blue when ready */}
                    <button
                      type="submit"
                      disabled={
                        submitting || isDemoAccount || Boolean(wagering && !wagering.isUnlocked)
                      }
                      className={cn(
                        "h-[50px] w-full rounded-xl text-[15px] font-bold transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer",
                        isFormReady
                          ? "bg-[#0075FF] text-white hover:bg-[#1A88FF]"
                          : "bg-[#91A4B0] text-[#0A1E2B] hover:bg-[#A1B4C0]"
                      )}
                    >
                      {submitting
                        ? "Processing..."
                        : wagering && !wagering.isUnlocked
                        ? `Wager ${formatMoney(wagering.remainingAmount, wagering.currency)} more to withdraw`
                        : "Withdraw"}
                    </button>
                  </form>
                </div>
              )}
            </>
        </div>

        {/* ================= CURRENCY PICKER OVERLAY SHEET (TZS / KSh / UGX) ================= */}
        {currencySheetOpen && (
          <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/55 backdrop-blur-[1px]">
            <div className="flex max-h-[82%] min-h-[72%] w-full flex-col rounded-t-[26px] border-t border-white/10 bg-[#0B2230] px-5 pt-5 pb-6 shadow-2xl sm:rounded-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[20px] font-bold tracking-tight text-white">Currency</h3>
                <button
                  type="button"
                  onClick={() => setCurrencySheetOpen(false)}
                  aria-label="Close currency selector"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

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

              <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
                {filteredCurrencies.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#8FA9B9]">
                    No matching currency. Supported: TZS, KSh (KES), and UGX.
                  </p>
                ) : (
                  filteredCurrencies.map((c) => {
                    const isSelected = c.localCurrency === countryCfg.localCurrency;
                    const bal = getWalletBalanceForCurrency(c.localCurrency);
                    return (
                      <button
                        key={c.localCurrency}
                        type="button"
                        disabled={switchingCurrency !== null}
                        onClick={() => void handleSelectCurrency(c.localCurrency)}
                        className={cn(
                          "flex w-full items-center justify-between px-1 py-3.5 text-left transition hover:bg-white/[0.04] cursor-pointer",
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

                        <div className="flex items-center gap-2.5">
                          <span className="text-[13.5px] font-bold text-white tabular-nums">
                            {switchingCurrency === c.localCurrency
                              ? "..."
                              : new Intl.NumberFormat("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                }).format(bal)}
                          </span>
                          {isSelected && <Check className="h-4 w-4 text-[#0075FF]" />}
                        </div>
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
