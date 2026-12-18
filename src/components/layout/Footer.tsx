"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { MobileMoneyLogo } from "@/components/payments/MobileMoneyLogos";
import { useLocale } from "@/context/LocaleContext";

export function Footer() {
  const { t } = useLocale();

  return (
    <footer className="mt-8 border-t border-white/[0.07] bg-[#07161F] px-4 pt-8 pb-28 text-xs text-[#8EA8B8] xl:pb-10">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <div className="grid gap-6 md:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo variant="horizontal-dark" className="h-9" />
            <p className="text-xs leading-relaxed text-[#8EA8B8]">
              East Africa sportsbook and instant games platform engineered for speed, transparency,
              and mobile usability across Tanzania, Kenya, and Uganda.
            </p>
          </div>

          <div>
            <h4 className="mb-2.5 text-xs font-extrabold tracking-wider text-white uppercase">
              Sportsbook
            </h4>
            <ul className="space-y-1.5">
              <li><Link href="/football" className="hover:text-[#38BDF8]">Football</Link></li>
              <li><Link href="/live" className="hover:text-[#38BDF8]">Live Betting</Link></li>
              <li><Link href="/football?competition=english-premier-league" className="hover:text-[#38BDF8]">English Premier League</Link></li>
              <li><Link href="/football?competition=uefa-champions-league" className="hover:text-[#38BDF8]">UEFA Champions League</Link></li>
              <li><Link href="/football?competition=la-liga" className="hover:text-[#38BDF8]">La Liga</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-2.5 text-xs font-extrabold tracking-wider text-white uppercase">
              Casino & Account
            </h4>
            <ul className="space-y-1.5">
              <li><Link href="/casino" className="hover:text-[#38BDF8]">Casino Lobby</Link></li>
              <li><Link href="/live-casino" className="hover:text-[#38BDF8]">Live Casino</Link></li>
              <li><Link href="/promotions" className="hover:text-[#38BDF8]">Promotions</Link></li>
              <li><Link href="/my-bets" className="hover:text-[#38BDF8]">My Bets</Link></li>
              <li><Link href="/partners" className="font-bold text-[#1ED760] hover:underline">Partner Program (RevShare &amp; CPA)</Link></li>
              <li><Link href="/profile" className="hover:text-[#38BDF8]">Responsible Gambling Settings</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold tracking-wider text-white uppercase">
              {t.footer.responsibleGambling}
            </h4>
            <p className="leading-relaxed text-[#8EA8B8]">
              Play responsibly. Strictly 18+ only. Set deposit, stake, or self-exclusion limits anytime in your Profile settings.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[10px] font-bold">
              <span className="rounded bg-[#163648] px-2 py-1 text-white">18+ ONLY</span>
              <span className="rounded bg-[#163648] px-2 py-1 text-[#38BDF8]">TZS · KES · UGX</span>
              <span className="rounded bg-[#163648] px-2 py-1 text-[#9FB0CC]">EAT (UTC+3)</span>
            </div>
          </div>
        </div>

        {/* Mobile Money Network Logos Strip (Tanzania · Kenya · Uganda via Snippe) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <MobileMoneyLogo network="mpesa" className="h-7 w-12" />
            <MobileMoneyLogo network="airtel_money" className="h-7 w-12" />
            <MobileMoneyLogo network="mixx_by_yas" className="h-7 w-12" />
            <MobileMoneyLogo network="halopesa" className="h-7 w-12" />
            <MobileMoneyLogo network="mpesa_ke" className="h-7 w-12" />
            <MobileMoneyLogo network="mtn_momo_ug" className="h-7 w-12" />
          </div>
          <span className="text-[11px] font-semibold text-[#7F9CAC]">
            Mobile Money Deposits · Tanzania · Kenya · Uganda
          </span>
        </div>

        <div className="flex flex-col items-start justify-between gap-2 border-t border-[#1A2844] pt-4 text-[11px] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-[#9FB0CC]">
            <ShieldCheck className="h-4 w-4 text-[#38BDF8]" />
            <span>© {new Date().getFullYear()} 1WIN TZ · {t.brand.tagline}</span>
          </div>
          <div className="flex flex-wrap gap-3 text-[#64748B]">
            <span>{t.footer.timezone}</span>
            <span>·</span>
            <span>{t.footer.currency}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
