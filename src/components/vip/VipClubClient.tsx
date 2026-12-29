"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Car,
  Crown,
  Headphones,
  HeartPulse,
  Home,
  Luggage,
  ShoppingBag,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";

const AWARDS = [
  { title: "A PLACE YOU'D GENUINELY WANT TO WORK", org: "G GATE AWARDS", year: "2025" },
  { title: "BEST CASINO OPERATOR", org: "SiGMA Africa", year: "2024" },
  { title: "BONUS OFFER OF THE YEAR", org: "AffPapa iGaming Awards", year: "2024" },
  { title: "BEST SPORTSBOOK OF THE YEAR", org: "AffPapa iGaming Awards", year: "2024" },
];

const CONCIERGE_CARDS = [
  {
    title: "Travel arrangements",
    desc: "Private transfers, flights, and five-star hotel bookings.",
    gradient: "from-[#4A5568] via-[#64748B] to-[#94A3B8]",
    icon: Luggage,
  },
  {
    title: "Leisure organization",
    desc: "VIP sporting tickets, motorsport paddocks, and exclusive events.",
    gradient: "from-[#334155] via-[#475569] to-[#64748B]",
    icon: Car,
  },
  {
    title: "Home assistance",
    desc: "Trusted household coordination and lifestyle errands.",
    gradient: "from-[#3F4E5F] via-[#5A6D82] to-[#7D91A6]",
    icon: Home,
  },
  {
    title: "Shopping assistance",
    desc: "Personal sourcing for luxury fashion, watches, and gifts.",
    gradient: "from-[#424B5A] via-[#606B7E] to-[#8794A8]",
    icon: ShoppingBag,
  },
  {
    title: "Health assistance",
    desc: "Priority private clinic bookings and wellness consultations.",
    gradient: "from-[#354856] via-[#4D6679] to-[#6F8A9F]",
    icon: HeartPulse,
  },
];

export function VipClubClient() {
  const { user } = useAuth();
  const { openSupportModal } = useModal();
  const [tierName, setTierName] = useState("Bronze 1");
  const [xp, setXp] = useState(0);

  useEffect(() => {
    fetch("/api/wallet/vip", { cache: "no-store", credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.currentTier?.name) setTierName(json.currentTier.name);
        if (typeof json?.totalXp === "number") setXp(json.totalXp);
      })
      .catch(() => {});
  }, [user?.id]);

  return (
    <div className="w-full space-y-6 pb-12">
      {/* ================= HERO: LUXURY PRIVATE JET + LAUREL AWARDS ================= */}
      <section className="relative overflow-hidden rounded-[20px] bg-[#082432] ring-1 ring-white/[0.06]">
        {/* Background Artwork blending into #082432 */}
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: "url('/images/vip-club-hero.jpg')",
            backgroundColor: "#0B2635",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(8,36,50,0.68) 0%, rgba(8,36,50,0.22) 38%, rgba(8,36,50,0.75) 78%, #082432 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 70% at 50% 45%, transparent 0%, rgba(8,36,50,0.7) 100%)",
          }}
        />

        <div className="relative z-10 flex min-h-[380px] flex-col justify-between px-6 pt-8 pb-8 sm:min-h-[440px] sm:px-10">
          {/* Headline */}
          <div className="mx-auto max-w-[680px] space-y-2 text-center sm:mx-0 sm:text-left">
            <h1 className="text-[36px] font-bold tracking-tight text-white sm:text-[46px]">
              VIP club
            </h1>
            <p className="text-[14.5px] font-semibold text-white/90 sm:text-[16px]">
              What makes the 1win VIP CLUB the best choice out there?
            </p>
          </div>

          {/* Laurel Wreath Industry Awards Row */}
          <div className="mt-24 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 sm:gap-x-10">
            {AWARDS.map((a) => (
              <div
                key={a.title}
                className="flex max-w-[165px] flex-col items-center text-center"
              >
                <div className="flex items-center gap-1.5 text-[#D8C59B]">
                  <Award className="h-4 w-4 shrink-0 opacity-85" />
                  <span className="text-[9.5px] font-black leading-tight tracking-wide text-white uppercase">
                    {a.title}
                  </span>
                  <Award className="h-4 w-4 shrink-0 opacity-85" />
                </div>
                <span className="mt-1 text-[9px] font-medium text-[#CBD5E1]/85">
                  {a.org}
                </span>
                <span className="text-[9px] font-bold text-[#94A3B8] tabular-nums">
                  {a.year}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CONCIERGE SERVICE PANEL ================= */}
      <section className="mx-auto max-w-[980px] rounded-[22px] bg-gradient-to-br from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1] p-5 text-[#0F172A] shadow-2xl sm:p-7">
        <div className="mb-5">
          <h2 className="text-[26px] font-bold tracking-tight text-[#0F172A] sm:text-[30px]">
            Concierge service
          </h2>
          <p className="mt-1 text-[13.5px] font-medium text-slate-600">
            Enjoy the comfort while we take care of the rest
          </p>
        </div>

        <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2 snap-x">
          {CONCIERGE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className={`relative flex min-h-[210px] w-[190px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-b ${card.gradient} p-4 text-white shadow-lg transition hover:-translate-y-0.5 sm:w-[205px]`}
              >
                <div className="relative z-10">
                  <h3 className="text-[15.5px] font-bold leading-snug text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/80">
                    {card.desc}
                  </p>
                </div>

                <div className="relative z-10 mt-4 flex justify-end">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-1 ring-white/25 backdrop-blur-xs">
                    <Icon className="h-9 w-9 text-white drop-shadow-md" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================= STATUS & ACTIONS STRIP ================= */}
      <section className="mx-auto flex max-w-[980px] flex-wrap items-center justify-between gap-4 rounded-[18px] bg-[#0F3245] px-6 py-5 ring-1 ring-white/[0.06]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#183E51] text-[#FACC15]">
            <Crown className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#9AB4C3]">Your VIP Progress</p>
            <p className="text-[17px] font-bold text-white tabular-nums">
              {tierName} · {xp.toLocaleString("en-US")} XP
            </p>
            <p className="text-[11.5px] text-[#8FA9B9]">
              Reach Gold 3 to unlock your dedicated VIP manager &amp; concierge access.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/vip"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-[#006CDF] px-5 text-xs font-bold text-white transition hover:bg-[#1882F2]"
          >
            View VIP loyalty tiers
          </Link>
          <button
            type="button"
            onClick={openSupportModal}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#183E51] px-4 text-xs font-bold text-white transition hover:bg-[#225068] cursor-pointer"
          >
            <Headphones className="h-3.5 w-3.5" />
            Contact concierge
          </button>
        </div>
      </section>
    </div>
  );
}
