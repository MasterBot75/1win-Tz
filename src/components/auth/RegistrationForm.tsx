"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { SlidePuzzleModal } from "@/components/partners/SlidePuzzleModal";
import { PageLoadingScreen } from "@/components/brand/PageLoadingScreen";
import { cn, sanitizeEastAfricaLocalPhone } from "@/lib/utils";

type AllowedCountry = "TZ" | "KE" | "UG";

const EAST_AFRICA_OPTIONS: Array<{
  code: AllowedCountry;
  name: string;
  currency: "TZS" | "KES" | "UGX";
  currencyLabel: string;
  dial: string;
  placeholder: string;
}> = [
  {
    code: "TZ",
    name: "Tanzania",
    currency: "TZS",
    currencyLabel: "Tanzanian Shilling (TZS)",
    dial: "+255",
    placeholder: "754 123 456",
  },
  {
    code: "KE",
    name: "Kenya",
    currency: "KES",
    currencyLabel: "Kenyan Shilling (KES)",
    dial: "+254",
    placeholder: "712 345 678",
  },
  {
    code: "UG",
    name: "Uganda",
    currency: "UGX",
    currencyLabel: "Ugandan Shilling (UGX)",
    dial: "+256",
    placeholder: "772 123 456",
  },
];

function CountryFlagBadge({ country }: { country: AllowedCountry }) {
  if (country === "TZ") {
    return (
      <svg viewBox="0 0 24 16" className="h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/15">
        <rect width="24" height="16" fill="#1EB53A" />
        <polygon points="0,16 24,0 24,16" fill="#00A3DD" />
        <line x1="-2" y1="17" x2="26" y2="-1" stroke="#FCD116" strokeWidth="5.8" />
        <line x1="-2" y1="17" x2="26" y2="-1" stroke="#000000" strokeWidth="3.8" />
      </svg>
    );
  }
  if (country === "KE") {
    return (
      <svg viewBox="0 0 24 16" className="h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/15">
        <rect width="24" height="5" y="0" fill="#000000" />
        <rect width="24" height="1" y="5" fill="#FFFFFF" />
        <rect width="24" height="4" y="6" fill="#BB0000" />
        <rect width="24" height="1" y="10" fill="#FFFFFF" />
        <rect width="24" height="5" y="11" fill="#006600" />
        <ellipse cx="12" cy="8" rx="2.2" ry="3.8" fill="#BB0000" stroke="#FFFFFF" strokeWidth="0.6" />
      </svg>
    );
  }
  // Uganda
  return (
    <svg viewBox="0 0 24 16" className="h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-white/15">
      <rect width="24" height="2.67" y="0" fill="#000000" />
      <rect width="24" height="2.67" y="2.67" fill="#FCDC04" />
      <rect width="24" height="2.67" y="5.34" fill="#D90000" />
      <rect width="24" height="2.67" y="8" fill="#000000" />
      <rect width="24" height="2.67" y="10.67" fill="#FCDC04" />
      <rect width="24" height="2.67" y="13.34" fill="#D90000" />
      <circle cx="12" cy="8" r="2.6" fill="#FFFFFF" />
      <circle cx="12" cy="8" r="1.2" fill="#D90000" />
    </svg>
  );
}

interface RegistrationFormProps {
  hideTitle?: boolean;
  onSuccess?: () => void;
  onSwitchToLogin?: () => void;
}

/**
 * 1WIN TZ Registration Form using the exact structure & copy from the user's reference
 * ("Choose a convenient method of registration", Social | Quick, Currency dropdown,
 * Flag + Dial Code phone row, Email, Password, Add promocode, User Agreement checkbox, Register)
 * strictly restricted to Tanzania, Kenya, and Uganda in 1WIN TZ's dark petrol-navy & royal blue palette.
 */
export function RegistrationForm({
  hideTitle = false,
  onSuccess,
  onSwitchToLogin,
}: RegistrationFormProps) {
  const { refreshUser } = useAuth();
  const [country, setCountry] = useState<AllowedCountry>("TZ");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPromo, setShowPromo] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [urlRefSlug, setUrlRefSlug] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const refParam = sp.get("ref") || window.sessionStorage.getItem("1wintz_ref");
    const promoParam = sp.get("promo") || window.sessionStorage.getItem("1wintz_promo");
    if (sp.get("ref")) window.sessionStorage.setItem("1wintz_ref", sp.get("ref")!.trim());
    if (sp.get("promo")) window.sessionStorage.setItem("1wintz_promo", sp.get("promo")!.trim().toUpperCase());
    if (refParam) setUrlRefSlug(refParam.trim());
    if (promoParam) {
      setPromoCode(promoParam.trim().toUpperCase());
      setShowPromo(true);
    }
  }, []);
  const [agreed, setAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [postPuzzleLoading, setPostPuzzleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = EAST_AFRICA_OPTIONS.find((c) => c.code === country) || EAST_AFRICA_OPTIONS[0];
  const strengthScore =
    (password.length >= 8 ? 1 : 0) +
    (/[A-Z]/.test(password) && /[0-9]/.test(password) ? 1 : 0) +
    (password.length >= 12 || /[^A-Za-z0-9]/.test(password) ? 1 : 0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!agreed) {
      setError("Please confirm that you agree with the Conditions of the 1WIN website User Agreement.");
      return;
    }

    const cleanLocal = sanitizeEastAfricaLocalPhone(phoneLocal, selected.dial);
    if (cleanLocal.length !== 9) {
      setError(`Enter a valid 9-digit ${selected.name} mobile number.`);
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setPuzzleOpen(true);
  }

  async function executeRegisterAfterPuzzle() {
    setPuzzleOpen(false);
    setSubmitting(true);
    setPostPuzzleLoading(true);
    const startedAt = Date.now();
    try {
      const cleanLocal = sanitizeEastAfricaLocalPhone(phoneLocal, selected.dial);
      const fullPhone = cleanLocal ? `${selected.dial}${cleanLocal}` : undefined;

      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: selected.code,
          currency: selected.currency,
          phone: fullPhone,
          email: email.trim(),
          password,
          promoCode: promoCode.trim() || undefined,
          refSlug: urlRefSlug || undefined,
          confirmAge18: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPostPuzzleLoading(false);
        setError(data.error || "Registration failed.");
        return;
      }
      await refreshUser();
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1800) {
        await new Promise((r) => setTimeout(r, 1800 - elapsed));
      }
      setPostPuzzleLoading(false);
      onSuccess?.();
    } catch {
      setPostPuzzleLoading(false);
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {!hideTitle && (
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-white">Registration</h2>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* 1. Currency Selector (Strictly TZS / KES / UGX only) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setCurrencyOpen((v) => !v);
              setCountryOpen(false);
            }}
            className="flex h-[52px] w-full items-center justify-between rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-3.5 text-left transition hover:border-white/25"
          >
            <span className="flex items-center gap-2.5 text-[14px]">
              <CountryFlagBadge country={selected.code} />
              <span className="font-bold text-[#8EA8B8]">{selected.currency}</span>
              <span className="font-semibold text-white">{selected.currencyLabel}</span>
            </span>
            <ChevronDown className="h-4 w-4 text-[#9AB4C3]" />
          </button>

          {currencyOpen && (
            <div className="absolute top-[calc(100%+6px)] right-0 left-0 z-30 overflow-hidden rounded-xl border border-white/10 bg-[#0E2736] p-1 shadow-2xl">
              {EAST_AFRICA_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setCountry(opt.code);
                    setCurrencyOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition",
                    country === opt.code
                      ? "bg-[#194055] font-extrabold text-white"
                      : "font-semibold text-[#CFE2EC] hover:bg-[#143345]"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <CountryFlagBadge country={opt.code} />
                    <span className="font-black text-[#8EA8B8]">{opt.currency}</span>
                    <span>{opt.currencyLabel}</span>
                  </span>
                  {country === opt.code && <Check className="h-3.5 w-3.5 text-[#38BDF8]" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Phone Input with Flag & Country Code Selector (Strictly TZ / KE / UG only) */}
        <div className="relative flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
          <button
            type="button"
            onClick={() => {
              setCountryOpen((v) => !v);
              setCurrencyOpen(false);
            }}
            aria-label="Select country"
            className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/10 px-3.5 text-white hover:bg-white/5"
          >
            <CountryFlagBadge country={selected.code} />
            <ChevronDown className="h-4 w-4 text-[#9AB4C3]" />
          </button>

          <span className="pl-3.5 text-[15px] font-semibold text-white select-none">
            {selected.dial}
          </span>
          <input
            type="tel"
            inputMode="numeric"
            maxLength={9}
            required
            autoComplete="tel-national"
            value={phoneLocal}
            onChange={(e) => setPhoneLocal(sanitizeEastAfricaLocalPhone(e.target.value, selected.dial))}
            onPaste={(e) => {
              e.preventDefault();
              setPhoneLocal(
                sanitizeEastAfricaLocalPhone(e.clipboardData.getData("text"), selected.dial)
              );
            }}
            placeholder={selected.placeholder}
            className="h-full w-full bg-transparent pr-3.5 pl-2 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
          />

          {countryOpen && (
            <div className="absolute top-[calc(100%+6px)] right-0 left-0 z-30 overflow-hidden rounded-xl border border-white/10 bg-[#0E2736] p-1 shadow-2xl">
              {EAST_AFRICA_OPTIONS.map((opt) => (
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
                    <CountryFlagBadge country={opt.code} />
                    <span>{opt.name}</span>
                  </span>
                  <span className="font-mono font-bold text-[#8EA8B8]">{opt.dial}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3. Email Input with Icon Divider */}
        <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
          <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
            <Mail className="h-4 w-4" />
          </span>
          <input
            type="email"
            required
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
          />
        </div>

        {/* 4. Password Input with Lock Icon Divider, Show/Hide Eye & Strength Dots */}
        <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
          <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
            <Lock className="h-4 w-4" />
          </span>
          <input
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
          />
          <div className="mr-3 flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-[#7F9CAC] transition hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
            </button>
            <div className="flex items-center gap-1" title="Password strength">
              {[1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className={cn(
                    "h-1.5 w-1.5 rounded-full transition",
                    strengthScore >= dot
                      ? strengthScore === 3
                        ? "bg-[#1ED760]"
                        : strengthScore === 2
                        ? "bg-[#0075FF]"
                        : "bg-amber-400"
                      : "bg-white/20"
                  )}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 5. Add promocode toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowPromo((v) => !v)}
            className="text-[13px] font-semibold text-[#2F80ED] transition hover:text-[#60AFFF]"
          >
            {showPromo ? "Hide promocode" : "+ Add promocode"}
          </button>

          {showPromo && (
            <input
              type="text"
              autoCapitalize="characters"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Enter promocode (optional)"
              className="mt-2 h-[48px] w-full rounded-xl border border-[#243E4F] bg-[#0A1E2B] px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none focus:border-[#0075FF]"
            />
          )}
        </div>

        {/* 6. User Agreement Checkbox */}
        <label className="flex cursor-pointer items-start gap-2.5 pt-0.5 text-[12px] leading-snug text-[#9AB4C3]">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0075FF]"
          />
          <span>
            I confirm that I have read and fully agree with{" "}
            <span className="text-[#CFE2EC] underline underline-offset-2">
              Conditions of the 1WIN website User Agreement
            </span>
          </span>
        </label>

        {error && (
          <div className="rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF7A9A]">
            {error}
          </div>
        )}

        {/* 7. Full-width Royal Blue Register CTA */}
        <button
          type="submit"
          disabled={submitting || !agreed}
          className="h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-50"
        >
          {submitting ? "Creating account..." : "Register"}
        </button>
      </form>

      {/* 8. Centered Footer Login Switcher */}
      <div className="pt-2 text-center text-[13.5px] text-[#9AB4C3]">
        <p>Already have an account?</p>
        {onSwitchToLogin ? (
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="mt-1 text-[14px] font-bold text-[#2F80ED] transition hover:text-[#60AFFF]"
          >
            Log in
          </button>
        ) : (
          <a
            href="/auth/login"
            className="mt-1 inline-block text-[14px] font-bold text-[#2F80ED] transition hover:text-[#60AFFF]"
          >
            Log in
          </a>
        )}
      </div>

      <SlidePuzzleModal
        open={puzzleOpen}
        onClose={() => setPuzzleOpen(false)}
        onVerified={executeRegisterAfterPuzzle}
      />

      {postPuzzleLoading && <PageLoadingScreen />}
    </div>
  );
}
