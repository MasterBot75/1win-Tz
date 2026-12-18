"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Lock, Mail, Phone, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { RegistrationForm } from "@/components/auth/RegistrationForm";
import { cn } from "@/lib/utils";

interface AuthModalProps {
  open: boolean;
  mode: "login" | "register";
  onSwitchMode: (mode: "login" | "register") => void;
  onClose: () => void;
}

/**
 * 1WIN TZ Dark Petrol-Navy Auth Modal:
 * - Login: Phone | Email segmented toggle + Password + Forgot your password?
 * - Registration: Shared RegistrationForm (Social | Quick, strictly TZ/KE/UG currencies & flags)
 */
export function AuthModal({ open, mode, onSwitchMode, onClose }: AuthModalProps) {
  const { refreshUser } = useAuth();
  const [channel, setChannel] = useState<"email" | "phone">("email");
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("+255");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open, mode, channel]);

  if (!open) return null;

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const loginId = channel === "phone" ? phone.trim() : identifier.trim();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: loginId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        return;
      }
      await refreshUser();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 max-h-[92vh] w-full max-w-[400px] overflow-y-auto rounded-2xl border border-white/10 bg-[#0B2331] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#153547] hover:text-white"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {mode === "register" ? (
          <RegistrationForm
            onSuccess={onClose}
            onSwitchToLogin={() => onSwitchMode("login")}
          />
        ) : (
          <>
            <h2 className="mb-5 text-xl font-black text-white">Login</h2>

            {/* Phone / Email Segmented Toggle */}
            <div className="mb-4 grid grid-cols-2 rounded-xl bg-[#071822] p-1 ring-1 ring-white/[0.06]">
              <button
                type="button"
                onClick={() => setChannel("phone")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-extrabold transition",
                  channel === "phone"
                    ? "bg-[#194055] text-white shadow-xs"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                <Phone className="h-3.5 w-3.5" />
                <span>Phone</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel("email")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-extrabold transition",
                  channel === "email"
                    ? "bg-[#194055] text-white shadow-xs"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email</span>
              </button>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-3">
              {channel === "email" ? (
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Email or Username"
                    className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-3.5 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none transition focus:border-[#0075FF]"
                  />
                </div>
              ) : (
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+255 / +254 / +256"
                    className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-3.5 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none transition focus:border-[#0075FF]"
                  />
                </div>
              )}

              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-white/10 bg-[#081A25] py-3 pr-10 pl-10 text-xs font-semibold text-white placeholder-[#7F9CAC] outline-none transition focus:border-[#0075FF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#7F9CAC] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setChannel("email");
                    setIdentifier("player@1wintz.demo");
                    setPassword("Player1WinTZ!2026");
                  }}
                  className="text-[11px] font-bold text-[#7F9CAC] transition hover:text-[#1ED760]"
                >
                  Fill Demo Account
                </button>
                <Link
                  href="/auth/reset-password"
                  onClick={onClose}
                  className="text-xs font-bold text-[#2D93FF] hover:text-[#60AFFF]"
                >
                  Forgot your password?
                </Link>
              </div>

              {error && (
                <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3 py-2 text-xs font-semibold text-[#FF7A9A]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 w-full rounded-xl bg-[#0075FF] py-3 text-sm font-black text-white shadow-[0_6px_22px_rgba(0,117,255,0.45)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? "Logging in..." : "Log in"}
              </button>
            </form>

            <div className="mt-5 text-center text-xs text-[#9AB4C3]">
              <p>Don&apos;t have an account?</p>
              <button
                type="button"
                onClick={() => onSwitchMode("register")}
                className="mt-0.5 font-extrabold text-[#2D93FF] hover:text-[#60AFFF]"
              >
                Register
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
