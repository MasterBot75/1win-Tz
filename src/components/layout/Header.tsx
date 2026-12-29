"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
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
  Menu,
  Radio,
  Settings,
  Spade,
  Sparkles,
  Ticket,
  Trophy,
  User,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { PwaInstallCard } from "@/components/pwa/PwaInstallCard";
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
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openProfileModal, openDepositModal, openNotificationsModal } = useModal();
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [switchingCurrency, setSwitchingCurrency] = useState<string | null>(null);
  const walletMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!walletMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (walletMenuRef.current && !walletMenuRef.current.contains(e.target as Node)) {
        setWalletMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setWalletMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [walletMenuOpen]);

  async function handleSwitchCurrency(currency: "TZS" | "KES" | "UGX") {
    if (!user || user.wallet.currency.toUpperCase() === currency) {
      setWalletMenuOpen(false);
      return;
    }
    setSwitchingCurrency(currency);
    try {
      const res = await fetch("/api/wallet/switch", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currency }),
      });
      if (res.ok) {
        await refreshUser();
      }
    } finally {
      setSwitchingCurrency(null);
      setWalletMenuOpen(false);
    }
  }

  const walletDropdownRows = (() => {
    if (!user) return [];
    const activeCurr = user.wallet.currency.toUpperCase();
    const meta: Record<
      "TZS" | "KES" | "UGX",
      { label: string; badge: string; badgeBg: string; badgeText: string }
    > = {
      TZS: { label: "TZS", badge: "TSh", badgeBg: "bg-[#FACC15]", badgeText: "text-[#081922]" },
      KES: { label: "KSh", badge: "KSh", badgeBg: "bg-[#22C55E]", badgeText: "text-[#041B0E]" },
      UGX: { label: "UGX", badge: "USh", badgeBg: "bg-[#F59E0B]", badgeText: "text-[#1E1302]" },
    };
    const baseList: Array<{ currency: "TZS" | "KES" | "UGX"; balance: number }> =
      user.wallets && user.wallets.length > 0
        ? user.wallets
        : [
            { currency: "TZS", balance: activeCurr === "TZS" ? user.wallet.balance : 0 },
            { currency: "KES", balance: activeCurr === "KES" ? user.wallet.balance : 0 },
            { currency: "UGX", balance: activeCurr === "UGX" ? user.wallet.balance : 0 },
          ];
    // Place active currency cleanly on top, just like the reference screenshot
    return [...baseList]
      .sort((a, b) => (a.currency === activeCurr ? -1 : b.currency === activeCurr ? 1 : 0))
      .map((item) => ({
        ...item,
        ...meta[item.currency],
        active: item.currency === activeCurr,
      }));
  })();

  const navItems = [
    { href: "/", label: t.nav.home, exact: true, icon: "home" },
    { href: "/casino", label: t.nav.casino, icon: "casino" },
    { href: "/promotions", label: "Free money", icon: "bonuses" },
    { href: "/football", label: t.nav.sports, icon: "sports" },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/[0.06] bg-[#082432]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1640px] items-center justify-between gap-2 px-3 lg:h-[70px] lg:px-6">
        {/* Left: Brand Wordmark (Matches Screenshot 1 & 2 top-left) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="hidden h-9 w-9 items-center justify-center rounded-[8px] bg-[#102A39] text-[#B8CEDB] transition hover:bg-[#17394C] hover:text-white md:inline-flex lg:hidden"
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

        {/* Center-Left: Exact Sampled 1win Inset Nav Bar (#051721 container, #284E63 active pill) */}
        <nav className="hidden items-center gap-1 rounded-[10px] bg-[#051721] p-1 lg:flex">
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
                  "flex shrink-0 items-center gap-2 rounded-[8px] px-4 py-2 text-[14.5px] font-semibold transition",
                  active
                    ? "bg-[#284E63] text-white"
                    : "text-[#A7C0CF] hover:bg-[#0F3245] hover:text-white"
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
            className="hidden h-9 items-center gap-1 rounded-[8px] bg-[#102A39] px-2.5 text-xs font-bold text-[#CBE0EC] transition hover:bg-[#16384B] sm:inline-flex"
          >
            <Globe className="h-3.5 w-3.5 text-[#0075FF]" />
            <span>{locale.toUpperCase()}</span>
          </button>

          {user ? (
            <>
              {/* Combined Balance + Blue Wallet Pill with TZS / KSh / UGX Dropdown Popover */}
              <div
                ref={walletMenuRef}
                className="relative flex items-center rounded-[8px] bg-[#0F3245] p-1 pl-2 ring-1 ring-white/[0.06]"
              >
                <button
                  type="button"
                  onClick={() => setWalletMenuOpen((v) => !v)}
                  aria-expanded={walletMenuOpen}
                  aria-label="Open currency wallet balances"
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
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-[#8EA8B8] transition-transform duration-200",
                      walletMenuOpen && "rotate-180 text-white"
                    )}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWalletMenuOpen(false);
                    openDepositModal();
                  }}
                  title="Deposit"
                  className="flex h-8 items-center justify-center gap-1.5 rounded-[6px] bg-[#006CDF] px-2.5 text-xs font-black text-white transition hover:bg-[#1882F2] active:scale-95"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Deposit</span>
                </button>

                {/* Currency Balance Popover (TZS / KSh / UGX + Wallet Settings) */}
                {walletMenuOpen && (
                  <div className="absolute top-[calc(100%+10px)] right-0 z-50 w-[264px] rounded-[10px] border border-white/10 bg-[#102E3F] p-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                    {/* Top Pointer Triangle */}
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 right-14 h-3 w-3 rotate-45 border-t border-l border-white/10 bg-[#102E3F]"
                    />

                    <div className="relative space-y-1">
                      {walletDropdownRows.map((row, idx) => (
                        <button
                          key={row.currency}
                          type="button"
                          disabled={switchingCurrency !== null}
                          onClick={() => void handleSwitchCurrency(row.currency)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-[6px] px-3 py-3 text-left transition",
                            row.active
                              ? "bg-[#224A60] text-white"
                              : "text-white/95 hover:bg-white/[0.06]",
                            idx > 0 && !row.active && "border-t border-white/[0.06] rounded-t-none"
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9.5px] font-black",
                                row.badgeBg,
                                row.badgeText
                              )}
                            >
                              {row.badge}
                            </span>
                            <span className="text-[14px] font-semibold tracking-tight text-white">
                              {row.label}
                            </span>
                          </span>
                          <span className="text-[14px] font-semibold text-white tabular-nums">
                            {switchingCurrency === row.currency
                              ? "..."
                              : new Intl.NumberFormat("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                }).format(row.balance)}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="mt-2 border-t border-white/[0.08] pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setWalletMenuOpen(false);
                          openProfileModal();
                        }}
                        className="flex w-full items-center gap-3 rounded-[6px] px-3 py-2.5 text-left text-[14px] font-semibold text-white transition hover:bg-white/[0.06]"
                      >
                        <Settings className="h-5 w-5 text-[#9AB4C3]" />
                        <span>Wallet Settings</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bell Notification Pill — Opens Notifications Modal */}
              <button
                type="button"
                onClick={() => {
                  setWalletMenuOpen(false);
                  openNotificationsModal();
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#11374A] text-[#CBE0EC] ring-1 ring-white/[0.06] transition hover:bg-[#284E63] hover:text-white sm:h-10 sm:w-10"
              >
                <Bell className="h-4 w-4 fill-current" />
              </button>
            </>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] bg-[#0F3245] px-3 text-xs font-bold text-white ring-1 ring-white/10 transition hover:bg-[#284E63] sm:px-3.5"
              >
                {t.nav.login}
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] bg-[#006CDF] px-3 text-xs font-black text-white transition hover:bg-[#1882F2] sm:px-3.5"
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
 * Mobile Slide-Out Left Menu Drawer — reliable router.push navigation,
 * real expandable Casino & Sports submenus, high z-index, and 100dvh scroll.
 */
export function MobileNavDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { locale, setLocale } = useLocale();
  const { user } = useAuth();
  const { openAuthModal, openProfileModal, openDepositModal, openSupportModal } = useModal();

  const onSportsRoute =
    pathname.startsWith("/football") ||
    pathname.startsWith("/sports") ||
    pathname.startsWith("/live") ||
    pathname.startsWith("/my-bets");
  const onCasinoRoute =
    pathname.startsWith("/casino") || pathname.startsWith("/live-casino");

  const [casinoOpen, setCasinoOpen] = useState(onCasinoRoute);
  const [sportsOpen, setSportsOpen] = useState(onSportsRoute);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="fixed inset-0 z-[80] lg:hidden">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-[1px]" onClick={onClose} />

      {/* Floating Round Close Button Outside Drawer */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close navigation menu"
        className="fixed top-4 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#193B4E] text-white shadow-xl ring-1 ring-white/15 active:scale-95"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative z-10 flex h-[100dvh] w-[300px] max-w-[82vw] flex-col bg-[#081B25] shadow-2xl">
        {/* Top User Profile Header */}
        <div className="shrink-0 px-4 pt-5 pb-3">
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
            className="flex w-full items-center justify-between rounded-[8px] py-1 text-left transition hover:bg-white/5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#163648] text-[#8EA8B8]">
                <User className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">
                  {user ? user.username : "Log in"}
                </p>
                <p className="text-[11px] font-medium text-[#7F9CAC]">
                  {user ? `ID 31790${String(user.id).padStart(4, "0")}` : "Tap to Log In / Register"}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#7F9CAC]" />
          </button>

          {/* Promo Banner Card ("Free Money") */}
          <button
            type="button"
            onClick={() => go("/promotions")}
            className="mt-3 flex w-full items-center justify-between overflow-hidden rounded-[8px] bg-gradient-to-r from-[#2D403C] via-[#4C625B] to-[#6A7F76] px-4 py-3 text-left shadow-inner transition active:scale-[0.99]"
          >
            <div>
              <p className="text-sm leading-tight font-bold text-white">Free</p>
              <p className="text-sm leading-tight font-bold text-white">money</p>
            </div>
            <div className="flex h-10 w-14 items-center justify-center rounded-[8px] bg-white/15 text-2xl">
              💵
            </div>
          </button>
        </div>

        {/* Account Balance Mini Info Row — Tappable to Deposit */}
        <button
          type="button"
          onClick={() => {
            onClose();
            if (user) {
              openDepositModal();
            } else {
              openAuthModal("login");
            }
          }}
          className="mx-4 mb-2 flex shrink-0 items-center justify-between border-b border-white/[0.06] pb-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[10px] font-black text-[#081922]">
              {getCurrencyShortBadge(user?.wallet.currency)}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">
                {user?.wallet.walletType === "demo" && !user?.isPartnerDemo ? "Demo account" : "Main account"}
              </p>
              <p className="truncate text-[11.5px] font-semibold text-[#1ED760] tabular-nums">
                {user ? formatMoney(user.wallet.balance, user.wallet.currency) : "Deposit via Mobile Money"}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#7F9CAC]" />
        </button>

        {/* Scrollable Expandable Menu List */}
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-y-contain px-3 py-1">
          {/* Casino Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setCasinoOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-[14px] font-semibold text-[#E6F1F7] transition hover:bg-[#112C3B]"
            >
              <span className="flex items-center gap-3">
                <Spade className="h-4.5 w-4.5 text-[#7F9CAC]" />
                <span>Casino</span>
              </span>
              {casinoOpen ? (
                <ChevronUp className="h-4 w-4 text-[#7F9CAC]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#7F9CAC]" />
              )}
            </button>

            {casinoOpen && (
              <div className="mt-0.5 space-y-0.5 pl-4">
                {[
                  { href: "/casino", label: "Lobby", icon: Sparkles },
                  { href: "/live-casino", label: "Live Casino", icon: Crown },
                  { href: "/casino?category=instant-games", label: "Quick Games", icon: Zap },
                  { href: "/casino?category=originals", label: "1win Games", icon: Flame },
                ].map((sub) => {
                  const Icon = sub.icon;
                  return (
                    <button
                      key={sub.href}
                      type="button"
                      onClick={() => go(sub.href)}
                      className="flex w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left text-[13.5px] font-medium text-[#CFE0EA] transition hover:bg-[#112C3B] hover:text-white"
                    >
                      <Icon className="h-4 w-4 text-[#7F9CAC]" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sports Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setSportsOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-[14px] font-semibold text-[#E6F1F7] transition hover:bg-[#112C3B]"
            >
              <span className="flex items-center gap-3">
                <Trophy className="h-4.5 w-4.5 text-[#7F9CAC]" />
                <span>Sports</span>
              </span>
              {sportsOpen ? (
                <ChevronUp className="h-4 w-4 text-[#7F9CAC]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#7F9CAC]" />
              )}
            </button>

            {sportsOpen && (
              <div className="mt-0.5 space-y-0.5 pl-4">
                {[
                  { href: "/football", label: "Top", icon: Flame },
                  { href: "/live", label: "Live", icon: Radio, live: true },
                  { href: "/sports", label: "Upcoming", icon: Calendar },
                  { href: "/football?top=1", label: "TOP Bets", icon: Sparkles, isNew: true },
                  { href: "/sports?sport=esports", label: "Esports", icon: Gamepad2 },
                  { href: "/my-bets", label: "Bet history", icon: Ticket },
                ].map((sub) => {
                  const Icon = sub.icon;
                  return (
                    <button
                      key={sub.href}
                      type="button"
                      onClick={() => go(sub.href)}
                      className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13.5px] font-medium text-[#CFE0EA] transition hover:bg-[#112C3B] hover:text-white"
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={cn(
                            "h-4 w-4",
                            sub.live ? "live-dot text-[#FF3B6B]" : "text-[#7F9CAC]"
                          )}
                        />
                        <span>{sub.label}</span>
                      </span>
                      {sub.isNew && (
                        <span className="rounded-full bg-[#F05A3B] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          NEW
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {[
            { href: "/football", label: "Markets", icon: BarChart3 },
            { href: "/betwave", label: "Betwave Predictions", icon: Zap },
            { href: "/bonuses", label: "Bonuses", icon: Gift },
            { href: "/vip", label: "VIP loyalty program", icon: Trophy },
            { href: "/vip-club", label: "VIP club", icon: Crown },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={`${item.href}-${item.label}`}
                type="button"
                onClick={() => go(item.href)}
                className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-left text-[14px] font-semibold text-[#E6F1F7] transition hover:bg-[#112C3B]"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5 text-[#7F9CAC]" />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom Utility Row: Device-Aware Web App Install, Language & Support 24/7 */}
        <div className="shrink-0 space-y-2 border-t border-white/[0.07] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <PwaInstallCard compact onAction={onClose} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "sw" : "en")}
              className="flex flex-1 items-center justify-center gap-2 rounded-[8px] bg-[#122F3F] py-2 text-xs font-bold text-white transition hover:bg-[#183C50]"
            >
              <Globe className="h-3.5 w-3.5 text-[#0075FF]" />
              <span>{locale === "en" ? "EN · English" : "SW · Kiswahili"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8EA8B8]" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              openSupportModal();
            }}
            className="flex w-full items-center justify-between rounded-[8px] bg-[#0F2633] px-3.5 py-2.5 text-left text-xs font-bold text-white transition hover:bg-[#153445]"
          >
            <span className="flex items-center gap-2.5">
              <Headphones className="h-4 w-4 text-[#8EA8B8]" />
              <span>Support</span>
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[#081922]">
              24/7
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
