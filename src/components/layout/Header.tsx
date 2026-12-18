"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CompetitionDTO } from "@/types/sportsbook";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Crown,
  Flame,
  Gift,
  Globe,
  Headphones,
  Menu,
  Radio,
  Shield,
  Spade,
  Ticket,
  Trophy,
  User,
  Wallet,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useLocale } from "@/context/LocaleContext";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { cn, formatMoney, getCurrencyShortBadge } from "@/lib/utils";

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const pathname = usePathname();
  const { locale, setLocale, t } = useLocale();
  const { user } = useAuth();
  const { openAuthModal, openProfileModal, openDepositModal } = useModal();

  const navItems = [
    { href: "/", label: t.nav.home, exact: true, icon: "home" },
    { href: "/casino", label: t.nav.casino, icon: "casino" },
    { href: "/promotions", label: "Bonuses", icon: "bonuses" },
    { href: "/football", label: t.nav.sports, icon: "sports" },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.06] bg-[#081922]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-3 lg:h-16 lg:px-4">
        {/* Left: Brand Wordmark (Matches Screenshot 1 & 2 top-left) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="hidden h-9 w-9 items-center justify-center rounded-xl bg-[#102A39] text-[#B8CEDB] transition hover:bg-[#17394C] hover:text-white md:inline-flex lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link href="/" className="flex shrink-0 items-center">
            <span className="hidden sm:inline-block">
              <BrandLogo variant="horizontal-dark" className="h-8 lg:h-9" />
            </span>
            <span className="inline-block sm:hidden">
              <BrandLogo variant="compact" className="h-7" />
            </span>
          </Link>
        </div>

        {/* Center-Left: Sleek 4-Pill Desktop Navigation matching Screenshot 4 */}
        <nav className="hidden items-center gap-1.5 pl-4 lg:flex">
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : item.href === "/football"
              ? pathname.startsWith("/football") ||
                pathname.startsWith("/sports") ||
                pathname.startsWith("/live")
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold transition",
                  active
                    ? "bg-[#133346] text-white ring-1 ring-white/10"
                    : "text-[#A7C0CF] hover:bg-[#0F2736] hover:text-white"
                )}
              >
                {item.icon === "home" && <Flame className="h-3.5 w-3.5 text-[#8EA8B8]" />}
                {item.icon === "casino" && <Spade className="h-3.5 w-3.5 text-[#8EA8B8]" />}
                {item.icon === "bonuses" && <Gift className="h-3.5 w-3.5 text-[#8EA8B8]" />}
                {item.icon === "sports" && <Trophy className="h-3.5 w-3.5 text-[#38BDF8]" />}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex-1" />

        {/* Right: Exact Screenshot 1 & 2 TSh Coin Balance Pill + Blue Wallet Button + Bell */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Desktop Language Pill */}
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "sw" : "en")}
            title="Switch Language (English / Swahili)"
            className="hidden h-9 items-center gap-1 rounded-xl bg-[#102A39] px-2.5 text-xs font-bold text-[#CBE0EC] transition hover:bg-[#16384B] sm:inline-flex"
          >
            <Globe className="h-3.5 w-3.5 text-[#0075FF]" />
            <span>{locale.toUpperCase()}</span>
          </button>

          {user ? (
            <>
              {/* Combined Balance + Blue Wallet Pill (Matches 1win Header & Opens Profile Modal!) */}
              <div className="relative flex items-center rounded-2xl bg-[#102A39] p-1 pl-2 ring-1 ring-white/[0.06]">
                <button
                  type="button"
                  onClick={openProfileModal}
                  className="flex items-center gap-1.5 pr-1.5 text-left"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[9px] font-black text-[#081922] shadow-xs">
                    {getCurrencyShortBadge(user.wallet.currency)}
                  </span>
                  <span className="text-xs font-extrabold tracking-tight text-white tabular-nums sm:text-[13px]">
                    {new Intl.NumberFormat("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }).format(user.wallet.balance)}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
                </button>

                <button
                  type="button"
                  onClick={openDepositModal}
                  title="Deposit"
                  className="flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#0075FF] px-2.5 text-xs font-black text-white shadow-[0_4px_16px_rgba(0,117,255,0.45)] transition hover:bg-[#1A88FF] active:scale-95"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Deposit</span>
                </button>
              </div>

              {/* Bell Notification Pill (Screenshot 1 & 2 right icon) */}
              <Link
                href="/promotions"
                aria-label="Promotions and notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-[#102A39] text-[#CBE0EC] ring-1 ring-white/[0.06] transition hover:bg-[#16374A] hover:text-white"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex h-9 items-center rounded-xl bg-[#102A39] px-3.5 text-xs font-bold text-white ring-1 ring-white/10 transition hover:bg-[#16384B]"
              >
                {t.nav.login}
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="inline-flex h-9 items-center rounded-xl bg-[#0075FF] px-3.5 text-xs font-black text-white shadow-[0_4px_18px_rgba(0,117,255,0.4)] transition hover:bg-[#1A88FF]"
              >
                {t.nav.register}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * Screenshot 3-inspired Slide-Out Left Menu Drawer
 */
export function MobileNavDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locale, setLocale } = useLocale();
  const { user, isAdmin } = useAuth();
  const { openAuthModal, openProfileModal } = useModal();
  const [topLeagues, setTopLeagues] = useState<CompetitionDTO[]>([]);

  useEffect(() => {
    if (!open || topLeagues.length > 0) return;
    let active = true;
    fetch("/api/sports/competitions", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { competitions?: CompetitionDTO[] } | null) => {
        if (!active || !data?.competitions) return;
        setTopLeagues(
          data.competitions
            .filter((c) => c.priority <= 15 || c.isPopular)
            .sort((a, b) => a.priority - b.priority)
            .slice(0, 10)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, topLeagues.length]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />

      {/* Floating Round Close Button Outside Drawer (Matches Screenshot 3 top-right X) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close navigation menu"
        className="fixed top-4 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#193B4E] text-white shadow-xl ring-1 ring-white/15"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative z-10 flex h-full w-[300px] max-w-[82vw] flex-col bg-[#081B25] shadow-2xl">
        {/* Top User Profile Header (Matches Image 3 — opens Profile / Login Modal!) */}
        <div className="px-4 pt-5 pb-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (user) {
                openProfileModal();
              } else {
                openAuthModal("login");
              }
            }}
            className="flex w-full items-center justify-between rounded-2xl py-1 text-left transition hover:bg-white/5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#163648] text-[#8EA8B8]">
                <User className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-black text-white">
                  {user ? user.username : "Log in"}
                </p>
                <p className="text-[11px] font-semibold text-[#7F9CAC]">
                  {user ? `ID 31790${String(user.id).padStart(4, "0")}` : "Tap to Log In / Register"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#7F9CAC]" />
          </button>

          {/* Promo Banner Card ("Free Money") */}
          <Link
            href="/promotions"
            onClick={onClose}
            className="mt-3 flex items-center justify-between overflow-hidden rounded-2xl bg-gradient-to-r from-[#2D403C] via-[#4C625B] to-[#6A7F76] px-4 py-3.5 shadow-inner"
          >
            <div>
              <p className="text-sm leading-tight font-black text-white">Free</p>
              <p className="text-sm leading-tight font-black text-white">Money</p>
              {user?.wallet.walletType === "demo" && (
                <span className="mt-1 inline-block rounded bg-black/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                  DEMO ACCOUNT
                </span>
              )}
            </div>
            <div className="flex h-11 w-16 items-center justify-center rounded-xl bg-white/15 text-2xl">
              💵
            </div>
          </Link>
        </div>

        {/* Account Balance Mini Info Row */}
        <div className="mx-4 mb-2 flex items-center gap-3 border-b border-white/[0.06] pb-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FACC15] text-[10px] font-black text-[#081922]">
            {getCurrencyShortBadge(user?.wallet.currency)}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white">
              {user?.wallet.walletType === "demo" ? "Demo Balance" : "Main Balance"}
            </p>
            <p className="text-[11px] font-semibold text-[#1ED760]">
              {user ? formatMoney(user.wallet.balance, user.wallet.currency) : "Deposit via Mobile Money"}
            </p>
          </div>
        </div>

        {/* Clean Icon + Label Menu List (Matches Screenshot 3) */}
        <div className="flex-1 space-y-0.5 overflow-y-auto px-3 py-1">
          {[
            { href: "/casino", label: "Casino", icon: Spade, chevron: true },
            { href: "/football", label: "Sports", icon: Trophy, chevron: true },
            { href: "/live", label: "Live Betting", icon: Radio, badge: "LIVE" },
            { href: "/live-casino", label: "Live Casino", icon: Crown },
            { href: "/my-bets", label: "My Bets", icon: Ticket },
            { href: "/promotions", label: "Promotions & Bonuses", icon: Gift },
            { href: "/partners", label: "Partner Program (RevShare & CPA)", icon: Trophy, count: "CPA" },
            { href: "/football?competition=english-premier-league", label: "English Premier League", icon: Flame, count: "EPL" },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-semibold text-[#E6F1F7] transition hover:bg-[#112C3B]"
              >
                <span className="flex items-center gap-3.5">
                  <Icon className="h-4.5 w-4.5 text-[#7F9CAC]" />
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-[#FF3B6B] px-2 py-0.5 text-[10px] font-black text-white">
                    {item.badge}
                  </span>
                ) : item.count ? (
                  <span className="rounded-full bg-[#FF5E3A] px-2 py-0.5 text-[10px] font-black text-white">
                    {item.count}
                  </span>
                ) : item.chevron ? (
                  <ChevronDown className="h-4 w-4 text-[#7F9CAC]" />
                ) : null}
              </Link>
            );
          })}

          {topLeagues.length > 0 && (
            <div className="mt-3 border-t border-white/[0.06] pt-3">
              <p className="mb-1.5 px-3 text-[10px] font-bold tracking-wider text-[#7F9CAC] uppercase">
                Top Football Leagues
              </p>
              <div className="space-y-0.5">
                {topLeagues.map((league) => (
                  <Link
                    key={league.slug}
                    href={`/football?competition=${league.slug}`}
                    onClick={onClose}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold text-[#D6E6F0] transition hover:bg-[#112C3B] hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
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
                ))}
              </div>
            </div>
          )}

          {isAdmin && (
            <Link
              href="/admin"
              onClick={onClose}
              className="mt-2 flex items-center justify-between rounded-xl bg-[#1ED760]/12 px-3 py-2.5 text-[14px] font-bold text-[#1ED760]"
            >
              <span className="flex items-center gap-3.5">
                <Shield className="h-4.5 w-4.5" />
                <span>Admin Panel</span>
              </span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {/* Bottom Utility Row: Language & Support 24/7 (Matches Screenshot 3 bottom) */}
        <div className="space-y-2.5 border-t border-white/[0.07] p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "sw" : "en")}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#122F3F] py-2 text-xs font-bold text-white"
            >
              <Globe className="h-3.5 w-3.5 text-[#0075FF]" />
              <span>{locale === "en" ? "EN · English" : "SW · Kiswahili"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
            </button>
          </div>
          <Link
            href="/profile"
            onClick={onClose}
            className="flex items-center justify-between rounded-xl bg-[#0F2633] px-3.5 py-2.5 text-xs font-bold text-white"
          >
            <span className="flex items-center gap-2.5">
              <Headphones className="h-4 w-4 text-[#8EA8B8]" />
              <span>Responsible Gambling &amp; Help</span>
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[#081922]">
              24/7
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
