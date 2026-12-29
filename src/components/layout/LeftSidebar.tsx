"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  Crown,
  Download,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  Layers,
  MoreVertical,
  PlusCircle,
  Radio,
  Spade,
  Sparkles,
  Ticket,
  TrendingUp,
  Trophy,
  User,
  Users,
  Zap,
} from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { usePwaInstall } from "@/components/pwa/PwaProvider";
import { PwaInstallCard } from "@/components/pwa/PwaInstallCard";
import { cn, formatMoney, getCurrencyShortBadge } from "@/lib/utils";

function UkFlagIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <clipPath id="sb-uk-flag">
        <circle cx="30" cy="30" r="30" />
      </clipPath>
      <g clipPath="url(#sb-uk-flag)">
        <rect width="60" height="60" fill="#012169" />
        <path d="M0 0L60 60M60 0L0 60" stroke="#fff" strokeWidth="12" />
        <path d="M0 0L60 60M60 0L0 60" stroke="#C8102E" strokeWidth="5" />
        <path d="M30 0V60M0 30H60" stroke="#fff" strokeWidth="18" />
        <path d="M30 0V60M0 30H60" stroke="#C8102E" strokeWidth="10" />
      </g>
    </svg>
  );
}

/**
 * Exact Fixed Desktop Left Sidebar (240px) matching the reference screenshot:
 * Profile header, Free money banner, account row, Casino, Sports (Top, Live, Upcoming, TOP Bets, Esports, Bet history),
 * Markets, Betwave, Bonuses, VIP loyalty program, VIP club, 1win for Windows card,
 * [WhatsApp | Telegram | Instagram | ⋮] + [Flag EN ▾] row, and Support 24/7 footer.
 */
interface LeftSidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function LeftSidebar({
  collapsed = false,
  onToggleCollapse,
}: LeftSidebarProps) {
  const pathname = usePathname();
  const { locale, setLocale } = useLocale();
  const { user } = useAuth();
  const { openAuthModal, openProfileModal, openSupportModal } = useModal();
  const { installApp } = usePwaInstall();
  const onSportsRoute =
    pathname.startsWith("/football") ||
    pathname.startsWith("/sports") ||
    pathname.startsWith("/live");
  const onBetwaveRoute = pathname.startsWith("/betwave");
  const [casinoOpen, setCasinoOpen] = useState(false);
  const [sportsOpen, setSportsOpen] = useState(onSportsRoute);
  const [betwaveOpen, setBetwaveOpen] = useState(onBetwaveRoute);
  const [moreSocialOpen, setMoreSocialOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      className={cn(
        "hidden shrink-0 border-r border-white/[0.06] bg-[#082432] transition-[width] duration-200 ease-out lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col",
        collapsed ? "w-[64px]" : "w-[240px]"
      )}
    >
      {/* Interactive Collapse / Extend Toggle Button (« / ») */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand menu" : "Collapse menu"}
        className="absolute top-[128px] -right-3 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#133244] text-[#CBE0EC] shadow-md transition hover:scale-105 hover:bg-[#1C4861] hover:text-white active:scale-95"
      >
        {collapsed ? (
          <ChevronsRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronsLeft className="h-3.5 w-3.5" />
        )}
      </button>

      {collapsed ? (
        /* ================= COLLAPSED 64px ICON RAIL (Exact Video!) ================= */
        <div className="no-scrollbar flex h-full flex-col items-center justify-between overflow-y-auto px-2 py-2.5">
          <div className="flex w-full flex-col items-center space-y-2">
            {/* Profile Avatar */}
            <button
              type="button"
              onClick={() => (user ? openProfileModal() : openAuthModal("login"))}
              title={user ? user.username : "Log in"}
              aria-label={user ? user.username : "Log in"}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#153445] text-[#9EB7C7] transition hover:bg-[#1C4359] hover:text-white"
            >
              <User className="h-4.5 w-4.5" />
            </button>

            {/* Compact Free Money Mini Tile */}
            <Link
              href="/promotions"
              title="Free money"
              aria-label="Free money"
              className="flex h-11 w-10 flex-col items-center justify-center rounded-[8px] bg-gradient-to-b from-[#3A534E] via-[#4D665F] to-[#6B8077] text-lg shadow-inner transition hover:brightness-110"
            >
              <span>💵</span>
            </Link>

            {/* Coin Balance Indicator */}
            <button
              type="button"
              onClick={() => (user ? openProfileModal() : openAuthModal("login"))}
              title={
                user
                  ? `${user.wallet.walletType === "demo" && !user.isPartnerDemo ? "Demo" : "Main"}: ${formatMoney(user.wallet.balance, user.wallet.currency)}`
                  : "Deposit to play"
              }
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FACC15] text-[8.5px] font-black text-[#081922]"
            >
              {getCurrencyShortBadge(user?.wallet.currency)}
            </button>

            <div className="w-8 border-t border-white/[0.06]" />

            {/* Compact Icon Navigation */}
            <nav className="flex w-full flex-col items-center space-y-1">
              {[
                { href: "/casino", label: "Casino", icon: Spade, active: isActive("/casino") || isActive("/live-casino") },
                { href: "/football", label: "Sports", icon: Trophy, active: onSportsRoute },
                { href: "/live", label: "Live", icon: Radio, active: isActive("/live"), live: true },
                { href: "/my-bets", label: "Bet history", icon: Ticket, active: isActive("/my-bets") },
                { href: "/football", label: "Markets", icon: BarChart3, active: false },
                { href: "/betwave", label: "Betwave", icon: Zap, active: isActive("/betwave") },
                { href: "/bonuses", label: "Bonuses", icon: Gift, active: isActive("/bonuses") },
                { href: "/vip-club", label: "VIP club", icon: Crown, active: isActive("/vip-club") },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={`${item.href}-${item.label}`}
                    href={item.href}
                    title={item.label}
                    aria-label={item.label}
                    className={cn(
                      "flex h-9 w-10 items-center justify-center rounded-[8px] transition",
                      item.active
                        ? "bg-[#163649] text-white"
                        : "text-[#8EA8B8] hover:bg-[#102C3D] hover:text-white"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px]",
                        item.live && !item.active && "live-dot text-[#FF3B6B]"
                      )}
                    />
                  </Link>
                );
              })}

            </nav>
          </div>

          {/* Bottom Compact Utility Icons */}
          <div className="mt-2 flex w-full flex-col items-center space-y-2 border-t border-white/[0.06] pt-2.5">
            <button
              type="button"
              onClick={() => void installApp()}
              title="Install 1win App"
              aria-label="Install 1win App"
              className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#113144] text-[#CBE0EC] ring-1 ring-white/[0.07] transition hover:bg-[#163D54] hover:text-white"
            >
              <Download className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "sw" : "en")}
              title={`Language: ${locale === "en" ? "EN" : "SW"}`}
              aria-label="Switch language"
              className="flex h-9 w-10 items-center justify-center rounded-[8px] bg-[#123041] transition hover:bg-[#184056]"
            >
              {locale === "en" ? (
                <UkFlagIcon className="h-4.5 w-4.5 rounded-full" />
              ) : (
                <EastAfricaFlagSvg country="TZ" className="h-4.5 w-4.5 rounded-full object-cover" />
              )}
            </button>

            <button
              type="button"
              onClick={openSupportModal}
              title="Support 24/7"
              aria-label="Support 24/7"
              className="flex h-9 w-10 items-center justify-center rounded-[8px] bg-[#0E2837] text-[#CBE0EC] transition hover:bg-[#133244] hover:text-white"
            >
              <Headphones className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      ) : (
      <div className="no-scrollbar flex h-full flex-col justify-between overflow-y-auto px-3 py-2.5">
        <div className="space-y-2">
          {/* Top Profile / Login Row */}
          <button
            type="button"
            onClick={() => (user ? openProfileModal() : openAuthModal("login"))}
            className="flex w-full items-center justify-between rounded-[8px] px-1.5 py-1 text-left transition hover:bg-[#102C3D]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#153445] text-[#8EA8B8]">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13.5px] font-bold text-white">
                  {user ? user.username : "Log in"}
                </p>
                {user && (
                  <p className="truncate text-[11px] text-[#7F9CAC]">
                    ID 31790{String(user.id).padStart(4, "0")}
                  </p>
                )}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#7F9CAC]" />
          </button>

          {/* Compact Metallic Free money Card */}
          <Link
            href="/promotions"
            className="flex h-[50px] items-center justify-between overflow-hidden rounded-[8px] bg-gradient-to-r from-[#2B3F3C] via-[#4B615B] to-[#6B8077] px-3.5 shadow-inner transition hover:brightness-110"
          >
            <div className="leading-tight">
              <p className="text-[12.5px] font-bold text-white">Free</p>
              <p className="text-[12.5px] font-bold text-white">money</p>
            </div>
            <span className="text-2xl">💵</span>
          </Link>

          {/* Account Balance Mini Ticker */}
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-1 pb-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[8.5px] font-black text-[#081922]">
              {getCurrencyShortBadge(user?.wallet.currency)}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12px] font-semibold text-white">
                {user?.wallet.walletType === "demo" && !user?.isPartnerDemo ? "Demo account" : "Main account"}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#1ED760] tabular-nums">
                {user ? formatMoney(user.wallet.balance, user.wallet.currency) : "Deposit to play"}
              </p>
            </div>
          </div>

          {/* Exact Left Sidebar Menu List */}
          <nav className="space-y-0.5">
            {/* Casino */}
            <div>
              <button
                type="button"
                onClick={() => setCasinoOpen((v) => !v)}
                className="flex w-full items-center justify-between rounded-[8px] px-2 py-[7px] text-[13px] font-medium text-[#D6E5EE] transition hover:bg-[#102C3D] hover:text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Spade className="h-[17px] w-[17px] text-[#8EA8B8]" />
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
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2.5 rounded-[8px] px-2.5 py-[6px] text-[12.5px] font-medium transition",
                          active
                            ? "bg-[#153548] text-white"
                            : "text-[#B6CCD9] hover:bg-[#102C3D] hover:text-white"
                        )}
                      >
                        <Icon className="h-4 w-4 text-[#7F9CAC]" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sports */}
            <div>
              <button
                type="button"
                onClick={() => setSportsOpen((v) => !v)}
                className="flex w-full items-center justify-between rounded-[8px] px-2 py-[7px] text-[13px] font-semibold text-white transition hover:bg-[#102C3D]"
              >
                <span className="flex items-center gap-2.5">
                  <Trophy className="h-[17px] w-[17px] text-[#8EA8B8]" />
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
                    { href: "/football", label: "Top", icon: Flame },
                    { href: "/live", label: "Live", icon: Radio, live: true },
                    { href: "/sports", label: "Upcoming", icon: Calendar },
                    { href: "/football?top=1", label: "TOP Bets", icon: Sparkles, isNew: true },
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
                          "flex items-center justify-between rounded-[8px] px-2.5 py-[6.5px] text-[12.5px] font-medium transition",
                          active
                            ? "bg-[#163649] font-semibold text-white"
                            : "text-[#B6CCD9] hover:bg-[#102C3D] hover:text-white"
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className={cn(
                              "h-4 w-4",
                              active
                                ? "text-white"
                                : item.live
                                ? "live-dot text-[#FF3B6B]"
                                : "text-[#8EA8B8]"
                            )}
                          />
                          <span>{item.label}</span>
                        </span>
                        {item.isNew && (
                          <span className="rounded-full bg-[#F05A3B] px-1.5 py-0.5 text-[8px] font-bold text-white">
                            NEW
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              href="/football"
              className="flex items-center justify-between rounded-[8px] px-2 py-[7px] text-[13px] font-medium text-[#D6E5EE] transition hover:bg-[#102C3D] hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <BarChart3 className="h-[17px] w-[17px] text-[#8EA8B8]" />
                <span>Markets</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#7F9CAC]" />
            </Link>

            <div>
              <button
                type="button"
                onClick={() => setBetwaveOpen((v) => !v)}
                className={cn(
                  "flex w-full items-center justify-between rounded-[8px] px-2 py-[7px] text-[13px] font-medium transition cursor-pointer",
                  onBetwaveRoute
                    ? "bg-[#183E51] text-white"
                    : "text-[#D6E5EE] hover:bg-[#102C3D] hover:text-white"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Zap className="h-[17px] w-[17px] text-[#8EA8B8]" />
                  <span>Betwave</span>
                </span>
                {betwaveOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[#7F9CAC]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#7F9CAC]" />
                )}
              </button>

              {betwaveOpen && (
                <div className="mt-1 space-y-0.5 pl-3">
                  {[
                    { href: "/betwave", label: "All predictions", icon: TrendingUp },
                    { href: "/betwave?filter=multiples", label: "Multiples", icon: Layers },
                    { href: "/betwave?filter=today", label: "Today", icon: Calendar },
                    { href: "/betwave?filter=tomorrow", label: "Tomorrow", icon: Calendar },
                    { href: "/betwave?filter=top", label: "Top events", icon: Flame },
                    { href: "/betwave?filter=predictors", label: "Top predictors", icon: Users },
                    { href: "/betwave?filter=profile", label: "My profile", icon: User },
                    { href: "/betwave?create=1", label: "Create prediction", icon: PlusCircle },
                  ].map((sub) => {
                    const SubIcon = sub.icon;
                    return (
                      <Link
                        key={sub.label}
                        href={sub.href}
                        className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-[6.5px] text-[12.5px] font-medium text-[#C5D8E4] transition hover:bg-[#11374A] hover:text-white"
                      >
                        <SubIcon className="h-4 w-4 shrink-0 text-[#8EA8B8]" />
                        <span className="truncate">{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              href="/bonuses"
              className={cn(
                "flex items-center gap-2.5 rounded-[8px] px-2 py-[7px] text-[13px] font-medium transition",
                isActive("/bonuses")
                  ? "bg-[#183E51] text-white"
                  : "text-[#D6E5EE] hover:bg-[#102C3D] hover:text-white"
              )}
            >
              <Gift className="h-[17px] w-[17px] text-[#8EA8B8]" />
              <span>Bonuses</span>
            </Link>

            <Link
              href="/vip"
              className={cn(
                "flex items-center gap-2.5 rounded-[8px] px-2 py-[7px] text-[13px] font-medium transition",
                isActive("/vip")
                  ? "bg-[#183E51] text-white"
                  : "text-[#D6E5EE] hover:bg-[#102C3D] hover:text-white"
              )}
            >
              <Trophy className="h-[17px] w-[17px] text-[#8EA8B8]" />
              <span>VIP loyalty program</span>
            </Link>

            <Link
              href="/vip-club"
              className={cn(
                "flex items-center gap-2.5 rounded-[8px] px-2 py-[7px] text-[13px] font-medium transition",
                isActive("/vip-club")
                  ? "bg-[#183E51] text-white"
                  : "text-[#D6E5EE] hover:bg-[#102C3D] hover:text-white"
              )}
            >
              <Crown className="h-[17px] w-[17px] text-[#8EA8B8]" />
              <span>VIP club</span>
            </Link>
          </nav>
        </div>

        {/* Bottom Utility Area: 1win for Windows + [WhatsApp | Telegram | Instagram | ⋮] [Flag EN ▾] + Support 24/7 */}
        <div className="mt-2 space-y-2 border-t border-white/[0.06] pt-2.5">
          <PwaInstallCard compact />

          <div className="relative flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              {/* WhatsApp */}
              <a
                href="https://whatsapp.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#123041] text-[#D6E5EE] transition hover:bg-[#25D366] hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.2-1.18-1.57-1.18-3 0-1.43.75-2.13 1.02-2.42.26-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.14.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.08.12.08.7-.16 1.38z" />
                </svg>
              </a>

              {/* Telegram */}
              <a
                href="https://t.me/onewin_tz"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#123041] text-[#D6E5EE] transition hover:bg-[#2AABEE] hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
              </a>

              {/* Instagram */}
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#123041] text-[#D6E5EE] transition hover:bg-[#E1306C] hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>

              {/* More Socials (X & YouTube) */}
              <button
                type="button"
                onClick={() => setMoreSocialOpen((v) => !v)}
                aria-label="More social links"
                className="flex h-8 w-7 items-center justify-center rounded-[8px] bg-[#123041] text-[#9EB7C7] transition hover:bg-[#184056] hover:text-white"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
            </div>

            {moreSocialOpen && (
              <div className="absolute bottom-10 left-0 z-20 flex items-center gap-1.5 rounded-xl bg-[#133244] p-1.5 shadow-xl ring-1 ring-white/10">
                <a
                  href="https://x.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E2431] text-white hover:bg-black"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E2431] text-white hover:bg-[#FF0000]"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                    <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.57A3.01 3.01 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3.01 3.01 0 0 0 2.12 2.13c1.88.57 9.38.57 9.38.57s7.5 0 9.38-.57a3.01 3.01 0 0 0 2.12-2.13C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.6 15.6V8.4l6.27 3.6-6.27 3.6z" />
                  </svg>
                </a>
              </div>
            )}

            {/* Flag + EN ▾ Language Pill on Right */}
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "sw" : "en")}
              className="flex h-8 items-center gap-1.5 rounded-[8px] bg-[#123041] px-2 text-[11.5px] font-bold text-white transition hover:bg-[#184056]"
            >
              {locale === "en" ? (
                <UkFlagIcon className="h-4 w-4 rounded-full" />
              ) : (
                <EastAfricaFlagSvg country="TZ" className="h-4 w-4 rounded-full object-cover" />
              )}
              <span>{locale === "en" ? "EN" : "SW"}</span>
              <ChevronDown className="h-3 w-3 text-[#7F9CAC]" />
            </button>
          </div>

          <button
            type="button"
            onClick={openSupportModal}
            className="flex w-full items-center justify-between rounded-[8px] bg-[#0E2837] px-3 py-2 text-left text-[12.5px] font-semibold text-white transition hover:bg-[#133244]"
          >
            <span className="flex items-center gap-2">
              <Headphones className="h-4 w-4 text-[#8EA8B8]" />
              <span>Support</span>
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#081922]">
              24/7
            </span>
          </button>
        </div>
      </div>
      )}
    </aside>
  );
}
