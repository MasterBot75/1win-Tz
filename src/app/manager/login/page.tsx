"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";

export default function ManagerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/manager/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to authenticate manager credentials.");
        setLoading(false);
        return;
      }
      router.push("/manager");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EDF1F6] text-[#2D3B4E] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-[0_18px_50px_rgba(45,59,78,0.12)] border border-[#E6ECF2] overflow-hidden">
        {/* Top slate-navy band echoing the floating sidebar */}
        <div className="bg-[#3B4B5E] px-8 py-7 text-white relative overflow-hidden">
          <div className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full border-[14px] border-[#F2C97D]/70" />
          <div className="pointer-events-none absolute -right-2 -bottom-12 w-24 h-24 rounded-full border-[12px] border-[#56C3E8]/75" />
          <div className="relative flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-[#F2C97D]" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white">
                1win <span className="text-[#F2C97D]">Manager</span>
              </h1>
              <p className="text-xs text-white/75">
                Affiliate Network &amp; Partner Governance
              </p>
            </div>
          </div>
        </div>

        <div className="p-8">
          <div className="mb-5 rounded-xl border border-[#E8EDF3] bg-[#F5F7FA] p-3 flex items-start gap-2.5 text-xs text-[#516176]">
            <Lock className="w-4 h-4 text-[#3B4B5E] shrink-0 mt-0.5" />
            <span>
              Authorised management access only. Ordinary players and affiliate partners
              cannot sign in to this console.
            </span>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#F7C3CE] bg-[#FFF0F3] p-3 flex items-center gap-2 text-xs text-[#C83755]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Manager Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="manager@1win.tz"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#2D3B4E] placeholder-slate-400 focus:outline-none focus:border-[#3B4B5E] focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-10 py-2.5 text-sm text-[#2D3B4E] placeholder-slate-400 focus:outline-none focus:border-[#3B4B5E] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#3B4B5E]"
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#3B4B5E] hover:bg-[#2F3D4E] disabled:opacity-60 text-white font-bold text-sm py-2.5 px-4 flex items-center justify-center gap-2 transition cursor-pointer shadow-md shadow-[#3B4B5E]/20"
            >
              {loading ? "Authenticating…" : "Sign in to Manager Dashboard"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] text-[#94A3B8]">
            All manager sign-ins and permission changes are recorded in the audit log.
          </p>
        </div>
      </div>
    </div>
  );
}
