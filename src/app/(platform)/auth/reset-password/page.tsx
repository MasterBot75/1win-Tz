"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound } from "lucide-react";

export default function ResetPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request", email }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to request reset");
      return;
    }
    setMessage(data.message);
    if (data.demoResetToken) {
      setToken(data.demoResetToken);
    }
    setStep("confirm");
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", token, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Reset failed");
      return;
    }
    setMessage(data.message);
    setStep("done");
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0075FF]/15 text-[#38BDF8]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Reset Password</h1>
            <p className="text-xs text-[#8EA8B8]">Secure token-based password recovery</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {message}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">Account Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="player@1wintz.demo"
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0075FF] py-2.5 text-sm font-black text-white hover:bg-[#1A88FF]"
            >
              Generate Reset Token
            </button>
          </form>
        )}

        {step === "confirm" && (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">Reset Token</label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#CBD5E1]">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-[#21485F] bg-[#132F3F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#0075FF]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0075FF] py-2.5 text-sm font-black text-white hover:bg-[#1A88FF]"
            >
              Update Password
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#38BDF8]" />
            <Link
              href="/auth/login"
              className="block w-full rounded-xl bg-[#0075FF] py-2.5 text-sm font-black text-white"
            >
              Return to Log In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
