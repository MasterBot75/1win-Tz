"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Eye, EyeOff, Lock, Mail, Phone } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { SlidePuzzleModal } from "@/components/partners/SlidePuzzleModal";
import { PageLoadingScreen } from "@/components/brand/PageLoadingScreen";
import { useAuth } from "@/context/AuthContext";
import { cn, sanitizeEastAfricaLocalPhone } from "@/lib/utils";

const LOGIN_COUNTRIES: Array<{
  code: "TZ" | "KE" | "UG";
  name: string;
  dial: string;
  placeholder: string;
}> = [
  { code: "TZ", name: "Tanzania", dial: "+255", placeholder: "000 000 000" },
  { code: "KE", name: "Kenya", dial: "+254", placeholder: "700 000 000" },
  { code: "UG", name: "Uganda", dial: "+256", placeholder: "700 000 000" },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [channel, setChannel] = useState<"phone" | "email">("phone");
  const [country, setCountry] = useState<"TZ" | "KE" | "UG">("TZ");
  const [countryOpen, setCountryOpen] = useState(false);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [postPuzzleLoading, setPostPuzzleLoading] = useState(false);

  const selectedCountry =
    LOGIN_COUNTRIES.find((c) => c.code === country) || LOGIN_COUNTRIES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (channel === "phone" && sanitizeEastAfricaLocalPhone(phoneLocal, selectedCountry.dial).length !== 9) {
      setError(`Enter a valid 9-digit ${selectedCountry.name} mobile number.`);
      return;
    }
    if (channel === "email" && identifier.trim().length < 2) {
      setError("Enter your email or username.");
      return;
    }
    setPuzzleOpen(true);
  };

  const executeLoginAfterPuzzle = async () => {
    setPuzzleOpen(false);
    setSubmitting(true);
    setPostPuzzleLoading(true);
    const startedAt = Date.now();
    try {
      let loginId = identifier.trim();
      if (channel === "phone") {
        const cleanDigits = sanitizeEastAfricaLocalPhone(phoneLocal, selectedCountry.dial);
        loginId = `${selectedCountry.dial}${cleanDigits}`;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: loginId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPostPuzzleLoading(false);
        setError(data.error || "Login failed");
        return;
      }
      await refreshUser();
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1800) {
        await new Promise((r) => setTimeout(r, 1800 - elapsed));
      }
      router.push("/");
    } catch {
      setPostPuzzleLoading(false);
      setError("Network error while logging in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[430px] py-6">
      <div className="rounded-2xl border border-white/10 bg-[#0A1E2B] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="text-[22px] font-bold tracking-tight text-white">Login</h1>
          <BrandLogo variant="compact" className="h-7" />
        </div>

        {/* Phone | Email Toggle */}
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#06151E] p-1">
          <button
            type="button"
            onClick={() => setChannel("phone")}
            className={cn(
              "flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14px] font-bold transition",
              channel === "phone"
                ? "bg-[#1A4B63] text-white shadow-xs"
                : "text-[#C5D8E4] hover:text-white"
            )}
          >
            <Phone className="h-4 w-4 fill-current" />
            <span>Phone</span>
          </button>
          <button
            type="button"
            onClick={() => setChannel("email")}
            className={cn(
              "flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14px] font-bold transition",
              channel === "email"
                ? "bg-[#1A4B63] text-white shadow-xs"
                : "text-[#C5D8E4] hover:text-white"
            )}
          >
            <Mail className="h-4 w-4" />
            <span>Email</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {channel === "phone" ? (
            <div className="relative flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
              <button
                type="button"
                onClick={() => setCountryOpen((v) => !v)}
                className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/10 px-3.5 text-white hover:bg-white/5"
              >
                <EastAfricaFlagSvg country={selectedCountry.code} className="h-4 w-6" />
                <ChevronDown className="h-4 w-4 text-[#9AB4C3]" />
              </button>
              <span className="pl-3.5 text-[15px] font-semibold text-white select-none">
                {selectedCountry.dial}
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={9}
                required
                autoComplete="tel-national"
                value={phoneLocal}
                onChange={(e) =>
                  setPhoneLocal(sanitizeEastAfricaLocalPhone(e.target.value, selectedCountry.dial))
                }
                onPaste={(e) => {
                  e.preventDefault();
                  setPhoneLocal(
                    sanitizeEastAfricaLocalPhone(
                      e.clipboardData.getData("text"),
                      selectedCountry.dial
                    )
                  );
                }}
                placeholder={selectedCountry.placeholder}
                className="h-full w-full bg-transparent pr-3.5 pl-2 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
              />
              {countryOpen && (
                <div className="absolute top-[calc(100%+6px)] right-0 left-0 z-30 overflow-hidden rounded-xl border border-white/10 bg-[#0E2736] p-1 shadow-2xl">
                  {LOGIN_COUNTRIES.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setCountry(opt.code);
                        setCountryOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition",
                        country === opt.code
                          ? "bg-[#194055] font-extrabold text-white"
                          : "font-semibold text-[#CFE2EC] hover:bg-[#143345]"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <EastAfricaFlagSvg country={opt.code} className="h-4 w-6" />
                        <span>{opt.name}</span>
                      </span>
                      <span className="flex items-center gap-2 font-mono font-bold text-[#8EA8B8]">
                        {opt.dial}
                        {country === opt.code && <Check className="h-3.5 w-3.5 text-[#38BDF8]" />}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
              <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                <Mail className="h-4 w-4" />
              </span>
              <input
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Email or Username"
                className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
              />
            </div>
          )}

          <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
            <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
              <Lock className="h-4 w-4" />
            </span>
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="px-3.5 text-[#7F9CAC] hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
            </button>
          </div>

          <div className="flex justify-end pt-0.5">
            <Link
              href="/auth/reset-password"
              className="text-[13.5px] font-semibold text-[#2F80ED] hover:text-[#60AFFF]"
            >
              Forgot your password?
            </Link>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] disabled:opacity-60"
          >
            {submitting ? "Logging in..." : "Log in"}
          </button>
        </form>

        <div className="mt-6 text-center text-[13.5px] text-[#9AB4C3]">
          <p>Don&apos;t have an account?</p>
          <Link
            href="/auth/register"
            className="mt-1 inline-block text-[14px] font-bold text-[#2F80ED] hover:text-[#60AFFF]"
          >
            Register
          </Link>
        </div>
      </div>

      <SlidePuzzleModal
        open={puzzleOpen}
        onClose={() => setPuzzleOpen(false)}
        onVerified={executeLoginAfterPuzzle}
      />

      {postPuzzleLoading && <PageLoadingScreen />}
    </div>
  );
}
