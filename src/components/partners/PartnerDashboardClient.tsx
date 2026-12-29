"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgePercent,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  FileText,
  Filter,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Lock,
  Maximize2,
  Menu,
  MessageSquare,
  Moon,
  MoreVertical,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Star,
  Sun,
  Trash2,
  Trophy,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import {
  PartnerAccountSettingsView,
  PartnerContactsModal,
  PartnerFaqView,
  PartnerPromoMaterialsView,
  PartnerRateManagerModal,
  PartnerStatisticsView,
  PartnerSubAffiliationView,
  PartnerTermsView,
  PartnerWithdrawalsView,
  fmtDateDMY,
  type SubPageDashboardData,
} from "@/components/partners/dashboard/PartnerSubPages";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

interface PartnerDashboardPayload {
  enrolled: boolean;
  minPayoutTzs: number;
  dashboard: SubPageDashboardData | null;
}

type NavSection =
  | "dashboard"
  | "links"
  | "promo_codes"
  | "promo_materials"
  | "statistics"
  | "sub_affiliation"
  | "withdrawals"
  | "faq"
  | "terms"
  | "settings";

type TimeRange = "all" | "30d" | "7d" | "today";

const DEFAULT_TZS_PER_USD = 2500;

function tzsToUsd(tzs: number, rate = DEFAULT_TZS_PER_USD): number {
  return Math.round((tzs / rate) * 100) / 100;
}

function formatUSD(amountUsd: number, compactDecimals = false): string {
  const negative = amountUsd < 0;
  const abs = Math.abs(amountUsd);
  const formatted = compactDecimals
    ? abs % 1 === 0
      ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : abs.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 })
    : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${negative ? "-" : ""}$${formatted}`;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

const SERIES_CONFIG = [
  { key: "clicks" as const, label: "Clicks", color: "#0A84FF", axis: "count" as const },
  { key: "registrations" as const, label: "Registrations", color: "#16C76B", axis: "count" as const },
  { key: "incomeUsd" as const, label: "Income", color: "#FF4522", axis: "usd" as const },
  { key: "firstDeposits" as const, label: "First deposits", color: "#FF8A00", axis: "count" as const },
  { key: "depositAmountUsd" as const, label: "Deposit amount", color: "#F5C418", axis: "usd" as const },
];

const LANDING_LABEL: Record<string, string> = {
  "/": "Main",
  "/football": "Football",
  "/live": "Live",
  "/casino": "Casino",
};

const COUNTRY_NAME: Record<string, string> = {
  TZ: "Tanzania",
  KE: "Kenya",
  UG: "Uganda",
};

export function PartnerDashboardClient() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const [data, setData] = useState<PartnerDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Navigation & layout state
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [settingsTab, setSettingsTab] = useState<"profile" | "security">("profile");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [partnerTheme, setPartnerTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");

    try {
      const saved = window.localStorage.getItem("1wintz_partner_theme_mode");
      if (saved === "light" || saved === "dark") {
        setPartnerTheme(saved);
      } else {
        setPartnerTheme(mq.matches ? "light" : "dark");
      }
    } catch {
      setPartnerTheme(mq.matches ? "light" : "dark");
    }

    const handleChange = (e: MediaQueryListEvent) => {
      setPartnerTheme(e.matches ? "light" : "dark");
      try {
        window.localStorage.removeItem("1wintz_partner_theme_mode");
      } catch {
        // ignore
      }
    };

    mq.addEventListener?.("change", handleChange);
    return () => mq.removeEventListener?.("change", handleChange);
  }, []);

  function togglePartnerTheme() {
    setPartnerTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem("1wintz_partner_theme_mode", next);
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Dashboard filters
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [selectedLinkId, setSelectedLinkId] = useState<string>("all");
  const [selectedPromo, setSelectedPromo] = useState<string>("all");
  const [selectedCountry, setSelectedCountry] = useState<string>("all");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Links & Promo Codes search/filter/modals
  const [linkSearch, setLinkSearch] = useState("");
  const [promoSearch, setPromoSearch] = useState("");
  const [showHiddenPromos, setShowHiddenPromos] = useState(false);
  const [hiddenPromoIds, setHiddenPromoIds] = useState<number[]>([]);
  const [createModalMode, setCreateModalMode] = useState<"link" | "promo" | null>(null);

  // Visible chart lines
  const [visibleSeries, setVisibleSeries] = useState<Record<string, boolean>>({
    clicks: true,
    registrations: true,
    incomeUsd: true,
    firstDeposits: true,
    depositAmountUsd: true,
  });

  // Modals (Year in review, Contacts, Rate manager, Support chat, Mobile filters & chart expand)
  const [yearReviewOpen, setYearReviewOpen] = useState(false);
  const [contactsModalOpen, setContactsModalOpen] = useState(false);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [chartExpanded, setChartExpanded] = useState(false);

  // Create Link / Promo Form
  const [campaignName, setCampaignName] = useState("");
  const [targetPath, setTargetPath] = useState("/");
  const [promoCode, setPromoCode] = useState("");
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Withdrawal Form (USD input)
  const [payoutUsd, setPayoutUsd] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("mpesa");
  const [payoutAccount, setPayoutAccount] = useState("");
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);
  const [payoutErr, setPayoutErr] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/affiliates/me", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as PartnerDashboardPayload;
        setData(json);
        if (json.dashboard?.affiliate) {
          setPayoutMethod(json.dashboard.affiliate.payoutMethod || "gaming_account");
          const savedAcc = json.dashboard.affiliate.payoutAccount || "";
          setPayoutAccount((prev) =>
            prev.trim()
              ? prev
              : savedAcc.includes("@")
              ? savedAcc
              : user?.email || ""
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user?.email]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadDashboard();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadDashboard]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleCreateLink(e: React.FormEvent) {
    e.preventDefault();
    setLinkError(null);
    setCreatingLink(true);
    try {
      const finalCampaign =
        createModalMode === "promo"
          ? campaignName.trim() || `Promo ${promoCode.trim().toUpperCase()}`
          : campaignName.trim() || "Main";
      const res = await fetch("/api/affiliates/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignName: finalCampaign,
          targetPath,
          promoCode: promoCode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLinkError(json.error || "Could not create item.");
        return;
      }
      setCampaignName("");
      setPromoCode("");
      setCreateModalMode(null);
      await loadDashboard();
    } finally {
      setCreatingLink(false);
    }
  }

  async function handlePayout(e: React.FormEvent) {
    e.preventDefault();
    setPayoutErr(null);
    setPayoutMsg(null);
    const numUsd = parseFloat(payoutUsd);
    if (!Number.isFinite(numUsd) || numUsd <= 0) {
      setPayoutErr("Enter a valid USD withdrawal amount.");
      return;
    }
    const targetEmail = (payoutAccount || user?.email || "").trim().toLowerCase();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setPayoutErr("Enter a valid 1win player account email address.");
      return;
    }
    setRequestingPayout(true);
    try {
      const rate = data?.dashboard?.usdRateTzs || DEFAULT_TZS_PER_USD;
      const amountTzs = Math.round(numUsd * rate);
      const res = await fetch("/api/affiliates/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountTzs,
          payoutMethod: "gaming_account",
          payoutAccount: targetEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPayoutErr(json.error || "Could not process withdrawal.");
        return;
      }
      const creditedEmail = json.payout?.payoutAccount || targetEmail;
      setPayoutMsg(`${formatUSD(numUsd)} transferred directly to 1win gaming account (${creditedEmail}).`);
      setPayoutUsd("");
      await Promise.all([loadDashboard(), refreshUser()]);
    } finally {
      setRequestingPayout(false);
    }
  }

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://1whf.cc";
  const dash = data?.dashboard ?? null;
  const usdRate = dash?.usdRateTzs || DEFAULT_TZS_PER_USD;
  const minPayoutUsd = tzsToUsd(data?.minPayoutTzs || 50000, usdRate);

  const chartPoints = useMemo(() => {
    const raw = dash?.analyticsSeries ?? [];
    const sliced = timeRange === "today" || timeRange === "7d" ? raw.slice(-7) : raw;
    return sliced.map((pt) => ({
      dateKey: pt.dateKey,
      label: pt.label,
      clicks: pt.clicks,
      registrations: pt.registrations,
      firstDeposits: pt.firstDeposits,
      incomeUsd: tzsToUsd(pt.incomeTzs, usdRate),
      depositAmountUsd: tzsToUsd(pt.depositAmountTzs, usdRate),
    }));
  }, [dash?.analyticsSeries, timeRange, usdRate]);

  const periodRangeLabel = useMemo(() => {
    if (chartPoints.length === 0) return "Last 30 days";
    const first = chartPoints[0].dateKey.split("-");
    const last = chartPoints[chartPoints.length - 1].dateKey.split("-");
    return `${first[2]}/${first[1]}/${first[0].slice(2)} - ${last[2]}/${last[1]}/${last[0].slice(2)}`;
  }, [chartPoints]);

  const chartGeom = useMemo(() => {
    const W = 1040;
    const H = 310;
    const padL = 44;
    const padR = 62;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const maxCountRaw = Math.max(
      1,
      ...chartPoints.map((p) => Math.max(p.clicks, p.registrations, p.firstDeposits))
    );
    const countStep = Math.max(1, Math.ceil(maxCountRaw / 7));
    const maxCount = countStep * 7;

    const maxUsdRaw = Math.max(
      10,
      ...chartPoints.map((p) => Math.max(Math.abs(p.incomeUsd), p.depositAmountUsd))
    );
    const usdStep = Math.max(5, Math.ceil(maxUsdRaw / 6 / 5) * 5);
    const maxUsd = usdStep * 6;
    const minUsd = -usdStep;

    const xFor = (idx: number) =>
      chartPoints.length <= 1
        ? padL + innerW / 2
        : padL + (idx / (chartPoints.length - 1)) * innerW;

    const yCount = (val: number) => padT + innerH - (val / maxCount) * innerH;
    const yUsd = (val: number) => padT + innerH - ((val - minUsd) / (maxUsd - minUsd)) * innerH;

    const paths = SERIES_CONFIG.map((s) => {
      const pts = chartPoints.map((p, idx) => ({
        x: xFor(idx),
        y: s.axis === "count" ? yCount(p[s.key]) : yUsd(p[s.key]),
      }));
      return { ...s, d: buildSmoothPath(pts), pts };
    });

    const leftTicks = Array.from({ length: 8 }, (_, i) => i * countStep);
    const rightTicks = Array.from({ length: 8 }, (_, i) => minUsd + i * usdStep);

    return { W, H, padL, padR, padT, padB, innerW, innerH, paths, leftTicks, rightTicks, xFor, yCount, yUsd };
  }, [chartPoints]);

  function resetFilters() {
    setTimeRange("all");
    setSelectedLinkId("all");
    setSelectedPromo("all");
    setSelectedCountry("all");
  }

  if (loading || authLoading) {
    return (
      <div
        data-partner-theme={partnerTheme}
        className="flex min-h-screen items-center justify-center bg-[#0E1116] text-white transition-colors duration-200"
      >
        <div className="rounded-2xl border border-white/[0.07] bg-[#171B22] px-8 py-6 text-sm font-medium text-[#94A3B8]">
          Loading 1WIN TZ Partners Dashboard...
        </div>
      </div>
    );
  }

  if (!user || !data?.enrolled || !dash) {
    return (
      <div
        data-partner-theme={partnerTheme}
        className="flex min-h-screen flex-col items-center justify-center bg-[#0E1116] p-4 text-white transition-colors duration-200"
      >
        <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#171B22] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 inline-flex flex-col items-center leading-none">
            <BrandLogo variant={partnerTheme === "light" ? "horizontal-light" : "compact"} hideFlag className="h-7" />
            <span
              className={cn(
                "mt-1 rounded-[3px] px-1.5 py-[1.5px] text-[8.5px] font-black tracking-[0.11em] uppercase",
                partnerTheme === "light" ? "partner-keep-white bg-[#0B1220] text-white" : "bg-white text-[#070A12]"
              )}
            >
              PARTNERS
            </span>
          </div>
          <h1 className="text-xl font-bold text-white">
            {!user ? "Partner Login Required" : "Activate Your Partner Account"}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
            {!user
              ? "Sign in on the 1WIN TZ Partners page to access your USD affiliate dashboard, tracking links, and payouts."
              : "Choose RevShare (50%), CPA, or Hybrid on the Partners signup form to activate your dashboard immediately."}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/partners#signup"
              className="rounded-xl bg-[#0075FF] py-3 text-sm font-semibold text-white transition hover:bg-[#1E88FF]"
            >
              {!user ? "Go to Partners Login / Sign up" : "Activate Partner Account"}
            </Link>
            <Link
              href="/partners"
              className="rounded-xl border border-white/10 bg-white/[0.04] py-2.5 text-xs font-semibold text-[#CBD5E1] hover:bg-white/10"
            >
              Back to 1WIN TZ Partners
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const partnerNumericId = 1290000 + dash.affiliate.id;
  const incomeUsd = tzsToUsd(dash.stats.totalEarned, usdRate);
  const balanceUsd = tzsToUsd(dash.stats.availableBalance, usdRate);
  const depositAmountUsd = tzsToUsd(dash.stats.totalDepositAmount ?? 0, usdRate);
  const avgIncomeUsd = tzsToUsd(dash.stats.avgIncomePerPlayer ?? 0, usdRate);
  const cpaUsd = tzsToUsd(dash.affiliate.cpaAmountTzs, usdRate);

  const modelTopLabel =
    dash.affiliate.commissionModel === "revshare"
      ? { title: "RevShare", value: `${dash.affiliate.revshareRate}%` }
      : dash.affiliate.commissionModel === "cpa"
      ? { title: "CPA", value: formatUSD(cpaUsd, true) }
      : { title: "Hybrid", value: `${dash.affiliate.revshareRate}% + ${formatUSD(cpaUsd, true)}` };

  const primaryNavItems: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
    { id: "links", label: "Links", icon: Share2 },
    { id: "promo_codes", label: "Promo codes", icon: BadgePercent },
    { id: "promo_materials", label: "Promo materials", icon: ImageIcon },
    { id: "statistics", label: "Statistics", icon: BarChart3 },
    { id: "sub_affiliation", label: "Sub-affiliation", icon: UserRound },
    { id: "withdrawals", label: "Withdrawals", icon: Wallet },
  ];

  const visibleLinks = dash.links.filter((l) => {
    if (!linkSearch.trim()) return true;
    const q = linkSearch.trim().toLowerCase();
    return l.campaignName.toLowerCase().includes(q) || String(3269600 + l.id).includes(q) || l.slug.toLowerCase().includes(q);
  });

  const visiblePromos = dash.links
    .filter((l) => Boolean(l.promoCode))
    .filter((l) => (showHiddenPromos ? true : !hiddenPromoIds.includes(l.id)))
    .filter((l) => {
      if (!promoSearch.trim()) return true;
      return (l.promoCode || "").toLowerCase().includes(promoSearch.trim().toLowerCase());
    });

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-[#171B22]">
      <div>
        {/* Top Account Header Block */}
        <div className={cn("flex items-center gap-3 px-4 py-4", sidebarCollapsed && !isMobile && "justify-center px-2")}>
          <button
            type="button"
            onClick={() => {
              setSettingsTab("profile");
              setActiveNav("settings");
              setMobileDrawerOpen(false);
            }}
            title="Account settings"
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition",
              activeNav === "settings"
                ? "bg-[#0075FF] text-white"
                : "bg-[#252A34] text-[#9AA3B2] hover:bg-[#2F3644] hover:text-white"
            )}
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold text-white">
                {dash.affiliate.companyName || user.username}
              </p>
              <button
                type="button"
                onClick={() => copyText("partner-id", String(partnerNumericId))}
                className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-[#252A34] px-2 py-0.5 text-[11px] font-medium text-[#9AA3B2] transition hover:text-white"
              >
                <span>ID {partnerNumericId}</span>
                {copiedKey === "partner-id" ? <Check className="h-3 w-3 text-[#16C76B]" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>
          )}
        </div>

        {/* Primary Menu */}
        <nav className="mt-1 space-y-0.5 px-2.5">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileDrawerOpen(false);
                }}
                title={item.label}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
                  active
                    ? "bg-[#292F3B] font-semibold text-white"
                    : "text-[#B6BFCE] hover:bg-white/[0.04] hover:text-white",
                  sidebarCollapsed && !isMobile && "justify-center px-2"
                )}
              >
                <Icon className={cn("h-[17px] w-[17px] shrink-0", active ? "text-white" : "text-[#8A94A6]")} />
                {(!sidebarCollapsed || isMobile) && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Secondary Support / Info Links (All In-Portal Views & Modals!) */}
        <div className="mx-3 my-4 border-t border-white/[0.07]" />
        <nav className="space-y-0.5 px-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveNav("faq");
              setMobileDrawerOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition",
              activeNav === "faq"
                ? "bg-[#292F3B] font-semibold text-white"
                : "text-[#B6BFCE] hover:bg-white/[0.04] hover:text-white",
              sidebarCollapsed && !isMobile && "justify-center px-2"
            )}
          >
            <HelpCircle className={cn("h-[17px] w-[17px] shrink-0", activeNav === "faq" ? "text-white" : "text-[#8A94A6]")} />
            {(!sidebarCollapsed || isMobile) && <span>FAQ</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setContactsModalOpen(true);
              setMobileDrawerOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-[#B6BFCE] transition hover:bg-white/[0.04] hover:text-white",
              sidebarCollapsed && !isMobile && "justify-center px-2"
            )}
          >
            <Headphones className="h-[17px] w-[17px] shrink-0 text-[#8A94A6]" />
            {(!sidebarCollapsed || isMobile) && <span>Contacts</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setRateModalOpen(true);
              setMobileDrawerOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-[#B6BFCE] transition hover:bg-white/[0.04] hover:text-white",
              sidebarCollapsed && !isMobile && "justify-center px-2"
            )}
          >
            <Star className="h-[17px] w-[17px] shrink-0 text-[#0A84FF]" />
            {(!sidebarCollapsed || isMobile) && <span>Rate the manager</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveNav("terms");
              setMobileDrawerOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition",
              activeNav === "terms"
                ? "bg-[#292F3B] font-semibold text-white"
                : "text-[#B6BFCE] hover:bg-white/[0.04] hover:text-white",
              sidebarCollapsed && !isMobile && "justify-center px-2"
            )}
          >
            <FileText className={cn("h-[17px] w-[17px] shrink-0", activeNav === "terms" ? "text-white" : "text-[#8A94A6]")} />
            {(!sidebarCollapsed || isMobile) && <span>Terms and conditions</span>}
          </button>

          <Link
            href="/partners#blog"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-[#B6BFCE] transition hover:bg-white/[0.04] hover:text-white",
              sidebarCollapsed && !isMobile && "justify-center px-2"
            )}
          >
            <BookOpen className="h-[17px] w-[17px] shrink-0 text-[#8A94A6]" />
            {(!sidebarCollapsed || isMobile) && <span>Blog</span>}
          </Link>
        </nav>
      </div>

      {/* Bottom Sticky Utility Pills */}
      {(!sidebarCollapsed || isMobile) ? (
        <div className="border-t border-white/[0.06] px-3 py-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSettingsTab("security");
                setActiveNav("settings");
                setMobileDrawerOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#252A34] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#303746]"
            >
              <Lock className="h-3 w-3 text-[#0A84FF]" />
              <span>2FA</span>
            </button>
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#252A34] px-2 py-1.5 text-[11px] text-[#CBD5E1]">
              <span></span>
              <span className="text-[#16C76B]">●</span>
            </span>
            <button
              type="button"
              onClick={togglePartnerTheme}
              title={partnerTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label="Toggle light and dark theme"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#252A34] text-[#CBD5E1] transition hover:bg-[#303746] hover:text-white"
            >
              {partnerTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5 text-[#0075FF]" />}
            </button>
            <span className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#252A34] px-2 py-1.5 text-[11px] font-semibold text-white">
              <span>EN</span>
              <ChevronDown className="h-3 w-3 text-[#94A3B8]" />
            </span>
          </div>
        </div>
      ) : (
        <div className="flex justify-center border-t border-white/[0.06] py-3">
          <button
            type="button"
            onClick={togglePartnerTheme}
            title={partnerTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            aria-label="Toggle light and dark theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#252A34] text-[#CBD5E1] transition hover:bg-[#303746] hover:text-white"
          >
            {partnerTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4 text-[#0075FF]" />}
          </button>
        </div>
      )}
    </div>
  );

  const isLight = partnerTheme === "light";

  return (
    <div
      data-partner-theme={partnerTheme}
      className="flex min-h-screen bg-[#0E1116] text-white transition-colors duration-200"
    >
      {/* DESKTOP LEFT SIDEBAR */}
      <aside
        className={cn(
          "relative hidden shrink-0 border-r border-white/[0.06] bg-[#171B22] transition-all duration-200 lg:block",
          sidebarCollapsed ? "w-[70px]" : "w-[232px]"
        )}
      >
        <div className="sticky top-0 h-screen overflow-y-auto">{renderSidebarContent(false)}</div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label="Toggle sidebar"
          className="fixed top-[60px] z-30 flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-[#252A34] text-[#CBD5E1] shadow-lg transition hover:bg-[#323947] hover:text-white"
          style={{ left: sidebarCollapsed ? 56 : 218 }}
        >
          {sidebarCollapsed ? <ChevronsRight className="h-3.5 w-3.5" /> : <ChevronsLeft className="h-3.5 w-3.5" />}
        </button>
      </aside>

      {/* MOBILE SIDEBAR DRAWER */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[260px] shadow-2xl">{renderSidebarContent(true)}</div>
          <div className="flex-1 bg-black/70" onClick={() => setMobileDrawerOpen(false)} />
        </div>
      )}

      {/* RIGHT MAIN WORKSPACE */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TOP HEADER BAR */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/[0.06] bg-[#12151C]/95 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <Link href="/partners" className="flex flex-col items-start leading-none">
              <BrandLogo variant={isLight ? "horizontal-light" : "compact"} hideFlag className={isLight ? "h-6" : "h-5"} />
              <span
                className={cn(
                  "mt-0.5 rounded-[2px] px-1 py-[1px] text-[7.5px] font-black tracking-[0.1em] uppercase",
                  isLight ? "partner-keep-white bg-[#0B1220] text-white" : "bg-white text-[#070A12]"
                )}
              >
                PARTNERS
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            {/* Mobile compact Trophy button */}
            <button
              type="button"
              onClick={() => setYearReviewOpen(true)}
              aria-label="Year in review"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#252A34] text-[#9AA3B2] transition hover:bg-[#303746] hover:text-white sm:hidden"
            >
              <Trophy className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setYearReviewOpen(true)}
              className="hidden items-center gap-2 rounded-xl bg-[#252A34] px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:bg-[#303746] sm:inline-flex"
            >
              <Trophy className="h-3.5 w-3.5 text-[#9AA3B2]" />
              <span>Year in review</span>
            </button>

            <div className="hidden h-7 w-px bg-white/[0.08] sm:block" />

            <div className="text-right leading-tight">
              <p className="text-[11px] font-medium text-[#8E96A4]">{modelTopLabel.title}</p>
              <p className="mt-0.5 text-[13.5px] font-bold text-white tabular-nums">{modelTopLabel.value}</p>
            </div>

            <div className="hidden h-7 w-px bg-white/[0.08] sm:block" />

            <button
              type="button"
              onClick={() => setActiveNav("withdrawals")}
              className="text-right leading-tight transition hover:opacity-85"
            >
              <p className="text-[11px] font-medium text-[#8E96A4]">Balance</p>
              <p className="mt-0.5 text-[13.5px] font-bold text-white tabular-nums">
                {formatUSD(balanceUsd)}
              </p>
            </button>
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 px-4 py-5 pb-24 sm:px-7 sm:py-6 lg:pb-8">
          {/* 1. DASHBOARD */}
          {activeNav === "dashboard" && (
            <div className="mx-auto max-w-[1380px] space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between">
                <h1 className="text-[26px] font-bold tracking-tight text-white sm:text-[28px]">Dashboard</h1>
                <div className="relative">
                  <select
                    value={timeRange}
                    onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                    aria-label="Time period"
                    className="appearance-none rounded-xl border border-white/[0.08] bg-[#252A34] py-2 pr-8 pl-3.5 text-xs font-semibold text-white outline-none focus:border-[#0075FF]"
                  >
                    <option value="all">All time</option>
                    <option value="30d">Last 30 days</option>
                    <option value="7d">Last 7 days</option>
                    <option value="today">Today</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA3B2]" />
                </div>
              </div>

              {/* Mobile: Full-width Income card + 2×4 KPI grid; Desktop: 5+4 grid */}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <div className="col-span-2 flex min-h-[90px] flex-col justify-between rounded-2xl bg-gradient-to-br from-[#0075FF] to-[#1E88FF] px-5 py-4 shadow-[0_10px_28px_rgba(0,117,255,0.28)] md:col-span-1 md:rounded-xl md:px-4">
                  <p className="text-[12.5px] font-medium text-blue-100">
                    Income
                  </p>
                  <p className="mt-1.5 text-[26px] font-bold tracking-tight text-white tabular-nums md:mt-2 md:text-[22px]">
                    {formatUSD(incomeUsd, true)}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Clicks</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {dash.stats.totalClicks.toLocaleString()}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Registrations</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {dash.stats.totalRegistrations.toLocaleString()}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">First deposits</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {dash.stats.totalFtds.toLocaleString()}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium leading-snug text-[#8E96A4]">Average income per player</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {formatUSD(avgIncomeUsd, true)}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Number of deposits</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {(dash.stats.numberOfDeposits ?? dash.stats.totalFtds).toLocaleString()}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Deposit amount</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {formatUSD(depositAmountUsd)}
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Click2Reg</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {dash.stats.click2RegPct ?? 0}%
                  </p>
                </div>
                <div className="flex min-h-[92px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-3.5 md:rounded-xl md:py-4">
                  <p className="text-[12.5px] font-medium text-[#8E96A4]">Reg2Dep</p>
                  <p className="mt-2 text-[22px] font-bold tracking-tight text-white tabular-nums">
                    {dash.stats.reg2DepPct ?? 0}%
                  </p>
                </div>
              </div>

              {/* Mobile Analytics Header + Filters Button + Expand Button */}
              <div className="space-y-3 pt-1 lg:hidden">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-[20px] font-bold text-white">Analytics</h2>
                  <span className="text-[12.5px] font-medium text-[#8E96A4] tabular-nums">
                    {periodRangeLabel.replace(/\s-\s/, " – ")}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-[#1D212A] text-[13.5px] font-semibold text-[#CBD5E1] transition hover:text-white"
                  >
                    <Filter className="h-4 w-4 text-[#8E96A4]" />
                    <span>Filters</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartExpanded(true)}
                    aria-label="Expand analytics chart"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-[#1D212A] text-[#8E96A4] transition hover:text-white"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Desktop Analytics Filter Strip */}
              <div className="hidden flex-wrap items-center gap-3 pt-1 lg:flex">
                <h2 className="mr-1 text-[18px] font-bold text-white">Analytics</h2>
                <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2">
                  <div>
                    <span className="block text-[10px] leading-none text-[#8E96A4]">Period</span>
                    <span className="mt-0.5 block text-xs font-semibold text-white tabular-nums">{periodRangeLabel}</span>
                  </div>
                  <Calendar className="h-4 w-4 text-[#9AA3B2]" />
                </div>

                <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
                  <span className="block text-[10px] leading-none text-[#8E96A4]">Links</span>
                  <select
                    value={selectedLinkId}
                    onChange={(e) => setSelectedLinkId(e.target.value)}
                    className="mt-0.5 appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
                  >
                    <option value="all" className="bg-[#171B22]">All links</option>
                    {dash.links.map((l) => (
                      <option key={l.id} value={String(l.id)} className="bg-[#171B22]">{l.campaignName}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#9AA3B2]" />
                </div>

                <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
                  <span className="block text-[10px] leading-none text-[#8E96A4]">Promo codes</span>
                  <select
                    value={selectedPromo}
                    onChange={(e) => setSelectedPromo(e.target.value)}
                    className="mt-0.5 appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
                  >
                    <option value="all" className="bg-[#171B22]">All promo codes</option>
                    {dash.links.filter((l) => l.promoCode).map((l) => (
                      <option key={l.id} value={l.promoCode || ""} className="bg-[#171B22]">{l.promoCode}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#9AA3B2]" />
                </div>

                <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
                  <span className="block text-[10px] leading-none text-[#8E96A4]">Countries</span>
                  <select
                    value={selectedCountry}
                    onChange={(e) => setSelectedCountry(e.target.value)}
                    className="mt-0.5 appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
                  >
                    <option value="all" className="bg-[#171B22]">All countries</option>
                    <option value="TZ" className="bg-[#171B22]">Tanzania</option>
                    <option value="KE" className="bg-[#171B22]">Kenya</option>
                    <option value="UG" className="bg-[#171B22]">Uganda</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#9AA3B2]" />
                </div>

                <button
                  type="button"
                  onClick={resetFilters}
                  className="ml-1 text-xs font-semibold text-[#0A84FF] transition hover:text-[#4CA8FF]"
                >
                  Reset filters
                </button>
              </div>

              {/* 5-Color Dual-Axis Smooth Spline Chart */}
              <div className="relative rounded-2xl border border-white/[0.07] bg-[#12151B] p-4 sm:p-5">
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
                    className="h-[300px] w-full min-w-[680px]"
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    {chartGeom.leftTicks.map((tick, i) => {
                      const y = chartGeom.yCount(tick);
                      const rightVal = chartGeom.rightTicks[i] ?? 0;
                      return (
                        <g key={i}>
                          <line
                            x1={chartGeom.padL}
                            y1={y}
                            x2={chartGeom.W - chartGeom.padR}
                            y2={y}
                            stroke={isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.045)"}
                            strokeWidth="1"
                          />
                          <text x={chartGeom.padL - 10} y={y + 4} textAnchor="end" fill="#6B7280" fontSize="10.5">
                            {tick}
                          </text>
                          <text x={chartGeom.W - chartGeom.padR + 10} y={y + 4} textAnchor="start" fill="#6B7280" fontSize="10.5">
                            {rightVal < 0 ? `-$${Math.abs(rightVal)}` : `$${rightVal}`}
                          </text>
                        </g>
                      );
                    })}

                    {chartPoints.map((pt, idx) => {
                      const showLabel = chartPoints.length <= 12 || idx % 2 === 0 || idx === chartPoints.length - 1;
                      if (!showLabel) return null;
                      return (
                        <text key={pt.dateKey} x={chartGeom.xFor(idx)} y={chartGeom.H - 10} textAnchor="middle" fill="#6B7280" fontSize="10">
                          {pt.label}
                        </text>
                      );
                    })}

                    {hoverIdx !== null && chartPoints[hoverIdx] && (
                      <line
                        x1={chartGeom.xFor(hoverIdx)}
                        y1={chartGeom.padT}
                        x2={chartGeom.xFor(hoverIdx)}
                        y2={chartGeom.H - chartGeom.padB}
                        stroke={isLight ? "rgba(15,23,42,0.2)" : "rgba(255,255,255,0.18)"}
                        strokeDasharray="3 3"
                      />
                    )}

                    {chartGeom.paths.map((series) =>
                      visibleSeries[series.key] ? (
                        <g key={series.key}>
                          <path d={series.d} fill="none" stroke={series.color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                          {hoverIdx !== null && series.pts[hoverIdx] && (
                            <circle cx={series.pts[hoverIdx].x} cy={series.pts[hoverIdx].y} r="4.5" fill={series.color} stroke={isLight ? "#FFFFFF" : "#12151B"} strokeWidth="2" />
                          )}
                        </g>
                      ) : null
                    )}

                    {chartPoints.map((pt, idx) => {
                      const colW = chartGeom.innerW / Math.max(1, chartPoints.length - 1);
                      return (
                        <rect
                          key={pt.dateKey}
                          x={chartGeom.xFor(idx) - colW / 2}
                          y={chartGeom.padT}
                          width={colW}
                          height={chartGeom.innerH}
                          fill="transparent"
                          onMouseEnter={() => setHoverIdx(idx)}
                        />
                      );
                    })}
                  </svg>
                </div>

                {hoverIdx !== null && chartPoints[hoverIdx] && (
                  <div className="pointer-events-none absolute top-4 right-16 rounded-xl border border-white/10 bg-[#1B202B]/95 px-3.5 py-2.5 text-[11px] shadow-2xl">
                    <p className="mb-1.5 font-bold text-white">{chartPoints[hoverIdx].label}</p>
                    <div className="space-y-1">
                      <p className="flex items-center justify-between gap-4 text-[#CBD5E1]"><span className="text-[#0A84FF]">Clicks</span><span className="font-bold tabular-nums">{chartPoints[hoverIdx].clicks}</span></p>
                      <p className="flex items-center justify-between gap-4 text-[#CBD5E1]"><span className="text-[#16C76B]">Registrations</span><span className="font-bold tabular-nums">{chartPoints[hoverIdx].registrations}</span></p>
                      <p className="flex items-center justify-between gap-4 text-[#CBD5E1]"><span className="text-[#FF4522]">Income</span><span className="font-bold tabular-nums">{formatUSD(chartPoints[hoverIdx].incomeUsd)}</span></p>
                      <p className="flex items-center justify-between gap-4 text-[#CBD5E1]"><span className="text-[#FF8A00]">First deposits</span><span className="font-bold tabular-nums">{chartPoints[hoverIdx].firstDeposits}</span></p>
                      <p className="flex items-center justify-between gap-4 text-[#CBD5E1]"><span className="text-[#F5C418]">Deposit amount</span><span className="font-bold tabular-nums">{formatUSD(chartPoints[hoverIdx].depositAmountUsd)}</span></p>
                    </div>
                  </div>
                )}
              </div>

              {/* 5 Checkbox Toggles */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {SERIES_CONFIG.map((s) => {
                  const active = visibleSeries[s.key];
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setVisibleSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                        active ? "border-white/[0.08] bg-[#1B2029] text-white" : "border-white/[0.04] bg-[#12151B] text-[#6B7280]"
                      )}
                    >
                      <span
                        className="flex h-4 w-4 items-center justify-center rounded-[5px] transition"
                        style={{ backgroundColor: active ? s.color : "transparent", border: active ? "none" : `1.5px solid ${s.color}` }}
                      >
                        {active && <Check className="h-3 w-3 stroke-[3] text-[#0E1116]" />}
                      </span>
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. LINKS (Exact Screenshot 9!) */}
          {activeNav === "links" && (
            <div className="mx-auto max-w-[1380px] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-[28px] font-bold tracking-tight text-white">Links</h1>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setContactsModalOpen(true)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#0A84FF] hover:text-[#4CA8FF]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2AABEE] text-white">
                      <Send className="h-2.5 w-2.5" />
                    </span>
                    <span>Notification bot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkError(null);
                      setCreateModalMode("link");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0075FF] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E88FF]"
                  >
                    <span>Create link</span>
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="relative max-w-[260px]">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E96A4]" />
                <input
                  type="text"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="ID or name"
                  className="w-full rounded-xl border border-white/[0.07] bg-[#1D212A] py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#8E96A4] outline-none focus:border-[#0075FF]"
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#12151B]">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-white/[0.07] bg-[#171B22] text-[11px] font-medium text-[#8E96A4]">
                    <tr>
                      <th className="px-4 py-3.5">Name</th>
                      <th className="px-4 py-3.5">Landing page</th>
                      <th className="px-4 py-3.5">Creation date</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {visibleLinks.map((l) => {
                      const fullUrl = `${origin}/go/${l.slug}`;
                      const cCode = (dash.affiliate.countryCode === "KE" || dash.affiliate.countryCode === "UG"
                        ? dash.affiliate.countryCode
                        : "TZ") as "TZ" | "KE" | "UG";
                      return (
                        <tr key={l.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-white">{l.campaignName}</p>
                            <p className="mt-0.5 text-[11px] text-[#6B7280]">ID {3269600 + l.id}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <a href={fullUrl} target="_blank" rel="noreferrer" className="text-white underline decoration-white/40 hover:text-[#60A5FA]">
                              {LANDING_LABEL[l.targetPath] || "Main"}
                            </a>
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8E96A4]">
                              <span>{COUNTRY_NAME[cCode]}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-white tabular-nums">{fmtDateDMY(l.createdAt)}</td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => copyText(`link-${l.id}`, fullUrl)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#252A34] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#323947]"
                              >
                                <span>{copiedKey === `link-${l.id}` ? "Copied" : "Copy"}</span>
                                {copiedKey === `link-${l.id}` ? <Check className="h-3.5 w-3.5 text-[#16C76B]" /> : <Copy className="h-3.5 w-3.5 text-[#9AA3B2]" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveNav("statistics")}
                                title="View statistics"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA3B2] hover:bg-white/[0.06] hover:text-white"
                              >
                                <BarChart3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(`link-${l.id}`, fullUrl)}
                                title="More options"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA3B2] hover:bg-white/[0.06] hover:text-white"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. PROMO CODES (Exact Screenshot 8!) */}
          {activeNav === "promo_codes" && (
            <div className="mx-auto max-w-[1380px] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-[28px] font-bold tracking-tight text-white">Promo codes</h1>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowHiddenPromos((v) => !v)}
                    className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2 text-xs font-medium text-[#CBD5E1]"
                  >
                    <span>Hidden</span>
                    <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition", showHiddenPromos ? "bg-[#0075FF]" : "bg-[#374151]")}>
                      <span className={cn("h-4 w-4 rounded-full bg-white transition", showHiddenPromos && "translate-x-4")} />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkError(null);
                      setCreateModalMode("promo");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0075FF] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E88FF]"
                  >
                    <span>Create promo code</span>
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="relative max-w-[260px]">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E96A4]" />
                <input
                  type="text"
                  value={promoSearch}
                  onChange={(e) => setPromoSearch(e.target.value)}
                  placeholder="Name"
                  className="w-full rounded-xl border border-white/[0.07] bg-[#1D212A] py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#8E96A4] outline-none focus:border-[#0075FF]"
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#12151B]">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-white/[0.07] bg-[#171B22] text-[11px] font-medium text-[#8E96A4]">
                    <tr>
                      <th className="w-44 px-4 py-3.5">Creation date</th>
                      <th className="px-4 py-3.5">Promo code</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {visiblePromos.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-10 text-center text-[#8E96A4]">
                          No promo codes found. Click &quot;Create promo code +&quot; to add one.
                        </td>
                      </tr>
                    ) : (
                      visiblePromos.map((l) => {
                        const code = l.promoCode || "";
                        const fullUrl = `${origin}/go/${l.slug}`;
                        return (
                          <tr key={l.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3.5 font-medium text-white tabular-nums">{fmtDateDMY(l.createdAt)}</td>
                            <td className="px-4 py-3.5 font-semibold text-white">{code}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-end gap-2 text-[#9AA3B2]">
                                <button
                                  type="button"
                                  onClick={() => copyText(`promo-${l.id}`, code)}
                                  title="Copy promo code"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.06] hover:text-white"
                                >
                                  {copiedKey === `promo-${l.id}` ? <Check className="h-4 w-4 text-[#16C76B]" /> : <Copy className="h-4 w-4" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyText(`promo-url-${l.id}`, fullUrl)}
                                  title="Copy linked URL"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.06] hover:text-white"
                                >
                                  <Link2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveNav("statistics")}
                                  title="View statistics"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.06] hover:text-white"
                                >
                                  <BarChart3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHiddenPromoIds((prev) =>
                                      prev.includes(l.id) ? prev.filter((x) => x !== l.id) : [...prev, l.id]
                                    )
                                  }
                                  title="Hide promo code"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/[0.06] hover:text-rose-400"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PROMO MATERIALS */}
          {activeNav === "promo_materials" && (
            <PartnerPromoMaterialsView affiliateCode={dash.affiliate.affiliateCode} />
          )}

          {/* 5. STATISTICS */}
          {activeNav === "statistics" && <PartnerStatisticsView dash={dash} />}

          {/* 6. SUB-AFFILIATION */}
          {activeNav === "sub_affiliation" && (
            <PartnerSubAffiliationView
              affiliateCode={dash.affiliate.affiliateCode}
              origin={origin}
              copiedKey={copiedKey}
              onCopy={copyText}
            />
          )}

          {/* 7. WITHDRAWALS */}
          {activeNav === "withdrawals" && (
            <PartnerWithdrawalsView
              dash={dash}
              userEmail={user.email}
              minPayoutUsd={minPayoutUsd}
              payoutUsd={payoutUsd}
              setPayoutUsd={setPayoutUsd}
              payoutMethod={payoutMethod}
              setPayoutMethod={setPayoutMethod}
              payoutAccount={payoutAccount}
              setPayoutAccount={setPayoutAccount}
              requestingPayout={requestingPayout}
              payoutErr={payoutErr}
              payoutMsg={payoutMsg}
              onSubmitPayout={handlePayout}
            />
          )}

          {/* 8. IN-PORTAL FAQ */}
          {activeNav === "faq" && <PartnerFaqView />}

          {/* 9. IN-PORTAL TERMS AND CONDITIONS */}
          {activeNav === "terms" && <PartnerTermsView />}

          {/* 10. IN-PORTAL ACCOUNT SETTINGS */}
          {activeNav === "settings" && (
            <PartnerAccountSettingsView
              key={settingsTab}
              initialName={dash.affiliate.companyName || user.username}
              initialEmail={user.email}
              initialPhone={dash.affiliate.payoutAccount || ""}
              initialTab={settingsTab}
              onLogout={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                await refreshUser();
                router.push("/partners");
              }}
            />
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (Exact 5-Tab Bar) */}
      <nav
        aria-label="Partner mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.07] bg-[#12151C]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          {[
            { id: "menu" as const, label: "Menu", icon: Menu, active: mobileDrawerOpen },
            { id: "dashboard" as const, label: "Dashboard", icon: LayoutGrid, active: activeNav === "dashboard" && !mobileDrawerOpen },
            { id: "links" as const, label: "Links", icon: Share2, active: activeNav === "links" && !mobileDrawerOpen },
            { id: "statistics" as const, label: "Statistics", icon: BarChart3, active: activeNav === "statistics" && !mobileDrawerOpen },
            { id: "withdrawals" as const, label: "Withdrawals", icon: Wallet, active: activeNav === "withdrawals" && !mobileDrawerOpen },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "menu") {
                    setMobileDrawerOpen((v) => !v);
                  } else {
                    setMobileDrawerOpen(false);
                    setActiveNav(tab.id);
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-1 text-[10.5px] font-semibold transition",
                  tab.active ? "text-[#0075FF]" : "text-[#8E96A4] hover:text-white"
                )}
              >
                <Icon className={cn("h-5 w-5", tab.active && tab.id === "dashboard" && "fill-[#0075FF] text-[#0075FF]")} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* FLOATING BOTTOM-RIGHT SUPPORT CHAT BUTTON */}
      <button
        type="button"
        onClick={() => setSupportOpen((v) => !v)}
        aria-label="Partner support chat"
        className="fixed right-4 bottom-20 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-[#252A34] text-[#CBD5E1] shadow-2xl transition hover:bg-[#0075FF] hover:text-white lg:right-5 lg:bottom-5 lg:rounded-2xl"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      {supportOpen && (
        <div className="fixed right-4 bottom-36 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-[#171B22] p-4 shadow-2xl lg:right-5 lg:bottom-20">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-white">Partner Support 24/7</p>
            <button type="button" onClick={() => setSupportOpen(false)} className="text-[#8E96A4] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#9AA3B2]">
            Need custom RevShare (up to 60%), VIP CPA rates, or payout assistance? Message your dedicated 1WIN TZ manager:
          </p>
          <div className="mt-3 space-y-2 text-xs">
            <div className="rounded-xl bg-[#252A34] px-3 py-2 font-semibold text-white">
              Telegram: <span className="text-[#60A5FA]">@1wintz_partners</span>
            </div>
            <div className="rounded-xl bg-[#252A34] px-3 py-2 font-semibold text-white">
              Email: <span className="text-[#60A5FA]">partners@1wintz.co.tz</span>
            </div>
          </div>
        </div>
      )}

      {/* CREATE LINK / CREATE PROMO CODE MODAL */}
      {createModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setCreateModalMode(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#161920] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {createModalMode === "link" ? "Create link" : "Create promo code"}
              </h3>
              <button type="button" onClick={() => setCreateModalMode(null)} className="text-[#8E96A4] hover:text-white">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleCreateLink} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#8E96A4]">
                  {createModalMode === "link" ? "Link name" : "Campaign label"}
                </label>
                <input
                  type="text"
                  required={createModalMode === "link"}
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder={createModalMode === "link" ? "e.g. masterpes" : "e.g. Telegram VIP"}
                  className="w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 py-2.5 text-xs text-white placeholder-[#6B7280] outline-none focus:border-[#0075FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#8E96A4]">Landing page</label>
                <select
                  value={targetPath}
                  onChange={(e) => setTargetPath(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#0075FF]"
                >
                  <option value="/" className="bg-[#171B22]">Main (Homepage)</option>
                  <option value="/football" className="bg-[#171B22]">Football Sportsbook</option>
                  <option value="/live" className="bg-[#171B22]">Live Matches</option>
                  <option value="/casino" className="bg-[#171B22]">1WIN TZ Games</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#8E96A4]">
                  Promo code {createModalMode === "link" && "(optional)"}
                </label>
                <input
                  type="text"
                  required={createModalMode === "promo"}
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="e.g. VIP2026"
                  className="w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 py-2.5 font-mono text-xs text-white placeholder-[#6B7280] outline-none focus:border-[#0075FF]"
                />
              </div>

              {linkError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {linkError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingLink}
                className="w-full rounded-xl bg-[#0075FF] py-3 text-xs font-bold text-white transition hover:bg-[#1E88FF] disabled:opacity-60"
              >
                {creatingLink ? "Creating..." : createModalMode === "link" ? "Create link" : "Create promo code"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* YEAR IN REVIEW MODAL */}
      {yearReviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setYearReviewOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171B22] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#F5C418]" />
                <h3 className="text-lg font-bold text-white">Year in review</h3>
              </div>
              <button type="button" onClick={() => setYearReviewOpen(false)} className="text-[#8E96A4] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#0075FF] p-4">
                <p className="text-[11px] text-blue-100">Total Income</p>
                <p className="mt-1 text-xl font-bold text-white">{formatUSD(incomeUsd)}</p>
              </div>
              <div className="rounded-xl bg-[#252A34] p-4">
                <p className="text-[11px] text-[#9AA3B2]">Total Clicks</p>
                <p className="mt-1 text-xl font-bold text-white">{dash.stats.totalClicks}</p>
              </div>
              <div className="rounded-xl bg-[#252A34] p-4">
                <p className="text-[11px] text-[#9AA3B2]">Registrations</p>
                <p className="mt-1 text-xl font-bold text-white">{dash.stats.totalRegistrations}</p>
              </div>
              <div className="rounded-xl bg-[#252A34] p-4">
                <p className="text-[11px] text-[#9AA3B2]">First Deposits</p>
                <p className="mt-1 text-xl font-bold text-white">{dash.stats.totalFtds}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE ANALYTICS FILTERS SHEET */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/65 lg:hidden"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-white/10 bg-[#171B22] p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Analytics Filters</h3>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-lg p-1 text-[#8E96A4] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#8E96A4]">Period</label>
                <select
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 text-white outline-none focus:border-[#0075FF]"
                >
                  <option value="all">All time</option>
                  <option value="30d">Last 30 days</option>
                  <option value="7d">Last 7 days</option>
                  <option value="today">Today</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#8E96A4]">Links</label>
                <select
                  value={selectedLinkId}
                  onChange={(e) => setSelectedLinkId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 text-white outline-none focus:border-[#0075FF]"
                >
                  <option value="all">All links</option>
                  {dash.links.map((l) => (
                    <option key={l.id} value={String(l.id)}>{l.campaignName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#8E96A4]">Promo codes</label>
                <select
                  value={selectedPromo}
                  onChange={(e) => setSelectedPromo(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 text-white outline-none focus:border-[#0075FF]"
                >
                  <option value="all">All promo codes</option>
                  {dash.links.filter((l) => l.promoCode).map((l) => (
                    <option key={l.id} value={l.promoCode || ""}>{l.promoCode}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#8E96A4]">Countries</label>
                <select
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#1D212A] px-3.5 text-white outline-none focus:border-[#0075FF]"
                >
                  <option value="all">All countries</option>
                  <option value="TZ">Tanzania</option>
                  <option value="KE">Kenya</option>
                  <option value="UG">Uganda</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  setMobileFiltersOpen(false);
                }}
                className="h-11 flex-1 rounded-xl border border-white/10 bg-[#252A34] text-xs font-bold text-[#CBD5E1]"
              >
                Reset filters
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="h-11 flex-1 rounded-xl bg-[#0075FF] text-xs font-bold text-white"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN EXPANDED CHART MODAL */}
      {chartExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
          onClick={() => setChartExpanded(false)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-white/10 bg-[#12151B] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Analytics</h3>
                <p className="text-[11px] text-[#8E96A4] tabular-nums">{periodRangeLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setChartExpanded(false)}
                className="rounded-lg p-1.5 text-[#8E96A4] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
                className="h-[300px] w-full min-w-[600px]"
              >
                {chartGeom.leftTicks.map((tick, i) => {
                  const y = chartGeom.yCount(tick);
                  const rightVal = chartGeom.rightTicks[i] ?? 0;
                  return (
                    <g key={i}>
                      <line
                        x1={chartGeom.padL}
                        y1={y}
                        x2={chartGeom.W - chartGeom.padR}
                        y2={y}
                        stroke={isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.06)"}
                        strokeWidth="1"
                      />
                      <text x={chartGeom.padL - 10} y={y + 4} textAnchor="end" fill="#6B7280" fontSize="10.5">
                        {tick}
                      </text>
                      <text x={chartGeom.W - chartGeom.padR + 10} y={y + 4} textAnchor="start" fill="#6B7280" fontSize="10.5">
                        {rightVal < 0 ? `-$${Math.abs(rightVal)}` : `$${rightVal}`}
                      </text>
                    </g>
                  );
                })}
                {chartPoints.map((pt, idx) => {
                  const showLabel = chartPoints.length <= 12 || idx % 2 === 0 || idx === chartPoints.length - 1;
                  if (!showLabel) return null;
                  return (
                    <text key={pt.dateKey} x={chartGeom.xFor(idx)} y={chartGeom.H - 10} textAnchor="middle" fill="#6B7280" fontSize="10">
                      {pt.label}
                    </text>
                  );
                })}
                {chartGeom.paths.map((series) =>
                  visibleSeries[series.key] ? (
                    <path
                      key={series.key}
                      d={series.d}
                      fill="none"
                      stroke={series.color}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null
                )}
              </svg>
            </div>
          </div>
        </div>
      )}

      {/* CONTACTS MODAL (Exact Screenshot 3!) */}
      <PartnerContactsModal
        open={contactsModalOpen}
        onClose={() => setContactsModalOpen(false)}
        onOpenChat={() => setSupportOpen(true)}
      />

      {/* RATE THE MANAGER MODAL (Exact Screenshot 2!) */}
      <PartnerRateManagerModal open={rateModalOpen} onClose={() => setRateModalOpen(false)} />
    </div>
  );
}
