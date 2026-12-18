"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  Gift,
  LogOut,
  Percent,
  ReceiptText,
  Settings,
  Shield,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { formatMoney } from "@/lib/utils";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Exact 1win-inspired centered dark petrol-navy Profile Modal:
 * Username + copyable ID, Demo Account balance card (Demo Top-Up & Withdraw notice),
 * Bonuses / VIP / Bet History / Transaction History / Settings / Logout cards.
 */
export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { user, isAdmin, logout } = useAuth();
  const { openDepositModal, openWithdrawModal } = useModal();
  const [copied, setCopied] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  if (!open || !user) return null;

  const isDemoAccount = user.wallet.walletType === "demo";
  const displayId = `31790${String(user.id).padStart(4, "0")}`;

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(displayId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-[390px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B2331] shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-base font-black text-white">Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#153547] hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-5">
          {/* Centered Username + Copyable ID */}
          <div className="py-1 text-center">
            <h3 className="text-lg font-black text-white">{user.username}</h3>
            <button
              type="button"
              onClick={handleCopyId}
              className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#8EA8B8] transition hover:bg-white/5 hover:text-white"
            >
              {copied ? (
                <Check className="h-3 w-3 text-[#1ED760]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>ID {displayId}</span>
            </button>
          </div>

          {/* Account Balance Card */}
          <div className="rounded-2xl bg-[#112F40] p-4 ring-1 ring-white/[0.05]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#8EA8B8]">
                {isDemoAccount ? "Demo Account" : "Account"}
              </span>
              {isDemoAccount && (
                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                  DEMO ACCOUNT
                </span>
              )}
            </div>
            <p className="mt-1 text-2xl font-black tracking-tight text-white tabular-nums">
              {formatMoney(user.wallet.balance, user.wallet.currency)}
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={openDepositModal}
                className="rounded-xl bg-[#0075FF] py-2.5 text-xs font-black text-white shadow-[0_4px_16px_rgba(0,117,255,0.4)] transition hover:bg-[#1A88FF] active:scale-[0.98]"
              >
                Deposit
              </button>
              <button
                type="button"
                onClick={openWithdrawModal}
                className="rounded-xl bg-[#1A3F52] py-2.5 text-xs font-extrabold text-[#D6E6F0] transition hover:bg-[#234F66]"
              >
                Withdraw
              </button>
            </div>
          </div>

          {/* Group 1: Bonuses, Bonus codes, VIP loyalty program */}
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40] ring-1 ring-white/[0.05]">
            <Link
              href="/promotions"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <Gift className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Bonuses</p>
                <p className="text-[11px] text-[#8EA8B8]">Promotions and offers</p>
              </div>
            </Link>
            <Link
              href="/promotions"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <Percent className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Bonus codes</p>
                <p className="text-[11px] text-[#8EA8B8]">Code activation</p>
              </div>
            </Link>
            <Link
              href="/promotions"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <Trophy className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">VIP loyalty program</p>
                <p className="text-[11px] text-[#8EA8B8]">Your level: Gold 1</p>
              </div>
            </Link>
          </div>

          {/* Group 2: Bet history & Transaction history */}
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40] ring-1 ring-white/[0.05]">
            <Link
              href="/my-bets"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <Clock className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Bet history</p>
                <p className="text-[11px] text-[#8EA8B8]">Open and settled bets</p>
              </div>
            </Link>
            <Link
              href="/profile"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <ReceiptText className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Transaction history</p>
                <p className="text-[11px] text-[#8EA8B8]">Deposit and withdrawal statuses</p>
              </div>
            </Link>
          </div>

          {/* Group 3: Settings, Admin & Logout */}
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#112F40] ring-1 ring-white/[0.05]">
            <Link
              href="/profile"
              onClick={onClose}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
            >
              <Settings className="h-4.5 w-4.5 shrink-0 text-[#9AB4C3]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Settings</p>
                <p className="text-[11px] text-[#8EA8B8]">
                  Edit personal data, security &amp; responsible gambling
                </p>
              </div>
            </Link>

            {isAdmin && (
              <Link
                href="/admin"
                onClick={onClose}
                className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#163A4E]"
              >
                <Shield className="h-4.5 w-4.5 shrink-0 text-[#38BDF8]" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#38BDF8]">Admin Dashboard</p>
                  <p className="text-[11px] text-[#8EA8B8]">
                    Users, sports sync, markets &amp; audit logs
                  </p>
                </div>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#FF3B6B]/10"
            >
              <LogOut className="h-4.5 w-4.5 shrink-0 text-[#FF3B6B]" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#FF5E84]">Log out</p>
                <p className="text-[11px] text-[#8EA8B8]">Sign out of {user.email}</p>
              </div>
            </button>
          </div>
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
                className="rounded-xl bg-[#163A4E] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1E4E68]"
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
                className="rounded-xl bg-[#FF3B6B] py-2.5 text-xs font-black text-white transition hover:bg-[#FF557F]"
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
