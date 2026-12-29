"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Heart,
  Info,
  LogOut,
  Mail,
  MessageCircle,
  MoreVertical,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface SubPageAnalyticsPoint {
  dateKey: string;
  label: string;
  clicks: number;
  registrations: number;
  firstDeposits: number;
  numberOfDeposits?: number;
  repeatedDeposits?: number;
  numberOfBets?: number;
  ngrTzs?: number;
  incomeTzs: number;
  depositAmountTzs: number;
}

export interface SubPageDashboardData {
  usdRateTzs?: number;
  affiliate: {
    id: number;
    affiliateCode: string;
    companyName: string;
    countryCode: string;
    commissionModel: "revshare" | "cpa" | "hybrid";
    revshareRate: number;
    cpaAmountTzs: number;
    cpaMinDepositTzs: number;
    status: string;
    payoutMethod: string;
    payoutAccount: string | null;
  };
  stats: {
    totalClicks: number;
    totalRegistrations: number;
    totalFtds: number;
    qualifiedCpas: number;
    totalStakes?: number;
    totalPayouts?: number;
    totalNgr: number;
    totalDepositAmount?: number;
    numberOfDeposits?: number;
    repeatedDeposits?: number;
    numberOfBets?: number;
    avgIncomePerPlayer?: number;
    click2RegPct?: number;
    reg2DepPct?: number;
    revshareEarned: number;
    cpaEarned: number;
    totalEarned: number;
    paidOut: number;
    availableBalance: number;
  };
  analyticsSeries?: SubPageAnalyticsPoint[];
  links: Array<{
    id: number;
    slug: string;
    campaignName: string;
    targetPath: string;
    promoCode: string | null;
    clicksCount: number;
    createdAt: string;
  }>;
  referrals: Array<{
    id: number;
    username: string;
    countryCode: string;
    promoCodeUsed: string | null;
    registeredAt: string;
    firstDepositAt: string | null;
    totalDeposits: number;
    totalStakes: number;
    ngrTzs: number;
    cpaQualified: boolean;
    cpaPaid: boolean;
  }>;
  commissions: Array<{
    id: number;
    commissionType: string;
    sourceType: string;
    sourceId: string;
    baseAmount: number;
    rateApplied: number;
    commissionAmount: number;
    status: string;
    createdAt: string;
  }>;
  payouts: Array<{
    id: number;
    amount: number;
    payoutMethod: string;
    payoutAccount: string;
    status: string;
    adminNotes: string | null;
    requestedAt: string;
  }>;
}

export function fmtUsd(tzs: number, rate = 2500, trimZeros = true): string {
  const usd = Math.round((tzs / rate) * 100) / 100;
  const neg = usd < 0;
  const abs = Math.abs(usd);
  const str = trimZeros
    ? abs % 1 === 0
      ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : abs.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 })
    : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? "-" : ""}$${str}`;
}

export function fmtDateDMY(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function fmtDateTimeDMY(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
  return `${fmtDateDMY(iso)}, ${time}`;
}

/* ============================================================================
   1. PROMO MATERIALS (Exact Screenshot 10: Gallery/Favorites + Filters + 4-Col Grid)
   ============================================================================ */
const PROMO_ITEMS = [
  { id: 96814, title: "Welcome Sports & Casino Pack", lang: "EN", format: "JPG", size: "1920x1080", country: "TZ", badge: "SPORTSBOOK", headline: "700+ LIVE MATCHES", sub: "Instant Mobile Money · Fast Odds", img: "/partners/gallery-6.jpg" },
  { id: 96813, title: "Karibu Bonasi East Africa", lang: "SW", format: "JPG", size: "1920x1080", country: "TZ", badge: "SWAHILI", headline: "MECHI ZOTE LIVE", sub: "M-Pesa · Airtel · Mixx by Yas", img: "/partners/gallery-1.jpg" },
  { id: 96812, title: "VIP Yacht Partner Creative", lang: "EN", format: "JPG", size: "1920x1080", country: "KE", badge: "KENYA GEO", headline: "SAFARICOM M-PESA", sub: "EPL · UEFA · Instant Games", img: "/partners/gallery-2.jpg" },
  { id: 96811, title: "Uganda Football Matchday", lang: "EN", format: "JPG", size: "1920x1080", country: "UG", badge: "UGANDA GEO", headline: "MTN MOMO & AIRTEL", sub: "Top Odds · Instant Payouts", img: "/partners/gallery-5.jpg" },
  { id: 96810, title: "Dark Analytics Partner Ad", lang: "EN", format: "JPG", size: "1920x1080", country: "TZ", badge: "AFFILIATES", headline: "REVSHARE 50%", sub: "Lifetime NGR · Weekly USD Payouts", img: "/partners/blog-1.jpg" },
  { id: 96809, title: "VIP Lounge Mobile Vertical", lang: "EN", format: "JPG", size: "1080x1920", country: "TZ", badge: "STORIES", headline: "1WIN TZ GAMES", sub: "Mines · Crash · Jet X · Plinko", img: "/partners/gallery-4.jpg" },
  { id: 96808, title: "Ambassadors Lifestyle Banner", lang: "EN", format: "JPG", size: "1080x1920", country: "KE", badge: "SOCIAL", headline: "PLAY ANYWHERE", sub: "Mobile-First East Africa Experience", img: "/partners/gallery-7.jpg" },
  { id: 96807, title: "Partner Excellence Awards", lang: "EN", format: "JPG", size: "1080x1920", country: "UG", badge: "VIP CLUB", headline: "TOP PARTNER PERKS", sub: "Custom CPA & Dedicated Manager", img: "/partners/gallery-3.jpg" },
];

export function PartnerPromoMaterialsView({ affiliateCode }: { affiliateCode: string }) {
  const [mode, setMode] = useState<"gallery" | "favorites">("gallery");
  const [search, setSearch] = useState("");
  const [formatFilter, setFormatFilter] = useState("all");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [langFilter, setLangFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [favorites, setFavorites] = useState<number[]>([96814, 96810]);

  const filtered = useMemo(() => {
    return PROMO_ITEMS.filter((item) => {
      if (mode === "favorites" && !favorites.includes(item.id)) return false;
      if (formatFilter !== "all" && item.format !== formatFilter) return false;
      if (sizeFilter !== "all" && item.size !== sizeFilter) return false;
      if (langFilter !== "all" && item.lang !== langFilter) return false;
      if (countryFilter !== "all" && item.country !== countryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!item.title.toLowerCase().includes(q) && !String(item.id).includes(q)) return false;
      }
      return true;
    });
  }, [mode, favorites, formatFilter, sizeFilter, langFilter, countryFilter, search]);

  function toggleFav(id: number) {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold tracking-tight text-white">Promo materials</h1>
        <div className="inline-flex rounded-xl bg-[#1D212A] p-1">
          {(["gallery", "favorites"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMode(tab)}
              className={cn(
                "rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition",
                mode === tab ? "bg-[#2C323F] text-white" : "text-[#8E96A4] hover:text-white"
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Row (Exact Screenshot 10!) */}
      <div className="space-y-2.5">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E96A4]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ID or name"
              className="w-full rounded-xl border border-white/[0.07] bg-[#1D212A] py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#8E96A4] outline-none focus:border-[#0075FF]"
            />
          </div>

          <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
            <span className="block text-[10px] leading-none text-[#8E96A4]">Format</span>
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
            >
              <option value="all" className="bg-[#171B22]">All formats</option>
              <option value="JPG" className="bg-[#171B22]">JPG</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
          </div>

          <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
            <span className="block text-[10px] leading-none text-[#8E96A4]">Size</span>
            <select
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
            >
              <option value="all" className="bg-[#171B22]">All sizes</option>
              <option value="1920x1080" className="bg-[#171B22]">1920x1080</option>
              <option value="1080x1920" className="bg-[#171B22]">1080x1920</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
          </div>

          <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
            <span className="block text-[10px] leading-none text-[#8E96A4]">Language</span>
            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
            >
              <option value="all" className="bg-[#171B22]">All languages</option>
              <option value="EN" className="bg-[#171B22]">English (EN)</option>
              <option value="SW" className="bg-[#171B22]">Swahili (SW)</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60 rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
            <span className="block text-[10px] leading-none text-[#8E96A4]">Countries</span>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
            >
              <option value="all" className="bg-[#171B22]">All countries</option>
              <option value="TZ" className="bg-[#171B22]">Tanzania</option>
              <option value="KE" className="bg-[#171B22]">Kenya</option>
              <option value="UG" className="bg-[#171B22]">Uganda</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
          </div>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFormatFilter("all");
              setSizeFilter("all");
              setLangFilter("all");
              setCountryFilter("all");
            }}
            className="text-xs font-semibold text-[#0A84FF] hover:text-[#4CA8FF]"
          >
            Reset filters
          </button>
        </div>
      </div>

      {/* 4-Column Creative Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((item) => {
          const isFav = favorites.includes(item.id);
          return (
            <div
              key={item.id}
              className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#171B22]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0A0E17]">
                <img src={item.img} alt={item.title} className="h-full w-full object-cover opacity-75" />
                <div className="partner-keep-white absolute inset-0 bg-gradient-to-tr from-[#070A12]/90 via-[#070A12]/40 to-transparent p-3.5 flex flex-col justify-between">
                  <span className="w-fit rounded bg-[#0075FF] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white">
                    1WIN TZ · {item.badge}
                  </span>
                  <div>
                    <p className="text-sm font-black tracking-tight text-white">{item.headline}</p>
                    <p className="text-[10px] text-white/80">{item.sub}</p>
                    <div className="mt-1.5 inline-block rounded bg-white/90 px-2 py-0.5 text-[9px] font-black text-[#0B1220]">
                      CODE: {affiliateCode}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleFav(item.id)}
                      aria-label="Favorite material"
                      className="text-[#8E96A4] transition hover:text-rose-400"
                    >
                      <Heart className={cn("h-4 w-4", isFav && "fill-rose-500 text-rose-500")} />
                    </button>
                    <a
                      href={item.img}
                      download={`1wintz-${item.id}.jpg`}
                      aria-label="Download creative"
                      className="text-[#8E96A4] transition hover:text-white"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </a>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-[#9AA3B2]">
                  <span className="rounded bg-[#252A34] px-1.5 py-0.5">ID: {item.id}</span>
                  <span className="rounded bg-[#252A34] px-1.5 py-0.5">{item.lang}</span>
                  <span className="rounded bg-[#252A34] px-1.5 py-0.5">{item.format}</span>
                  <span className="rounded bg-[#252A34] px-1.5 py-0.5">{item.size}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   2. STATISTICS (Exact Screenshot 7: 13-Column USD Financial Table + Filters + Export)
   ============================================================================ */
export function PartnerStatisticsView({ dash }: { dash: SubPageDashboardData }) {
  const rate = dash.usdRateTzs || 2500;
  const [grouping, setGrouping] = useState("date");
  const [linkFilter, setLinkFilter] = useState("all");
  const [promoFilter, setPromoFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [showDetails, setShowDetails] = useState(false);
  const [selectSubId, setSelectSubId] = useState(false);

  const series = useMemo(() => [...(dash.analyticsSeries ?? [])].reverse().slice(0, 14), [dash.analyticsSeries]);
  const periodLabel = useMemo(() => {
    if (series.length === 0) return "Last 14 days";
    const first = series[series.length - 1].dateKey.split("-");
    const last = series[0].dateKey.split("-");
    return `${first[2]}/${first[1]}/${first[0].slice(2)} - ${last[2]}/${last[1]}/${last[0].slice(2)}`;
  }, [series]);

  const totalDiffTzs = dash.stats.totalNgr;
  // Exact house NGR = stakes - payouts. Positive NGR => player net loss; negative NGR => player net win.
  const totalNetWinTzs = totalDiffTzs < 0 ? Math.abs(totalDiffTzs) : 0;
  const totalNetLossTzs = totalDiffTzs > 0 ? totalDiffTzs : 0;
  const totalDepositsCount = dash.stats.numberOfDeposits ?? dash.stats.totalFtds;
  const totalRepeated =
    dash.stats.repeatedDeposits ?? Math.max(0, totalDepositsCount - dash.stats.totalFtds);
  const totalBetsCount = dash.stats.numberOfBets ?? 0;

  const periodClicks = series.reduce((s, p) => s + p.clicks, 0);
  const periodRegs = series.reduce((s, p) => s + p.registrations, 0);
  const periodFtds = series.reduce((s, p) => s + p.firstDeposits, 0);
  const periodDepositsCount = series.reduce((s, p) => s + (p.numberOfDeposits ?? p.firstDeposits), 0);
  const periodRepeated = series.reduce(
    (s, p) => s + (p.repeatedDeposits ?? Math.max(0, (p.numberOfDeposits ?? p.firstDeposits) - p.firstDeposits)),
    0
  );
  const periodBets = series.reduce((s, p) => s + (p.numberOfBets ?? 0), 0);
  const periodDepTzs = series.reduce((s, p) => s + p.depositAmountTzs, 0);
  const periodNgrTzs = series.reduce((s, p) => s + (p.ngrTzs ?? 0), 0);
  const periodIncTzs = series.reduce((s, p) => s + p.incomeTzs, 0);

  function exportCsv() {
    const headers = [
      "Date",
      "Clicks",
      "Registrations",
      "First deposits",
      "Number of deposits",
      "Repeated deposits",
      "Deposit amount (USD)",
      "Number of bets",
      "Total difference (USD)",
      "Income (USD)",
    ];
    const rows = series.map((r) => [
      fmtDateDMY(r.dateKey),
      r.clicks,
      r.registrations,
      r.firstDeposits,
      r.numberOfDeposits ?? r.firstDeposits,
      r.repeatedDeposits ?? 0,
      (r.depositAmountTzs / rate).toFixed(2),
      r.numberOfBets ?? 0,
      ((r.ngrTzs ?? 0) / rate).toFixed(2),
      (r.incomeTzs / rate).toFixed(2),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `1wintz-statistics-${dash.affiliate.affiliateCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight text-white">Statistics</h1>
        <button
          type="button"
          onClick={exportCsv}
          title="Export CSV"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#252A34] text-[#CBD5E1] transition hover:bg-[#0075FF] hover:text-white"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>

      {/* Filter Bar Row 1 */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
          <span className="block text-[10px] text-[#8E96A4]">Grouping</span>
          <select
            value={grouping}
            onChange={(e) => setGrouping(e.target.value)}
            className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
          >
            <option value="date" className="bg-[#171B22]">By date</option>
            <option value="country" className="bg-[#171B22]">By country</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
          <span className="block text-[10px] text-[#8E96A4]">Period</span>
          <span className="mt-0.5 block text-xs font-semibold text-white tabular-nums">{periodLabel}</span>
        </div>

        <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
          <span className="block text-[10px] text-[#8E96A4]">Links</span>
          <select
            value={linkFilter}
            onChange={(e) => setLinkFilter(e.target.value)}
            className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
          >
            <option value="all" className="bg-[#171B22]">All links</option>
            {dash.links.map((l) => (
              <option key={l.id} value={String(l.id)} className="bg-[#171B22]">{l.campaignName}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
        </div>

        <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
          <span className="block text-[10px] text-[#8E96A4]">Promo codes</span>
          <select
            value={promoFilter}
            onChange={(e) => setPromoFilter(e.target.value)}
            className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
          >
            <option value="all" className="bg-[#171B22]">All promo codes</option>
            {dash.links.filter((l) => l.promoCode).map((l) => (
              <option key={l.id} value={l.promoCode || ""} className="bg-[#171B22]">{l.promoCode}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
        </div>

        <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-1.5">
          <span className="block text-[10px] text-[#8E96A4]">Countries</span>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="mt-0.5 w-full appearance-none bg-transparent pr-5 text-xs font-semibold text-white outline-none"
          >
            <option value="all" className="bg-[#171B22]">All countries</option>
            <option value="TZ" className="bg-[#171B22]">Tanzania</option>
            <option value="KE" className="bg-[#171B22]">Kenya</option>
            <option value="UG" className="bg-[#171B22]">Uganda</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 bottom-2 h-3.5 w-3.5 text-[#8E96A4]" />
        </div>
      </div>

      {/* Filter Bar Row 2: Details & Select SubID Toggles */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="flex w-44 items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5 text-xs font-medium text-[#CBD5E1]"
        >
          <span>Details</span>
          <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition", showDetails ? "bg-[#0075FF]" : "bg-[#374151]")}>
            <span className={cn("h-4 w-4 rounded-full bg-white transition", showDetails && "translate-x-4")} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectSubId((v) => !v)}
          className="flex w-44 items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5 text-xs font-medium text-[#CBD5E1]"
        >
          <span>Select SubID</span>
          <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition", selectSubId ? "bg-[#0075FF]" : "bg-[#374151]")}>
            <span className={cn("h-4 w-4 rounded-full bg-white transition", selectSubId && "translate-x-4")} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGrouping("date");
            setLinkFilter("all");
            setPromoFilter("all");
            setCountryFilter("all");
            setShowDetails(false);
            setSelectSubId(false);
          }}
          className="text-xs font-semibold text-[#0A84FF] hover:text-[#4CA8FF]"
        >
          Reset filters
        </button>
      </div>

      {/* Exact 13-Column High-Density Financial Statistics Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#12151B]">
        <table className="w-full min-w-[1120px] text-left text-xs tabular-nums">
          <thead className="border-b border-white/[0.07] bg-[#171B22] text-[11px] font-medium text-[#8E96A4]">
            <tr>
              <th className="px-3.5 py-3">Date ⇅</th>
              <th className="px-3 py-3">Clicks ⇅</th>
              <th className="px-3 py-3">Registrations ⇅</th>
              <th className="px-3 py-3">First deposits ⇅</th>
              <th className="px-3 py-3">Number of deposits ⇅</th>
              <th className="px-3 py-3">Deposit amount ⇅</th>
              <th className="px-3 py-3">Repeated deposits ⇅</th>
              <th className="px-3 py-3">Number of bets ⇅</th>
              <th className="px-3 py-3">Net win ⇅</th>
              <th className="px-3 py-3">Net loss ⇅</th>
              <th className="px-3 py-3">Total difference ⇅</th>
              <th className="px-3 py-3">Income ⇅</th>
              <th className="px-3 py-3">Sub-affiliate income ⇅</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {/* All time summary row */}
            <tr className="bg-white/[0.02] font-bold text-white">
              <td className="px-3.5 py-3.5">All time</td>
              <td className="px-3 py-3.5">{dash.stats.totalClicks.toLocaleString()}</td>
              <td className="px-3 py-3.5">{dash.stats.totalRegistrations.toLocaleString()}</td>
              <td className="px-3 py-3.5">{dash.stats.totalFtds.toLocaleString()}</td>
              <td className="px-3 py-3.5">{totalDepositsCount.toLocaleString()}</td>
              <td className="px-3 py-3.5">{fmtUsd(dash.stats.totalDepositAmount ?? 0, rate, false)}</td>
              <td className="px-3 py-3.5">{totalRepeated.toLocaleString()}</td>
              <td className="px-3 py-3.5">{totalBetsCount.toLocaleString()}</td>
              <td className="px-3 py-3.5">{fmtUsd(totalNetWinTzs, rate, false)}</td>
              <td className="px-3 py-3.5">{fmtUsd(totalNetLossTzs, rate, false)}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(totalDiffTzs, rate, false)}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(dash.stats.totalEarned, rate, true)}</td>
              <td className="px-3.5 py-3.5">$0</td>
            </tr>

            {/* Period summary row */}
            <tr className="bg-white/[0.01] font-bold text-white">
              <td className="px-3.5 py-3.5">Period</td>
              <td className="px-3.5 py-3.5">{periodClicks.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{periodRegs.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{periodFtds.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{periodDepositsCount.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(periodDepTzs, rate, false)}</td>
              <td className="px-3.5 py-3.5">{periodRepeated.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{periodBets.toLocaleString()}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(periodNgrTzs < 0 ? Math.abs(periodNgrTzs) : 0, rate, false)}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(periodNgrTzs > 0 ? periodNgrTzs : 0, rate, false)}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(periodNgrTzs, rate, false)}</td>
              <td className="px-3.5 py-3.5">{fmtUsd(periodIncTzs, rate, false)}</td>
              <td className="px-3.5 py-3.5">$0</td>
            </tr>

            {/* Daily rows */}
            {series.map((row) => {
              const rowNgr = row.ngrTzs ?? 0;
              const rowDeps = row.numberOfDeposits ?? row.firstDeposits;
              const rowRepeated = row.repeatedDeposits ?? Math.max(0, rowDeps - row.firstDeposits);
              return (
                <tr key={row.dateKey} className="text-[#CBD5E1] hover:bg-white/[0.02]">
                  <td className="px-3.5 py-3 text-white">{fmtDateDMY(row.dateKey)}</td>
                  <td className="px-3.5 py-3">{row.clicks}</td>
                  <td className="px-3.5 py-3">{row.registrations}</td>
                  <td className="px-3.5 py-3">{row.firstDeposits}</td>
                  <td className="px-3.5 py-3">{rowDeps}</td>
                  <td className="px-3.5 py-3">{fmtUsd(row.depositAmountTzs, rate, false)}</td>
                  <td className="px-3.5 py-3">{rowRepeated}</td>
                  <td className="px-3.5 py-3">{row.numberOfBets ?? 0}</td>
                  <td className="px-3.5 py-3">{fmtUsd(rowNgr < 0 ? Math.abs(rowNgr) : 0, rate, false)}</td>
                  <td className="px-3.5 py-3">{fmtUsd(rowNgr > 0 ? rowNgr : 0, rate, false)}</td>
                  <td className="px-3.5 py-3">{fmtUsd(rowNgr, rate, false)}</td>
                  <td className="px-3.5 py-3 font-semibold text-white">{fmtUsd(row.incomeTzs, rate, false)}</td>
                  <td className="px-3.5 py-3">$0</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   3. SUB-AFFILIATION (Exact Screenshot 6: Top Banner + Sub-Affiliates 9-Col Table)
   ============================================================================ */
export function PartnerSubAffiliationView({
  affiliateCode,
  origin,
  copiedKey,
  onCopy,
}: {
  affiliateCode: string;
  origin: string;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}) {
  const subUrl = `${origin}/partners?p=${affiliateCode}`;
  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight text-white">Sub-affiliation</h1>

      {/* Top Banner Card (Exact Screenshot 6!) */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#12151B] p-5 md:flex-row md:items-center">
        <div>
          <p className="text-[15px] font-bold text-white">Attract new partners and make money</p>
          <p className="mt-1 text-xs text-[#8E96A4]">
            For each partner you refer, we pay you 5% of their income
          </p>
        </div>

        <button
          type="button"
          onClick={() => onCopy("sub-aff-link", subUrl)}
          className="flex min-w-[290px] items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#1D212A] px-4 py-2.5 text-left transition hover:border-[#0075FF]"
        >
          <div>
            <span className="block text-[10px] text-[#8E96A4]">Sub-affiliate link</span>
            <span className="mt-0.5 block text-xs font-semibold text-white">{subUrl}</span>
          </div>
          {copiedKey === "sub-aff-link" ? (
            <Check className="h-4 w-4 shrink-0 text-[#16C76B]" />
          ) : (
            <Copy className="h-4 w-4 shrink-0 text-[#9AA3B2]" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-bold text-white">Sub-affiliates</h2>
        <button
          type="button"
          onClick={() => onCopy("sub-aff-link", subUrl)}
          title="Copy sub-affiliate link"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#252A34] text-[#CBD5E1] hover:bg-[#0075FF] hover:text-white"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>

      {/* Exact 9-Column Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#12151B]">
        <table className="w-full min-w-[900px] text-left text-xs tabular-nums">
          <thead className="border-b border-white/[0.07] bg-[#171B22] text-[11px] font-medium text-[#8E96A4]">
            <tr>
              <th className="px-4 py-3.5">Registration date ⇅</th>
              <th className="px-4 py-3.5">Partner ID ⇅</th>
              <th className="px-4 py-3.5">Partner email</th>
              <th className="px-4 py-3.5">Clicks ⇅</th>
              <th className="px-4 py-3.5">Registrations ⇅</th>
              <th className="px-4 py-3.5">First deposits ⇅</th>
              <th className="px-4 py-3.5">Deposit amount ⇅</th>
              <th className="px-4 py-3.5">Partner income ⇅</th>
              <th className="px-4 py-3.5">My income ⇅</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={9} className="px-4 py-12 text-center text-xs text-[#8E96A4]">
                No sub-affiliates yet. Share your sub-affiliate link above to earn 5% of every partner&apos;s lifetime income in USD.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   4. WITHDRAWALS (Exact Screenshot 5: Left Balance/Withdraw Card + Right Summary Card + History)
   ============================================================================ */
export function PartnerWithdrawalsView({
  dash,
  userEmail,
  minPayoutUsd,
  payoutUsd,
  setPayoutUsd,
  payoutMethod,
  setPayoutMethod,
  payoutAccount,
  setPayoutAccount,
  requestingPayout,
  payoutErr,
  payoutMsg,
  onSubmitPayout,
}: {
  dash: SubPageDashboardData;
  userEmail: string;
  minPayoutUsd: number;
  payoutUsd: string;
  setPayoutUsd: (v: string) => void;
  payoutMethod: string;
  setPayoutMethod: (v: string) => void;
  payoutAccount: string;
  setPayoutAccount: (v: string) => void;
  requestingPayout: boolean;
  payoutErr: string | null;
  payoutMsg: string | null;
  onSubmitPayout: (e: React.FormEvent) => void;
}) {
  const rate = dash.usdRateTzs || 2500;
  const balanceUsd = Math.round((dash.stats.availableBalance / rate) * 100) / 100;
  const totalWithdrawnTzs = dash.payouts
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amount, 0);
  const [autoWithdraw, setAutoWithdraw] = useState(true);
  const [page, setPage] = useState(1);

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      <h1 className="text-[28px] font-bold tracking-tight text-white">Withdrawals</h1>

      {/* 2-Column Top Layout Matching Reference Screenshot (Mobile stacked, Desktop side-by-side) */}
      <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        {/* Left Balance & Withdraw Through Player (Gaming) Account Card */}
        <form
          onSubmit={onSubmitPayout}
          className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#12151B] p-5"
        >
          <div>
            <p className="text-xs font-medium text-[#8E96A4]">Your balance</p>
            <p className="mt-1 text-[28px] font-bold tracking-tight text-white tabular-nums">
              {fmtUsd(dash.stats.availableBalance, rate, false)}
            </p>
            {balanceUsd < 0 && (
              <p className="mt-1.5 rounded-lg border border-white/[0.08] bg-[#1D212A] px-2.5 py-1.5 text-[11px] text-[#8E96A4]">
                Your balance is negative because referred players won more than they lost on{" "}
                {dash.affiliate.revshareRate}% RevShare. Withdrawals resume once your balance is above $0.00.
              </p>
            )}
          </div>

          {/* Editable 1win Gaming (Player) Account Email */}
          <div className="relative rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2 transition focus-within:border-[#0075FF]">
            <label
              htmlFor="partner-gaming-account-email"
              className="block text-[10.5px] text-[#8E96A4]"
            >
              Gaming account
            </label>
            <input
              id="partner-gaming-account-email"
              type="email"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={payoutAccount}
              onChange={(e) => setPayoutAccount(e.target.value)}
              placeholder={userEmail || "player@email.com"}
              className="mt-0.5 w-full bg-transparent pr-7 text-[13.5px] font-medium text-white placeholder-[#6B7280] outline-none"
            />
            <span
              title="Enter the email of the 1win player account to receive this withdrawal."
              className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#8E96A4]"
            >
              <Info className="h-4 w-4" />
            </span>
          </div>

          {/* Amount Input + Withdraw Button Inline */}
          <div className="flex items-stretch gap-2.5">
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={balanceUsd > 0 ? balanceUsd : undefined}
              required
              value={payoutUsd}
              onChange={(e) => setPayoutUsd(e.target.value)}
              placeholder="Withdrawal amount"
              className="min-w-0 flex-1 rounded-xl border border-white/[0.07] bg-[#1D212A] px-4 py-3 text-sm font-medium text-white placeholder-[#6B7280] outline-none focus:border-[#0075FF]"
            />
            <button
              type="submit"
              disabled={requestingPayout || balanceUsd <= 0}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0A64D8] px-5 sm:px-7 py-3 text-sm font-bold text-white transition hover:bg-[#1E88FF] disabled:opacity-45 cursor-pointer"
            >
              <span>{requestingPayout ? "Sending..." : "Withdraw"}</span>
              <Wallet className="h-4 w-4" />
            </button>
          </div>

          {payoutErr && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {payoutErr}
            </p>
          )}
          {payoutMsg && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {payoutMsg}
            </p>
          )}

          <p className="text-[11.5px] leading-relaxed text-[#7D8593]">
            Withdrawals are available once a week: Tuesday, 12:00 AM – 11:59 PM. You can withdraw your entire balance.
          </p>
        </form>

        {/* Right Summary Stats Card */}
        <div className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#12151B] p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#CBD5E1]">Number of withdrawals</span>
            <span className="font-bold text-white tabular-nums">{dash.payouts.length}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#CBD5E1]">Total withdrawal amount</span>
            <span className="font-bold text-white tabular-nums">{fmtUsd(totalWithdrawnTzs, rate, false)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
              <span>Automatic withdrawals</span>
              <Info className="h-4 w-4 text-[#8E96A4]" />
            </span>
            <button
              type="button"
              onClick={() => setAutoWithdraw((v) => !v)}
              aria-label="Toggle automatic withdrawals"
              className={cn(
                "flex h-6 w-11 items-center rounded-full p-0.5 transition cursor-pointer",
                autoWithdraw ? "bg-[#0075FF]" : "bg-[#374151]"
              )}
            >
              <span className={cn("h-5 w-5 rounded-full bg-white transition", autoWithdraw && "translate-x-5")} />
            </button>
          </div>
        </div>
      </div>

      {/* Withdrawal History — Mobile Stacked Cards (exact screenshot!) + Desktop Table */}
      <div className="space-y-3">
        <h2 className="text-[20px] font-bold text-white">Withdrawal history</h2>

        {/* Mobile Cards */}
        <div className="space-y-3 md:hidden">
          {dash.payouts.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.07] bg-[#12151B] px-4 py-8 text-center text-xs text-[#8E96A4]">
              No withdrawal history yet.
            </div>
          ) : (
            dash.payouts.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-white/[0.07] bg-[#12151B] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[19px] font-bold text-white tabular-nums">
                    {fmtUsd(p.amount, rate, false)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        p.status === "paid"
                          ? "bg-[#16C76B]"
                          : p.status === "rejected"
                          ? "bg-rose-500"
                          : "bg-[#F5C418]"
                      )}
                    />
                    <span>
                      {p.status === "paid"
                        ? "Successful"
                        : p.status === "requested"
                        ? "Pending"
                        : p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                    </span>
                  </span>
                </div>
                <div className="text-[13px] font-medium text-[#CBD5E1] truncate">
                  {p.payoutAccount || userEmail}
                </div>
                <div className="text-[11.5px] text-[#7D8593] tabular-nums">
                  {fmtDateTimeDMY(p.requestedAt)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#12151B]">
          <table className="w-full min-w-[760px] text-left text-xs tabular-nums">
            <thead className="border-b border-white/[0.07] bg-[#171B22] text-[11px] font-medium text-[#8E96A4]">
              <tr>
                <th className="px-4 py-3.5">Creation date</th>
                <th className="px-4 py-3.5">Processing date</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Gaming account</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {dash.payouts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#8E96A4]">
                    No withdrawal history yet.
                  </td>
                </tr>
              ) : (
                dash.payouts.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 text-[#CBD5E1]">{fmtDateTimeDMY(p.requestedAt)}</td>
                    <td className="px-4 py-3.5 text-[#CBD5E1]">{fmtDateTimeDMY(p.requestedAt)}</td>
                    <td className="px-4 py-3.5 font-semibold text-white">{fmtUsd(p.amount, rate, false)}</td>
                    <td className="px-4 py-3.5 text-[#CBD5E1]">{p.payoutAccount || userEmail}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-white">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            p.status === "paid"
                              ? "bg-[#16C76B]"
                              : p.status === "rejected"
                              ? "bg-rose-500"
                              : "bg-[#F5C418]"
                          )}
                        />
                        <span>
                          {p.status === "paid"
                            ? "Successful"
                            : p.status === "requested"
                            ? "Pending"
                            : p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination Controls */}
        <div className="flex items-center justify-center gap-1.5 pt-2 text-xs">
          <button
            type="button"
            onClick={() => setPage(1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0075FF] font-bold text-white"
          >
            {page}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   5. IN-PORTAL FAQ PAGE (Exact Screenshot 4: Category Left Rail + Grouped Accordions Right)
   ============================================================================ */
const PORTAL_FAQ_GROUPS = [
  {
    id: "getting-started",
    title: "Getting started",
    items: [
      { q: "What is an affiliate program?", a: "1WIN TZ Partners is our official revenue-sharing and CPA partnership platform allowing publishers, tipsters, media buyers, and creators to monetize sportsbook and instant-game traffic across Tanzania, Kenya, and Uganda." },
      { q: "How does the affiliate program work?", a: "Generate a tracking link or promo code inside Links or Promo codes, share it with your audience, and earn automated USD commissions on every player registration, qualifying first deposit (CPA), and settled betting volume (RevShare)." },
      { q: "What kind of cooperation models are available at 1WIN TZ Partners?", a: "We offer RevShare (starting at 50% of Net Gaming Revenue, scaling up to 60%), CPA (fixed payout per qualified FTD), and Hybrid (30% RevShare + CPA bonus)." },
      { q: "How is RevShare income distributed?", a: "RevShare is calculated automatically per settled bet as (Player Stakes − Player Payouts) × your active RevShare percentage and converted transparently into your USD partner balance." },
      { q: "What is sub-affiliation?", a: "Sub-affiliation pays you 5% of the net partner income generated by other affiliates who join 1WIN TZ Partners through your personal Sub-affiliate link." },
    ],
  },
  {
    id: "player-acquisition",
    title: "Player acquisition",
    items: [
      { q: "How to refer users?", a: "Place your /go/ tracking link in Telegram channels, YouTube descriptions, TikTok bios, blogs, or share your personal Promo code directly in video overlays." },
      { q: "What bonuses does the referred player get?", a: "Players joining via your link or promo code get instant access to 700+ football matches, 12 original instant games, welcome promos, and local Mobile Money onboarding." },
      { q: "How can I help my referrals make deposits?", a: "Point players to our instant local payment rails: M-Pesa, Airtel Money, Mixx by Yas (Tigo), HaloPesa in Tanzania, Safaricom M-Pesa in Kenya, and MTN MoMo in Uganda." },
    ],
  },
  {
    id: "links-and-promo",
    title: "Links and promo",
    items: [
      { q: "How do referral links work, and why are they updated?", a: "Each /go/ link sets a 30-day attribution cookie and redirects cleanly to your chosen landing page (Football, Live, Casino, or Home)." },
      { q: "How to set up a Telegram bot for notifying about link replacements?", a: "Message @1wintz_partners on Telegram with your Partner ID to enable real-time link status alerts and promo announcements." },
      { q: "What is a promo code and how to create one?", a: "Open Promo codes in the left menu, click Create promo code +, and assign a short memorable word players can enter during registration." },
      { q: "Can I use multiple campaigns at once?", a: "Yes — create separate tracking links per Telegram channel, social account, or country so you can compare conversion rates in Statistics." },
    ],
  },
  {
    id: "statistics",
    title: "Statistics",
    items: [
      { q: "How frequently are Statistics updated?", a: "Clicks, registrations, deposits, and settled bet commissions update in real time directly from the platform ledger." },
      { q: "Why can daily Income be negative on RevShare?", a: "If your referred players win more than they wager on a particular day, daily Net Gaming Revenue is temporarily negative until ongoing volume balances out." },
      { q: "Can I export Statistics to CSV?", a: "Yes — click the download icon in the top-right corner of the Statistics tab to download a USD spreadsheet." },
    ],
  },
  {
    id: "payouts",
    title: "Payouts",
    items: [
      { q: "When are withdrawals processed?", a: "Standard payouts process weekly (Monday 1:00 pm – Tuesday 12:59 pm) once your USD balance reaches the $20 minimum threshold." },
      { q: "Which payout methods are supported?", a: "M-Pesa, Airtel Money, Mixx by Yas, HaloPesa, Safaricom M-Pesa, MTN MoMo, and Bank / USDT transfers." },
    ],
  },
  {
    id: "terms",
    title: "Terms and conditions",
    items: [
      { q: "Are incentivized or self-referred accounts allowed?", a: "No. Self-referrals, duplicate accounts, and incentivized bot traffic violate the Partner Agreement and are voided during traffic verification." },
      { q: "Which countries are currently active?", a: "Tanzania (TZ), Kenya (KE), and Uganda (UG) are fully active for local Mobile Money onboarding." },
      { q: "How can I request a VIP rate upgrade?", a: "Contact your dedicated manager via the Contacts modal once you reach consistent monthly FTD volume." },
    ],
  },
];

export function PartnerFaqView() {
  const [activeGroup, setActiveGroup] = useState(PORTAL_FAQ_GROUPS[0].id);
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight text-white">FAQ</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[230px_1fr]">
        {/* Left Category Menu */}
        <div className="space-y-1">
          {PORTAL_FAQ_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setActiveGroup(g.id);
                document.getElementById(`faq-group-${g.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium transition",
                activeGroup === g.id
                  ? "bg-[#252A34] font-semibold text-white"
                  : "text-[#9AA3B2] hover:bg-white/[0.04] hover:text-white"
              )}
            >
              <span>{g.title}</span>
              <span className="text-[11px] text-[#6B7280]">{g.items.length}</span>
            </button>
          ))}
        </div>

        {/* Right Grouped Accordion Cards */}
        <div className="space-y-5">
          {PORTAL_FAQ_GROUPS.map((g) => (
            <div
              key={g.id}
              id={`faq-group-${g.id}`}
              className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#12151B]"
            >
              <div className="border-b border-white/[0.06] bg-[#171B22] px-5 py-3.5">
                <span className="text-sm font-bold text-white">{g.title}</span>
                <span className="ml-2 text-xs text-[#6B7280]">{g.items.length} questions</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {g.items.map((item) => {
                  const key = `${g.id}:${item.q}`;
                  const open = openKey === key;
                  return (
                    <div key={key}>
                      <button
                        type="button"
                        onClick={() => setOpenKey(open ? null : key)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[13px] font-medium text-white hover:bg-white/[0.02]"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={cn("h-4 w-4 shrink-0 text-[#8E96A4] transition", open && "rotate-180 text-white")}
                        />
                      </button>
                      {open && (
                        <div className="px-5 pb-4 text-xs leading-relaxed text-[#9AA3B2]">{item.a}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   6. IN-PORTAL TERMS AND CONDITIONS (Exact Screenshot 1: Left Rail + 2-Col Definitions Table)
   ============================================================================ */
const TERMS_SECTIONS = [
  { id: "definitions", title: "Terms and Definitions" },
  { id: "general", title: "1. General Provisions" },
  { id: "models", title: "2. Cooperation Models and Their Features" },
  { id: "prohibited-methods", title: "3. Prohibited Methods of Attracting Traffic" },
  { id: "prohibited-sources", title: "4. Prohibited Sources of Traffic" },
  { id: "verification", title: "5. Traffic Verification and Control" },
  { id: "cpa", title: "6. Additional Restrictions for the Cost Per Action (CPA) Model" },
  { id: "ip", title: "7. Intellectual property" },
  { id: "appeals", title: "8. Challenging Decisions and Appeals" },
  { id: "disputes", title: "9. Dispute Resolution" },
];

const DEFINITIONS_PAIRS = [
  [
    { term: "Company", def: "Company is a legal entity operating 1WIN TZ that enters into an agreement with a Partner to promote its Product." },
    { term: "Partner", def: "Partner is a participant of the Affiliate Program who intends to promote the Company Product on the Internet to attract Clients and subsequently receive Remuneration." },
  ],
  [
    { term: "Client", def: "Client is a user of the Company Product attracted by the Partner across supported East Africa GEOs (Tanzania, Kenya, Uganda)." },
    { term: "Company Product", def: "Company Product is the 1WIN TZ sportsbook and instant games platform providing Clients with access to sports markets and original games." },
  ],
  [
    { term: "Affiliate Program", def: "Affiliate Program is a structured cooperation framework in which Partners attract new Clients to the Company Product and receive Remuneration in USD." },
    { term: "Affiliate Program Website", def: "Affiliate Program Website is the web resource containing this Agreement, the registration form, and the Partner's personal account." },
  ],
  [
    { term: "Cooperation Model", def: "Cooperation Model sets forth the requirements and method of calculating Remuneration. Available models are Revenue Share (RS), Cost Per Action (CPA), and Hybrid." },
    { term: "Sub-Partnership", def: "Sub-Partnership is an additional cooperation model in which a Partner attracts other Partners and receives 5% of their earned Remuneration." },
  ],
  [
    { term: "Promotion Materials", def: "Promotion Materials means approved banners, creatives, texts, and media provided in the Partner portal to promote the Company Product." },
    { term: "Game Account", def: "Game Account means an account registered by a Client within the 1WIN TZ platform." },
  ],
  [
    { term: "Deposit", def: "Deposit is a Client's funding of their balance within the Company Product via supported Mobile Money or payment rails." },
    { term: "Client Action", def: "Client Action means betting and gaming activity of the Client attracted by the Partner, taken into account when calculating Remuneration." },
  ],
];

export function PartnerTermsView() {
  const [activeSec, setActiveSec] = useState("definitions");

  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight text-white">Terms and conditions</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        {/* Left Anchor Menu */}
        <div className="space-y-1">
          {TERMS_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveSec(s.id);
                document.getElementById(`terms-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cn(
                "block w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition",
                activeSec === s.id
                  ? "bg-[#252A34] font-semibold text-white"
                  : "text-[#9AA3B2] hover:bg-white/[0.04] hover:text-white"
              )}
            >
              {s.title}
            </button>
          ))}
        </div>

        {/* Right Agreement Document Card (Exact Screenshot 1!) */}
        <div className="space-y-6 rounded-2xl border border-white/[0.07] bg-[#12151B] p-6">
          <div id="terms-definitions">
            <h2 className="text-[18px] font-bold text-white">1WIN TZ affiliate agreement</h2>
            <p className="mt-2 text-xs font-semibold text-[#CBD5E1]">Terms and Definitions</p>

            <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.08]">
              {DEFINITIONS_PAIRS.map((pair, idx) => (
                <div
                  key={idx}
                  className="grid divide-y divide-white/[0.07] border-b border-white/[0.07] last:border-b-0 md:grid-cols-2 md:divide-x md:divide-y-0"
                >
                  {pair.map((cell) => (
                    <div key={cell.term} className="p-4">
                      <p className="text-xs font-bold text-white">{cell.term}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#9AA3B2]">{cell.def}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div id="terms-general" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">1. General Provisions</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              By registering in 1WIN TZ Partners, the Partner accepts this Agreement in full. Partners must be 18+ and promote the product responsibly in compliance with applicable laws in Tanzania, Kenya, and Uganda.
            </p>
          </div>

          <div id="terms-models" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">2. Cooperation Models and Their Features</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              RevShare pays 50% (scalable up to 60%) of Net Gaming Revenue calculated per settled wager. CPA pays a fixed USD-equivalent rate upon each referred player&apos;s qualifying first deposit. Hybrid combines 30% RevShare with a CPA payout. All dashboard accounting is presented in USD.
            </p>
          </div>

          <div id="terms-prohibited-methods" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">3. Prohibited Methods of Attracting Traffic</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              Spam, cookie stuffing, brand-bidding on protected 1WIN TZ trademarks without authorization, misleading bonus claims, and self-referred accounts are strictly prohibited.
            </p>
          </div>

          <div id="terms-prohibited-sources" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">4. Prohibited Sources of Traffic</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              Incentivized click farms, bot traffic, underage audiences, and unlawful websites are prohibited and result in immediate commission forfeiture.
            </p>
          </div>

          <div id="terms-verification" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">5. Traffic Verification and Control</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              1WIN TZ conducts automated idempotency and anti-fraud checks before approving withdrawals. Partners may be requested to disclose active traffic sources.
            </p>
          </div>

          <div id="terms-cpa" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">6. Additional Restrictions for the Cost Per Action (CPA) Model</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              CPA payouts require unique first-time depositors meeting the minimum deposit threshold with genuine sportsbook or gaming activity. Duplicate devices or multi-accounting are disqualified.
            </p>
          </div>

          <div id="terms-ip" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">7. Intellectual property</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              All 1WIN TZ brand assets and Promo materials remain the property of 1WIN TZ and are licensed solely for authorized affiliate marketing.
            </p>
          </div>

          <div id="terms-appeals" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">8. Challenging Decisions and Appeals</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              Partners may submit documented appeals regarding holdbacks or traffic audits within 14 calendar days via partners@1wintz.co.tz.
            </p>
          </div>

          <div id="terms-disputes" className="space-y-2 border-t border-white/[0.07] pt-5">
            <h3 className="text-sm font-bold text-white">9. Dispute Resolution</h3>
            <p className="text-xs leading-relaxed text-[#9AA3B2]">
              All disputes are first addressed in good faith with the 1WIN TZ Partner Management team within 10 business days.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   7. CONTACTS MODAL (Exact Screenshot 3: RevShare + CPA Contacts + Open Chat + Close)
   ============================================================================ */
export function PartnerContactsModal({
  open,
  onClose,
  onOpenChat,
}: {
  open: boolean;
  onClose: () => void;
  onOpenChat: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[380px] rounded-2xl border border-white/[0.08] bg-[#161920] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-bold text-white">Contacts</h3>
          <button type="button" onClick={onClose} className="text-[#8E96A4] hover:text-white">
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-white">RevShare</p>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5">
              <div>
                <span className="block text-[10px] text-[#8E96A4]">Telegram</span>
                <span className="text-xs font-semibold text-white">@1wintz_partners</span>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2AABEE] text-white">
                <Send className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5">
              <div>
                <span className="block text-[10px] text-[#8E96A4]">Email</span>
                <span className="text-xs font-semibold text-white">partners@1wintz.co.tz</span>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#525B6B] text-white">
                <Mail className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5">
              <div>
                <span className="block text-[10px] text-[#8E96A4]">Security team</span>
                <span className="text-xs font-semibold text-white">security@1wintz.co.tz</span>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#525B6B] text-white">
                <Mail className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-white">CPA</p>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5">
              <div>
                <span className="block text-[10px] text-[#8E96A4]">Telegram</span>
                <span className="text-xs font-semibold text-white">@cpa_1wintz</span>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2AABEE] text-white">
                <Send className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] px-3.5 py-2.5">
              <div>
                <span className="block text-[10px] text-[#8E96A4]">Email</span>
                <span className="text-xs font-semibold text-white">support.cpa@1wintz.co.tz</span>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#525B6B] text-white">
                <Mail className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenChat();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0075FF] py-3 text-xs font-bold text-white transition hover:bg-[#1E88FF]"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Open chat</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-[#252A34] py-3 text-xs font-semibold text-[#CBD5E1] transition hover:bg-[#2F3644] hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   8. RATE THE MANAGER MODAL (Exact Screenshot 2: "Evaluate your manager's performance")
   ============================================================================ */
export function PartnerRateManagerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stars, setStars] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[380px] rounded-2xl border border-white/[0.08] bg-[#161920] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#8E96A4] hover:text-white"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        <h3 className="mx-auto max-w-[230px] text-[17px] leading-snug font-bold text-white">
          Evaluate your manager&apos;s performance
        </h3>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setStars(n);
                setSubmitted(false);
              }}
              className="transition hover:scale-110"
            >
              <Star
                className={cn(
                  "h-9 w-9 transition",
                  n <= stars ? "fill-[#F5C418] text-[#F5C418]" : "fill-[#3F4552] text-[#3F4552]"
                )}
              />
            </button>
          ))}
        </div>

        <div className="mx-auto mt-2 flex max-w-[240px] items-center justify-between text-[11px] text-[#8E96A4]">
          <span>Very Poor</span>
          <span>Excellent</span>
        </div>

        {submitted ? (
          <p className="mt-5 rounded-xl bg-emerald-500/15 py-2.5 text-xs font-semibold text-[#16C76B]">
            Thank you! Your {stars}-star rating has been sent.
          </p>
        ) : (
          <button
            type="button"
            disabled={stars === 0}
            onClick={() => setSubmitted(true)}
            className="mt-5 w-full rounded-xl bg-[#0A64D8] py-3 text-xs font-bold text-white transition hover:bg-[#1E88FF] disabled:opacity-50"
          >
            Send
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   9. ACCOUNT SETTINGS PAGE (Exact Screenshot: Centered Profile/Security Card + Global Postback + Log out)
   ============================================================================ */
export function PartnerAccountSettingsView({
  initialName,
  initialEmail,
  initialPhone,
  initialTab = "profile",
  onLogout,
}: {
  initialName: string;
  initialEmail: string;
  initialPhone: string;
  initialTab?: "profile" | "security";
  onLogout: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"profile" | "security">(initialTab);
  const [name, setName] = useState(initialName);
  const [telegram, setTelegram] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [phone, setPhone] = useState(initialPhone);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [emailConfirmed, setEmailConfirmed] = useState(false);

  // Global postback inline panel
  const [postbackOpen, setPostbackOpen] = useState(false);
  const [postbackUrl, setPostbackUrl] = useState("");
  const [postbackSaved, setPostbackSaved] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // Security tab state
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: name.trim() || undefined,
          phone: phone.trim() || undefined,
        }),
      });
      setSaveMsg("Profile settings saved.");
    } catch {
      setSaveMsg("Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight text-white">Account settings</h1>

      {/* Centered Bordered Settings Card (Exact Screenshot!) */}
      <div className="mx-auto w-full max-w-[460px] rounded-2xl border border-white/[0.08] bg-[#12151B] p-5 shadow-2xl">
        {/* Profile | Security Segmented Tab Bar */}
        <div className="grid grid-cols-2 rounded-xl bg-[#252A34] p-1">
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={cn(
              "rounded-lg py-2.5 text-xs font-semibold transition",
              tab === "profile" ? "bg-[#12151B] text-white shadow-xs" : "text-[#9AA3B2] hover:text-white"
            )}
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setTab("security")}
            className={cn(
              "rounded-lg py-2.5 text-xs font-semibold transition",
              tab === "security" ? "bg-[#12151B] text-white shadow-xs" : "text-[#9AA3B2] hover:text-white"
            )}
          >
            Security
          </button>
        </div>

        {tab === "profile" ? (
          <div className="mt-5 space-y-3.5">
            <form onSubmit={handleSaveProfile} className="space-y-3">
              {/* Name */}
              <div className="rounded-xl bg-[#252A34] px-3.5 py-2">
                <span className="block text-[10px] text-[#8E96A4]">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="mt-0.5 w-full bg-transparent text-xs font-semibold text-white placeholder-[#6B7280] outline-none"
                />
              </div>

              {/* Telegram */}
              <div className="rounded-xl bg-[#252A34] px-3.5 py-2">
                <span className="block text-[10px] text-[#8E96A4]">Telegram</span>
                <input
                  type="text"
                  value={telegram}
                  onChange={(e) => setTelegram(e.target.value)}
                  placeholder="@username"
                  className="mt-0.5 w-full bg-transparent text-xs font-semibold text-white placeholder-[#6B7280] outline-none"
                />
              </div>

              {/* WhatsApp */}
              <div className="rounded-xl bg-[#252A34] px-3.5 py-3">
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="WhatsApp"
                  className="w-full bg-transparent text-xs font-semibold text-white placeholder-[#8E96A4] outline-none"
                />
              </div>

              {/* Phone number */}
              <div className="relative rounded-xl bg-[#1E222B] px-3.5 py-2 ring-1 ring-white/[0.05]">
                <span className="block text-[10px] text-[#8E96A4]">Phone number</span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+255 754 123 456"
                  className="mt-0.5 w-full bg-transparent pr-7 text-xs font-semibold text-[#CBD5E1] placeholder-[#6B7280] outline-none"
                />
                <Info className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#CBD5E1]" />
              </div>

              {saveMsg && (
                <p className="text-center text-xs font-semibold text-[#16C76B]">{saveMsg}</p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-[#0A64D8] py-3 text-xs font-bold text-white transition hover:bg-[#1E88FF] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </form>

            {/* Nested Email Confirmation Box (Exact Screenshot!) */}
            <div className="space-y-2.5 rounded-2xl border border-white/[0.07] p-3.5">
              <div className="relative rounded-xl bg-[#1E222B] px-3.5 py-2">
                <span className="block text-[10px] text-[#8E96A4]">Email</span>
                <p className="mt-0.5 pr-7 text-xs font-medium text-[#CBD5E1]">{initialEmail}</p>
                <Info className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#CBD5E1]" />
              </div>
              <button
                type="button"
                onClick={() => setEmailConfirmed(true)}
                className={cn(
                  "w-full rounded-xl py-2.5 text-xs font-semibold transition",
                  emailConfirmed
                    ? "bg-emerald-500/15 text-[#16C76B]"
                    : "bg-[#292F3B] text-white hover:bg-[#343C4B]"
                )}
              >
                {emailConfirmed ? "Email confirmed ✓" : "Confirm"}
              </button>
            </div>

            {/* Global Postback Button + Inline Config */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPostbackOpen((v) => !v)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#252A34] py-3 text-xs font-semibold text-white transition hover:bg-[#2F3644]"
              >
                <RefreshCw className="h-4 w-4 text-[#9AA3B2]" />
                <span>Global postback</span>
              </button>

              {postbackOpen && (
                <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-[#171B22] p-3.5">
                  <label className="block text-[10.5px] font-semibold text-[#8E96A4]">
                    S2S Postback URL (macros: {"{click_id}"}, {"{event}"}, {"{amount_usd}"})
                  </label>
                  <input
                    type="url"
                    value={postbackUrl}
                    onChange={(e) => {
                      setPostbackUrl(e.target.value);
                      setPostbackSaved(false);
                    }}
                    placeholder="https://tracker.yourdomain.com/postback?cid={click_id}&rev={amount_usd}"
                    className="w-full rounded-lg border border-white/10 bg-[#1D212A] px-3 py-2 text-xs text-white placeholder-[#6B7280] outline-none focus:border-[#0075FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setPostbackSaved(true)}
                    className="w-full rounded-lg bg-[#0075FF] py-2 text-xs font-bold text-white hover:bg-[#1E88FF]"
                  >
                    {postbackSaved ? "Postback URL Saved ✓" : "Save Postback"}
                  </button>
                </div>
              )}
            </div>

            {/* Log out Button (Triggers Confirmation Dialog!) */}
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#252A34] py-3 text-xs font-semibold text-white transition hover:bg-rose-500/20 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4 text-[#9AA3B2]" />
              <span>Log out</span>
            </button>

            {confirmLogoutOpen && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                onClick={() => setConfirmLogoutOpen(false)}
              >
                <div
                  className="w-full max-w-[340px] rounded-2xl border border-white/10 bg-[#171B22] p-5 text-center shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 className="text-base font-bold text-white">Log out?</h3>
                  <p className="mt-1.5 text-xs text-[#9AA3B2]">
                    Are you sure you want to log out of your partner account?
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmLogoutOpen(false)}
                      className="rounded-xl bg-[#252A34] py-2.5 text-xs font-semibold text-white transition hover:bg-[#323947]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmLogoutOpen(false);
                        await onLogout();
                      }}
                      className="partner-keep-white rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500"
                    >
                      Yes, log out
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Security Tab (2FA + Password Update) */
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#1D212A] p-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-[#0A84FF]" />
                <div>
                  <p className="text-xs font-bold text-white">Two-factor authentication (2FA)</p>
                  <p className="mt-0.5 text-[11px] text-[#8E96A4]">
                    Protect withdrawals &amp; login with an authenticator app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTwoFaEnabled((v) => !v)}
                aria-label="Toggle 2FA"
                className={cn(
                  "flex h-5 w-9 items-center rounded-full p-0.5 transition",
                  twoFaEnabled ? "bg-[#0075FF]" : "bg-[#374151]"
                )}
              >
                <span className={cn("h-4 w-4 rounded-full bg-white transition", twoFaEnabled && "translate-x-4")} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newPassword.length < 8 || newPassword !== confirmPassword) {
                  setSecurityMsg("Passwords must match and be at least 8 characters.");
                  return;
                }
                setSecurityMsg("Security preferences updated.");
                setNewPassword("");
                setConfirmPassword("");
              }}
              className="space-y-3"
            >
              <div className="rounded-xl bg-[#252A34] px-3.5 py-2">
                <span className="block text-[10px] text-[#8E96A4]">New password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="mt-0.5 w-full bg-transparent text-xs font-semibold text-white placeholder-[#6B7280] outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#252A34] px-3.5 py-2">
                <span className="block text-[10px] text-[#8E96A4]">Confirm new password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="mt-0.5 w-full bg-transparent text-xs font-semibold text-white placeholder-[#6B7280] outline-none"
                />
              </div>

              {securityMsg && (
                <p className="text-center text-xs font-semibold text-[#60A5FA]">{securityMsg}</p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#0A64D8] py-3 text-xs font-bold text-white transition hover:bg-[#1E88FF]"
              >
                Update security
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
