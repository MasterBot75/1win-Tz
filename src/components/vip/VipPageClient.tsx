"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Crown, Info, Lock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import type { VipTierDef } from "@/app/api/wallet/vip/route";

interface VipResponse {
  authenticated: boolean;
  totalXp: number;
  currentIndex: number;
  currentTier: VipTierDef;
  nextTier: VipTierDef | null;
  progressPct: number;
  tiers: VipTierDef[];
}

const ALL_PERKS = [
  { key: "cashback", label: "Higher cashback" },
  { key: "rakeback", label: "Rakeback" },
  { key: "vip_club", label: "Access to VIP club" },
  { key: "tournaments", label: "Private tournaments" },
  { key: "manager", label: "VIP manager" },
  { key: "concierge", label: "Concierge service" },
  { key: "bonuses", label: "Bonuses from VIP manager" },
  { key: "gifts", label: "Gifts and exclusive merch" },
  { key: "trips", label: "Trips to VIP events" },
] as const;

function TrophySvg({ metal, className }: { metal: "bronze" | "silver" | "gold"; className?: string }) {
  const gradId = `trophy-${metal}`;
  const stops =
    metal === "gold"
      ? ["#FFF3C4", "#D97706", "#78350F", "#FBBF24"]
      : metal === "silver"
      ? ["#FFFFFF", "#94A3B8", "#334155", "#E2E8F0"]
      : ["#FDE6C4", "#B45309", "#451A03", "#D97706"];

  return (
    <svg viewBox="0 0 110 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={stops[0]} />
          <stop offset="40%" stopColor={stops[1]} />
          <stop offset="72%" stopColor={stops[2]} />
          <stop offset="100%" stopColor={stops[3]} />
        </linearGradient>
      </defs>
      {/* Left & Right handles */}
      <path d="M24 22 C8 22 8 52 28 54" fill="none" stroke={`url(#${gradId})`} strokeWidth="6" strokeLinecap="round" />
      <path d="M86 22 C102 22 102 52 82 54" fill="none" stroke={`url(#${gradId})`} strokeWidth="6" strokeLinecap="round" />
      {/* Cup body */}
      <path
        d="M24 14 H86 V42 C86 64 70 74 55 76 C40 74 24 64 24 42 Z"
        fill={`url(#${gradId})`}
        stroke="rgba(255,255,255,0.3)"
        strokeWidth="1.2"
      />
      {/* Rim */}
      <ellipse cx="55" cy="14" rx="31" ry="5" fill={stops[2]} stroke={stops[0]} strokeWidth="1" />
      {/* Stem & base */}
      <rect x="49" y="75" width="12" height="18" rx="3" fill={`url(#${gradId})`} />
      <path d="M34 96 H76 L80 110 H30 Z" fill={`url(#${gradId})`} />
      <text
        x="55"
        y="46"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="14"
        fontWeight="900"
        fontFamily="Inter, system-ui, sans-serif"
        opacity="0.72"
      >
        1W
      </text>
    </svg>
  );
}

const DEFAULT_TIERS: VipTierDef[] = [
  { id: "bronze_1", name: "Bronze 1", metal: "bronze", requiredXp: 0, cashbackUnlock: false, rakebackUnlock: false, vipClubUnlock: false },
  { id: "bronze_2", name: "Bronze 2", metal: "bronze", requiredXp: 10_000, cashbackUnlock: true, rakebackUnlock: false, vipClubUnlock: false },
  { id: "bronze_3", name: "Bronze 3", metal: "bronze", requiredXp: 25_000, cashbackUnlock: true, rakebackUnlock: false, vipClubUnlock: false },
  { id: "silver_1", name: "Silver 1", metal: "silver", requiredXp: 60_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "silver_2", name: "Silver 2", metal: "silver", requiredXp: 120_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "silver_3", name: "Silver 3", metal: "silver", requiredXp: 250_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_1", name: "Gold 1", metal: "gold", requiredXp: 400_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_2", name: "Gold 2", metal: "gold", requiredXp: 500_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_3", name: "Gold 3", metal: "gold", requiredXp: 1_000_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: true },
];

export function VipPageClient() {
  const { user } = useAuth();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<VipResponse>({
    authenticated: false,
    totalXp: 0,
    currentIndex: 0,
    currentTier: DEFAULT_TIERS[0],
    nextTier: DEFAULT_TIERS[1],
    progressPct: 0,
    tiers: DEFAULT_TIERS,
  });

  useEffect(() => {
    fetch("/api/wallet/vip", { cache: "no-store", credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: VipResponse | null) => {
        if (json?.tiers?.length) setData(json);
      })
      .catch(() => {});
  }, [user?.id]);

  function scrollBy(dir: -1 | 1) {
    trackRef.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
  }

  return (
    <div className="w-full space-y-7 pb-10">
      {/* Header Row: Title + Carousel Arrows */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold tracking-tight text-white sm:text-[32px]">
          VIP loyalty program
        </h1>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label="Scroll left"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#11374A] text-[#CFE0EA] transition hover:bg-[#1B4B64] hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label="Scroll right"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#11374A] text-[#CFE0EA] transition hover:bg-[#1B4B64] hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal VIP Tier Cards Carousel */}
      <div
        ref={trackRef}
        className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory"
      >
        {data.tiers.map((tier, idx) => {
          const isCompleted = idx < data.currentIndex;
          const isCurrent = idx === data.currentIndex;
          const isLocked = idx > data.currentIndex;

          return (
            <div
              key={tier.id}
              className={cn(
                "relative flex w-[285px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[18px] p-5 transition sm:w-[305px]",
                isCurrent
                  ? "bg-gradient-to-b from-[#173B52] via-[#102E40] to-[#0B2331] ring-1 ring-white/20 shadow-xl"
                  : isCompleted
                  ? "bg-[#0D2837]/80 opacity-65 ring-1 ring-white/[0.06]"
                  : "bg-gradient-to-b from-[#123143] to-[#0A2230] ring-1 ring-white/[0.08]"
              )}
            >
              {/* Trophy Image */}
              <TrophySvg
                metal={tier.metal}
                className={cn(
                  "pointer-events-none absolute -top-1 -right-2 h-32 w-28 drop-shadow-2xl",
                  isCompleted && "opacity-55 grayscale-[30%]"
                )}
              />

              {/* Top Section */}
              <div className="relative z-10 min-h-[126px] pr-20">
                <h2 className="text-[20px] font-bold tracking-tight text-white">
                  {tier.name}
                </h2>

                {isCompleted ? (
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#C5D8E4]">
                    <Check className="h-3 w-3" /> Completed
                  </p>
                ) : isCurrent ? (
                  <div className="mt-2 space-y-2.5">
                    <div>
                      <div className="flex items-center gap-1 text-[11.5px] font-semibold text-[#C5D8E4] tabular-nums">
                        <span>Progress</span>
                        <span className="text-white">{data.progressPct.toFixed(2)}%</span>
                        <Info className="h-3 w-3 opacity-75" />
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-white transition-all"
                          style={{ width: `${Math.max(4, data.progressPct)}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-medium text-[#9AB4C3]">Accumulated</p>
                      <p className="text-[20px] font-extrabold tracking-tight text-white tabular-nums">
                        {data.totalXp.toLocaleString("en-US")} XP
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 space-y-2.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#C5D8E4]">
                      <Lock className="h-3 w-3" /> Available later
                    </span>
                    <div>
                      <p className="text-[11px] font-medium text-[#9AB4C3]">Level up in</p>
                      <p className="text-[20px] font-extrabold tracking-tight text-white tabular-nums">
                        {Math.max(0, tier.requiredXp - data.totalXp).toLocaleString("en-US")} XP
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Perk Checklist */}
              <div className="relative z-10 mt-3 space-y-2 border-t border-white/[0.06] pt-3.5 text-[12px]">
                {ALL_PERKS.map((perk) => {
                  const unlocked =
                    perk.key === "cashback"
                      ? tier.cashbackUnlock
                      : perk.key === "rakeback"
                      ? tier.rakebackUnlock
                      : tier.vipClubUnlock;
                  return (
                    <div key={perk.key} className="flex items-center gap-2">
                      {unlocked ? (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#1ED760] text-[#082432]">
                          <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                        </span>
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#6B8799]" />
                      )}
                      <span
                        className={cn(
                          "font-medium",
                          unlocked && !isLocked
                            ? "text-white"
                            : unlocked
                            ? "text-[#DCEAF2]"
                            : "text-[#6F8B9C]"
                        )}
                      >
                        {perk.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ================= HOW IT WORKS (3-STEP GRADIENT BANNER) ================= */}
      <section className="space-y-3.5">
        <h2 className="text-[18px] font-bold text-white">How it works</h2>

        <div className="grid grid-cols-1 gap-4 rounded-[18px] bg-gradient-to-r from-[#113044] via-[#1C3D58] to-[#3A4D70] p-5 shadow-lg md:grid-cols-3">
          <div className="flex items-center justify-between gap-3 md:border-r md:border-white/10 md:pr-4">
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                Step 1
              </span>
              <h3 className="text-[15.5px] font-bold text-white">Register</h3>
              <p className="text-[12px] leading-snug text-[#C5D8E4]">
                You&apos;ll instantly get Bronze 1 level
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-3xl">
              🃏
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 md:border-r md:border-white/10 md:pr-4">
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                Step 2
              </span>
              <h3 className="text-[15.5px] font-bold text-white">Climb the levels</h3>
              <p className="text-[12px] leading-snug text-[#C5D8E4]">
                You&apos;ll earn more bonuses at every new level. Just play casino, place bets on sports and in the Markets section.
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#006CDF]/30 text-2xl">
              👛
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                Step 3
              </span>
              <h3 className="text-[15.5px] font-bold text-white">Become a VIP</h3>
              <p className="text-[12px] leading-snug text-[#C5D8E4]">
                You&apos;ll get exclusive privileges at Gold 3
              </p>
            </div>
            <div className="flex h-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#64748B] to-[#334155] px-4 text-sm font-black tracking-widest text-white shadow-lg ring-1 ring-white/25">
              VIP
            </div>
          </div>
        </div>
      </section>

      {/* ================= JOIN VIP CLUB BANNER ================= */}
      <section className="relative flex min-h-[138px] items-center justify-between gap-4 overflow-hidden rounded-[18px] bg-gradient-to-r from-[#0F2C3D] via-[#1C3D52] to-[#112A3A] p-6 ring-1 ring-white/[0.08]">
        <div className="relative z-10 space-y-1.5">
          <h2 className="text-[24px] font-bold tracking-tight text-white sm:text-[28px]">
            Join VIP club
          </h2>
          <p className="text-[13.5px] text-[#A9C2D1]">
            Reach Gold 3 and unlock unique VIP privileges
          </p>
        </div>

        <Crown className="pointer-events-none h-24 w-24 shrink-0 text-[#CBD5E1]/40 sm:mr-10 sm:h-28 sm:w-28" />
      </section>
    </div>
  );
}
