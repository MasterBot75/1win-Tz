"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Heart,
  Lock,
  Mail,
  Menu,
  Plus,
  Send,
  Sparkles,
  Trophy,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { MobileMoneyLogo } from "@/components/payments/MobileMoneyLogos";
import { SlidePuzzleModal } from "@/components/partners/SlidePuzzleModal";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import type { AffiliateCommissionModel } from "@/lib/affiliates/service";

const FAQ_ITEMS = [
  {
    q: "How can I get revenue from the affiliate program?",
    a: "Sign up for 1WIN TZ Partners, copy your personal /go/ tracking link or promo code, and share it with players across Tanzania, Kenya, and Uganda. Every click, registration, qualifying deposit (CPA), and settled bet (RevShare) is credited automatically in real time.",
  },
  {
    q: "What is the difference between RevShare and CPA?",
    a: "With RevShare you earn 50% (scaling up to 60%) of Net Gaming Revenue for the lifetime of every player you refer. With CPA you earn a fixed payout (TZS 25,000 base, up to TZS 50,000 VIP) as soon as a referred player completes a qualifying first deposit of TZS 10,000+. Hybrid combines 30% RevShare + TZS 15,000 CPA.",
  },
  {
    q: "How can I get a higher payout?",
    a: "High-volume East Africa partners who consistently deliver quality FTDs from Tanzania, Kenya, and Uganda can unlock upgraded custom RevShare (up to 60%) or VIP CPA rates (up to TZS 50,000) directly with their dedicated partner manager.",
  },
  {
    q: "What is the payout frequency?",
    a: "Partner commissions can be requested on demand once your available balance reaches TZS 50,000, with fast settlements via M-Pesa, Airtel Money, Mixx by Yas (Tigo), HaloPesa, Safaricom M-Pesa, MTN MoMo, or Bank Transfer.",
  },
  {
    q: "Why choose 1WIN TZ Partners?",
    a: "We unite 700+ live & upcoming football matches across 49 countries, 12 exclusive 1WIN TZ instant games, instant East Africa Mobile Money onboarding, 30-day cookie + promo code attribution, and transparent real-time reporting.",
  },
];

const PRODUCT_TABS = [
  {
    key: "casino" as const,
    title: "Casino",
    icon: Sparkles,
    badgeBg: "bg-gradient-to-br from-[#F97316] to-[#EA580C]",
    desc: "Original instant games, crash, mines, plinko, dice, and table titles engineered for rapid mobile play.",
    meta: "12+ exclusive 1WIN TZ titles · High player retention",
  },
  {
    key: "sports" as const,
    title: "Sports",
    icon: Trophy,
    badgeBg: "bg-gradient-to-br from-[#2563EB] to-[#1D4ED8]",
    desc: "A wide range of football leagues, high odds, live matches and real-time stats across top global competitions.",
    meta: "700+ live & upcoming matches · 49 countries",
  },
  {
    key: "originals" as const,
    title: "Games from 1WIN TZ",
    icon: Gamepad2,
    badgeBg: "bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9]",
    desc: "Exclusive in-house instant titles available only for 1WIN TZ users with sub-second mobile performance.",
    meta: "Our original projects · Built for TZ, KE & UG",
  },
];

const GALLERY_SLIDES = [
  [
    { src: "/partners/gallery-1.jpg", alt: "1WIN TZ VIP Evening Gala", tag: "VIP Gala" },
    { src: "/partners/gallery-7.jpg", alt: "East Africa Partner Ambassadors", tag: "Ambassadors" },
    { src: "/partners/gallery-2.jpg", alt: "Indian Ocean Superyacht Networking", tag: "Yacht Summit" },
    { src: "/partners/gallery-4.jpg", alt: "Midnight VIP Lounge Experience", tag: "VIP Lounge" },
    { src: "/partners/gallery-5.jpg", alt: "Twilight Villa Partner Celebration", tag: "Winners House" },
    { src: "/partners/gallery-6.jpg", alt: "Matchday Stadium VIP Skybox", tag: "Matchday VIP" },
    { src: "/partners/blog-1.jpg", alt: "Real-Time Partner Analytics Studio", tag: "Analytics" },
    { src: "/partners/gallery-3.jpg", alt: "Partner Excellence Awards Ceremony", tag: "Awards" },
  ],
  [
    { src: "/partners/gallery-6.jpg", alt: "Matchday Stadium VIP Skybox", tag: "Matchday VIP" },
    { src: "/partners/gallery-3.jpg", alt: "Partner Excellence Awards Ceremony", tag: "Awards" },
    { src: "/partners/gallery-5.jpg", alt: "Twilight Villa Partner Celebration", tag: "Winners House" },
    { src: "/partners/gallery-1.jpg", alt: "1WIN TZ VIP Evening Gala", tag: "VIP Gala" },
    { src: "/partners/gallery-2.jpg", alt: "Indian Ocean Superyacht Networking", tag: "Yacht Summit" },
    { src: "/partners/gallery-4.jpg", alt: "Midnight VIP Lounge Experience", tag: "VIP Lounge" },
    { src: "/partners/gallery-7.jpg", alt: "East Africa Partner Ambassadors", tag: "Ambassadors" },
    { src: "/partners/blog-1.jpg", alt: "Real-Time Partner Analytics Studio", tag: "Analytics" },
  ],
];

const BLOG_ARTICLES = [
  {
    id: "start-earning",
    img: "/partners/blog-1.jpg",
    title: "How to Start Earning",
    excerpt: "Learn how to start monetizing your traffic with 1WIN TZ Partners in just 2 steps.",
    date: "14 December 2026",
    views: "12.4K",
    likes: 218,
    body: [
      "Step 1: Register directly on this page and pick RevShare (50% lifetime), CPA (TZS 25,000+ per qualifying deposit), or Hybrid (30% RevShare + TZS 15,000 CPA).",
      "Step 2: Copy your personal /go/ tracking link or custom promo code from your Partner Dashboard and share it across Telegram channels, TikTok, YouTube, Instagram, or sports tipster groups in Tanzania, Kenya, and Uganda.",
      "Every click, signup, deposit, and settled bet appears live in your Partner Dashboard, ready for fast Mobile Money payout once you reach TZS 50,000.",
    ],
  },
  {
    id: "revshare-terms",
    img: "/partners/gallery-2.jpg",
    title: "RevShare: More Players, Better Terms",
    excerpt: "See how 1WIN TZ Partners affiliates can earn up to 60% lifetime RevShare with flexible terms and exclusive benefits as they grow.",
    date: "08 December 2026",
    views: "18.1K",
    likes: 342,
    body: [
      "RevShare starts at 50% of Net Gaming Revenue from day one with zero hidden deductions on player acquisition.",
      "Because 1WIN TZ offers 700+ football matches across 49 countries plus 12 original instant games and instant local Mobile Money deposits, referred players retain strongly across EPL, UEFA Champions League, La Liga, and CAF matchdays.",
      "Top partners generating consistent monthly volume across TZ, KE, and UG can upgrade up to 60% RevShare directly through their manager.",
    ],
  },
  {
    id: "winners-house",
    img: "/partners/gallery-5.jpg",
    title: "Winners House: Exclusive Events for Top Partners",
    excerpt: "Luxury venues, valuable connections and special perks. Find out how to join the community of top East Africa partners.",
    date: "02 December 2026",
    views: "16.3K",
    likes: 294,
    body: [
      "Top performing 1WIN TZ affiliates gain VIP invitations to private hospitality nights, football matchday skyboxes, and coastal partner retreats in Dar es Salaam and Zanzibar.",
      "Beyond networking, VIP partners receive custom landing pages, dedicated promo codes, priority Mobile Money & Bank payouts, and tailored CPA caps up to TZS 50,000 per FTD.",
    ],
  },
];

const COUNTRY_META: Record<"TZ" | "KE" | "UG", { name: string; dial: string; placeholder: string; method: string }> = {
  TZ: { name: "Tanzania", dial: "+255", placeholder: "754 123 456", method: "mpesa" },
  KE: { name: "Kenya", dial: "+254", placeholder: "712 345 678", method: "mpesa_ke" },
  UG: { name: "Uganda", dial: "+256", placeholder: "772 123 456", method: "mtn_momo_ug" },
};

function SocialCircles({ compact = false }: { compact?: boolean }) {
  const size = compact ? "h-7 w-7" : "h-8 w-8";
  return (
    <div className="flex items-center gap-2">
      <a
        href="#signup"
        aria-label="Telegram"
        className={cn(
          size,
          "flex items-center justify-center rounded-full bg-[#2AABEE] text-white transition hover:scale-105"
        )}
      >
        <Send className="h-3.5 w-3.5" />
      </a>
      <a
        href="#signup"
        aria-label="Instagram"
        className={cn(
          size,
          "flex items-center justify-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white transition hover:scale-105"
        )}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </a>
      <a
        href="#signup"
        aria-label="LinkedIn"
        className={cn(
          size,
          "flex items-center justify-center rounded-full bg-[#0A66C2] text-white transition hover:scale-105"
        )}
      >
        <span className="text-[11px] font-black leading-none">in</span>
      </a>
      <a
        href="#signup"
        aria-label="Threads"
        className={cn(
          size,
          "flex items-center justify-center rounded-full border border-white/15 bg-[#151924] text-white transition hover:scale-105"
        )}
      >
        <span className="text-[12px] font-bold leading-none">@</span>
      </a>
      <a
        href="#signup"
        aria-label="X"
        className={cn(
          size,
          "flex items-center justify-center rounded-full border border-white/15 bg-[#151924] text-white transition hover:scale-105"
        )}
      >
        <span className="text-[11px] font-black leading-none">𝕏</span>
      </a>
    </div>
  );
}

export function PartnersLandingClient() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();

  const [enrolled, setEnrolled] = useState(false);
  const [activeProduct, setActiveProduct] = useState<"casino" | "sports" | "originals">("casino");
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [galleryPage, setGalleryPage] = useState(0);
  const [activeArticle, setActiveArticle] = useState<(typeof BLOG_ARTICLES)[number] | null>(null);
  const [headerGeoOpen, setHeaderGeoOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dedicated Partners Login Modal state
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [puzzleOpen, setPuzzleOpen] = useState(false);
  const [postPuzzleLoading, setPostPuzzleLoading] = useState(false);

  // Bottom White Sign Up Card state
  const [commissionModel, setCommissionModel] = useState<AffiliateCommissionModel>("revshare");
  const [modelHint, setModelHint] = useState<"revshare" | "cpa" | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState<"TZ" | "KE" | "UG">("TZ");
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [messengerType, setMessengerType] = useState<"telegram" | "whatsapp" | "skype">("telegram");
  const [messengerMenuOpen, setMessengerMenuOpen] = useState(false);
  const [messengerHandle, setMessengerHandle] = useState("");
  const [experience, setExperience] = useState<string>("");
  const [experienceOpen, setExperienceOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetch("/api/affiliates/me", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { enrolled?: boolean } | null) => {
        if (d?.enrolled) setEnrolled(true);
      })
      .catch(() => {});
  }, [user]);

  const selectedCountry = COUNTRY_META[countryCode];

  function handlePartnerLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError("Enter your email and password.");
      return;
    }
    setPuzzleOpen(true);
  }

  async function completePartnerLogin() {
    setPuzzleOpen(false);
    setPostPuzzleLoading(true);
    setLoginSubmitting(true);
    setLoginError(null);
    try {
      // Wait at least 3 full seconds on the branded loading screen while authenticating
      const [res] = await Promise.all([
        fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: loginEmail.trim(),
            password: loginPassword,
          }),
        }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      const data = await res.json();
      if (!res.ok) {
        setPostPuzzleLoading(false);
        setLoginError(data.error || "Invalid email or password.");
        setLoginSubmitting(false);
        return;
      }
      await refreshUser();
      const affRes = await fetch("/api/affiliates/me", { cache: "no-store" });
      const affData = affRes.ok ? await affRes.json() : null;
      setLoginOpen(false);
      if (affData?.enrolled) {
        setEnrolled(true);
        router.push("/partners/dashboard");
      } else {
        setPostPuzzleLoading(false);
        document.getElementById("signup")?.scrollIntoView({ behavior: "smooth" });
      }
    } catch {
      setPostPuzzleLoading(false);
      setLoginError("Network error. Please try again.");
    } finally {
      setLoginSubmitting(false);
    }
  }

  async function handlePartnerSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const cleanDigits = phoneLocal.replace(/[^0-9]/g, "").replace(/^0+/, "");
      const fullPhone = cleanDigits
        ? cleanDigits.startsWith(selectedCountry.dial.slice(1))
          ? `+${cleanDigits}`
          : `${selectedCountry.dial}${cleanDigits}`
        : "";

      if (!user) {
        if (!email.trim() || password.length < 8) {
          setError("Enter a valid email and password (at least 8 characters).");
          setSubmitting(false);
          return;
        }
        const regRes = await fetch("/api/auth/register", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: companyName.trim() || undefined,
            phone: fullPhone || undefined,
            country: countryCode,
            currency: countryCode === "KE" ? "KES" : countryCode === "UG" ? "UGX" : "TZS",
            email: email.trim(),
            password,
            confirmAge18: true,
          }),
        });
        const regData = await regRes.json();
        if (!regRes.ok) {
          setError(regData.error || "Could not create account. Try logging in if email exists.");
          setSubmitting(false);
          return;
        }
        await refreshUser();
      }

      const validTrafficSources = [
        "social_media",
        "telegram_whatsapp",
        "youtube_tiktok",
        "website_seo",
        "paid_ads",
        "tipster_community",
      ] as const;
      const mappedTraffic = (validTrafficSources as readonly string[]).includes(experience)
        ? experience
        : "social_media";
      const contactTag = messengerHandle.trim()
        ? `${messengerType}:${messengerHandle.trim()}`
        : undefined;

      const appRes = await fetch("/api/affiliates/apply", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim() || email.split("@")[0] || "1WIN Partner",
          websiteUrl: contactTag,
          countryCode,
          trafficSource: mappedTraffic,
          commissionModel,
          payoutMethod: selectedCountry.method,
          payoutAccount: fullPhone,
        }),
      });
      const appData = await appRes.json();
      if (!appRes.ok) {
        setError(appData.error || "Could not activate partner account.");
        setSubmitting(false);
        return;
      }

      router.push("/partners/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070A12] text-white selection:bg-[#1E6FFF] selection:text-white">
      {/* 1. EXACT SCREENSHOT TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 border-b border-white/[0.05] bg-[#070A12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-[76px] max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-9">
            <Link href="/partners" className="flex flex-col items-start leading-none">
              <BrandLogo variant="compact" hideFlag className="h-[22px]" />
              <span className="mt-1 rounded-[3px] bg-white px-1.5 py-[1.5px] text-[8px] font-black tracking-[0.11em] text-[#070A12] uppercase">
                PARTNERS
              </span>
            </Link>

            <nav className="hidden items-center gap-7 text-[14px] font-normal text-white/85 lg:flex">
              <a href="#features" className="transition hover:text-white">Features</a>
              <a href="#product" className="transition hover:text-white">Product</a>
              <a href="#faq" className="transition hover:text-white">FAQ</a>
              <a href="#gallery" className="transition hover:text-white">Gallery</a>
              <a href="#signup" className="transition hover:text-white">Contacts</a>
              <a href="#blog" className="transition hover:text-white">Blog</a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="hidden xl:block">
              <SocialCircles compact />
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setLoginError(null);
                  setLoginOpen(true);
                }}
                className="rounded-[14px] bg-[#1E2330] px-6 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#282F40]"
              >
                Log in
              </button>
              {enrolled ? (
                <Link
                  href="/partners/dashboard"
                  className="hidden rounded-[14px] bg-gradient-to-r from-[#2D6BFF] to-[#3B7BFF] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_22px_rgba(45,107,255,0.45)] transition hover:brightness-110 lg:inline-flex"
                >
                  Partner Dashboard
                </Link>
              ) : (
                <a
                  href="#signup"
                  className="hidden rounded-[14px] bg-gradient-to-r from-[#2D6BFF] to-[#3B7BFF] px-6 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_22px_rgba(45,107,255,0.45)] transition hover:brightness-110 lg:inline-flex"
                >
                  Sign up
                </a>
              )}
            </div>

            {/* Mobile Hamburger Button (Exact Mobile Screenshot Top-Right!) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle partner navigation"
              className="flex h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-[#1E2330] text-white transition hover:bg-[#282F40] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            {/* Desktop Region Code Switcher (TZ / KE / UG - no country flags) */}
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setHeaderGeoOpen((v) => !v)}
                aria-label="Select East Africa region"
                className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-white/85 transition hover:border-white/25 hover:text-white"
              >
                <span>{countryCode}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {headerGeoOpen && (
                <div className="absolute top-[calc(100%+8px)] right-0 z-50 w-44 overflow-hidden rounded-2xl border border-white/10 bg-[#121723] p-1.5 shadow-2xl">
                  {(["TZ", "KE", "UG"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setCountryCode(code);
                        setHeaderGeoOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition",
                        countryCode === code
                          ? "bg-[#1E6FFF] text-white"
                          : "text-white/80 hover:bg-white/10"
                      )}
                    >
                      <span>{COUNTRY_META[code].name}</span>
                      <span className="text-[10px] opacity-75">{COUNTRY_META[code].dial}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/[0.06] bg-[#0B0F1A] px-4 pt-3 pb-5 lg:hidden">
            <nav className="grid grid-cols-2 gap-2 text-sm font-medium text-white/85">
              {[
                { href: "#features", label: "Features" },
                { href: "#product", label: "Product" },
                { href: "#faq", label: "FAQ" },
                { href: "#gallery", label: "Gallery" },
                { href: "#signup", label: "Contacts" },
                { href: "#blog", label: "Blog" },
              ].map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl bg-white/[0.04] px-3.5 py-2.5 transition hover:bg-white/10 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
              <div className="flex items-center gap-1.5">
                {(["TZ", "KE", "UG"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCountryCode(code)}
                    className={cn(
                      "flex items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                      countryCode === code ? "bg-[#1E6FFF] text-white" : "bg-white/[0.06] text-white/75"
                    )}
                  >
                    <span>{code}</span>
                  </button>
                ))}
              </div>
              <Link
                href={enrolled ? "/partners/dashboard" : "#signup"}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl bg-[#1E6FFF] px-4 py-2 text-xs font-bold text-white"
              >
                {enrolled ? "Dashboard" : "Sign up"}
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* 2. EXACT SCREENSHOT HERO SECTION WITH ARCHITECTURAL DRAFTING GRID + HAND HOLDING PHONE */}
      <section className="relative overflow-hidden bg-[#070A12] pt-10 pb-28 sm:pt-14 sm:pb-36">
        {/* Subtle Architectural Drafting Grid Overlay ("Draft Effect" right behind Hero & Floating Cards) */}
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.038) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.038) 1px, transparent 1px)",
            backgroundSize: "62px 62px",
            maskImage:
              "radial-gradient(ellipse 68% 72% at 50% 54%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0) 85%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 68% 72% at 50% 54%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0) 85%)",
          }}
        />
        <div className="pointer-events-none absolute -top-10 right-[14%] h-[440px] w-[440px] rounded-full bg-[#1E6FFF]/14 blur-[120px]" />

        <div className="relative mx-auto grid max-w-[1200px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-[1.06fr_1fr]">
          {/* Left Hero Copy (Centered on Mobile with "Already have an account? Log in" + Left-Aligned on Desktop!) */}
          <div className="partner-fade-up pt-2 text-center lg:pl-6 lg:text-left">
            <span className="inline-block text-[12px] font-bold tracking-[0.06em] text-[#4ADE80] uppercase">
              OFFER #1
            </span>

            <h1 className="mx-auto mt-4 max-w-[540px] text-[34px] leading-[1.1] font-bold tracking-[-0.025em] text-white sm:text-[48px] lg:mx-0 lg:max-w-none lg:text-[60px] lg:leading-[1.08]">
              Start earning{" "}
              <br className="hidden lg:block" />
              with a leading
              <br />
              <span className="bg-gradient-to-r from-[#3B7BFF] via-[#7B7BFF] to-[#C084FC] bg-clip-text text-transparent">
                Gambling &amp; Betting
              </span>{" "}
              <br className="hidden lg:block" />
              product
            </h1>

            <div className="mt-7 lg:mt-8">
              <a
                href={enrolled ? "/partners/dashboard" : "#signup"}
                className="inline-flex w-full items-center justify-center rounded-[14px] bg-gradient-to-r from-[#2D6BFF] to-[#4178FF] px-10 py-4 text-[15px] font-semibold text-white shadow-[0_12px_32px_rgba(45,107,255,0.42)] transition hover:brightness-110 lg:w-auto"
              >
                {enrolled ? "Open Partner Dashboard" : "Become an affiliate"}
              </a>

              {/* Exact Mobile Screenshot Line Directly Below CTA */}
              <p className="mt-4 text-[14px] text-[#7D8798] lg:hidden">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setLoginOpen(true);
                  }}
                  className="font-semibold text-white transition hover:text-[#60A5FA]"
                >
                  Log in
                </button>
              </p>
            </div>
          </div>

          {/* Right Hero: Photorealistic Hand Holding iPhone + Exact Tilted White RevShare & CPA Cards */}
          <div className="relative mx-auto flex w-full max-w-[560px] items-end justify-center lg:justify-end">
            {/* Floating Tilted Card 1: RevShare (Exact Font Size & Soft Lavender Glow Border) */}
            <button
              type="button"
              onClick={() => {
                setCommissionModel("revshare");
                document.getElementById("signup")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="partner-float-1 absolute bottom-[162px] -left-2 z-20 w-[184px] rounded-[22px] bg-white px-6 py-4.5 text-left shadow-[0_24px_55px_rgba(0,0,0,0.58)] ring-[2.5px] ring-[#C4B5FD]/75 transition hover:scale-105 sm:bottom-[190px] sm:-left-6 sm:w-[214px] sm:px-7 sm:py-5"
            >
              <p className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-[#0B1220] sm:text-[26px]">
                RevShare
              </p>
              <p className="mt-1 text-[14px] font-medium text-[#64748B] sm:text-[16px]">
                from 50%
              </p>
            </button>

            {/* Floating Tilted Card 2: CPA (Registration Closed — selects RevShare notice) */}
            <button
              type="button"
              onClick={() => {
                setCommissionModel("revshare");
                setModelHint("cpa");
                document.getElementById("signup")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="partner-float-2 absolute bottom-[40px] left-12 z-20 w-[192px] rounded-[22px] bg-white px-6 py-4.5 text-left shadow-[0_24px_55px_rgba(0,0,0,0.58)] ring-[2.5px] ring-[#BFDBFE]/80 transition hover:scale-105 sm:bottom-[52px] sm:left-16 sm:w-[224px] sm:px-7 sm:py-5"
            >
              <p className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-[#0B1220] sm:text-[26px]">
                CPA
              </p>
              <p className="mt-1 text-[14px] font-medium text-[#64748B] sm:text-[16px]">
                Currently closed
              </p>
            </button>

            {/* Real Studio Hand Holding iPhone (Seamlessly Blended on #070A12 via mix-blend-lighten) */}
            <div className="relative -mb-16 w-[390px] select-none sm:-mr-6 sm:-mb-28 sm:w-[530px]">
              <img
                src="/partners/hero-hand-phone.jpg"
                alt="Hand holding 1WIN TZ mobile app"
                className="block h-auto w-full mix-blend-lighten"
              />

              {/* Crisp Live 1WIN TZ Mobile App Screen Matching Screenshot Composition */}
              <div className="pointer-events-none absolute top-[22.8%] left-[34.6%] flex h-[51.2%] w-[30.8%] flex-col justify-between overflow-hidden rounded-[22px] bg-[#0B111E] px-2 pt-1.5 pb-1.5 shadow-inner sm:rounded-[28px] sm:px-2.5 sm:pt-2">
                <div>
                  {/* iOS Status Bar + Dynamic Island */}
                  <div className="flex items-center justify-between px-1.5 text-[7px] font-bold text-white/90 sm:text-[8px]">
                    <span>9:41</span>
                    <div className="h-[11px] w-[42px] rounded-full bg-black sm:h-[13px] sm:w-[52px]" />
                    <span>5G</span>
                  </div>

                  {/* 1WIN TZ Header Bar */}
                  <div className="mt-1.5 flex items-center justify-between">
                    <BrandLogo variant="compact" hideFlag className="h-3.5 sm:h-4" />
                    <div className="flex items-center gap-1">
                      <span className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[6px] font-bold text-white sm:text-[7px]">
                        Login
                      </span>
                      <span className="rounded bg-[#1ED760] px-1.5 py-0.5 text-[6px] font-black text-[#081922] sm:text-[7px]">
                        Registration
                      </span>
                    </div>
                  </div>

                  {/* Weekly Cashback Purple Banner (Exact Screenshot Top Banner!) */}
                  <div className="relative mt-1.5 overflow-hidden rounded-xl bg-gradient-to-br from-[#2B0F54] via-[#4C1D95] to-[#1E1B4B] p-2">
                    <p className="text-[7.5px] leading-[1.15] font-black text-white sm:text-[9px]">
                      Weekly cashback
                      <br />
                      up to 30%
                      <br />
                      <span className="font-semibold text-purple-200">for casino games</span>
                    </p>
                    <span className="mt-1.5 inline-block rounded-md bg-white px-2 py-[2px] text-[6px] font-black text-[#0B1220]">
                      Play
                    </span>
                  </div>

                  {/* Middle 2-Tile Strip: Free Money + Bonuses (Exact Screenshot!) */}
                  <div className="mt-1.5 grid grid-cols-[1.45fr_0.9fr] gap-1">
                    <div className="rounded-lg bg-gradient-to-r from-[#7C3AED] to-[#3B82F6] p-1.5">
                      <p className="text-[6.5px] leading-tight font-black text-white sm:text-[7.5px]">
                        Free Money
                      </p>
                      <p className="mt-0.5 text-[5px] leading-tight text-white/85 sm:text-[5.5px]">
                        Daily sports &amp; instant rewards
                      </p>
                    </div>
                    <div className="flex flex-col justify-between rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#4338CA] p-1.5">
                      <p className="text-[6.5px] leading-tight font-black text-white sm:text-[7.5px]">
                        Bonuses
                      </p>
                      <span className="text-right text-[10px] leading-none">🎁</span>
                    </div>
                  </div>
                </div>

                {/* Games Row inside Screen */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[6.5px] font-bold text-white sm:text-[7.5px]">
                    <span>Games</span>
                    <span className="rounded bg-white/10 px-1 py-[1px] text-[5.5px] text-white/80">
                      All games ›
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div className="flex h-10 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-[#6366F1] to-[#312E81] text-center sm:h-12">
                      <span className="text-xs leading-none">🚀</span>
                      <span className="mt-0.5 text-[5.5px] font-black text-white">JET X</span>
                    </div>
                    <div className="flex h-10 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-[#F97316] to-[#C2410C] text-center sm:h-12">
                      <span className="text-xs leading-none">📈</span>
                      <span className="mt-0.5 text-[5.5px] font-black text-white">CRASH</span>
                    </div>
                    <div className="flex h-10 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-[#EC4899] to-[#831843] text-center sm:h-12">
                      <span className="text-xs leading-none">💎</span>
                      <span className="mt-0.5 text-[5.5px] font-black text-white">MINES</span>
                    </div>
                  </div>
                </div>

                {/* Mini Bottom Nav */}
                <div className="grid grid-cols-4 border-t border-white/10 pt-1 text-center text-[5.5px] font-bold text-[#7D99AA] sm:text-[6.5px]">
                  <span className="text-[#3B7BFF]">Home</span>
                  <span>Casino</span>
                  <span>Free Money</span>
                  <span>Betting</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. ROUNDED LIGHT SECTION + SCULPTED STEPPED ROYAL BLUE STATS CARD + FEATURES + GEOGRAPHY */}
      <div className="relative rounded-t-[36px] bg-[#F4F6FA] pb-24 text-[#0B1220] sm:rounded-t-[44px]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          {/* Sculpted Stepped-Wave Royal Blue Banner (Visible on Both Mobile & Desktop!) */}
          <div className="relative -top-20 -mb-6">
            {/* SVG Sculpted Wave Silhouette on All Viewports */}
            <svg
              viewBox="0 0 1120 272"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_24px_55px_rgba(29,107,255,0.34)]"
              fill="none"
            >
              <defs>
                <linearGradient id="stepped-blue-card" x1="0" y1="0" x2="1120" y2="272" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1B66FF" />
                  <stop offset="55%" stopColor="#2772FF" />
                  <stop offset="100%" stopColor="#1A56DB" />
                </linearGradient>
              </defs>
              <path
                d="M 32 0 L 420 0 C 482 0 515 58 585 58 L 1088 58 C 1106 58 1120 72 1120 90 L 1120 240 C 1120 258 1106 272 1088 272 L 32 272 C 14 272 0 258 0 240 L 0 32 C 0 14 14 0 32 0 Z"
                fill="url(#stepped-blue-card)"
              />
            </svg>

            {/* Content Overlay inside the Sculpted Blue Banner */}
            <div className="relative flex min-h-[265px] flex-col justify-between px-7 pt-10 pb-8 text-white sm:px-11 sm:py-9">
              <p className="max-w-[300px] text-[14px] leading-snug font-medium text-blue-50/95">
                We&apos;ll help you grow daily and scale your profits
              </p>

              <div className="mt-6 grid gap-7 sm:grid-cols-3 md:mt-0 md:pb-2">
                <div>
                  <p className="text-3xl font-bold tracking-tight tabular-nums sm:text-[44px] sm:leading-none">
                    50% – 60%
                  </p>
                  <p className="mt-2.5 text-[13px] font-medium text-blue-100/90">
                    Lifetime RevShare commission
                  </p>
                </div>
                <div>
                  <p className="text-3xl font-bold tracking-tight tabular-nums sm:text-[44px] sm:leading-none">
                    TZS 50,000
                  </p>
                  <p className="mt-2.5 text-[13px] font-medium text-blue-100/90">
                    Max CPA per qualified player
                  </p>
                </div>
                <div>
                  <p className="text-3xl font-bold tracking-tight tabular-nums sm:text-[44px] sm:leading-none">
                    TZ · KE · UG
                  </p>
                  <p className="mt-2.5 text-[13px] font-medium text-blue-100/90">
                    Instant Mobile Money payouts
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4. FEATURES 5-CARD ASYMMETRIC BENTO GRID (Exact 00:06–00:09!) */}
          <section id="features" className="pt-8 sm:pt-12">
            <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#1E6FFF] uppercase">
              FEATURES
            </span>
            <h2 className="mt-2 max-w-xl text-3xl leading-[1.12] font-black tracking-tight text-[#0B1220] sm:text-[40px]">
              An advanced ecosystem for profit maximization
            </h2>

            <div className="mt-9 grid gap-5 lg:grid-cols-12">
              {/* Card 1: Tall Dark Card ("Unique games from 1WIN TZ" with bottom Phone Frame — Exact 00:07–00:08!) */}
              <div className="relative flex flex-col justify-between overflow-hidden rounded-[28px] bg-[#0A0E17] px-7 pt-7 pb-0 text-white shadow-xl lg:col-span-5 lg:row-span-2">
                <div className="pointer-events-none absolute top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#1E6FFF]/20 blur-3xl" />
                <div>
                  <h3 className="text-2xl leading-tight font-black sm:text-[26px]">
                    Unique games from
                    <br />
                    1WIN TZ
                  </h3>
                </div>

                {/* Peeking Realistic Dark Phone with 6 Original Game Tiles */}
                <div className="relative mx-auto mt-7 w-[240px] rounded-t-[32px] border-x-[6px] border-t-[6px] border-[#252C3D] bg-[#081922] px-3 pt-3 pb-4 shadow-2xl">
                  <div className="mx-auto mb-2.5 h-3 w-16 rounded-full bg-black" />
                  <div className="mb-2.5 flex items-center justify-between rounded-lg bg-[#0F2634] px-2.5 py-1.5 text-[9px] text-[#7D99AA]">
                    <span>Search games...</span>
                    <span className="font-bold text-white">12</span>
                  </div>
                  <div className="mb-2.5 flex gap-1.5 text-[8.5px] font-bold">
                    <span className="rounded-md bg-[#1E6FFF] px-2 py-0.5 text-white">All</span>
                    <span className="rounded-md bg-[#133041] px-2 py-0.5 text-[#9AB4C3]">Popular</span>
                    <span className="rounded-md bg-[#133041] px-2 py-0.5 text-[#9AB4C3]">Crash</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { name: "MINES", emoji: "💣", bg: "from-[#2563EB] to-[#1E3A8A]" },
                      { name: "CRASH", emoji: "📈", bg: "from-[#06B6D4] to-[#0369A1]" },
                      { name: "JET X", emoji: "🚀", bg: "from-[#9333EA] to-[#4C1D95]" },
                      { name: "PLINKO", emoji: "🎯", bg: "from-[#10B981] to-[#065F46]" },
                      { name: "DICE", emoji: "🎲", bg: "from-[#F59E0B] to-[#B45309]" },
                      { name: "TOWER", emoji: "🏰", bg: "from-[#EC4899] to-[#831843]" },
                    ].map((g) => (
                      <div
                        key={g.name}
                        className={`flex h-16 flex-col items-center justify-center rounded-xl bg-gradient-to-br ${g.bg} text-center shadow`}
                      >
                        <span className="text-base leading-none">{g.emoji}</span>
                        <span className="mt-1 text-[7.5px] font-black text-white">{g.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 2: Top-Right White Card ("Real time stats" + Smooth Blue Wave + Floating Online/+TZS Pill — Exact 00:07–00:08!) */}
              <div className="relative overflow-hidden rounded-[28px] bg-white p-7 shadow-[0_8px_30px_rgba(15,23,42,0.04)] lg:col-span-7">
                <div className="flex items-start justify-between">
                  <h3 className="text-[22px] font-black text-[#0B1220]">Real time stats</h3>
                </div>

                {/* Floating Tilted Pills Exactly Like 00:08 */}
                <div className="relative mt-2">
                  <div className="pointer-events-none absolute top-1 right-6 z-10 flex items-center gap-2 sm:right-14">
                    <span className="-rotate-2 rounded-full border border-blue-100 bg-white px-3.5 py-1 text-[11px] font-bold text-[#1E6FFF] shadow-md">
                      Online
                    </span>
                    <span className="rotate-2 rounded-2xl bg-[#1E6FFF] px-4 py-2 text-center text-white shadow-[0_12px_28px_rgba(30,111,255,0.45)]">
                      <span className="block text-[9px] font-semibold text-blue-100">up to</span>
                      <span className="text-sm font-black tabular-nums">TZS 1,900,000</span>
                    </span>
                  </div>

                  <svg viewBox="0 0 460 118" className="h-[118px] w-full" fill="none">
                    <defs>
                      <linearGradient id="rt-wave" x1="0" y1="0" x2="0" y2="118" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#1E6FFF" stopOpacity="0.2" />
                        <stop offset="100%" stopColor="#1E6FFF" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 104 C55 96, 95 72, 145 78 C200 84, 240 42, 305 46 C355 50, 395 22, 460 12 V118 H0 Z"
                      fill="url(#rt-wave)"
                    />
                    <path
                      d="M0 104 C55 96, 95 72, 145 78 C200 84, 240 42, 305 46 C355 50, 395 22, 460 12"
                      stroke="#1E6FFF"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="305" cy="46" r="10" fill="#1E6FFF" fillOpacity="0.18" />
                    <circle cx="305" cy="46" r="4.5" fill="#1E6FFF" stroke="#FFFFFF" strokeWidth="2.5" />
                  </svg>
                </div>
              </div>

              {/* Card 3: Middle-Right White Card ("Original product" + Peeking Angled Phone — Exact 00:08!) */}
              <div className="relative grid items-center gap-6 overflow-hidden rounded-[28px] bg-white px-7 pt-7 pb-0 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:grid-cols-[1.1fr_0.9fr] lg:col-span-7">
                <div className="pb-7">
                  <h3 className="text-[22px] font-black text-[#0B1220]">Original product</h3>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#64748B]">
                    An iGaming market leader with the best conversion rate and a simple interface.
                    Tailored for Tanzania, Kenya &amp; Uganda players.
                  </p>
                </div>

                {/* Peeking Dark Phone Bottom-Right */}
                <div className="relative mx-auto w-[195px] translate-y-2 rounded-t-[26px] border-x-[5px] border-t-[5px] border-[#1E2534] bg-[#081922] px-3 pt-3 pb-4 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <BrandLogo variant="compact" hideFlag className="h-4" />
                    <span className="rounded bg-[#1ED760] px-1.5 py-0.5 text-[7px] font-black text-[#081922]">
                      LIVE
                    </span>
                  </div>
                  <div className="mt-2 rounded-lg bg-[#102A39] p-2">
                    <p className="text-[8px] font-bold text-[#8EA8B8]">Premier League</p>
                    <p className="mt-0.5 text-[9px] font-black text-white">Arsenal vs Man Utd</p>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 text-center text-[8px] font-black">
                      <span className="rounded bg-[#0075FF] py-0.5 text-white">1.85</span>
                      <span className="rounded bg-[#163648] py-0.5 text-white">3.50</span>
                      <span className="rounded bg-[#163648] py-0.5 text-white">4.10</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 4: Bottom-Left White Card (High Conversion Text + Rising Green Bars with "+45%" Pill — Exact 00:09!) */}
              <div className="grid items-end gap-6 rounded-[28px] bg-white p-7 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:grid-cols-[1.1fr_0.9fr] lg:col-span-7">
                <div className="space-y-3">
                  <h3 className="text-2xl leading-[1.18] font-black text-[#0B1220]">
                    An iGaming market leader with the best conversion rate and a simple interface.
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#64748B]">
                    We offer our own local support, instant Mobile Money deposits, welcome offers,
                    loyalty rewards, and much more.
                  </p>
                </div>

                {/* Exact 6 Rounded Vertical Green Pill Bars + Floating "+45%" Badge (00:09!) */}
                <div className="flex h-[185px] items-end justify-between gap-2.5 pt-6">
                  {[
                    { h: 52, active: false },
                    { h: 74, active: false },
                    { h: 92, active: false },
                    { h: 112, active: false },
                    { h: 138, active: true },
                    { h: 102, active: false },
                  ].map((bar, idx) => (
                    <div key={idx} className="flex flex-1 flex-col items-center">
                      {bar.active && (
                        <span className="mb-2 rounded-full bg-[#16C76B] px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm">
                          +45%
                        </span>
                      )}
                      <div
                        className={cn(
                          "w-full rounded-full transition-all",
                          bar.active
                            ? "bg-gradient-to-t from-[#16C76B] to-[#34D399] shadow-[0_8px_22px_rgba(22,199,107,0.35)]"
                            : "bg-[#D9F2E4]"
                        )}
                        style={{ height: `${bar.h}px` }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Card 5: Bottom-Right White Card ("iOS & Android apps for driving traffic" — Exact 00:09!) */}
              <div className="flex flex-col justify-between rounded-[28px] bg-white p-7 shadow-[0_8px_30px_rgba(15,23,42,0.04)] lg:col-span-5">
                <div>
                  <h3 className="text-2xl leading-tight font-black text-[#0B1220]">
                    iOS &amp; Android apps for driving traffic
                  </h3>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#64748B]">
                    We provide fast mobile-first flows &amp; local Mobile Money checkouts with high
                    conversion across East Africa.
                  </p>
                </div>

                <div className="mt-8 space-y-4">
                  {/* Crisp Apple + Android Icon Badges (Exact 00:09!) */}
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#0B1220] shadow-xs">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                        <path d="M18.7 19.5c-.8 1.2-1.7 2.4-3 2.4-1.3 0-1.7-.8-3.2-.8-1.5 0-2 .8-3.2.8-1.3 0-2.3-1.3-3.1-2.5-1.7-2.4-3-6.8-1.2-9.8.9-1.5 2.4-2.4 4.1-2.4 1.3 0 2.5.9 3.3.9.8 0 2.2-1.1 3.7-.9.6 0 2.4.3 3.6 1.9-.1.1-2.1 1.2-2.1 3.7 0 2.9 2.5 3.9 2.6 3.9 0 .1-.4 1.4-1.5 2.8ZM15.5 5.4c.7-.8 1.2-2 1-3.2-1 .1-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.2-.6 2.9-1.4Z" />
                      </svg>
                    </span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#16C76B] shadow-xs">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                        <path d="M17.6 9.5 19.4 6.4a.5.5 0 0 0-.2-.7.5.5 0 0 0-.7.2l-1.8 3.2A9.8 9.8 0 0 0 12 8a9.8 9.8 0 0 0-4.7 1.1L5.5 5.9a.5.5 0 0 0-.7-.2.5.5 0 0 0-.2.7l1.8 3.1A8.8 8.8 0 0 0 2 17h20a8.8 8.8 0 0 0-4.4-7.5ZM7.5 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm9 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
                      </svg>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    <MobileMoneyLogo network="mpesa" className="h-6 w-11" />
                    <MobileMoneyLogo network="airtel_money" className="h-6 w-11" />
                    <MobileMoneyLogo network="mixx_by_yas" className="h-6 w-11" />
                    <MobileMoneyLogo network="halopesa" className="h-6 w-11" />
                    <MobileMoneyLogo network="mpesa_ke" className="h-6 w-11" />
                    <MobileMoneyLogo network="mtn_momo_ug" className="h-6 w-11" />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 5. OUR BRAND GEOGRAPHY (Exact Open Canvas Layout from 00:10–00:11!) */}
          <section className="mt-24 grid items-center gap-10 lg:grid-cols-[0.88fr_1.32fr]">
            <div className="space-y-5">
              <h2 className="text-3xl font-black tracking-tight text-[#0B1220] sm:text-[38px]">
                Our brand geography
              </h2>
              <p className="text-[13.5px] leading-relaxed text-[#64748B]">
                We operate across East Africa with local Mobile Money payment systems. We customize
                the product for every market — <strong className="text-[#0B1220]">Tanzania</strong>,{" "}
                <strong className="text-[#0B1220]">Kenya</strong>, and{" "}
                <strong className="text-[#0B1220]">Uganda</strong> — so every player sees a familiar
                interface with short loading times.
              </p>

              {/* Stacked Avatars + Caption (Exact 00:11!) */}
              <div className="flex items-center gap-3.5 pt-2">
                <div className="flex -space-x-2.5">
                  <img
                    src="/partners/gallery-3.jpg"
                    alt="Partner"
                    className="h-9 w-9 rounded-full border-2 border-[#F4F6FA] object-cover"
                  />
                  <img
                    src="/partners/gallery-4.jpg"
                    alt="Partner"
                    className="h-9 w-9 rounded-full border-2 border-[#F4F6FA] object-cover"
                  />
                  <img
                    src="/partners/gallery-7.jpg"
                    alt="Partner"
                    className="h-9 w-9 rounded-full border-2 border-[#F4F6FA] object-cover"
                  />
                </div>
                <p className="text-xs leading-snug font-medium text-[#64748B]">
                  Active East Africa affiliates earn daily driving sportsbook &amp; casino traffic
                  with us.
                </p>
              </div>

              <div className="pt-1">
                <a
                  href="#signup"
                  className="inline-flex items-center justify-center rounded-xl bg-[#0A0E17] px-7 py-3.5 text-xs font-extrabold text-white shadow-lg transition hover:bg-[#1E6FFF]"
                >
                  Become an affiliate
                </a>
              </div>
            </div>

            {/* Clean Detailed World Map SVG Directly on #F4F6FA (Exact 00:10–00:11!) */}
            <div className="relative">
              <svg viewBox="0 0 760 390" className="w-full" fill="none">
                {/* North America */}
                <path
                  d="M68 78 L112 52 L176 48 L224 68 L236 102 L198 134 L172 152 L152 178 L134 176 L116 148 L92 132 L72 104 Z"
                  fill="#DCE3EE"
                />
                {/* Greenland */}
                <path d="M238 30 L282 26 L296 52 L264 68 L240 52 Z" fill="#DCE3EE" />
                {/* South America */}
                <path
                  d="M174 196 L216 196 L248 228 L254 268 L224 316 L196 356 L180 342 L174 282 L160 242 Z"
                  fill="#DCE3EE"
                />
                {/* Europe */}
                <path
                  d="M342 62 L392 48 L434 58 L442 96 L412 118 L372 120 L344 102 Z"
                  fill="#DCE3EE"
                />
                {/* Asia */}
                <path
                  d="M442 56 L538 46 L632 62 L678 96 L662 146 L618 178 L586 204 L554 196 L528 164 L492 162 L464 134 L438 112 Z"
                  fill="#DCE3EE"
                />
                {/* Australia */}
                <path
                  d="M598 256 L664 252 L690 288 L674 328 L624 324 L594 294 Z"
                  fill="#DCE3EE"
                />
                {/* Africa Continent (Soft Royal Blue) */}
                <path
                  d="M348 136 L402 128 L448 148 L472 188 L458 242 L434 294 L402 328 L378 304 L366 248 L334 210 L328 168 Z"
                  fill="#93C5FD"
                />
                {/* East Africa Active Hub (Tanzania, Kenya, Uganda — Vivid Electric Royal Blue) */}
                <path
                  d="M428 192 L462 190 L470 218 L454 252 L430 250 L418 222 Z"
                  fill="#1E6FFF"
                />
                {/* Highlighted TZ / KE / UG Pins */}
                <circle cx="446" cy="218" r="22" fill="#1E6FFF" fillOpacity="0.18" />
                <circle cx="436" cy="208" r="4.5" fill="#FFFFFF" stroke="#1E6FFF" strokeWidth="2.5" />
                <circle cx="450" cy="212" r="4.5" fill="#FFFFFF" stroke="#1E6FFF" strokeWidth="2.5" />
                <circle cx="444" cy="232" r="5.5" fill="#16C76B" stroke="#FFFFFF" strokeWidth="2.5" />
              </svg>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-[#0B1220]">Tanzania</span>
                  <span className="font-bold text-[#0B1220]">Kenya</span>
                  <span className="font-bold text-[#0B1220]">Uganda</span>
                </div>
                <p className="text-[10.5px] text-[#94A3B8]">
                  *Active GEOs: TZ, KE &amp; UG. Check with your manager for expansion GEOs.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 6. EXACT VIDEO DARK PRODUCT SHOWCASE SECTION (00:12–00:13) */}
      <section
        id="product"
        className="relative -mt-8 rounded-t-[36px] bg-[#070A12] pt-20 pb-28 text-white sm:rounded-t-[44px]"
      >
        <div className="pointer-events-none absolute top-0 left-1/2 h-40 w-[560px] -translate-x-1/2 rounded-full bg-[#1E6FFF]/20 blur-[90px]" />

        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#3B82F6] uppercase">
            PRODUCT
          </span>
          <h2 className="mt-2 max-w-xl text-3xl leading-[1.12] font-black tracking-tight sm:text-[42px]">
            Our high conversion rate is your high revenue
          </h2>
          <p className="mt-3 max-w-lg text-[13.5px] leading-relaxed text-[#94A3B8]">
            Players prefer to stay with us after making their first deposit because they can always
            find something to enjoy among live football markets and instant games.
          </p>

          <div className="mt-12 grid items-center gap-10 lg:grid-cols-[0.85fr_1.3fr]">
            {/* Left Vertical Product Selector Cards */}
            <div className="space-y-3">
              {PRODUCT_TABS.map((item) => {
                const Icon = item.icon;
                const active = activeProduct === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveProduct(item.key)}
                    className={cn(
                      "flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition",
                      active
                        ? "border-white/15 bg-[#121724] shadow-[0_14px_40px_rgba(0,0,0,0.45)]"
                        : "border-transparent bg-transparent hover:bg-white/[0.03]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md",
                        item.badgeBg
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-base font-black text-white">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{item.desc}</p>
                      <p className="mt-2 text-[11px] font-bold text-[#60A5FA]">• {item.meta}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Dual Device Mockup: Overlapping Landscape Tablet + Foreground Phone (Exact 00:12–00:13!) */}
            <div className="relative pt-4 pb-8 sm:pl-14">
              {/* Landscape Tablet Frame */}
              <div className="overflow-hidden rounded-[26px] border-[6px] border-[#1F2636] bg-[#081922] p-4 shadow-[0_32px_90px_rgba(0,0,0,0.75)] ring-1 ring-white/15 sm:p-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <BrandLogo variant="compact" hideFlag className="h-5" />
                  <div className="hidden items-center gap-2 text-[10px] font-bold text-[#8EA8B8] sm:flex">
                    <span className={cn("rounded-lg px-2.5 py-1", activeProduct === "casino" ? "bg-[#163648] text-white" : "")}>
                      Casino
                    </span>
                    <span className={cn("rounded-lg px-2.5 py-1", activeProduct === "sports" ? "bg-[#0075FF] text-white" : "")}>
                      Sports
                    </span>
                    <span className={cn("rounded-lg px-2.5 py-1", activeProduct === "originals" ? "bg-[#7C3AED] text-white" : "")}>
                      1WIN TZ Games
                    </span>
                  </div>
                  <span className="rounded-lg bg-[#1ED760] px-2.5 py-1 text-[9.5px] font-black text-[#081922]">
                    Registration
                  </span>
                </div>

                {/* Tablet Dynamic Showcase Content */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1C3D8A] via-[#13295E] to-[#0B1738] p-4 ring-1 ring-white/10">
                    <p className="text-[10px] font-bold text-[#60A5FA] uppercase">
                      {activeProduct === "sports" ? "Live Sportsbook" : "East Africa Exclusive"}
                    </p>
                    <p className="mt-1 text-base leading-tight font-black text-white">
                      {activeProduct === "sports"
                        ? "700+ Football Matches Live & Upcoming"
                        : "1WIN TZ Instant Games & Jackpots"}
                    </p>
                    <p className="mt-1 text-[10.5px] text-white/70">
                      Instant deposits via M-Pesa, Airtel Money, Mixx by Yas &amp; MTN MoMo.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-br from-[#2B1D6E] to-[#13183A] p-4 ring-1 ring-white/10">
                    <p className="text-[10px] font-bold text-[#34D399] uppercase">High Retention</p>
                    <p className="mt-1 text-base leading-tight font-black text-white">
                      {activeProduct === "sports"
                        ? "EPL · UEFA · La Liga · CAF"
                        : "Fast game in 1WIN TZ"}
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[10px] font-black">
                      <span className="rounded-lg bg-[#0075FF] py-1.5 text-white">1.85</span>
                      <span className="rounded-lg bg-[#163648] py-1.5 text-white">3.40</span>
                      <span className="rounded-lg bg-[#163648] py-1.5 text-white">4.25</span>
                    </div>
                  </div>
                </div>

                {/* 5-Card Colorful Games Strip Inside Tablet (Matches 00:13!) */}
                <div className="mt-4 grid grid-cols-5 gap-2">
                  {[
                    { name: "JET X", emoji: "🚀", grad: "from-[#7C3AED] to-[#4C1D95]" },
                    { name: "CRASH", emoji: "📈", grad: "from-[#F97316] to-[#C2410C]" },
                    { name: "MINES", emoji: "💣", grad: "from-[#2563EB] to-[#1E3A8A]" },
                    { name: "PLINKO", emoji: "🎯", grad: "from-[#EC4899] to-[#9D174D]" },
                    { name: "PENALTY", emoji: "⚽", grad: "from-[#10B981] to-[#065F46]" },
                  ].map((g) => (
                    <div
                      key={g.name}
                      className={`flex h-20 flex-col items-center justify-center rounded-xl bg-gradient-to-b ${g.grad} p-1.5 text-center shadow-md`}
                    >
                      <span className="text-lg leading-none">{g.emoji}</span>
                      <span className="mt-1 text-[8px] font-black text-white">{g.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Foreground Overlapping Mobile Phone (Bottom-Left — Exact 00:13!) */}
              <div className="mt-4 hidden w-[176px] overflow-hidden rounded-[28px] border-[5px] border-[#252E42] bg-[#081922] p-3 shadow-[0_24px_65px_rgba(0,0,0,0.85)] ring-1 ring-white/15 sm:absolute sm:bottom-0 sm:left-0 sm:mt-0 sm:block">
                <div className="mx-auto mb-2 h-2.5 w-12 rounded-full bg-black" />
                <div className="flex items-center justify-between">
                  <BrandLogo variant="compact" hideFlag className="h-4" />
                  <span className="rounded bg-[#0075FF] px-1.5 py-0.5 text-[7px] font-black text-white">
                    TZS
                  </span>
                </div>
                <div className="mt-2 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#0B1738] p-2.5">
                  <p className="text-[9px] font-black text-white">Live Football</p>
                  <p className="text-[7.5px] text-blue-200">Auto-updating odds</p>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <div className="flex h-14 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-[#7C3AED] to-[#3B0764] text-center">
                    <span className="text-sm">🚀</span>
                    <span className="text-[7px] font-black text-white">JET X</span>
                  </div>
                  <div className="flex h-14 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-[#2563EB] to-[#172554] text-center">
                    <span className="text-sm">💣</span>
                    <span className="text-[7px] font-black text-white">MINES</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. LIGHT CANVAS: FAQ (Chat Bubbles + Accordion) + ABOUT US GALLERY (4x2 Grid) + BLOG (3 Cards) (00:14–00:19) */}
      <div className="relative -mt-8 rounded-t-[36px] bg-[#F4F6FA] py-20 text-[#0B1220] sm:rounded-t-[44px] sm:py-24">
        <div className="mx-auto max-w-[1160px] space-y-24 px-4 sm:px-6">
          {/* FAQ SECTION (Exact Floating Chat Bubbles + Avatars Left, Accordion Right — 00:14–00:15!) */}
          <section id="faq">
            <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#1E6FFF] uppercase">
              FAQ
            </span>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-[#0B1220] sm:text-[42px]">
              Frequently Asked Questions
            </h2>

            <div className="mt-10 grid items-start gap-10 lg:grid-cols-[0.88fr_1.12fr]">
              {/* Left Floating Chat Thread */}
              <div className="space-y-4">
                {/* User Message 1 */}
                <div className="flex items-end gap-3">
                  <img
                    src="/partners/gallery-3.jpg"
                    alt="Partner inquiry"
                    className="h-9 w-9 shrink-0 rounded-full object-cover shadow-xs"
                  />
                  <div className="max-w-[300px] rounded-2xl rounded-bl-sm bg-white px-4 py-3.5 text-[13px] leading-snug font-medium text-[#1E293B] shadow-[0_6px_22px_rgba(15,23,42,0.06)]">
                    <p>Hello! Tell me more about your company 👋</p>
                    <span className="mt-1.5 block text-right text-[10px] font-semibold text-slate-400">
                      14:22 PM
                    </span>
                  </div>
                </div>

                {/* 1WIN TZ Partner Manager Reply (Electric Blue) */}
                <div className="flex items-end justify-end gap-3">
                  <div className="max-w-[330px] rounded-2xl rounded-br-sm bg-[#1E6FFF] px-4 py-4 text-[13px] leading-relaxed font-medium text-white shadow-[0_12px_28px_rgba(30,111,255,0.3)]">
                    <p>
                      Hi! 👋
                      <br />
                      We&apos;re 1WIN TZ affiliate program for East Africa. With RevShare you receive
                      from 50% lifetime rate, or up to TZS 50,000 CPA, with transparent conditions
                      and fast Mobile Money payouts.
                      <br />
                      <br />
                      You in?
                    </p>
                    <span className="mt-1.5 block text-right text-[10px] font-semibold text-blue-200">
                      14:23 PM
                    </span>
                  </div>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A0E17] text-[10px] font-black text-white shadow-xs">
                    1W
                  </div>
                </div>

                {/* User Message 2 */}
                <div className="flex items-end gap-3">
                  <img
                    src="/partners/gallery-3.jpg"
                    alt="Partner inquiry"
                    className="h-9 w-9 shrink-0 rounded-full object-cover shadow-xs"
                  />
                  <div className="max-w-[300px] rounded-2xl rounded-bl-sm bg-white px-4 py-3.5 text-[13px] leading-snug font-medium text-[#1E293B] shadow-[0_6px_22px_rgba(15,23,42,0.06)]">
                    <p>That sounds great, let&apos;s get to work! 🔥</p>
                    <span className="mt-1.5 block text-right text-[10px] font-semibold text-slate-400">
                      14:24 PM
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Accordion Pills */}
              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const open = openFaq === idx;
                  return (
                    <div
                      key={item.q}
                      className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_18px_rgba(15,23,42,0.04)] transition"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(open ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-4.5 text-left"
                      >
                        <span className="text-[14.5px] font-bold text-[#0B1220]">{item.q}</span>
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition",
                            open ? "bg-[#1E6FFF] text-white" : "bg-[#EFF4FF] text-[#1E6FFF]"
                          )}
                        >
                          {open ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                      {open && (
                        <div className="border-t border-slate-100 px-6 py-4 text-[13px] leading-relaxed text-[#64748B]">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 8. ABOUT US / GALLERY SECTION (Exact 4×2 Editorial Photo Grid + Carousel Arrows — 00:15–00:17!) */}
          <section id="gallery">
            <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#1E6FFF] uppercase">
              ABOUT US
            </span>
            <h2 className="mt-2 max-w-2xl text-3xl leading-[1.12] font-black tracking-tight text-[#0B1220] sm:text-[42px]">
              Look at how we&apos;re developing the industry
            </h2>
            <p className="mt-2.5 text-[13.5px] text-[#64748B]">
              1WIN TZ — ambassadors of style and the best conditions in the world of iGaming
            </p>

            <div className="mt-9 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {GALLERY_SLIDES[galleryPage].map((photo, idx) => (
                <div
                  key={`${galleryPage}-${idx}`}
                  className="group relative aspect-[4/4.3] overflow-hidden rounded-2xl bg-[#0B1220] shadow-sm"
                >
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent p-3.5 opacity-90 transition group-hover:opacity-100">
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      {photo.tag}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Carousel Pagination Arrows Exactly Like 00:17 */}
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                aria-label="Previous gallery slide"
                onClick={() => setGalleryPage((p) => (p === 0 ? GALLERY_SLIDES.length - 1 : p - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B1220] shadow-sm ring-1 ring-slate-200 transition hover:bg-[#1E6FFF] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next gallery slide"
                onClick={() => setGalleryPage((p) => (p + 1) % GALLERY_SLIDES.length)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B1220] shadow-sm ring-1 ring-slate-200 transition hover:bg-[#1E6FFF] hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          {/* 9. BLOG SECTION (Exact 3 Photo Cards + Views/Likes Metadata + "Go to blog" Button — 00:18–00:19!) */}
          <section id="blog">
            <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#1E6FFF] uppercase">
              BLOG
            </span>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-[#0B1220] sm:text-[42px]">
              Expert articles and interviews
            </h2>

            <div className="mt-9 grid gap-5 md:grid-cols-3">
              {BLOG_ARTICLES.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setActiveArticle(art)}
                  className="group flex flex-col overflow-hidden rounded-[22px] bg-white text-left shadow-[0_8px_28px_rgba(15,23,42,0.05)] transition hover:-translate-y-1 hover:shadow-[0_14px_36px_rgba(15,23,42,0.09)]"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0B1220]">
                    <img
                      src={art.img}
                      alt={art.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="text-[16px] leading-snug font-black text-[#0B1220] group-hover:text-[#1E6FFF]">
                        {art.title}
                      </h3>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-[#64748B]">
                        {art.excerpt}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-[11px] font-semibold text-[#94A3B8]">
                      <span>{art.date}</span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Flame className="h-3.5 w-3.5 text-[#F97316]" />
                          {art.views}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Heart className="h-3.5 w-3.5 text-[#F43F5E]" />
                          {art.likes}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setActiveArticle(BLOG_ARTICLES[0])}
                className="rounded-[14px] bg-gradient-to-r from-[#2D6BFF] to-[#3B7BFF] px-9 py-3.5 text-[14px] font-semibold text-white shadow-[0_8px_24px_rgba(45,107,255,0.35)] transition hover:brightness-110"
              >
                Go to blog
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* 10. EXACT VIDEO BOTTOM DARK SIGN-UP SECTION + WHITE SIGN-UP CARD + FOOTER (00:20–00:26) */}
      <section
        id="signup"
        className="relative -mt-8 rounded-t-[36px] bg-[#070A12] pt-20 pb-14 text-white sm:rounded-t-[44px]"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
          <div className="grid items-stretch gap-12 lg:grid-cols-[1fr_430px]">
            {/* Left Copy & Contact Us (Exact 00:20–00:26!) */}
            <div className="flex flex-col justify-between space-y-12 pt-2">
              <div className="space-y-5">
                <div className="flex flex-col items-start leading-none">
                  <BrandLogo variant="compact" hideFlag className="h-7" />
                  <span className="mt-1 rounded-[3px] bg-white px-1.5 py-[1.5px] text-[8.5px] font-black tracking-[0.11em] text-[#070A12] uppercase">
                    PARTNERS
                  </span>
                </div>
                <h2 className="max-w-sm text-4xl leading-[1.08] font-black tracking-tight text-white sm:text-[48px]">
                  Start earning right now
                </h2>
                <p className="max-w-md text-[13.5px] leading-relaxed text-[#94A3B8]">
                  After registration, a manager will contact you — they will answer all your
                  questions and help you get started
                </p>
              </div>

              <div className="space-y-3.5">
                <p className="text-xs font-semibold text-[#94A3B8]">Contact us</p>
                <div className="flex flex-wrap items-center gap-6">
                  <a href="#signup" className="group inline-flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E6FFF] text-white shadow-[0_6px_20px_rgba(30,111,255,0.4)] transition group-hover:scale-105">
                      <Send className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-[#7D8798]">Telegram</p>
                      <p className="text-xs font-extrabold text-white group-hover:text-[#60A5FA]">
                        @1wintz_partners
                      </p>
                    </div>
                  </a>
                  <a href="mailto:partners@1wintz.co.tz" className="group inline-flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E6FFF] text-white shadow-[0_6px_20px_rgba(30,111,255,0.4)] transition group-hover:scale-105">
                      <Mail className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-[#7D8798]">Email</p>
                      <p className="text-xs font-extrabold text-white group-hover:text-[#60A5FA]">
                        partners@1wintz.co.tz
                      </p>
                    </div>
                  </a>
                </div>
              </div>
            </div>

            {/* Right Crisp White Floating Sign Up Card (Exact 1win Partners Reference) */}
            <div className="rounded-[24px] bg-white p-5 text-[#111827] shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:p-7">
              <div className="text-center">
                <h3 className="text-[22px] font-bold tracking-tight text-[#111827]">Sign up</h3>
                <p className="mt-1 text-[13.5px] text-[#6B7280]">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      if (enrolled) {
                        router.push("/partners/dashboard");
                      } else {
                        setLoginError(null);
                        setLoginOpen(true);
                      }
                    }}
                    className="font-medium text-[#2563EB] hover:underline"
                  >
                    {enrolled ? "Open Dashboard" : "Log in"}
                  </button>
                </p>
              </div>

              {enrolled ? (
                <div className="mt-6 space-y-4 rounded-2xl bg-emerald-50 p-5 text-center">
                  <p className="text-sm font-bold text-emerald-800">
                    Your Partner Account is Active!
                  </p>
                  <Link
                    href="/partners/dashboard"
                    className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-[15px] font-semibold text-white transition hover:bg-[#1D4ED8]"
                  >
                    <span>Open Partner Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <form onSubmit={handlePartnerSignup} className="mt-5 space-y-3">
                  {/* 2-Column Radio Pill Selector: RevShare (Open) | CPA (Blocked/Closed) */}
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EFF1F5] p-1">
                    {(
                      [
                        { key: "revshare", label: "RevShare", disabled: false },
                        { key: "cpa", label: "CPA (Closed)", disabled: true },
                      ] as const
                    ).map((m) => {
                      const active = !m.disabled && commissionModel === m.key;
                      return (
                        <div
                          key={m.key}
                          onClick={() => {
                            if (m.disabled) {
                              setCommissionModel("revshare");
                              setModelHint("cpa");
                              return;
                            }
                            setCommissionModel(m.key);
                          }}
                          role="button"
                          aria-disabled={m.disabled}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (m.disabled) {
                                setCommissionModel("revshare");
                                setModelHint("cpa");
                                return;
                              }
                              setCommissionModel(m.key);
                            }
                          }}
                          className={cn(
                            "flex h-[44px] items-center justify-between rounded-[10px] px-3 transition select-none",
                            m.disabled
                              ? "cursor-not-allowed bg-[#E5E7EB] text-[#6B7280] opacity-80"
                              : active
                              ? "cursor-pointer bg-[#2563EB] text-white"
                              : "cursor-pointer bg-transparent text-[#111827] hover:bg-black/[0.03]"
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-white">
                              {active && (
                                <span className="h-[9px] w-[9px] rounded-full bg-[#2563EB]" />
                              )}
                            </span>
                            <span className="text-[13.5px] font-medium whitespace-nowrap">
                              {m.label}
                            </span>
                          </span>

                          <button
                            type="button"
                            aria-label={`About ${m.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setModelHint((cur) => (cur === m.key ? null : m.key));
                            }}
                            className={cn(
                              "flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold transition",
                              active ? "text-[#2563EB]" : "text-[#9CA3AF] hover:text-[#374151]"
                            )}
                          >
                            ?
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {modelHint && (
                    <div className="rounded-xl bg-[#F3F6FA] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#4B5563]">
                      {modelHint === "revshare"
                        ? "RevShare pays 50% (up to 60%) lifetime revenue share from Net Gaming Revenue of every player you refer."
                        : "CPA registration is currently closed. New partners can register under RevShare (50%) only."}
                    </div>
                  )}

                  {/* 1. Name */}
                  <div className="flex h-[48px] items-center rounded-xl bg-[#EEF1F5] px-3.5 transition focus-within:bg-[#E7EBF1] focus-within:ring-1 focus-within:ring-[#2563EB]">
                    <User className="mr-3 h-[18px] w-[18px] shrink-0 text-[#9CA3AF]" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      autoComplete="off"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Name"
                      className="h-full w-full bg-transparent text-[14.5px] font-normal text-[#111827] placeholder-[#9CA3AF] outline-none"
                    />
                  </div>

                  {/* 2. Email */}
                  <div className="flex h-[48px] items-center rounded-xl bg-[#EEF1F5] px-3.5 transition focus-within:bg-[#E7EBF1] focus-within:ring-1 focus-within:ring-[#2563EB]">
                    <Mail className="mr-3 h-[18px] w-[18px] shrink-0 text-[#9CA3AF]" />
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      className="h-full w-full bg-transparent text-[14.5px] font-normal text-[#111827] placeholder-[#9CA3AF] outline-none"
                    />
                  </div>

                  {/* 3. Phone with Dial Code Pill (TZ / KE / UG - no country flags) */}
                  <div className="relative flex h-[48px] items-center gap-2.5 rounded-xl bg-[#EEF1F5] pr-3.5 pl-1.5 transition focus-within:bg-[#E7EBF1] focus-within:ring-1 focus-within:ring-[#2563EB]">
                    <button
                      type="button"
                      onClick={() => {
                        setMessengerMenuOpen(false);
                        setCountryMenuOpen((v) => !v);
                      }}
                      className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[14px] font-medium text-[#111827] transition hover:bg-slate-50"
                    >
                      <span className="tabular-nums">{selectedCountry.dial}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
                    </button>

                    <input
                      type="tel"
                      value={phoneLocal}
                      onChange={(e) => setPhoneLocal(e.target.value)}
                      placeholder="--- --- ---"
                      className="h-full w-full bg-transparent text-[14.5px] font-normal text-[#111827] placeholder-[#9CA3AF] tabular-nums outline-none"
                    />

                    {countryMenuOpen && (
                      <div className="absolute top-[calc(100%+6px)] left-0 z-30 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        {(["TZ", "KE", "UG"] as const).map((code) => {
                          const meta = COUNTRY_META[code];
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                setCountryCode(code);
                                setCountryMenuOpen(false);
                              }}
                              className={cn(
                                "flex w-full items-center justify-between px-3 py-2 text-left text-[13.5px] transition hover:bg-slate-100",
                                countryCode === code
                                  ? "bg-blue-50 font-semibold text-[#2563EB]"
                                  : "text-[#111827]"
                              )}
                            >
                              <span>{meta.name}</span>
                              <span className="text-xs text-[#6B7280] tabular-nums">
                                {meta.dial}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 4. Messenger Pill (Telegram / WhatsApp / Skype) + @username */}
                  <div className="relative flex h-[48px] items-center gap-2.5 rounded-xl bg-[#EEF1F5] pr-3.5 pl-1.5 transition focus-within:bg-[#E7EBF1] focus-within:ring-1 focus-within:ring-[#2563EB]">
                    <button
                      type="button"
                      onClick={() => {
                        setCountryMenuOpen(false);
                        setMessengerMenuOpen((v) => !v);
                      }}
                      aria-label="Select messenger"
                      className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[#111827] transition hover:bg-slate-50"
                    >
                      {messengerType === "telegram" ? (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2AABEE] text-white">
                          <Send className="h-2.5 w-2.5 -translate-x-[0.5px]" />
                        </span>
                      ) : messengerType === "whatsapp" ? (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#25D366] text-[10px] font-bold text-white">
                          W
                        </span>
                      ) : (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00AFF0] text-[10px] font-bold text-white">
                          S
                        </span>
                      )}
                      <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
                    </button>

                    <input
                      type="text"
                      value={messengerHandle}
                      onChange={(e) => setMessengerHandle(e.target.value)}
                      placeholder={
                        messengerType === "whatsapp" ? "+255 7XX XXX XXX" : "@username"
                      }
                      className="h-full w-full bg-transparent text-[14.5px] font-normal text-[#111827] placeholder-[#9CA3AF] outline-none"
                    />

                    {messengerMenuOpen && (
                      <div className="absolute top-[calc(100%+6px)] left-0 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        {(
                          [
                            { id: "telegram", label: "Telegram" },
                            { id: "whatsapp", label: "WhatsApp" },
                            { id: "skype", label: "Skype" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setMessengerType(opt.id);
                              setMessengerMenuOpen(false);
                            }}
                            className={cn(
                              "flex w-full items-center px-3 py-2 text-left text-[13.5px] transition hover:bg-slate-100",
                              messengerType === opt.id
                                ? "bg-blue-50 font-semibold text-[#2563EB]"
                                : "text-[#111827]"
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 5. Password */}
                  {!user && (
                    <div className="flex h-[48px] items-center rounded-xl bg-[#EEF1F5] px-3.5 transition focus-within:bg-[#E7EBF1] focus-within:ring-1 focus-within:ring-[#2563EB]">
                      <Lock className="mr-3 h-[18px] w-[18px] shrink-0 text-[#9CA3AF]" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="h-full w-full bg-transparent text-[14.5px] font-normal text-[#111827] placeholder-[#9CA3AF] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Toggle password visibility"
                        className="ml-2 text-[#9CA3AF] transition hover:text-[#374151]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[18px] w-[18px]" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" />
                        )}
                      </button>
                    </div>
                  )}

                  {/* Subtle Divider */}
                  <div className="my-3 border-t border-[#E5E7EB]" />

                  {/* 6. Custom Experience Dropdown (Exact Reference Options) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setCountryMenuOpen(false);
                        setMessengerMenuOpen(false);
                        setExperienceOpen((v) => !v);
                      }}
                      aria-expanded={experienceOpen}
                      className={cn(
                        "flex h-[48px] w-full items-center justify-between rounded-xl px-4 text-left text-[14.5px] font-normal transition",
                        experienceOpen
                          ? "border border-[#2563EB] bg-[#F4F7FB]"
                          : "border border-transparent bg-[#EEF1F5] hover:bg-[#E7EBF1]",
                        experience ? "text-[#111827]" : "text-[#9CA3AF]"
                      )}
                    >
                      <span className="truncate">
                        {experience || "Tell us about your experience"}
                      </span>
                      {experienceOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#6B7280]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#6B7280]" />
                      )}
                    </button>

                    {experienceOpen && (
                      <div className="absolute right-0 left-0 top-[calc(100%+6px)] z-30 divide-y divide-[#EEF0F4] overflow-hidden rounded-2xl bg-white shadow-[0_14px_40px_rgba(0,0,0,0.22)] ring-1 ring-black/[0.06]">
                        {[
                          "Worked with affiliate programs",
                          "No experience, still learning",
                          "I'm a player",
                        ].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setExperience(opt);
                              setExperienceOpen(false);
                            }}
                            className={cn(
                              "block w-full px-4 py-3.5 text-center text-[14.5px] font-medium transition hover:bg-[#F5F8FC]",
                              experience === opt
                                ? "bg-blue-50/70 text-[#2563EB]"
                                : "text-[#111827]"
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {error}
                    </div>
                  )}

                  {/* Flat Full-Width Royal Blue Sign up CTA (zero shadow) */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-1 h-[48px] w-full rounded-xl bg-[#2563EB] text-[15px] font-semibold text-white transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60"
                  >
                    {submitting ? "Activating..." : "Sign up"}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Exact Bottom Footer Strip (00:21–00:26!) */}
          <div className="mt-16 border-t border-white/[0.08] pt-8">
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-7">
              <SocialCircles compact />
              <nav className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-[#94A3B8]">
                <a href="#features" className="transition hover:text-white">Features</a>
                <a href="#product" className="transition hover:text-white">Product</a>
                <a href="#faq" className="transition hover:text-white">FAQ</a>
                <a href="#gallery" className="transition hover:text-white">Gallery</a>
                <a href="#signup" className="transition hover:text-white">Contacts</a>
                <a href="#blog" className="transition hover:text-white">Blog</a>
                <Link href="/" className="text-[#60A5FA] transition hover:text-white">
                  Sportsbook
                </Link>
              </nav>
            </div>

            <div className="mt-4 flex items-center justify-center gap-6 text-[11px] font-medium text-[#64748B]">
              <a href="#faq" className="hover:text-white">Terms and conditions</a>
              <a href="#faq" className="hover:text-white">Privacy Policy</a>
            </div>

            <p className="mx-auto mt-6 max-w-3xl text-center text-[10.5px] leading-relaxed text-[#475569]">
              © {new Date().getFullYear()} 1WIN TZ Partners. Official affiliate portal for Tanzania
              (TZS), Kenya (KES), and Uganda (UGX). All tracking links, RevShare ledgers, CPA
              qualifications, and Mobile Money payouts are governed by the 1WIN TZ Partner Program
              Agreement. 18+ Responsible Gaming.
            </p>
          </div>
        </div>
      </section>

      {/* ARTICLE READER MODAL (Opens cleanly when clicking any Blog card or "Go to blog") */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setActiveArticle(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white text-[#0B1220] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden">
              <img
                src={activeArticle.img}
                alt={activeArticle.title}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white transition hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <p className="text-xs font-bold text-[#1E6FFF]">{activeArticle.date}</p>
              <h3 className="text-2xl font-black text-[#0B1220]">{activeArticle.title}</h3>
              <div className="space-y-3 text-sm leading-relaxed text-[#475569]">
                {activeArticle.body.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              <div className="pt-2">
                <a
                  href="#signup"
                  onClick={() => setActiveArticle(null)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E6FFF] py-3 text-xs font-extrabold text-white hover:bg-[#3B82F6]"
                >
                  <span>Become a 1WIN TZ Partner</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED PARTNERS WHITE LOGIN MODAL (Matches Exact Crisp White Sign Up Card Style) */}
      {loginOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setLoginOpen(false)}
        >
          <div
            className="relative w-full max-w-[420px] rounded-[26px] bg-white p-6 text-[#0B1220] shadow-[0_32px_90px_rgba(0,0,0,0.65)] sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLoginOpen(false)}
              aria-label="Close login modal"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-[#0B1220]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="text-center">
              <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full bg-[#070A12] px-3.5 py-1.5">
                <BrandLogo variant="compact" hideFlag className="h-4" />
                <span className="rounded-[3px] bg-white px-1.5 py-[1px] text-[8px] font-black tracking-[0.1em] text-[#070A12] uppercase">
                  PARTNERS
                </span>
              </div>
              <h3 className="text-[22px] font-bold text-[#0B1220]">Log in</h3>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setLoginOpen(false);
                    document.getElementById("signup")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="font-semibold text-[#1E6FFF] hover:underline"
                >
                  Sign up
                </button>
              </p>
            </div>

            <form onSubmit={handlePartnerLogin} className="mt-6 space-y-3.5">
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Email or username"
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-3 pr-3.5 pl-10 text-[13px] font-medium text-[#0B1220] placeholder-slate-400 outline-none focus:border-[#1E6FFF] focus:bg-white"
                />
              </div>

              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showLoginPassword ? "text" : "password"}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-3 pr-10 pl-10 text-[13px] font-medium text-[#0B1220] placeholder-slate-400 outline-none focus:border-[#1E6FFF] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  aria-label="Toggle login password visibility"
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {loginError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loginSubmitting}
                className="w-full rounded-[14px] bg-gradient-to-r from-[#2D6BFF] to-[#3B7BFF] py-3.5 text-[14px] font-semibold text-white shadow-[0_8px_24px_rgba(45,107,255,0.4)] transition hover:brightness-110 disabled:opacity-60"
              >
                {loginSubmitting ? "Signing in..." : "Log in"}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* SLIDE TO COMPLETE THE PUZZLE VERIFICATION OVERLAY ON LOGIN */}
      <SlidePuzzleModal
        open={puzzleOpen}
        onClose={() => setPuzzleOpen(false)}
        onVerified={completePartnerLogin}
      />

      {/* 3-SECOND POST-PUZZLE BRANDED LOADING SCREEN */}
      {postPuzzleLoading && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#070A12]/95 p-6 backdrop-blur-md">
          <div className="flex flex-col items-center">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-white/10 border-t-[#1E6FFF]" />
              <BrandLogo variant="compact" hideFlag className="h-6" />
            </div>
            <span className="mt-4 rounded-[3px] bg-white px-2 py-0.5 text-[9px] font-black tracking-[0.14em] text-[#070A12] uppercase">
              PARTNERS
            </span>
            <p className="mt-3 text-sm font-semibold text-white">Loading your partner portal...</p>
            <p className="mt-1 text-xs text-[#8E96A4]">Verifying credentials &amp; syncing USD analytics</p>
          </div>
        </div>
      )}
    </div>
  );
}
