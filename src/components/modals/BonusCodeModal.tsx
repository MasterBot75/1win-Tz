"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

interface BonusCodeModalProps {
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
}

/**
 * Exact 1win "Bonus code activation" modal matching the uploaded screenshot:
 * - Header: < Back (left) + X close (right)
 * - Title: "Bonus code activation"
 * - Subtitle: "The funds are credited to your account Terms and conditions"
 * - Floating-label Code input + full-width Activate button
 */
export function BonusCodeModal({ open, onClose, onBack }: BonusCodeModalProps) {
  const { user, refreshUser } = useAuth();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCode("");
      setError(null);
      setSuccessMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = code.trim().length >= 3 && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/wallet/bonus-codes/redeem", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invalid or expired bonus code.");
        return;
      }
      setSuccessMsg(data.message || "Bonus funds credited to your account!");
      setCode("");
      if (user) await refreshUser();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] min-h-[540px] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-white/[0.08] bg-[#0A1E2B] px-5 pt-5 pb-8 shadow-2xl sm:min-h-[600px] sm:max-w-[420px] sm:rounded-2xl sm:border sm:px-6">
        {/* Top Row: < Back | X */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack || onClose}
            className="inline-flex items-center gap-1 text-[15px] font-semibold text-[#C8DCE8] transition hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bonus code activation"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Title & Subtitle */}
        <div className="mt-5">
          <h2 className="text-[24px] font-bold tracking-tight text-white">
            Bonus code activation
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-snug text-[#9AB4C3]">
            The funds are credited to your account{" "}
            <Link
              href="/promotions"
              onClick={onClose}
              className="font-medium text-[#2F80ED] transition hover:text-[#60AFFF]"
            >
              Terms and conditions
            </Link>
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-3.5 py-2 transition focus-within:border-[#0075FF]">
            <label className="block text-[11px] font-medium text-[#8FA9B9]">
              Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError(null);
                setSuccessMsg(null);
              }}
              autoComplete="off"
              maxLength={32}
              placeholder=""
              className="mt-0.5 w-full bg-transparent font-mono text-[15px] font-semibold tracking-wider text-white outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 px-3.5 py-3 text-xs font-semibold text-[#A7F3D0]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1ED760]" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className={cn(
              "h-[48px] w-full rounded-xl text-[15px] font-bold transition active:scale-[0.99]",
              canSubmit
                ? "bg-[#0075FF] text-white hover:bg-[#1A88FF] cursor-pointer"
                : "bg-[#1A3546] text-[#7D99AA] cursor-not-allowed"
            )}
          >
            {submitting ? "Activating..." : "Activate"}
          </button>
        </form>
      </div>
    </div>
  );
}
