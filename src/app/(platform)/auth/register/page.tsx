"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, UserCheck, ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { RegistrationForm } from "@/components/auth/RegistrationForm";
import { useAuth } from "@/context/AuthContext";
import { formatMoney } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOutToRegister() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto max-w-[420px] py-4">
      <div className="rounded-2xl border border-white/10 bg-[#0B2331] p-6 shadow-2xl">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="horizontal-dark" className="h-10" />
        </div>

        {user ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Already Signed In</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9AB4C3]">
                You are already logged in as{" "}
                <strong className="text-white">{user.username}</strong> (balance:{" "}
                <strong className="text-amber-300 tabular-nums">
                  {formatMoney(user.wallet.balance, user.wallet.currency)}
                </strong>
                ). That&apos;s why your balance appears in the top bar.
              </p>
              <p className="mt-2 text-[11px] text-[#7F9EB0]">
                Registration links are for new players. To register a brand-new account using
                this referral link, sign out first.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => router.push("/")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] text-sm font-bold text-white transition hover:bg-[#1A88FF] cursor-pointer"
              >
                <span>Continue Playing</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOutToRegister}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#102E40] text-sm font-semibold text-white/90 transition hover:bg-[#163B52] cursor-pointer disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" />
                <span>{signingOut ? "Signing out…" : "Sign Out & Register New Account"}</span>
              </button>
            </div>
          </div>
        ) : (
          <RegistrationForm
            onSuccess={() => router.push("/profile")}
            onSwitchToLogin={() => router.push("/auth/login")}
          />
        )}
      </div>
    </div>
  );
}
