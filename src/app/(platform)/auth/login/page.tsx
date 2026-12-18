"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, KeyRound, Lock, Mail } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      await refreshUser();
      router.push("/");
    } catch {
      setError("Network error while logging in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-6 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo variant="horizontal-dark" className="h-10" />
          <h1 className="mt-4 text-xl font-black text-white">Welcome Back</h1>
          <p className="mt-1 text-xs text-[#8EA8B8]">
            Log in to your 1WIN TZ Demo Account (TZS Demo Credits)
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FF3B5C]" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#CBD5E1]">
              Email or Username
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="player@1wintz.demo or juma_tz"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] py-2.5 pr-3 pl-9 text-sm text-white placeholder-[#64748B] outline-none focus:border-[#0075FF]"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-[#CBD5E1]">Password</label>
              <Link
                href="/auth/reset-password"
                className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] py-2.5 pr-3 pl-9 text-sm text-white placeholder-[#64748B] outline-none focus:border-[#0075FF]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#0075FF] py-3 text-sm font-black text-white shadow-[0_0_24px_rgba(0,117,255,0.25)] transition hover:bg-[#1A88FF] disabled:opacity-60"
          >
            {submitting ? "Signing In..." : "Log In to 1WIN TZ"}
          </button>
        </form>

        {/* Development Quick-Fill Credentials */}
        <div className="mt-5 rounded-xl border border-[#1A3B4E] bg-[#0A1C27] p-3 text-[11px]">
          <p className="mb-2 flex items-center gap-1.5 font-bold text-amber-300">
            <KeyRound className="h-3.5 w-3.5" />
            Demo Environment Test Accounts
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setIdentifier("player@1wintz.demo");
                setPassword("Player1WinTZ!2026");
              }}
              className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-2 text-left transition hover:border-[#0075FF]"
            >
              <span className="block font-bold text-white">Demo Player</span>
              <span className="text-[10px] text-[#8EA8B8]">player@1wintz.demo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIdentifier("admin@1wintz.demo");
                setPassword("Admin1WinTZ!2026");
              }}
              className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-2 text-left transition hover:border-[#0075FF]"
            >
              <span className="block font-bold text-[#38BDF8]">Super Admin</span>
              <span className="text-[10px] text-[#8EA8B8]">admin@1wintz.demo</span>
            </button>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-[#8EA8B8]">
          New to 1WIN TZ?{" "}
          <Link href="/auth/register" className="font-bold text-[#38BDF8] hover:underline">
            Create Demo Account
          </Link>
        </p>
      </div>
    </div>
  );
}
