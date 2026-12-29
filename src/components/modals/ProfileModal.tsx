"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Gift,
  Headphones,
  Lock,
  LogOut,
  Settings,
  TicketPercent,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { cn, getCurrencyPrefix, normalizeCurrency } from "@/lib/utils";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalView = "main" | "settings" | "edit_name" | "edit_dob" | "edit_password";

const EAST_AFRICA_WALLETS: Array<{
  currency: "TZS" | "KES" | "UGX";
  label: string;
  badge: string;
  badgeBg: string;
  badgeText: string;
}> = [
  { currency: "TZS", label: "TZS", badge: "TSh", badgeBg: "bg-[#FACC15]", badgeText: "text-[#081922]" },
  { currency: "KES", label: "KSh", badge: "KSh", badgeBg: "bg-[#22C55E]", badgeText: "text-[#041B0E]" },
  { currency: "UGX", label: "UGX", badge: "USh", badgeBg: "bg-[#F59E0B]", badgeText: "text-[#1E1302]" },
];

const COUNTRY_NAME_MAP: Record<string, string> = {
  TZ: "Tanzania",
  KE: "Kenya",
  UG: "Uganda",
};

function formatDobDMY(iso?: string | null): string {
  if (!iso) return "Not set";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function maskPhoneDisplay(raw?: string | null): string {
  if (!raw) return "Not set";
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 7) return raw;
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`;
}

/**
 * Exact 1win Profile & Settings Sheet (bottom-sheet on mobile, centered modal on desktop):
 * - Main Profile View: Username, ID, Account card, Swap, Bonuses/VIP, History, Settings, Support, Log out
 * - Settings View (exact screenshot match):
 *   Main data (Name, Date of birth, Country of registration),
 *   Contact info (Phone number, Email + "contact us" link),
 *   Security (Password),
 *   Other settings (Active sessions + End),
 *   Log out button
 */
export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { user, logout, refreshUser } = useAuth();
  const {
    openDepositModal,
    openWithdrawModal,
    openTransactionsModal,
    openBonusCodeModal,
    openSupportModal,
  } = useModal();
  const [view, setView] = useState<ModalView>("main");
  const [copied, setCopied] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [switchingCurrency, setSwitchingCurrency] = useState<string | null>(null);

  // Settings data loaded fresh from /api/profile
  const [profileDetails, setProfileDetails] = useState<{
    fullName: string | null;
    dateOfBirth: string | null;
    phone: string | null;
    countryCode: string;
  }>({
    fullName: null,
    dateOfBirth: null,
    phone: null,
    countryCode: "TZ",
  });
  const [editNameVal, setEditNameVal] = useState("");
  const [editDobVal, setEditDobVal] = useState("");
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [repeatPwd, setRepeatPwd] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [endingSessions, setEndingSessions] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setView("main");
      setSettingsMsg(null);
      return;
    }
    if (!user) return;
    setProfileDetails({
      fullName: user.profile.fullName ?? null,
      dateOfBirth: null,
      phone: user.profile.phone ?? null,
      countryCode: user.profile.countryCode || "TZ",
    });
  }, [open, user]);

  useEffect(() => {
    if (!open || !user || view !== "settings") return;
    fetch("/api/profile", { cache: "no-store", credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.profile) return;
        setProfileDetails({
          fullName: data.profile.fullName ?? null,
          dateOfBirth: data.profile.dateOfBirth ?? null,
          phone: data.profile.phone ?? null,
          countryCode: data.profile.countryCode || "TZ",
        });
      })
      .catch(() => {});
  }, [open, user, view]);

  if (!open || !user) return null;

  const isDemoAccount = user.wallet.walletType === "demo" && !user.isPartnerDemo;
  const displayId = `31790${String(user.id).padStart(4, "0")}`;
  const activeCurrency = normalizeCurrency(user.wallet.currency);
  const formattedBalance = `${getCurrencyPrefix(activeCurrency)} ${new Intl.NumberFormat(
    "en-US",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  ).format(user.wallet.balance)}`;

  const countryCode = (["TZ", "KE", "UG"].includes(profileDetails.countryCode)
    ? profileDetails.countryCode
    : "TZ") as "TZ" | "KE" | "UG";
  const countryLabel = COUNTRY_NAME_MAP[countryCode] || "Tanzania";

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(displayId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  async function handleSwitchCurrency(targetCurrency: "TZS" | "KES" | "UGX") {
    if (switchingCurrency || targetCurrency === activeCurrency) return;
    setSwitchingCurrency(targetCurrency);
    try {
      const res = await fetch("/api/wallet/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currency: targetCurrency }),
      });
      if (res.ok) {
        await refreshUser();
      }
    } finally {
      setSwitchingCurrency(null);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    const clean = editNameVal.trim();
    if (!clean) {
      setSettingsMsg({ type: "err", text: "Enter your name." });
      return;
    }
    setSaving(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "profile", fullName: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsMsg({ type: "err", text: data.error || "Could not update name." });
        return;
      }
      setProfileDetails((p) => ({ ...p, fullName: clean }));
      await refreshUser();
      setSettingsMsg({ type: "ok", text: "Name updated." });
      setView("settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDob(e: React.FormEvent) {
    e.preventDefault();
    if (!editDobVal) {
      setSettingsMsg({ type: "err", text: "Select your date of birth." });
      return;
    }
    setSaving(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "profile", dateOfBirth: editDobVal }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsMsg({ type: "err", text: data.error || "Could not update date of birth." });
        return;
      }
      setProfileDetails((p) => ({ ...p, dateOfBirth: editDobVal }));
      setSettingsMsg({ type: "ok", text: "Date of birth updated." });
      setView("settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setSettingsMsg(null);
    if (!currentPwd) {
      setSettingsMsg({ type: "err", text: "Enter your current password." });
      return;
    }
    if (newPwd.length < 8) {
      setSettingsMsg({ type: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPwd !== repeatPwd) {
      setSettingsMsg({ type: "err", text: "New passwords do not match." });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "password",
          currentPassword: currentPwd,
          newPassword: newPwd,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsMsg({ type: "err", text: data.error || "Could not update password." });
        return;
      }
      setCurrentPwd("");
      setNewPwd("");
      setRepeatPwd("");
      setSettingsMsg({ type: "ok", text: "Password updated successfully." });
      setView("settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleEndOtherSessions() {
    setEndingSessions(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "logout_other_sessions" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsMsg({ type: "err", text: data.error || "Could not end other sessions." });
        return;
      }
      setSettingsMsg({ type: "ok", text: data.message || "Signed out on other devices." });
    } finally {
      setEndingSessions(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-white/[0.08] bg-[#0A1E2B] sm:max-h-[88vh] sm:max-w-[420px] sm:rounded-2xl sm:border">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          {view === "main" ? (
            <h2 className="text-[22px] font-bold tracking-tight text-white">Profile</h2>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSettingsMsg(null);
                setView(view === "settings" ? "main" : "settings");
              }}
              className="inline-flex items-center gap-1 text-[15px] font-semibold text-[#C8DCE8] transition hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
              <span>Back</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9DB6C5] transition hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          {view === "settings" ? (
            /* ================= EXACT 1WIN SETTINGS VIEW ================= */
            <div className="space-y-4 pt-1">
              <h2 className="px-1 text-[24px] font-bold tracking-tight text-white">
                Settings
              </h2>

              {settingsMsg && (
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
                    settingsMsg.type === "ok"
                      ? "border-[#1ED760]/35 bg-[#1ED760]/10 text-[#A7F3D0]"
                      : "border-[#FF3B6B]/35 bg-[#FF3B6B]/10 text-[#FF7A9A]"
                  )}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{settingsMsg.text}</span>
                </div>
              )}

              {/* Section: Main data */}
              <div className="space-y-2">
                <p className="px-1 text-[12.5px] font-medium text-[#8FA9B9]">Main data</p>
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditNameVal(profileDetails.fullName || user.username || "");
                      setSettingsMsg(null);
                      setView("edit_name");
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                  >
                    <span className="text-[14.5px] font-bold text-white">Name</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-[14px] text-[#8FA9B9]">
                      <span className="truncate">{profileDetails.fullName || user.username}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#7F9CAC]" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditDobVal(profileDetails.dateOfBirth || "");
                      setSettingsMsg(null);
                      setView("edit_dob");
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                  >
                    <span className="text-[14.5px] font-bold text-white">Date of birth</span>
                    <span className="flex items-center gap-1.5 text-[14px] text-[#8FA9B9] tabular-nums">
                      <span>{formatDobDMY(profileDetails.dateOfBirth)}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#7F9CAC]" />
                    </span>
                  </button>

                  <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
                    <span className="text-[14.5px] font-bold text-white">
                      Country of registration
                    </span>
                    <span className="flex items-center gap-2 text-[14px] text-[#8FA9B9]">
                      <span>{countryLabel}</span>
                      <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/20">
                        <EastAfricaFlagSvg country={countryCode} className="h-5 w-7 rounded-none ring-0" />
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Section: Contact info */}
              <div className="space-y-2">
                <p className="px-1 text-[12.5px] font-medium text-[#8FA9B9]">Contact info</p>
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#112F40] px-4 py-3.5">
                  <span className="text-[14.5px] font-bold text-white">Phone number</span>
                  <span className="flex items-center gap-2 text-[14px] text-[#8FA9B9]">
                    {profileDetails.phone ? (
                      <>
                        <span className="font-mono tracking-wider blur-[2px] select-none hover:blur-0 transition">
                          {maskPhoneDisplay(profileDetails.phone)}
                        </span>
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1ED760] text-[#081922]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      </>
                    ) : (
                      <span>Not set</span>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#112F40] px-4 py-3.5">
                  <span className="text-[14.5px] font-bold text-white">Email</span>
                  <span className="flex min-w-0 items-center gap-2 text-[13.5px] text-[#8FA9B9]">
                    <span className="truncate">{user.email}</span>
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1ED760] text-[#081922]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  </span>
                </div>

                <p className="px-1 text-[12px] text-[#7F9CAC]">
                  To change confirmed data{" "}
                  <button
                    type="button"
                    onClick={openSupportModal}
                    className="font-semibold text-[#2F80ED] transition hover:text-[#60AFFF] cursor-pointer"
                  >
                    contact us
                  </button>
                </p>
              </div>

              {/* Section: Security */}
              <div className="space-y-2">
                <p className="px-1 text-[12.5px] font-medium text-[#8FA9B9]">Security</p>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPwd("");
                    setNewPwd("");
                    setRepeatPwd("");
                    setSettingsMsg(null);
                    setView("edit_password");
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#112F40] px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <span className="text-[14.5px] font-bold text-white">Password</span>
                  <ChevronRight className="h-4 w-4 text-[#7F9CAC]" />
                </button>
                <p className="px-1 text-[12px] text-[#7F9CAC]">
                  Enter your current password to make changes
                </p>
              </div>

              {/* Section: Other settings */}
              <div className="space-y-2">
                <p className="px-1 text-[12.5px] font-medium text-[#8FA9B9]">Other settings</p>
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#112F40] px-4 py-3.5">
                  <div>
                    <p className="text-[14.5px] font-bold text-white">Active sessions</p>
                    <p className="text-[12px] text-[#8FA9B9]">Log out on other devices</p>
                  </div>
                  <button
                    type="button"
                    disabled={endingSessions}
                    onClick={() => void handleEndOtherSessions()}
                    className="shrink-0 rounded-lg px-2 py-1 text-[14px] font-bold text-[#F28C5C] transition hover:bg-[#F28C5C]/10 disabled:opacity-50 cursor-pointer"
                  >
                    {endingSessions ? "..." : "End"}
                  </button>
                </div>
              </div>

              {/* Bottom Full-Width Log out Button */}
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                className="mt-2 flex h-[48px] w-full items-center justify-center rounded-2xl bg-[#112F40] text-[15px] font-bold text-[#F28C5C] transition hover:bg-[#173D53] cursor-pointer"
              >
                Log out
              </button>
            </div>
          ) : view === "edit_name" ? (
            <form onSubmit={handleSaveName} className="space-y-4 pt-1">
              <h2 className="px-1 text-[22px] font-bold text-white">Change name</h2>
              {settingsMsg && (
                <p className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3 py-2 text-xs text-[#FF7A9A]">
                  {settingsMsg.text}
                </p>
              )}
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={editNameVal}
                onChange={(e) => setEditNameVal(e.target.value)}
                placeholder="Full name"
                className="h-[52px] w-full rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-4 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none focus:border-[#0075FF]"
              />
              <button
                type="submit"
                disabled={saving}
                className="h-[48px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </form>
          ) : view === "edit_dob" ? (
            <form onSubmit={handleSaveDob} className="space-y-4 pt-1">
              <h2 className="px-1 text-[22px] font-bold text-white">Date of birth</h2>
              {settingsMsg && (
                <p className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3 py-2 text-xs text-[#FF7A9A]">
                  {settingsMsg.text}
                </p>
              )}
              <input
                type="date"
                required
                value={editDobVal}
                onChange={(e) => setEditDobVal(e.target.value)}
                className="h-[52px] w-full rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-4 text-[15px] font-medium text-white outline-none focus:border-[#0075FF] [color-scheme:dark]"
              />
              <button
                type="submit"
                disabled={saving}
                className="h-[48px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </form>
          ) : view === "edit_password" ? (
            <form onSubmit={handleSavePassword} className="space-y-3.5 pt-1">
              <div>
                <h2 className="px-1 text-[22px] font-bold text-white">Password change</h2>
                <p className="mt-1 px-1 text-[13px] text-[#8FA9B9]">
                  Enter your current password to make changes
                </p>
              </div>
              {settingsMsg && (
                <p className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3 py-2 text-xs text-[#FF7A9A]">
                  {settingsMsg.text}
                </p>
              )}
              <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] focus-within:border-[#0075FF]">
                <span className="flex h-full items-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type={showCurrentPwd ? "text" : "password"}
                  required
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  placeholder="Current password"
                  className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPwd((v) => !v)}
                  className="px-3.5 text-[#7F9CAC] hover:text-white cursor-pointer"
                >
                  {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div>
                <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] focus-within:border-[#0075FF]">
                  <span className="flex h-full items-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                    <Lock className="h-4 w-4" />
                  </span>
                  <input
                    type={showNewPwd ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="New password"
                    className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="px-3.5 text-[#7F9CAC] hover:text-white cursor-pointer"
                  >
                    {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 pl-1 text-[12px] text-[#7F9CAC]">At least 8 characters</p>
              </div>

              <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] focus-within:border-[#0075FF]">
                <span className="flex h-full items-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type={showNewPwd ? "text" : "password"}
                  required
                  minLength={8}
                  value={repeatPwd}
                  onChange={(e) => setRepeatPwd(e.target.value)}
                  placeholder="Repeat new password"
                  className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="h-[48px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Changing..." : "Change"}
              </button>
            </form>
          ) : (
            /* ================= MAIN PROFILE VIEW ================= */
            <>
              {/* Centered Username + Copyable ID */}
              <div className="pt-2 pb-3 text-center">
                <h3 className="text-[22px] font-bold tracking-tight text-white">
                  {user.username}
                </h3>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[13px] font-medium text-[#8FA9B9] transition hover:bg-white/5 hover:text-white cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#1ED760]" />
                  ) : (
                    <svg
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-3.5 w-3.5 text-[#9DB6C5]"
                      aria-hidden="true"
                    >
                      <rect x="3" y="2.5" width="9.5" height="11" rx="2.2" />
                      <path
                        d="M8.5 15.5h5.3a2.2 2.2 0 0 0 2.2-2.2V7.2a2.2 2.2 0 0 0-2-2.19v7.79a2.7 2.7 0 0 1-2.7 2.7H8.5Z"
                        opacity="0.7"
                      />
                    </svg>
                  )}
                  <span className="tabular-nums">ID {displayId}</span>
                </button>
              </div>

              {/* Account Balance Card */}
              <div className="rounded-2xl bg-[#112F40] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#8FA9B9]">
                    {isDemoAccount ? "Demo Account" : "Account"}
                  </span>
                  {isDemoAccount && (
                    <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                      DEMO
                    </span>
                  )}
                </div>

                <p className="mt-1 text-[23px] font-extrabold tracking-tight text-white tabular-nums">
                  {formattedBalance}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={openDepositModal}
                    className="flex h-[44px] items-center justify-center rounded-xl bg-[#0075FF] text-[14px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.98] cursor-pointer"
                  >
                    Deposit
                  </button>
                  <button
                    type="button"
                    onClick={openWithdrawModal}
                    className="flex h-[44px] items-center justify-center rounded-xl bg-[#1E4457] text-[14px] font-bold text-white transition hover:bg-[#27556C] active:scale-[0.98] cursor-pointer"
                  >
                    Withdraw
                  </button>
                </div>
              </div>

              {/* Standalone Swap Card */}
              <div className="overflow-hidden rounded-2xl bg-[#112F40]">
                <button
                  type="button"
                  onClick={() => setSwapOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <ArrowLeftRight className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-bold leading-snug text-white">Swap</p>
                      <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                        Crypto exchange
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#0075FF] px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-white">
                    NEW
                  </span>
                </button>

                {swapOpen && (
                  <div className="border-t border-white/[0.06] bg-[#0D2635] px-4 py-3">
                    <p className="text-[11.5px] font-semibold text-[#8FA9B9]">
                      Switch active East Africa wallet (crypto exchange coming soon):
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-2">
                      {EAST_AFRICA_WALLETS.map((item) => {
                        const isActive = item.currency === activeCurrency;
                        const rowBalance =
                          user.wallets?.find((w) => w.currency === item.currency)?.balance ??
                          (isActive ? user.wallet.balance : 0);
                        return (
                          <button
                            key={item.currency}
                            type="button"
                            disabled={switchingCurrency !== null}
                            onClick={() => void handleSwitchCurrency(item.currency)}
                            className={cn(
                              "flex flex-col items-start rounded-xl px-2.5 py-2 text-left transition cursor-pointer",
                              isActive
                                ? "bg-[#1C455C] ring-1 ring-[#0075FF]"
                                : "bg-[#133346] hover:bg-[#1A4259]"
                            )}
                          >
                            <span className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "flex h-5 w-5 items-center justify-center rounded-full text-[8px] font-black",
                                  item.badgeBg,
                                  item.badgeText
                                )}
                              >
                                {item.badge}
                              </span>
                              <span className="text-xs font-bold text-white">{item.label}</span>
                            </span>
                            <span className="mt-1 truncate text-[10.5px] font-medium text-[#9DB6C5] tabular-nums">
                              {switchingCurrency === item.currency
                                ? "..."
                                : new Intl.NumberFormat("en-US", {
                                    maximumFractionDigits: 2,
                                  }).format(rowBalance)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Group 1: Bonuses, Bonus codes, VIP loyalty program */}
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40]">
                <Link
                  href="/bonuses"
                  onClick={onClose}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#163B50]"
                >
                  <Gift className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">Bonuses</p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Free spins and other offers
                    </p>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={openBonusCodeModal}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <TicketPercent className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      Bonus codes
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Code activation
                    </p>
                  </div>
                </button>

                <Link
                  href="/vip"
                  onClick={onClose}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#163B50]"
                >
                  <Trophy className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      VIP loyalty program
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Your level: Gold 1
                    </p>
                  </div>
                </Link>
              </div>

              {/* Group 2: Bet history, Transaction history */}
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40]">
                <Link
                  href="/my-bets"
                  onClick={onClose}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#163B50]"
                >
                  <Clock className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      Bet history
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Open and settled bets
                    </p>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={openTransactionsModal}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="h-5 w-5 shrink-0 text-[#9DB6C5]"
                    aria-hidden="true"
                  >
                    <path
                      d="M11 20a8 8 0 1 1 7.6-10.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 7.5V12l2.8 1.6"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <ellipse cx="17.5" cy="14" rx="3.5" ry="1.5" fill="currentColor" />
                    <path
                      d="M14 16.5c0 .83 1.57 1.5 3.5 1.5s3.5-.67 3.5-1.5M14 19c0 .83 1.57 1.5 3.5 1.5s3.5-.67 3.5-1.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      Transaction history
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Deposit and withdrawal statuses
                    </p>
                  </div>
                </button>
              </div>

              {/* Group 3: Settings & 24/7 support */}
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40]">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsMsg(null);
                    setView("settings");
                  }}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <Settings className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      Settings
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Edit personal data
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={openSupportModal}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#163B50] cursor-pointer"
                >
                  <Headphones className="h-5 w-5 shrink-0 text-[#9DB6C5]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-white">
                      24/7 support
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Live Online Support chat
                    </p>
                  </div>
                </button>
              </div>

              {/* Log out */}
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40]">
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(true)}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#FF3B6B]/10 cursor-pointer"
                >
                  <LogOut className="h-5 w-5 shrink-0 text-[#FF4D77]" />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold leading-snug text-[#FF5E84]">
                      Log out
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#8FA9B9]">
                      Sign out of {user.email}
                    </p>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Logout Confirmation Dialog */}
      {confirmLogoutOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setConfirmLogoutOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl border border-white/10 bg-[#0B2331] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-white">Log out?</h3>
            <p className="mt-1.5 text-xs text-[#9AB4C3]">
              Are you sure you want to log out of your account?
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(false)}
                className="rounded-xl bg-[#163A4E] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1E4E68] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmLogoutOpen(false);
                  onClose();
                  await logout();
                }}
                className="rounded-xl bg-[#FF3B6B] py-2.5 text-xs font-black text-white transition hover:bg-[#FF557F] cursor-pointer"
              >
                Yes, log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
