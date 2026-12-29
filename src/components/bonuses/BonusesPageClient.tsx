"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Gift, Info, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { cn, formatMoney } from "@/lib/utils";

interface BonusState {
  currency: string;
  rakeback: {
    totalStaked: number;
    earned: number;
    claimed: number;
    claimable: number;
    ratePercent: number;
  };
  nextCashbackAt: string;
}

const FAQ_ITEMS: Array<{ q: string; a: string; hasActivateLink?: boolean }> = [
  {
    q: "What are bonuses?",
    a: "Bonuses are promotional rewards credited to your account through partner bonus cards, weekly cashback, rakeback on real betting turnover, and seasonal promotions.",
  },
  {
    q: "How do I use an active bonus?",
    a: "Once a bonus is credited to your account balance, you can use it directly on sportsbook bets and eligible 1win games according to the promotion rules.",
  },
  {
    q: "What is a bonus balance?",
    a: "Your bonus balance tracks promotional rewards such as Rakeback and special bonus code credits separately before or as they are transferred to your main wallet.",
  },
  {
    q: "Where should I wager bonuses?",
    a: "Bonuses can be wagered across football/sports betting markets and 1win original casino games. Always review the terms of each offer for qualifying odds and turnover rules.",
  },
  {
    q: "How do I receive a bonus?",
    a: "You can earn Rakeback automatically from eligible bets, qualify for weekly Cashback based on Casino activity, or activate a special Bonus Card code issued by an authorized partner.",
  },
  {
    q: "What are free spins and free bets in Crash games?",
    a: "Free spins and free bets let you play selected slots or Crash games (such as Lucky Jet, Rocket X, or Speed-n-Cash) without deducting from your main cash balance.",
  },
  {
    q: "How do I activate a bonus?",
    a: "Open Profile → Bonus codes (or click Activate Code below), enter your special code, and tap Activate. Valid codes are credited instantly.",
    hasActivateLink: true,
  },
  {
    q: "In which cases can a bonus be canceled?",
    a: "A bonus may be canceled or forfeited if it expires before wagering is completed, if the promo code reaches its player claim limit, or in cases of duplicate-account or bonus abuse.",
  },
];

function MetallicRefreshIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 88" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="metalRing" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="32%" stopColor="#CBD5E1" />
          <stop offset="68%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <filter id="metalShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity="0.32" />
        </filter>
      </defs>
      <g filter="url(#metalShadow)">
        <path
          d="M22 44 A22 22 0 0 1 59 27 L64 21 L67 39 L49 36 L54 31 A15 15 0 0 0 29 44 Z"
          fill="url(#metalRing)"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeOpacity="0.5"
        />
        <path
          d="M66 44 A22 22 0 0 1 29 61 L24 67 L21 49 L39 52 L34 57 A15 15 0 0 0 59 44 Z"
          fill="url(#metalRing)"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeOpacity="0.5"
        />
      </g>
    </svg>
  );
}

function splitCountdown(targetIso?: string): [string, string, string, string] {
  if (!targetIso) return ["0", "00", "00", "00"];
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [
    String(days),
    String(hrs).padStart(2, "0"),
    String(mins).padStart(2, "0"),
    String(secs).padStart(2, "0"),
  ];
}

export function BonusesPageClient() {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openBonusCodeModal } = useModal();
  const [state, setState] = useState<BonusState | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [termsModal, setTermsModal] = useState<"rakeback" | "cashback" | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [countdown, setCountdown] = useState<[string, string, string, string]>(["1", "00", "00", "00"]);

  const loadBonuses = useCallback(async () => {
    try {
      const res = await fetch("/api/wallet/bonuses", {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as BonusState;
      setState(data);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void loadBonuses();
  }, [loadBonuses, user?.id]);

  useEffect(() => {
    const update = () => setCountdown(splitCountdown(state?.nextCashbackAt));
    update();
    const t = window.setInterval(update, 1000);
    return () => window.clearInterval(t);
  }, [state?.nextCashbackAt]);

  async function handleClaimRakeback() {
    if (!user) {
      openAuthModal("login");
      return;
    }
    setClaiming(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/wallet/bonuses", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "No claimable rakeback available yet." });
        return;
      }
      setFeedback({ type: "ok", text: data.message || "Rakeback claimed!" });
      await Promise.all([refreshUser(), loadBonuses()]);
    } finally {
      setClaiming(false);
    }
  }

  const currency = state?.currency || user?.wallet.currency || "TZS";
  const claimable = state?.rakeback.claimable ?? 0;

  return (
    <div className="w-full space-y-7 pb-10">
      {/* Page Title */}
      <h1 className="text-[28px] font-bold tracking-tight text-white sm:text-[32px]">
        Bonuses
      </h1>

      {feedback && (
        <div
          className={cn(
            "flex max-w-[780px] items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold",
            feedback.type === "ok"
              ? "border-[#1ED760]/35 bg-[#1ED760]/10 text-[#A7F3D0]"
              : "border-white/15 bg-[#0F3245] text-[#CFE0EA]"
          )}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === "ok" && <CheckCircle2 className="h-4 w-4 text-[#1ED760]" />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ================= REFUND SECTION ================= */}
      <section className="space-y-3.5">
        <h2 className="text-[18px] font-bold text-white">Refund</h2>

        <div className="grid max-w-[820px] grid-cols-1 gap-4 md:grid-cols-2">
          {/* Card 1: Rakeback (Exact Sampled Lavender-Indigo Gradient) */}
          <div className="relative flex min-h-[174px] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br from-[#5B5B8D] via-[#64649A] to-[#8385C0] p-5 shadow-lg">
            <MetallicRefreshIcon className="pointer-events-none absolute -top-2 -right-2 h-24 w-24 opacity-95" />

            <div className="relative z-10 pr-16">
              <h3 className="text-[20px] font-bold tracking-tight text-white">
                Rakeback
              </h3>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[14.5px] font-bold text-white tabular-nums">
                <Gift className="h-4 w-4 opacity-90" />
                <span>{formatMoney(claimable, currency)}</span>
              </p>
            </div>

            <div className="relative z-10 mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setTermsModal("rakeback")}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/90 transition hover:text-white cursor-pointer"
              >
                <span>Promotion terms</span>
                <Info className="h-3.5 w-3.5 opacity-90" />
              </button>

              <button
                type="button"
                disabled={claiming}
                onClick={() => void handleClaimRakeback()}
                className="flex h-[44px] min-w-[152px] items-center justify-center rounded-[10px] bg-white px-6 text-[13.5px] font-bold text-[#111827] shadow-xs transition hover:bg-[#F1F5F9] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {claiming ? "Claiming..." : "Claim"}
              </button>
            </div>
          </div>

          {/* Card 2: Cashback (Exact Sampled Slate-Silver Gradient) */}
          <div className="relative flex min-h-[174px] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br from-[#525F75] via-[#697791] to-[#93A2BF] p-5 shadow-lg">
            <MetallicRefreshIcon className="pointer-events-none absolute -top-2 -right-2 h-24 w-24 opacity-95" />

            <div className="relative z-10 pr-16">
              <h3 className="text-[20px] font-bold tracking-tight text-white">
                Cashback
              </h3>
              <p className="mt-1 text-[12.5px] font-medium text-white/85">
                Credited every week
              </p>
            </div>

            <div className="relative z-10 mt-5 flex items-end justify-between gap-3">
              <div>
                <button
                  type="button"
                  onClick={() => setTermsModal("cashback")}
                  className="mb-1.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-white/90 hover:text-white cursor-pointer"
                >
                  <span>Calculated in</span>
                  <Info className="h-3 w-3 opacity-90" />
                </button>
                <div className="flex items-center gap-1 text-[12.5px] font-bold text-white tabular-nums">
                  {countdown.map((unit, idx) => (
                    <React.Fragment key={idx}>
                      <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-black/25 px-1.5">
                        {unit}
                      </span>
                      {idx < 3 && <span className="text-white/75">:</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <Link
                href="/casino"
                className="flex h-[44px] min-w-[152px] items-center justify-center rounded-[10px] bg-white px-6 text-[13.5px] font-bold text-[#111827] shadow-xs transition hover:bg-[#F1F5F9] active:scale-[0.98]"
              >
                Play
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FAQ SECTION (EXACT 2-COLUMN ACCORDION) ================= */}
      <section className="space-y-4 pt-2">
        <h2 className="text-[18px] font-bold text-white">FAQ</h2>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-[12px] bg-[#11374A] ring-1 ring-white/[0.04]"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-[13.5px] font-semibold text-white transition hover:bg-[#143D54] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-[#9AB4C3] transition-transform duration-200",
                      isOpen && "rotate-180 text-white"
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-white/[0.06] px-4 py-3 text-[13px] leading-relaxed text-[#A9C2D1]">
                    <p>{item.a}</p>
                    {item.hasActivateLink && (
                      <button
                        type="button"
                        onClick={openBonusCodeModal}
                        className="mt-2.5 inline-flex items-center rounded-lg bg-[#006CDF] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1882F2] cursor-pointer"
                      >
                        Activate bonus code
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Promotion Terms Modal */}
      {termsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setTermsModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] space-y-3 rounded-2xl border border-white/10 bg-[#0B2838] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {termsModal === "rakeback" ? "Rakeback terms" : "Cashback terms"}
              </h3>
              <button
                type="button"
                onClick={() => setTermsModal(null)}
                className="rounded-lg p-1 text-[#9AB4C3] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#B6CCD9]">
              {termsModal === "rakeback"
                ? `Rakeback accrues automatically at ${state?.rakeback.ratePercent ?? 0.5}% of your eligible real-money betting stakes. Once your claimable balance reaches 10 ${currency}, tap Claim to credit it directly to your wallet.`
                : "Weekly Cashback is calculated every Monday at 00:00 EAT based on net real-money Casino activity during the previous week. Active balances are credited automatically."}
            </p>
            <button
              type="button"
              onClick={() => setTermsModal(null)}
              className="h-10 w-full rounded-xl bg-[#006CDF] text-xs font-bold text-white hover:bg-[#1882F2] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
