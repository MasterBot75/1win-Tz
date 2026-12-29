"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Lock,
  PlusCircle,
  Shield,
  ShieldAlert,
  User,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLocale } from "@/context/LocaleContext";
import { useModal } from "@/context/ModalContext";
import { cn, formatEATDateTime, formatMoney } from "@/lib/utils";

interface ProfilePayload {
  wallet: { id: number; balance: number; currency: string; walletType: string } | null;
  wagering?: {
    currency: string;
    requiredAmount: number;
    wageredAmount: number;
    remainingAmount: number;
    progressPercent: number;
    isUnlocked: boolean;
    totalDeposited: number;
    totalWagered: number;
  } | null;
  transactions: Array<{
    id: number;
    txType: string;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    description: string;
    createdAt: string;
  }>;
  responsibleGambling: {
    dailyStakeLimit: number | null;
    weeklyStakeLimit: number | null;
    dailyLossLimit: number | null;
    sessionTimeLimitMinutes: number | null;
    selfExcludedUntil: string | null;
  } | null;
  recentActivity: Array<{
    id: number;
    action: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
  profile: {
    fullName: string | null;
    phone: string | null;
    city: string | null;
    locale: string;
  } | null;
}

export default function ProfilePage() {
  const { user, loading, refreshUser, demoTopUp } = useAuth();
  const { locale, setLocale } = useLocale();
  const { openDepositModal, openWithdrawModal } = useModal();
  const [tab, setTab] = useState<"wallet" | "profile" | "rg" | "security">("wallet");
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [rails, setRails] = useState<
    Array<{ rail: string; displayName: string; status: string; requirements: string }>
  >([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [dailyLimit, setDailyLimit] = useState("");
  const [weeklyLimit, setWeeklyLimit] = useState("");
  const [sessionMins, setSessionMins] = useState("60");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const loadProfile = useCallback(async () => {
    const [res, payRes] = await Promise.all([
      fetch("/api/profile", { cache: "no-store" }),
      fetch("/api/wallet/payments", { cache: "no-store" }),
    ]);
    if (res.ok) {
      const json = (await res.json()) as ProfilePayload;
      setData(json);
      setFullName(json.profile?.fullName || "");
      setPhone(json.profile?.phone || "");
      setCity(json.profile?.city || "");
      setDailyLimit(json.responsibleGambling?.dailyStakeLimit?.toString() || "");
      setWeeklyLimit(json.responsibleGambling?.weeklyStakeLimit?.toString() || "");
      setSessionMins(json.responsibleGambling?.sessionTimeLimitMinutes?.toString() || "60");
    }
    if (payRes.ok) {
      const pJson = await payRes.json();
      setRails(pJson.rails || []);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const t = params.get("tab");
      if (t === "wallet" || t === "profile" || t === "rg" || t === "security") {
        setTab(t);
      }
    }
  }, []);

  useEffect(() => {
    if (user) void loadProfile();
  }, [user, loadProfile]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-8 text-center text-xs text-[#8EA8B8]">
        Loading account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-8 text-center">
        <User className="mx-auto mb-3 h-10 w-10 text-[#38BDF8]" />
        <h1 className="text-lg font-black text-white">Sign In to Manage Your Profile</h1>
        <p className="mt-1 text-xs text-[#8EA8B8]">
          Access your account balance, transaction history, responsible gambling controls, and security logs.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <Link
            href="/auth/login"
            className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
          >
            Log In
          </Link>
          <Link
            href="/auth/register"
            className="rounded-xl border border-[#21485F] bg-[#132F3F] px-5 py-2.5 text-xs font-bold text-white"
          >
            Register
          </Link>
        </div>
      </div>
    );
  }

  const handleDemoDeposit = async (amount: number) => {
    setFeedback(null);
    setError(null);
    const res = await demoTopUp(amount);
    if (!res.ok) {
      setError(res.error || "Top-up failed");
    } else {
      setFeedback(`Added ${formatMoney(amount, user.wallet.currency)} demo credits.`);
      await loadProfile();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "profile", fullName, phone, city, locale }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setFeedback(json.message);
      await refreshUser();
      await loadProfile();
    }
  };

  const handleSaveRG = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "responsible_gambling",
        dailyStakeLimit: dailyLimit ? Number(dailyLimit) : null,
        weeklyStakeLimit: weeklyLimit ? Number(weeklyLimit) : null,
        sessionTimeLimitMinutes: sessionMins ? Number(sessionMins) : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setFeedback(json.message);
      await loadProfile();
    }
  };

  const handleVerifyEmailDemo = async () => {
    const res = await fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resend" }),
    });
    const json = await res.json();
    if (json.demoToken) {
      await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: json.demoToken }),
      });
      await refreshUser();
      setFeedback("Email verified in development demo mode.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "password", currentPassword, newPassword }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setCurrentPassword("");
      setNewPassword("");
      setFeedback(json.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1A3B4E] bg-gradient-to-r from-[#121E38] to-[#0E2431] p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0075FF]/20 text-base font-black text-[#38BDF8]">
            {user.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black text-white">{user.username}</h1>
              <span className="rounded bg-[#0075FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#38BDF8] uppercase">
                {user.roles.join(", ")}
              </span>
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> Email Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleVerifyEmailDemo}
                  className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 underline"
                >
                  Verify Email (Demo)
                </button>
              )}
            </div>
            <p className="text-xs text-[#8EA8B8]">
              {user.email} ·{" "}
              {user.profile.countryCode === "KE"
                ? "Kenya (KE)"
                : user.profile.countryCode === "UG"
                ? "Uganda (UG)"
                : "Tanzania (TZ)"}{" "}
              · KYC Readiness:{" "}
              <span className="font-semibold text-white uppercase">{user.kycStatus}</span>
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#21485F] bg-[#0A1C27] px-4 py-2.5 text-right">
          <span className="block text-[10px] font-bold tracking-wider text-[#8EA8B8] uppercase">
            {user.wallet.walletType === "demo" && !user.isPartnerDemo ? "DEMO ACCOUNT BALANCE" : "MAIN BALANCE"}
          </span>
          <span className="text-xl font-black text-[#38BDF8]">
            {formatMoney(user.wallet.balance, user.wallet.currency)}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "wallet", label: "Wallet & Ledger", icon: Wallet },
          { id: "profile", label: "Profile & Verification", icon: User },
          { id: "rg", label: "Responsible Gambling", icon: Shield },
          { id: "security", label: "Security & Activity", icon: Lock },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition",
                tab === item.id
                  ? "border-[#0075FF] bg-[#0075FF] text-white"
                  : "border-[#1A3B4E] bg-[#0E2431] text-[#CBD5E1] hover:border-[#0075FF]/50"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* TAB 1: Wallet & Ledger */}
      {tab === "wallet" && (
        <div className="space-y-4">
          {user.wallet.walletType === "demo" && !user.isPartnerDemo ? (
            <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
              <h2 className="text-sm font-black text-white">Demo Credit Top-Up (Demo Accounts Only)</h2>
              <p className="mt-1 text-xs text-[#8EA8B8]">
                Instantly credit virtual funds to your Demo Account wallet.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[50000, 100000, 250000, 500000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleDemoDeposit(amt)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0075FF]/40 bg-[#0075FF]/10 px-3.5 py-2 text-xs font-extrabold text-[#38BDF8] transition hover:bg-[#0075FF] hover:text-white"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />+{formatMoney(amt, user.wallet.currency)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
              <div>
                <h2 className="text-sm font-black text-white">
                  Account Wallet ({user.wallet.currency})
                </h2>
                <p className="mt-0.5 text-xs text-[#8EA8B8]">
                  Instant Mobile Money deposits and withdrawals for{" "}
                  {user.profile.countryCode === "KE"
                    ? "Kenya (KSh)"
                    : user.profile.countryCode === "UG"
                    ? "Uganda (UGX)"
                    : "Tanzania (TZS)"}
                  .
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openDepositModal}
                  className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white hover:bg-[#1A88FF]"
                >
                  Deposit
                </button>
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  className="rounded-xl bg-[#1ED760] px-5 py-2.5 text-xs font-black text-[#071822] shadow-[0_4px_16px_rgba(30,215,96,0.3)] hover:bg-[#2CE46E]"
                >
                  Withdraw
                </button>
              </div>
            </div>
          )}

          {/* 100% Deposit Wagering Requirement Status Card (Real Accounts) */}
          {user.wallet.walletType !== "demo" && data?.wagering && (
            <div
              className={cn(
                "rounded-xl border p-4",
                data.wagering.isUnlocked
                  ? "border-[#1ED760]/30 bg-[#0E2431]"
                  : "border-amber-400/35 bg-[#122634]"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-white">
                    <Lock className="h-4 w-4 text-amber-300" />
                    Wagering Requirement (100% Turnover)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#8EA8B8]">
                    Every deposit and redeemed bonus code must be wagered 1× on sports or casino
                    before withdrawing. Cancelled or voided bets do not count.
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase",
                    data.wagering.isUnlocked
                      ? "bg-[#1ED760]/15 text-[#1ED760]"
                      : "bg-amber-400/15 text-amber-300"
                  )}
                >
                  {data.wagering.isUnlocked
                    ? "Withdrawals Unlocked"
                    : `Remaining: ${formatMoney(data.wagering.remainingAmount, data.wagering.currency)}`}
                </span>
              </div>

              {!data.wagering.isUnlocked && data.wagering.requiredAmount > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                    <span className="text-[#CFE0EA]">
                      Wagered:{" "}
                      <strong className="text-white">
                        {formatMoney(data.wagering.wageredAmount, data.wagering.currency)}
                      </strong>{" "}
                      / {formatMoney(data.wagering.requiredAmount, data.wagering.currency)}
                    </span>
                    <span className="text-amber-300">{data.wagering.progressPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#081922]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0075FF] to-[#38BDF8] transition-all duration-300"
                      style={{ width: `${data.wagering.progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3 text-xs">
                <div>
                  <span className="block text-[10.5px] text-[#8EA8B8]">Deposits &amp; Bonus Codes</span>
                  <span className="font-bold text-white tabular-nums">
                    {formatMoney(data.wagering.totalDeposited, data.wagering.currency)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10.5px] text-[#8EA8B8]">Qualifying Turnover</span>
                  <span className="font-bold text-white tabular-nums">
                    {formatMoney(data.wagering.totalWagered, data.wagering.currency)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10.5px] text-[#8EA8B8]">Remaining Required</span>
                  <span
                    className={cn(
                      "font-bold tabular-nums",
                      data.wagering.isUnlocked ? "text-[#1ED760]" : "text-amber-300"
                    )}
                  >
                    {formatMoney(data.wagering.remainingAmount, data.wagering.currency)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Transaction Ledger */}
          <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
            <h2 className="mb-3 text-sm font-black text-white">Transaction History</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1A3B4E] text-[10px] font-bold tracking-wider text-[#8EA8B8] uppercase">
                    <th className="py-2 pr-3">Date (EAT)</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182542]">
                  {(data?.transactions || []).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[#9FB0CC]">
                        {formatEATDateTime(tx.createdAt)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded bg-[#163648] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                          {tx.txType.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[#CBD5E1]">{tx.description}</td>
                      <td
                        className={cn(
                          "py-2.5 pr-3 text-right font-extrabold tabular-nums",
                          tx.amount >= 0 ? "text-[#38BDF8]" : "text-[#FF3B5C]"
                        )}
                      >
                        {tx.amount >= 0 ? "+" : ""}
                        {formatMoney(tx.amount, user.wallet.currency)}
                      </td>
                      <td className="py-2.5 text-right font-bold text-white tabular-nums">
                        {formatMoney(tx.balanceAfter, user.wallet.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Future Tanzania Mobile Money Rails (Disabled in Demo Mode) */}
          <div className="rounded-xl border border-amber-500/25 bg-[#0E2431] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              Future Tanzanian Payment Architecture (Disabled Pending GBT Licensing)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {rails.map((r) => (
                <div
                  key={r.rail}
                  className="rounded-lg border border-[#1A3B4E] bg-[#0A1C27] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{r.displayName}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#9FB0CC]">
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#8EA8B8]">{r.requirements}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Profile & KYC Prep */}
      {tab === "profile" && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-5"
        >
          <h2 className="text-sm font-black text-white">Profile Information & Tanzania Localization</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">Phone (+255)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Dar es Salaam"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">Preferred Language</label>
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as "en" | "sw")}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              >
                <option value="en">English (Tanzania)</option>
                <option value="sw">Kiswahili (Swahili)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-[#1A3B4E] bg-[#0A1C27] p-3 text-xs text-[#9FB0CC]">
            <strong className="text-white">KYC / AML & 18+ Age Verification Readiness:</strong>{" "}
            Account schema is pre-configured for NIDA/Passport ID verification and mobile-money
            owner matching before any real-money licensing activation.
          </div>

          <button
            type="submit"
            className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white hover:bg-[#1A88FF]"
          >
            Save Profile Changes
          </button>
        </form>
      )}

      {/* TAB 3: Responsible Gambling */}
      {tab === "rg" && (
        <form
          onSubmit={handleSaveRG}
          className="space-y-4 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-5"
        >
          <h2 className="text-sm font-black text-white">Responsible Gambling Controls</h2>
          <p className="text-xs text-[#8EA8B8]">
            Set daily/weekly demo stake caps and session reminders. Server-side bet validation
            enforces your daily limit automatically.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">
                Daily Stake Limit (TZS)
              </label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                placeholder="e.g. 250000"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">
                Weekly Stake Limit (TZS)
              </label>
              <input
                type="number"
                value={weeklyLimit}
                onChange={(e) => setWeeklyLimit(e.target.value)}
                placeholder="e.g. 1000000"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">
                Session Time Alert (Mins)
              </label>
              <input
                type="number"
                value={sessionMins}
                onChange={(e) => setSessionMins(e.target.value)}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white hover:bg-[#1A88FF]"
          >
            Save Limits
          </button>

          <div className="mt-4 border-t border-[#1A3B4E] pt-4">
            <h3 className="text-xs font-extrabold text-amber-300">
              Self-Exclusion / Cooling-Off (Demo Controls)
            </h3>
            {data?.responsibleGambling?.selfExcludedUntil &&
            new Date(data.responsibleGambling.selfExcludedUntil) > new Date() ? (
              <p className="mt-1 text-xs font-semibold text-[#FF3B5C]">
                Self-exclusion active until{" "}
                {formatEATDateTime(data.responsibleGambling.selfExcludedUntil)} EAT. Demo betting is
                blocked.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#8EA8B8]">
                  Pause demo betting temporarily:
                </span>
                {[1, 7].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={async () => {
                      const res = await fetch("/api/profile", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          section: "responsible_gambling",
                          selfExcludeDays: days,
                        }),
                      });
                      if (res.ok) {
                        setFeedback(`Cooling-off activated for ${days} day(s).`);
                        await loadProfile();
                      }
                    }}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                  >
                    Pause {days} Day{days > 1 ? "s" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
      )}

      {/* TAB 4: Security & Activity */}
      {tab === "security" && (
        <div className="space-y-4">
          <form
            onSubmit={handleChangePassword}
            className="space-y-3 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-5"
          >
            <h2 className="text-sm font-black text-white">Change Password</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="password"
                required
                placeholder="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New Password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#0075FF] px-5 py-2 text-xs font-black text-white"
            >
              Update Password
            </button>
          </form>

          <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
            <h2 className="mb-3 text-sm font-black text-white">Recent Account Security Activity</h2>
            <div className="space-y-2 text-xs">
              {(data?.recentActivity || []).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg border border-[#182542] bg-[#0A1C27] px-3 py-2"
                >
                  <span className="font-mono font-bold text-[#38BDF8]">{a.action}</span>
                  <span className="text-[#8EA8B8]">
                    {a.ipAddress || "local"} · {formatEATDateTime(a.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
