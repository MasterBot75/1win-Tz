"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Headphones,
  Radio,
  Shield,
  Spade,
  Sparkles,
  Ticket,
  Trophy,
  User,
  Zap,
} from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { cn, formatMoney, getCurrencyShortBadge } from "@/lib/utils";
import type { CompetitionDTO } from "@/types/sportsbook";

function TopLeaguesNavList({
  leagues,
}: {
  leagues: CompetitionDTO[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeComp = pathname === "/football" ? searchParams.get("competition") : null;

  if (leagues.length === 0) return null;

  return (
    <div className="mt-0.5 space-y-0.5 pl-1">
      {leagues.map((league) => {
        const isSelected = activeComp === league.slug;
        return (
          <Link
            key={league.slug}
            href={`/football?competition=${league.slug}`}
            className={cn(
              "flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-xs font-semibold transition",
              isSelected
                ? "border border-[#0075FF]/40 bg-[#112F40] text-white shadow-xs"
                : "text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              {league.logoUrl ? (
                <img
                  src={league.logoUrl}
                  alt={league.name}
                  className="h-5 w-5 shrink-0 rounded-full bg-white p-0.5 object-contain"
                />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#153445] text-[9px] font-black text-[#8EA8B8]">
                  {league.countryCode}
                </span>
              )}
              <span className="truncate">{league.name}</span>
            </span>
            {(league.matchCount ?? 0) > 0 && (
              <span className="shrink-0 rounded-md bg-[#123142] px-1.5 py-0.5 text-[10px] font-bold text-[#9BC4DC] tabular-nums">
                {league.matchCount}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/**
 * Exact Desktop Left Sidebar matching Screenshot 4:
 * Full-height docked petrol-navy panel (#071A24) with profile header, Demo Credits banner,
 * expandable Casino, Sports & Top Leagues (with real league logos) trees, language pill, and 24/7 support footer.
 */
export function LeftSidebar() {
  const pathname = usePathname();
  const { locale, setLocale } = useLocale();
  const { user, isAdmin } = useAuth();
  const { openAuthModal, openProfileModal } = useModal();
  const [casinoOpen, setCasinoOpen] = useState(true);
  const [sportsOpen, setSportsOpen] = useState(true);
  const [leaguesOpen, setLeaguesOpen] = useState(true);
  const [topLeagues, setTopLeagues] = useState<CompetitionDTO[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/sports/competitions", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { competitions?: CompetitionDTO[] } | null) => {
        if (!active || !data?.competitions) return;
        const prioritized = data.competitions
          .filter((c) => c.priority <= 15 || c.isPopular)
          .sort((a, b) => a.priority - b.priority)
          .slice(0, 12);
        setTopLeagues(prioritized);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="hidden w-[244px] shrink-0 border-r border-white/[0.06] bg-[#071A24] lg:flex lg:flex-col">
      <div className="sticky top-[57px] flex h-[calc(100vh-57px)] flex-col justify-between overflow-y-auto px-3 py-3">
        <div className="space-y-3">
          {/* Top Profile / Login Row — Opens 1win Profile or Login Modal */}
          <button
            type="button"
            onClick={() => (user ? openProfileModal() : openAuthModal("login"))}
            className="flex w-full items-center justify-between rounded-xl px-1.5 py-1.5 text-left transition hover:bg-[#0E2736]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#153445] text-[#8EA8B8]">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-extrabold text-white">
                  {user ? user.username : "Log in"}
                </p>
                {user && (
                  <p className="truncate text-[10px] text-[#7F9CAC]">
                    ID 31790{String(user.id).padStart(4, "0")}
                  </p>
                )}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#7F9CAC]" />
          </button>

          {/* Compact Metallic Free Money Card */}
          <Link
            href="/promotions"
            className="flex items-center justify-between overflow-hidden rounded-xl bg-gradient-to-r from-[#2B3F3C] via-[#4B615B] to-[#6B8077] px-3.5 py-2.5 shadow-inner transition hover:brightness-110"
          >
            <div className="leading-tight">
              <p className="text-xs font-black text-white">Free</p>
              <p className="text-xs font-black text-white">Money</p>
            </div>
            <span className="text-xl">💵</span>
          </Link>

          {/* Account Wallet Mini Ticker */}
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-1 pb-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[9px] font-black text-[#081922]">
              {getCurrencyShortBadge(user?.wallet.currency)}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[11px] font-bold text-white">
                {user?.wallet.walletType === "demo" ? "Demo Balance" : "Main Balance"}
              </p>
              <p className="truncate text-[10px] font-semibold text-[#1ED760] tabular-nums">
                {user ? formatMoney(user.wallet.balance, user.wallet.currency) : "Deposit to play"}
              </p>
            </div>
          </div>

          {/* Expandable CASINO Section */}
          <div>
            <button
              type="button"
              onClick={() => setCasinoOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-xs font-bold text-white transition hover:bg-[#0E2736]"
            >
              <span className="flex items-center gap-2.5">
                <Spade className="h-4 w-4 text-[#8EA8B8]" />
                <span>Casino</span>
              </span>
              {casinoOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#7F9CAC]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#7F9CAC]" />
              )}
            </button>

            {casinoOpen && (
              <div className="mt-0.5 space-y-0.5 pl-2">
                {[
                  { href: "/casino", label: "Lobby", icon: Sparkles },
                  { href: "/live-casino", label: "Live Tables", icon: Crown },
                  { href: "/casino?category=instant-games", label: "Quick Games", icon: Zap },
                  { href: "/casino?category=popular", label: "1WIN TZ Games", icon: Flame },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition",
                        active
                          ? "border border-white/10 bg-[#112F40] text-white"
                          : "text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-3.5 w-3.5 text-[#7F9CAC]" />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight className="h-3 w-3 opacity-40" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Expandable SPORTS Section */}
          <div>
            <button
              type="button"
              onClick={() => setSportsOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-xs font-bold text-white transition hover:bg-[#0E2736]"
            >
              <span className="flex items-center gap-2.5">
                <Trophy className="h-4 w-4 text-[#8EA8B8]" />
                <span>Sports</span>
              </span>
              {sportsOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#7F9CAC]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#7F9CAC]" />
              )}
            </button>

            {sportsOpen && (
              <div className="mt-0.5 space-y-0.5 pl-2">
                {[
                  { href: "/football", label: "Upcoming & All", icon: Calendar },
                  { href: "/live", label: "Live", icon: Radio, live: true },
                  {
                    href: "/football?competition=english-premier-league",
                    label: "Premier League",
                    icon: Flame,
                    badge: "TZ",
                  },
                  { href: "/sports?sport=esports", label: "Esports", icon: Gamepad2 },
                  { href: "/my-bets", label: "Bet history", icon: Ticket },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href.split("?")[0]) && !item.href.includes("?");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition",
                        active
                          ? "border border-white/10 bg-[#112F40] text-white shadow-xs"
                          : "text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-3.5 w-3.5",
                            item.live ? "live-dot text-[#FF3B6B]" : "text-[#7F9CAC]"
                          )}
                        />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="rounded bg-[#FF5E3A] px-1.5 py-0.5 text-[9px] font-black text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Expandable TOP LEAGUES Section with Official League Logos */}
          {topLeagues.length > 0 && (
            <div className="border-t border-white/[0.06] pt-2">
              <button
                type="button"
                onClick={() => setLeaguesOpen((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-xs font-bold text-white transition hover:bg-[#0E2736]"
              >
                <span className="flex items-center gap-2.5">
                  <Flame className="h-4 w-4 text-[#0075FF]" />
                  <span>Top Leagues</span>
                </span>
                {leaguesOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[#7F9CAC]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#7F9CAC]" />
                )}
              </button>

              {leaguesOpen && (
                <Suspense fallback={null}>
                  <TopLeaguesNavList leagues={topLeagues} />
                </Suspense>
              )}
            </div>
          )}

          {/* Bonuses, VIP & Admin Quick Links (Matches Image 3) */}
          <div className="space-y-0.5 border-t border-white/[0.06] pt-2">
            <Link
              href="/promotions"
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
            >
              <Gift className="h-4 w-4 text-[#7F9CAC]" />
              <span>Bonuses</span>
            </Link>
            <Link
              href="/promotions"
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
            >
              <Crown className="h-4 w-4 text-[#7F9CAC]" />
              <span>VIP loyalty program</span>
            </Link>
            <Link
              href="/partners"
              className="flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold text-[#B6CCD9] hover:bg-[#0E2736] hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#1ED760]" />
                <span>Partner Program</span>
              </span>
              <span className="rounded bg-[#1ED760]/15 px-1.5 py-0.5 text-[9px] font-black text-[#1ED760]">
                CPA
              </span>
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="flex items-center gap-2.5 rounded-xl bg-[#0075FF]/15 px-2.5 py-2 text-xs font-bold text-[#38BDF8] hover:bg-[#0075FF]/25"
              >
                <Shield className="h-4 w-4" />
                <span>Admin Panel</span>
              </Link>
            )}
          </div>
        </div>

        {/* Bottom Utility Area (Matches Screenshot 4 bottom-left!) */}
        <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "sw" : "en")}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#102B3A] py-2 text-xs font-bold text-white transition hover:bg-[#173A4E]"
            >
              <Globe className="h-3.5 w-3.5 text-[#0075FF]" />
              <span>{locale === "en" ? "EN" : "SW"}</span>
              <ChevronDown className="h-3 w-3 text-[#7F9CAC]" />
            </button>
          </div>
          <Link
            href="/profile"
            className="flex items-center justify-between rounded-xl bg-[#0D2330] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#133244]"
          >
            <span className="flex items-center gap-2">
              <Headphones className="h-3.5 w-3.5 text-[#8EA8B8]" />
              <span>Support</span>
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-[#081922]">
              24/7
            </span>
          </Link>
        </div>
      </div>
    </aside>
  );
}
