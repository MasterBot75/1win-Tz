"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  X,
} from "lucide-react";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { useModal } from "@/context/ModalContext";
import { cn, sanitizeEastAfricaLocalPhone } from "@/lib/utils";

const ALLOWED_RECOVERY_EMAIL_RE =
  /^[a-z0-9._%+-]+@(gmail\.com|yahoo\.com|outlook\.com|icloud\.com)$/;

const RECOVERY_COUNTRIES: Array<{
  code: "TZ" | "KE" | "UG";
  name: string;
  dial: string;
  placeholder: string;
}> = [
  { code: "TZ", name: "Tanzania", dial: "+255", placeholder: "000 000 000" },
  { code: "KE", name: "Kenya", dial: "+254", placeholder: "700 000 000" },
  { code: "UG", name: "Uganda", dial: "+256", placeholder: "700 000 000" },
];

type RecoveryStep = "request" | "verify" | "change" | "done";

interface PasswordRecoveryFlowProps {
  onBack?: () => void;
  onClose?: () => void;
  onSuccessLogin?: () => void;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

/**
 * Exact 1win Password recovery flow matching all user screenshots:
 * 1. Phone | Email segmented toggle (Phone shows exact unavailability toast; Email sends 6-digit code)
 * 2. 6-box OTP verification screen with "Change" email link, auto-advance/paste/auto-verify & 00:59 resend timer
 * 3. "Password change" screen with New password ("At least 8 characters"), Repeat new password & "Change" CTA
 * 4. Bottom pinned 24/7 support bar wired to SupportChatModal
 */
export function PasswordRecoveryFlow({
  onBack,
  onClose,
  onSuccessLogin,
}: PasswordRecoveryFlowProps) {
  const { openSupportModal } = useModal();
  const [step, setStep] = useState<RecoveryStep>("request");
  const [channel, setChannel] = useState<"phone" | "email">("phone");
  const [country, setCountry] = useState<"TZ" | "KE" | "UG">("TZ");
  const [countryOpen, setCountryOpen] = useState(false);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [email, setEmail] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(0);
  const [resetGrant, setResetGrant] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showRepeatPwd, setShowRepeatPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [demoCodeHint, setDemoCodeHint] = useState<string | null>(null);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const selectedCountry =
    RECOVERY_COUNTRIES.find((c) => c.code === country) || RECOVERY_COUNTRIES[0];

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === "verify") {
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  async function requestEmailCode(targetEmail: string) {
    setErrorBanner(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request",
          channel: "email",
          email: targetEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorBanner(data.error || "Could not send verification code.");
        return;
      }
      setSentEmail(targetEmail);
      setOtpDigits(["", "", "", "", "", ""]);
      setCooldown(typeof data.cooldownSeconds === "number" ? data.cooldownSeconds : 60);
      setDemoCodeHint(data.demoResetCode || null);
      setStep("verify");
    } catch {
      setErrorBanner("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);

    if (channel === "phone") {
      setErrorBanner(
        "Password recovery via phone number is not available. Please use your email to reset your password"
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!ALLOWED_RECOVERY_EMAIL_RE.test(trimmedEmail)) {
      setErrorBanner(
        "Enter a lowercase email ending with @gmail.com, @yahoo.com, @outlook.com, or @icloud.com."
      );
      return;
    }

    await requestEmailCode(trimmedEmail);
  }

  async function verifyCode(code: string) {
    if (code.length !== 6 || submitting) return;
    setErrorBanner(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: sentEmail,
          code,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.resetGrant) {
        setErrorBanner(data.error || "Invalid verification code. Please try again.");
        setOtpDigits(["", "", "", "", "", ""]);
        window.setTimeout(() => otpRefs.current[0]?.focus(), 40);
        return;
      }
      setResetGrant(data.resetGrant);
      setDemoCodeHint(null);
      setStep("change");
    } catch {
      setErrorBanner("Network error while verifying code.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleOtpChange(index: number, raw: string) {
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (digits.length > 1) {
      const chars = digits.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((ch, i) => {
        next[i] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, chars.length);
      otpRefs.current[focusIdx]?.focus();
      if (chars.length === 6) {
        void verifyCode(chars.join(""));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digits;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
    const full = next.join("");
    if (full.length === 6 && !next.includes("")) {
      void verifyCode(full);
    }
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);

    if (newPassword.length < 8) {
      setErrorBanner("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== repeatPassword) {
      setErrorBanner("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          token: resetGrant,
          newPassword,
          confirmPassword: repeatPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorBanner(data.error || "Could not update password.");
        return;
      }
      setStep("done");
    } catch {
      setErrorBanner("Network error while changing password.");
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmitRequest =
    channel === "phone"
      ? sanitizeEastAfricaLocalPhone(phoneLocal, selectedCountry.dial).length > 0
      : ALLOWED_RECOVERY_EMAIL_RE.test(email.trim());

  return (
    <div className="relative flex min-h-[76vh] flex-col sm:min-h-[540px]">
      {/* Exact top floating Error banner matching Screenshot 2 */}
      {errorBanner && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-3 rounded-2xl border border-white/10 bg-[#183344]/95 px-4 py-3.5 shadow-2xl"
        >
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#9BB7C7]">
            <AlertTriangle className="h-5 w-5 fill-[#9BB7C7] text-[#183344]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold text-white">Error</p>
            <p className="mt-0.5 text-[13px] leading-snug text-[#A9C0CE]">{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="shrink-0 rounded-lg p-1 text-[#9BB7C7] transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      )}

      {/* Top Navigation Row: < Back | X */}
      <div className="mb-5 flex items-center justify-between">
        {step === "change" || step === "done" ? (
          <div />
        ) : (
          <button
            type="button"
            onClick={() => {
              setErrorBanner(null);
              if (step === "verify") {
                setStep("request");
              } else {
                onBack?.();
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg py-1 pr-2 text-[14px] font-semibold text-[#C5D8E4] transition hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
            <span>Back</span>
          </button>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1">
        {step === "request" && (
          <div>
            <h2 className="text-[24px] font-bold tracking-tight text-white">
              Password recovery
            </h2>
            <p className="mt-1.5 text-[14px] text-[#9AB4C3]">
              Enter your phone number or email to receive a code
            </p>

            {/* Phone | Email Segmented Toggle */}
            <div className="mt-6 grid grid-cols-2 rounded-xl bg-[#06151E] p-1">
              <button
                type="button"
                onClick={() => {
                  setChannel("phone");
                  setErrorBanner(null);
                }}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14px] font-bold transition cursor-pointer",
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
                onClick={() => {
                  setChannel("email");
                  setErrorBanner(null);
                }}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14px] font-bold transition cursor-pointer",
                  channel === "email"
                    ? "bg-[#1A4B63] text-white shadow-xs"
                    : "text-[#C5D8E4] hover:text-white"
                )}
              >
                <Mail className="h-4 w-4" />
                <span>Email</span>
              </button>
            </div>

            <form onSubmit={handleRequestSubmit} className="mt-4 space-y-4">
              {channel === "phone" ? (
                <div className="relative flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                  <button
                    type="button"
                    onClick={() => setCountryOpen((v) => !v)}
                    aria-label="Select country code"
                    className="flex h-full shrink-0 items-center gap-1.5 border-r border-white/10 px-3.5 text-white hover:bg-white/5 cursor-pointer"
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
                    autoComplete="tel-national"
                    value={phoneLocal}
                    onChange={(e) =>
                      setPhoneLocal(
                        sanitizeEastAfricaLocalPhone(e.target.value, selectedCountry.dial)
                      )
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
                      {RECOVERY_COUNTRIES.map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => {
                            setCountry(opt.code);
                            setCountryOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition cursor-pointer",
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
                            {country === opt.code && (
                              <Check className="h-3.5 w-3.5 text-[#38BDF8]" />
                            )}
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
                    type="email"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.replace(/\s+/g, "").toLowerCase())}
                    placeholder="Email (@gmail, @yahoo, @outlook, @icloud)"
                    className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !canSubmitRequest}
                className={cn(
                  "h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition active:scale-[0.99]",
                  canSubmitRequest && !submitting
                    ? "hover:bg-[#1A88FF] cursor-pointer"
                    : "opacity-50 cursor-not-allowed"
                )}
              >
                {submitting ? "Sending..." : "Recover"}
              </button>
            </form>
          </div>
        )}

        {step === "verify" && (
          <div>
            <h2 className="text-[24px] font-bold tracking-tight text-white">
              Password recovery
            </h2>
            <p className="mt-2 text-[14px] text-[#9AB4C3]">
              We sent a verification code to:
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[14.5px]">
              <span className="font-bold text-white break-all">{sentEmail}</span>
              <button
                type="button"
                onClick={() => {
                  setChannel("email");
                  setErrorBanner(null);
                  setStep("request");
                }}
                className="font-semibold text-[#2F80ED] transition hover:text-[#60AFFF] cursor-pointer"
              >
                Change
              </button>
            </div>

            {demoCodeHint && (
              <div className="mt-3 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-200">
                Dev/demo code: <strong className="font-mono tracking-widest">{demoCodeHint}</strong>
              </div>
            )}

            {/* 6 Separate Square Verification Code Boxes */}
            <div className="mt-5 flex items-center justify-between gap-2 sm:justify-start sm:gap-2.5">
              {otpDigits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    otpRefs.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  maxLength={6}
                  disabled={submitting}
                  value={digit}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  aria-label={`Verification digit ${i + 1}`}
                  className="h-[52px] w-[46px] rounded-xl border border-[#243E4F] bg-[#0A1E2B] text-center text-[20px] font-bold text-white tabular-nums outline-none transition focus:border-[#0075FF] focus:bg-[#0D2535] disabled:opacity-50 sm:h-[54px] sm:w-[50px]"
                />
              ))}
            </div>

            {/* Countdown / Request Another Code */}
            <div className="mt-5 text-[14px]">
              {cooldown > 0 ? (
                <span className="font-medium text-[#2F80ED]/65 tabular-nums">
                  Request another code in: {formatCountdown(cooldown)}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void requestEmailCode(sentEmail)}
                  className="font-semibold text-[#2F80ED] transition hover:text-[#60AFFF] disabled:opacity-50 cursor-pointer"
                >
                  Request another code
                </button>
              )}
            </div>
          </div>
        )}

        {step === "change" && (
          <div>
            <h2 className="text-[24px] font-bold tracking-tight text-white">
              Password change
            </h2>
            <p className="mt-1.5 text-[14px] text-[#9AB4C3]">
              Create a new password
            </p>

            <form onSubmit={handleChangePassword} className="mt-6 space-y-3.5">
              <div>
                <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                  <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                    <Lock className="h-4 w-4" />
                  </span>
                  <input
                    type={showNewPwd ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password"
                    className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    aria-label={showNewPwd ? "Hide password" : "Show password"}
                    className="px-3.5 text-[#7F9CAC] transition hover:text-white cursor-pointer"
                  >
                    {showNewPwd ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                </div>
                <p className="mt-1.5 pl-1 text-[12.5px] text-[#8FA9B9]">
                  At least 8 characters
                </p>
              </div>

              <div className="flex h-[52px] items-center rounded-xl border border-[#243E4F] bg-[#0A1E2B] transition focus-within:border-[#0075FF]">
                <span className="flex h-full shrink-0 items-center justify-center border-r border-white/10 px-3.5 text-[#8FA9B9]">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type={showRepeatPwd ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="h-full w-full bg-transparent px-3.5 text-[15px] font-medium text-white placeholder-[#7F98A8] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRepeatPwd((v) => !v)}
                  aria-label={showRepeatPwd ? "Hide password" : "Show password"}
                  className="px-3.5 text-[#7F9CAC] transition hover:text-white cursor-pointer"
                >
                  {showRepeatPwd ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Changing..." : "Change"}
              </button>
            </form>
          </div>
        )}

        {step === "done" && (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1ED760]/15 text-[#1ED760]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-[22px] font-bold text-white">Password changed</h2>
            <p className="mt-1.5 text-[14px] text-[#9AB4C3]">
              Your password has been updated. You can now log in with your new password.
            </p>
            <button
              type="button"
              onClick={() => onSuccessLogin?.()}
              className="mt-6 h-[50px] w-full rounded-xl bg-[#0075FF] text-[15px] font-bold text-white transition hover:bg-[#1A88FF] cursor-pointer"
            >
              Log in
            </button>
          </div>
        )}
      </div>

      {/* Bottom Pinned Support Bar (Exact Screenshot Match) */}
      <button
        type="button"
        onClick={() => openSupportModal()}
        className="mt-8 flex w-full items-center justify-between border-t border-white/[0.06] pt-4 text-left transition hover:opacity-90 cursor-pointer"
      >
        <span className="flex items-center gap-3 text-[13.5px] text-[#9AB4C3]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#153142] text-white">
            <MessageCircle className="h-4.5 w-4.5 fill-current" />
          </span>
          <span>Contact us if you have any questions</span>
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0A1E2B]">
          24/7
        </span>
      </button>
    </div>
  );
}
