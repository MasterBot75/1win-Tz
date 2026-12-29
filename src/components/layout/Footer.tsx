"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpToLine, Check, ChevronDown, ChevronRight, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";
import { getPlatformTitle, usePwaInstall } from "@/components/pwa/PwaProvider";
import { useLocale } from "@/context/LocaleContext";
import { useModal } from "@/context/ModalContext";
import { cn } from "@/lib/utils";

const COMMERCIAL_EMAIL = "partners@1whf.cc";

const INFORMATION_LINKS = [
  { href: "/profile", label: "Rules" },
  { href: "/promotions", label: "Promotions" },
  { href: "/partners", label: "Partner program" },
  { href: "/my-bets", label: "Bet history" },
  { href: "/profile", label: "Responsible gambling" },
];

const CATEGORY_LINKS = [
  { href: "/live", label: "Live" },
  { href: "/football", label: "Upcoming" },
  { href: "/sports?sport=esports", label: "Esports" },
  { href: "/promotions", label: "Bonuses" },
  { href: "/football", label: "Tournaments" },
  { href: "/live-casino", label: "Live Casino" },
  { href: "/casino?category=table-games", label: "Poker" },
  { href: "/casino", label: "Casino" },
  { href: "/promotions", label: "Forum" },
];

function UkFlag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <clipPath id="uk-flag-clip">
        <circle cx="30" cy="30" r="30" />
      </clipPath>
      <g clipPath="url(#uk-flag-clip)">
        <rect width="60" height="60" fill="#012169" />
        <path d="M0 0L60 60M60 0L0 60" stroke="#fff" strokeWidth="12" />
        <path d="M0 0L60 60M60 0L0 60" stroke="#C8102E" strokeWidth="5" />
        <path d="M30 0V60M0 30H60" stroke="#fff" strokeWidth="18" />
        <path d="M30 0V60M0 30H60" stroke="#C8102E" strokeWidth="10" />
      </g>
    </svg>
  );
}

function AccordionRow({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between py-3 text-left text-[17px] font-semibold text-white"
        aria-expanded={open}
      >
        <span>{title}</span>
        <ChevronDown className={cn("h-5 w-5 text-[#9DB6C5] transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="grid gap-x-6 gap-y-2.5 pb-3 sm:grid-cols-2">
          {links.map((l) => (
            <li key={l.label}>
              <Link href={l.href} className="text-[14px] text-[#9DB6C5] transition hover:text-white">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Full-width responsive 1win-style footer:
 * - Desktop (lg+): Spans the entire content width matching the reference screenshot:
 *   Logo + divider + EN/back-to-top row, 3 equal-width Install/Windows/Support cards,
 *   Information & Categories columns beside the Partner/Commercial offers card, and social row.
 * - Mobile (< lg): SEO intro + Read more, logo row, Information/Categories accordions, and stacked cards.
 */
export function Footer() {
  const { locale, setLocale } = useLocale();
  const { openSupportModal } = useModal();
  const { platform, isInstalled, installApp } = usePwaInstall();
  const [readMore, setReadMore] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langOpen) return;
    const onDown = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [langOpen]);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(COMMERCIAL_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${COMMERCIAL_EMAIL}`;
    }
  };

  return (
    <footer className="mt-8 w-full bg-[#082432] px-4 pt-6 pb-28 text-[#9DB6C5] sm:px-5 lg:px-6 xl:pb-10">
      <div className="mx-auto w-full max-w-[1640px]">
        {/* Mobile-Only SEO Intro + Read More */}
        <div className="mb-10 lg:hidden">
          <h2 className="text-[26px] leading-tight font-semibold text-white">
            1win Online Casino, Sports
            <br />
            <span className="text-[#C9D8E1]">Betting &amp; VIP Rewards</span>
          </h2>
          <div className={cn("relative mt-2 overflow-hidden text-[14px] leading-relaxed", !readMore && "max-h-6")}>
            <p>
              1win, a leading online entertainment brand, brings East Africa a fast, mobile-first sportsbook and
              casino. Bet on thousands of football matches every week — Premier League, UEFA Champions League,
              La Liga, Ligue 1 and local African leagues — with live in-play odds, accumulator boosts and instant
              cash-out.
            </p>
            <p className="mt-2">
              Deposit and withdraw in TZS, KES and UGX with M-Pesa, Airtel Money, Mixx by Yas, HaloPesa and MTN
              MoMo. Play crash games like Lucky Jet, slots and live tables, invite friends through our partner
              program, and get help from our 24/7 support team. Strictly 18+. Please play responsibly.
            </p>
            {!readMore && (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-b from-transparent to-[#082432]" />
            )}
          </div>
          <button
            type="button"
            onClick={() => setReadMore((v) => !v)}
            className="mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#133447] text-[15px] font-semibold text-white transition hover:bg-[#183E54]"
          >
            {readMore ? "Show less" : "Read more"}
            <ChevronDown className={cn("h-5 w-5 transition-transform", readMore && "rotate-180")} />
          </button>
        </div>

        {/* Full-Width Logo Row + Divider + Language + Back to Top */}
        <div className="flex items-center gap-4">
          <BrandLogo variant="icon" className="h-8 lg:h-9" />
          <span className="h-px flex-1 bg-white/10" />
          <div ref={langRef} className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((v) => !v)}
              className="flex h-10 items-center gap-2 rounded-[10px] bg-[#174A6B] px-3 text-[14.5px] font-medium text-white transition hover:bg-[#1D5A82]"
              aria-haspopup="listbox"
              aria-expanded={langOpen}
            >
              {locale === "en" ? (
                <UkFlag className="h-5 w-5 rounded-full" />
              ) : (
                <EastAfricaFlagSvg country="TZ" className="h-5 w-5 rounded-full object-cover" />
              )}
              <span>{locale === "en" ? "EN" : "SW"}</span>
              <ChevronDown className={cn("h-4 w-4 transition-transform", langOpen && "rotate-180")} />
            </button>
            {langOpen && (
              <div className="absolute right-0 bottom-12 z-20 w-40 overflow-hidden rounded-xl bg-[#133447] py-1 shadow-xl ring-1 ring-white/10">
                {(["en", "sw"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLocale(l);
                      setLangOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-[14px] text-white hover:bg-white/5"
                  >
                    <span>{l === "en" ? "English" : "Kiswahili"}</span>
                    {locale === l && <Check className="h-4 w-4 text-[#38BDF8]" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Back to top"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#174A6B] text-white transition hover:bg-[#1D5A82]"
          >
            <ArrowUpToLine className="h-5 w-5" />
          </button>
        </div>

        {/* ==================== DESKTOP FULL-WIDTH FOOTER (lg+) ==================== */}
        <div className="mt-6 hidden space-y-8 lg:block">
          {/* 3 Equal-Width Action Cards spanning full width */}
          <div className="grid grid-cols-3 gap-4">
            {/* Card 1: Mobile App */}
            <div className="flex flex-col justify-between gap-4 rounded-[10px] bg-[#0F2736] p-5 ring-1 ring-white/[0.05]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold leading-snug text-white">
                    {isInstalled ? "1win Web App installed" : "Install the 1win app"}
                  </p>
                  <p className="mt-1 text-[13px] text-[#8EA8B8]">Available for Android and iOS</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#B2C4D0] to-[#748B9B] ring-1 ring-white/25">
                  <img src="/brand/1win-logo.png" alt="" className="h-3.5 w-auto object-contain" />
                </span>
              </div>
              <button
                type="button"
                onClick={() => void installApp()}
                className="h-10 w-full rounded-[8px] bg-[#183E54] text-[14px] font-semibold text-white transition hover:bg-[#204F6B]"
              >
                {isInstalled ? "Installed" : "Install"}
              </button>
            </div>

            {/* Card 2: Application for Windows / Desktop */}
            <div className="flex flex-col justify-between gap-4 rounded-[10px] bg-[#0F2736] p-5 ring-1 ring-white/[0.05]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold leading-snug text-white">
                    Application
                    <br />
                    for Windows
                  </p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#B2C4D0] to-[#748B9B] text-[#0D212E] ring-1 ring-white/25">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                    <path d="M3 5.55L10.35 4.5v7.1H3V5.55zm0 12.9l7.35 1.05v-7.05H3v6zm8.25 1.18L21 21v-8.55h-9.75v7.18zm0-15.26v7.23H21V3l-9.75 1.37z" />
                  </svg>
                </span>
              </div>
              <button
                type="button"
                onClick={() => void installApp()}
                className="h-10 w-full rounded-[8px] bg-[#183E54] text-[14px] font-semibold text-white transition hover:bg-[#204F6B]"
              >
                Install
              </button>
            </div>

            {/* Card 3: Support 24/7 */}
            <div className="flex flex-col justify-between gap-4 rounded-[10px] bg-[#0F2736] p-5 ring-1 ring-white/[0.05]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-[16px] font-semibold text-white">
                    <span>Support</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] leading-none font-bold text-[#081922]">
                      24/7
                    </span>
                  </p>
                  <p className="mt-1 text-[13px] text-[#8EA8B8]">
                    Contact us if you still have questions
                  </p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#B2C4D0] to-[#748B9B] ring-1 ring-white/25">
                  <MessageCircle className="h-6 w-6 fill-[#132937] text-[#132937]" />
                </span>
              </div>
              <button
                type="button"
                onClick={openSupportModal}
                className="h-10 w-full rounded-[8px] bg-[#183E54] text-[14px] font-semibold text-white transition hover:bg-[#204F6B]"
              >
                Contact support
              </button>
            </div>
          </div>

          {/* Information & Categories Columns + Right Partner/Commercial Card */}
          <div className="grid grid-cols-[1.25fr_1fr] items-start gap-8">
            <div className="flex gap-14">
              <div>
                <h3 className="mb-3.5 text-[16px] font-semibold text-white">Information</h3>
                <ul className="space-y-2.5 text-[14px] text-[#9DB6C5]">
                  {INFORMATION_LINKS.map((l) => (
                    <li key={l.label}>
                      <Link href={l.href} className="transition hover:text-white">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex-1">
                <h3 className="mb-3.5 text-[16px] font-semibold text-white">Categories</h3>
                <ul className="grid max-w-[440px] grid-cols-3 gap-x-8 gap-y-2.5 text-[14px] text-[#9DB6C5]">
                  {CATEGORY_LINKS.map((l) => (
                    <li key={l.label}>
                      <Link href={l.href} className="transition hover:text-white">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-[10px] bg-[#0F2736] px-5 ring-1 ring-white/[0.05]">
              <Link
                href="/partners"
                className="flex items-center justify-between gap-3 border-b border-white/10 py-4 transition hover:opacity-90"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] text-[#8EA8B8]">Partner program</p>
                  <p className="mt-1 truncate text-[15px] font-semibold text-white">1whf.cc/partners</p>
                </div>
                <ExternalLink className="h-5 w-5 shrink-0 text-[#C9D8E1]" />
              </Link>
              <button
                type="button"
                onClick={() => void copyEmail()}
                className="flex w-full items-center justify-between gap-3 py-4 text-left transition hover:opacity-90"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] text-[#8EA8B8]">Commercial offers</p>
                  <p className="mt-1 truncate text-[15px] font-semibold text-white">{COMMERCIAL_EMAIL}</p>
                </div>
                {copied ? (
                  <Check className="h-5 w-5 shrink-0 text-[#1ED760]" />
                ) : (
                  <Copy className="h-5 w-5 shrink-0 text-[#C9D8E1]" />
                )}
              </button>
            </div>
          </div>

          {/* Bottom Strip: Social Media Icons + 18+ Copyright */}
          <div className="flex items-center justify-between border-t border-white/[0.08] pt-5">
            <div className="flex items-center gap-2.5">
              <a
                href="https://t.me/onewin_tz"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#133447] text-white transition hover:bg-[#2AABEE]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
              </a>
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#133447] text-white transition hover:bg-[#E1306C]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>
              <a
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#133447] text-white transition hover:bg-black"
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
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#133447] text-white transition hover:bg-[#FF0000]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.57A3.01 3.01 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3.01 3.01 0 0 0 2.12 2.13c1.88.57 9.38.57 9.38.57s7.5 0 9.38-.57a3.01 3.01 0 0 0 2.12-2.13C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.6 15.6V8.4l6.27 3.6-6.27 3.6z" />
                </svg>
              </a>
            </div>

            <p className="text-[12.5px] text-[#7D98A8]">
              © {new Date().getFullYear()} 1WIN TZ · 18+ · Play responsibly
            </p>
          </div>
        </div>

        {/* ==================== MOBILE STACKED FOOTER (< lg) ==================== */}
        <div className="lg:hidden">
          <div className="mt-4">
            <AccordionRow title="Information" links={INFORMATION_LINKS} />
            <AccordionRow title="Categories" links={CATEGORY_LINKS} />
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <button
              type="button"
              onClick={() => void installApp()}
              className="flex items-center justify-between gap-3 rounded-2xl bg-[#133447] p-[18px] text-left transition hover:bg-[#183E54]"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[17px] font-semibold text-white">
                  {getPlatformTitle(platform)}
                  <ChevronRight className="h-4 w-4" />
                </p>
                <p className="mt-2 text-[15px] leading-snug">
                  {isInstalled ? "App installed on this device" : "Install the app for instant access"}
                </p>
              </div>
              <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#A9BCC9] to-[#6E8696] ring-1 ring-white/30">
                <img src="/brand/1win-logo.png" alt="" className="h-4 w-auto object-contain" />
              </span>
            </button>

            <button
              type="button"
              onClick={openSupportModal}
              className="flex items-center justify-between gap-3 rounded-2xl bg-[#133447] p-[18px] text-left transition hover:bg-[#183E54]"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[17px] font-semibold text-white">
                  Support
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[12px] leading-none font-bold text-[#081922]">
                    24/7
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </p>
                <p className="mt-2 text-[15px] leading-snug">Contact us if you still have questions</p>
              </div>
              <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#A9BCC9] to-[#6E8696] ring-1 ring-white/30">
                <MessageCircle className="h-7 w-7 fill-[#1B3442] text-[#1B3442]" />
              </span>
            </button>

            <div className="rounded-2xl bg-[#133447] px-[18px]">
              <Link href="/partners" className="flex items-center justify-between gap-3 border-b border-white/10 py-4">
                <div className="min-w-0">
                  <p className="text-[15px]">Partner program</p>
                  <p className="mt-1.5 truncate text-[16px] text-white">1whf.cc/partners</p>
                </div>
                <ExternalLink className="h-5 w-5 shrink-0 text-[#C9D8E1]" />
              </Link>
              <button
                type="button"
                onClick={() => void copyEmail()}
                className="flex w-full items-center justify-between gap-3 py-4 text-left"
              >
                <div className="min-w-0">
                  <p className="text-[15px]">Commercial offers</p>
                  <p className="mt-1.5 truncate text-[16px] text-white">{COMMERCIAL_EMAIL}</p>
                </div>
                {copied ? (
                  <Check className="h-5 w-5 shrink-0 text-[#1ED760]" />
                ) : (
                  <Copy className="h-5 w-5 shrink-0 text-[#C9D8E1]" />
                )}
              </button>
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-[#6F8C9C]">
            © {new Date().getFullYear()} 1WIN TZ · 18+ · Play responsibly
          </p>
        </div>
      </div>
    </footer>
  );
}
