"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  GitBranch,
  UserCheck,
  Search,
  BarChart3,
  Link2,
  Wallet,
  FileText,
  Bell,
  Settings,
  ShieldAlert,
  Menu,
  X,
  LogOut,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  KeyRound,
  Lock,
  ArrowRight,
  UserPlus,
} from "lucide-react";
import {
  AreaMetricChart,
  BarMetricChart,
  ConcentricActivityRing,
  DualEarningsBarChart,
} from "./ManagerCharts";
import PartnerProfileView from "./PartnerProfileView";
import DemoAccountsPanel from "./DemoAccountsPanel";
import BonusVouchersPanel from "./BonusVouchersPanel";
import WithdrawalsPanel from "./WithdrawalsPanel";
import {
  AuditLogsPanel,
  CampaignsPanel,
  NotificationsPanel,
  ReportsPanel,
  SettingsPanel,
  SubPartnersPanel,
} from "./ManagerPanels";
import {
  ApplicationItem,
  DATE_PRESETS,
  ManagerNavSection,
  ManagerSessionInfo,
  OverviewResponse,
  PartnerListItem,
  fmtDate,
  fmtDateTime,
  fmtNum,
  fmtTzs,
  formatStatusLabel,
  getStatusClasses,
} from "./types";

interface NavItemDef {
  key: ManagerNavSection;
  label: string;
  permission: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemDef[] = [
  { key: "overview", label: "Dashboard", permission: "manager.overview.read", icon: LayoutDashboard },
  { key: "partners", label: "Partners", permission: "manager.partners.read", icon: Users },
  { key: "sub-partners", label: "Sub-Partners", permission: "manager.partners.read", icon: GitBranch },
  { key: "applications", label: "Applications", permission: "manager.applications.read", icon: UserCheck },
  { key: "demo-accounts", label: "Demo Accounts", permission: "manager.demo_accounts.manage", icon: KeyRound },
  { key: "bonus-cards", label: "Bonus Cards", permission: "manager.finance.read", icon: Wallet },
  { key: "players", label: "Player Tracking", permission: "manager.players.investigate", icon: Search },
  { key: "analytics", label: "Analytics", permission: "manager.analytics.read", icon: BarChart3 },
  { key: "campaigns", label: "Campaigns", permission: "manager.campaigns.read", icon: Link2 },
  { key: "withdrawals", label: "Withdrawals", permission: "manager.finance.read", icon: Clock },
  { key: "finance", label: "Finance", permission: "manager.finance.read", icon: Wallet },
  { key: "reports", label: "Reports", permission: "manager.reports.export", icon: FileText },
  { key: "notifications", label: "Notifications", permission: "manager.notifications.manage", icon: Bell },
  { key: "audit", label: "Audit Logs", permission: "manager.audit.read", icon: ShieldAlert },
  { key: "settings", label: "Settings", permission: "manager.settings.manage", icon: Settings },
];

function TrendBadge({ pct }: { pct: number }) {
  const up = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
        up ? "text-emerald-600" : "text-[#E85D75]"
      }`}
    >
      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {up ? "+" : ""}
      {pct}%
    </span>
  );
}

function initialsOf(name: string): string {
  const parts = (name || "1W").trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function MiniEventsCalendar({
  pendingCount,
  activePartners,
  onOpenApplications,
  onOpenPartners,
}: {
  pendingCount: number;
  activePartners: number;
  onOpenApplications: () => void;
  onOpenPartners: () => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const today = new Date();
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isSameMonth = today.getFullYear() === year && today.getMonth() === month;

  return (
    <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[15px] font-bold text-[#2D3B4E]">Schedule &amp; Queue</h3>
          <span className="text-slate-300 tracking-widest text-xs select-none">•••</span>
        </div>

        {/* Two compact event tiles echoing the screenshot */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <button
            type="button"
            onClick={onOpenApplications}
            className="text-left rounded-xl bg-[#F4F7FA] hover:bg-[#EAF1F8] p-2.5 transition cursor-pointer group"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#64748B]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#56C3E8]" />
              <span>{pendingCount} Pending</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-1 text-[11px] font-bold text-[#2D3B4E]">
              <span className="leading-tight">Review Apps</span>
              <ArrowRight className="w-3 h-3 text-[#64748B] group-hover:translate-x-0.5 transition-transform shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenPartners}
            className="text-left rounded-xl bg-[#FDF4F6] hover:bg-[#FAE7EB] p-2.5 transition cursor-pointer group"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#B0576A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E85D75]" />
              <span>{activePartners} Active</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-1 text-[11px] font-bold text-[#2D3B4E]">
              <span className="leading-tight">Partner Check</span>
              <ArrowRight className="w-3 h-3 text-[#64748B] group-hover:translate-x-0.5 transition-transform shrink-0" />
            </div>
          </button>
        </div>

        {/* Compact Month Calendar */}
        <div className="rounded-xl bg-[#F9FBFD] border border-[#EEF2F6] p-3">
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-[#64748B] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold text-[#2D3B4E]">{monthLabel}</span>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-[#64748B] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-[9px] font-semibold text-[#94A3B8] mb-1">
            {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-[11px] font-semibold text-[#3B4B5E]">
            {cells.map((day, idx) => {
              if (!day) return <span key={`e-${idx}`} />;
              const isToday = isSameMonth && day === today.getDate();
              const isHighlightSlate = isSameMonth && day === Math.min(daysInMonth, today.getDate() + 4);
              const isHighlightRose = isSameMonth && day === Math.min(daysInMonth, daysInMonth - 3);
              return (
                <span key={day} className="flex items-center justify-center h-6">
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center ${
                      isToday
                        ? "bg-[#56C3E8] text-white shadow-sm"
                        : isHighlightSlate
                        ? "bg-[#3B4B5E] text-white"
                        : isHighlightRose
                        ? "bg-[#E85D75] text-white"
                        : "hover:bg-[#E8EDF3]"
                    }`}
                  >
                    {day}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ManagerDashboardClient({
  initialManager,
  initialUnreadCount,
}: {
  initialManager: ManagerSessionInfo;
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [manager] = useState<ManagerSessionInfo>(initialManager);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [pendingWdCount, setPendingWdCount] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const authorizedNav = useMemo(() => {
    const perms = new Set(manager.permissions);
    const isSuper = manager.roles.includes("super_admin");
    return NAV_ITEMS.filter((item) => isSuper || perms.has(item.permission));
  }, [manager]);

  const primaryNav = useMemo(
    () => authorizedNav.filter((n) => n.key !== "settings"),
    [authorizedNav]
  );
  const settingsNav = useMemo(
    () => authorizedNav.find((n) => n.key === "settings"),
    [authorizedNav]
  );

  const [activeSection, setActiveSection] = useState<ManagerNavSection>(
    authorizedNav[0]?.key || "overview"
  );
  const [selectedPartnerId, setSelectedPartnerId] = useState<number | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");

  // Overview & Analytics state
  const [dateRange, setDateRange] = useState("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Partners list state
  const [partners, setPartners] = useState<PartnerListItem[]>([]);
  const [partnerSearch, setPartnerSearch] = useState("");
  const [partnerStatus, setPartnerStatus] = useState("all");
  const [partnerTier, setPartnerTier] = useState("all");

  // Applications state
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [appCounts, setAppCounts] = useState({ total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0, suspended: 0 });
  const [appSearch, setAppSearch] = useState("");
  const [appStatus, setAppStatus] = useState("all");
  const [reviewApp, setReviewApp] = useState<ApplicationItem | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Player Tracking state
  const [playerQuery, setPlayerQuery] = useState("");
  const [playerLoading, setPlayerLoading] = useState(false);
  const [playerResult, setPlayerResult] = useState<{
    found: boolean;
    notFound?: boolean;
    message?: string;
    player?: {
      id: number;
      displayId?: string;
      publicId: string;
      username: string;
      email: string;
      fullName: string | null;
      countryCode: string;
      currency: string;
      status: string;
      kycStatus: string;
      isPartnerDemo?: boolean;
      demoLabel?: string | null;
      emailVerified: boolean;
      registeredAt: string;
      lastLoginAt: string | null;
    };
    attribution?: {
      status: "attributed" | "organic";
      label: string;
      partnerId: number | null;
      partnerCode: string | null;
      partnerName: string | null;
      partnerEmail: string | null;
      partnerStatus: string | null;
      referralLinkUsed: string | null;
      campaignCode: string | null;
      campaignName: string | null;
      promoCodeUsed: string | null;
      parentPartner: { id: number; companyName: string; affiliateCode: string } | null;
      firstDepositAt: string | null;
      firstDepositAmount: number;
    };
    activity?: {
      totalDeposits: number;
      depositCount: number;
      totalWithdrawals: number;
      withdrawalCount: number;
      totalBetsPlaced: number;
      settledBets: number;
      bettingTurnover: number;
      totalPayouts: number;
      ggr: number;
    };
  } | null>(null);

  // Finance state
  const [financeData, setFinanceData] = useState<{
    range: string;
    formula: { ggr: string; ngr: string; note: string };
    summary: {
      totalDeposits: number;
      totalWithdrawals: number;
      bettingTurnover: number;
      settledStakes: number;
      settledPayouts: number;
      eligibleGgr: number;
      eligibleNgr: number;
      totalCommissions: number;
    };
    partnerBreakdown: Array<{
      id: number;
      affiliateCode: string;
      companyName: string;
      partnerTier: string;
      countryCode: string;
      status: string;
      deposits: number;
      turnover: number;
      ngr: number;
      commissions: number;
    }>;
    payouts: Array<{
      id: number;
      affiliateId: number;
      companyName: string;
      affiliateCode: string;
      amount: number;
      currency: string;
      payoutMethod: string;
      payoutAccount: string;
      status: string;
      requestedAt: string;
    }>;
    partnersList: Array<{ id: number; companyName: string; affiliateCode: string }>;
  } | null>(null);
  const [finPartnerId, setFinPartnerId] = useState("");
  const [finCountry, setFinCountry] = useState("all");

  const hasPerm = useCallback(
    (code: string) => manager.roles.includes("super_admin") || manager.permissions.includes(code),
    [manager]
  );

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const qs = new URLSearchParams({ range: dateRange });
      if (dateRange === "custom" && customFrom && customTo) {
        qs.set("from", customFrom);
        qs.set("to", customTo);
      }
      const res = await fetch(`/api/manager/overview?${qs.toString()}`);
      if (res.ok) setOverview(await res.json());
    } finally {
      setOverviewLoading(false);
    }
  }, [dateRange, customFrom, customTo]);

  const loadPartners = useCallback(async () => {
    const qs = new URLSearchParams({
      q: partnerSearch,
      status: partnerStatus,
      tier: partnerTier,
    });
    const res = await fetch(`/api/manager/partners?${qs.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setPartners(json.partners || []);
    }
  }, [partnerSearch, partnerStatus, partnerTier]);

  const loadApplications = useCallback(async () => {
    const qs = new URLSearchParams({ q: appSearch, status: appStatus });
    const res = await fetch(`/api/manager/applications?${qs.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setApplications(json.applications || []);
      if (json.counts) setAppCounts(json.counts);
    }
  }, [appSearch, appStatus]);

  const loadFinance = useCallback(async () => {
    const qs = new URLSearchParams({ range: dateRange, country: finCountry });
    if (finPartnerId) qs.set("partnerId", finPartnerId);
    const res = await fetch(`/api/manager/finance?${qs.toString()}`);
    if (res.ok) setFinanceData(await res.json());
  }, [dateRange, finCountry, finPartnerId]);

  useEffect(() => {
    if ((activeSection === "overview" || activeSection === "analytics") && hasPerm("manager.overview.read")) {
      loadOverview();
    }
  }, [activeSection, hasPerm, loadOverview]);

  useEffect(() => {
    if (activeSection === "partners" || activeSection === "analytics") {
      const t = setTimeout(loadPartners, 200);
      return () => clearTimeout(t);
    }
  }, [activeSection, loadPartners]);

  useEffect(() => {
    if (activeSection === "applications") {
      const t = setTimeout(loadApplications, 200);
      return () => clearTimeout(t);
    }
  }, [activeSection, loadApplications]);

  useEffect(() => {
    if (activeSection === "finance") loadFinance();
  }, [activeSection, loadFinance]);

  useEffect(() => {
    if (!hasPerm("manager.finance.read")) return;
    fetch("/api/manager/withdrawals?status=awaiting_approval")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.counts) setPendingWdCount(j.counts.awaiting_approval ?? 0);
      })
      .catch(() => {});
  }, [hasPerm]);

  async function searchPlayer(e?: React.FormEvent, explicitQuery?: string) {
    if (e) e.preventDefault();
    const q = (explicitQuery ?? playerQuery).trim();
    if (!q) return;
    setPlayerLoading(true);
    try {
      const res = await fetch(`/api/manager/players?q=${encodeURIComponent(q)}`);
      setPlayerResult(await res.json());
    } finally {
      setPlayerLoading(false);
    }
  }

  function handleGlobalSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = globalSearch.trim();
    if (!q) return;
    if (q.includes("@") || q.toLowerCase().startsWith("app-")) {
      setAppSearch(q);
      setActiveSection("applications");
    } else if (hasPerm("manager.players.investigate") && (/^\d+$/.test(q) || q.toLowerCase().startsWith("usr_") || q.toLowerCase().startsWith("pdemo_"))) {
      handleInvestigatePlayer(q);
    } else {
      setPartnerSearch(q);
      setSelectedPartnerId(null);
      setActiveSection("partners");
    }
  }

  function handleOpenPartner(id: number) {
    setSelectedPartnerId(id);
    setActiveSection("partners");
    setMobileMenuOpen(false);
  }

  function handleInvestigatePlayer(publicId: string) {
    setPlayerQuery(publicId);
    setSelectedPartnerId(null);
    setActiveSection("players");
    searchPlayer(undefined, publicId);
  }

  async function submitApplicationDecision(decision: "under_review" | "approve" | "reject") {
    if (!reviewApp) return;
    setReviewBusy(true);
    try {
      const res = await fetch("/api/manager/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          affiliateId: reviewApp.id,
          decision,
          reviewNotes: reviewNotes.trim() || undefined,
          rejectionReason: decision === "reject" ? rejectionReason.trim() || undefined : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json.error || "Unable to review application.");
      } else {
        setReviewApp(null);
        setReviewNotes("");
        setRejectionReason("");
        await loadApplications();
      }
    } finally {
      setReviewBusy(false);
    }
  }

  async function processPayout(payoutId: number, status: "approved" | "paid" | "rejected") {
    const res = await fetch("/api/manager/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payoutId, status }),
    });
    if (res.ok) loadFinance();
  }

  async function handleLogout() {
    await fetch("/api/manager/auth/logout", { method: "POST" });
    router.push("/manager/login");
    router.refresh();
  }

  const currentNavLabel =
    selectedPartnerId && activeSection === "partners"
      ? "Partner Profile"
      : NAV_ITEMS.find((n) => n.key === activeSection)?.label || "Dashboard";

  const activePartnersPct =
    overview && overview.partners.total > 0
      ? (overview.partners.active / overview.partners.total) * 100
      : 0;
  const activePlayersPct =
    overview && overview.players.totalReferred > 0
      ? (overview.players.active / overview.players.totalReferred) * 100
      : 0;

  const topMaxNgr = Math.max(
    1,
    ...(overview?.topPartners || []).map((p) => Math.max(0, p.ngr))
  );

  return (
    <div className="min-h-screen bg-[#EDF1F6] text-[#2D3B4E] flex lg:p-4 lg:gap-4">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1E293B]/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Floating Slate-Navy Sidebar Rail */}
      <aside
        className={`fixed lg:sticky top-0 lg:top-4 left-0 z-50 h-screen lg:h-[calc(100vh-2rem)] bg-[#3B4B5E] lg:rounded-3xl shadow-[0_12px_32px_rgba(45,59,78,0.18)] flex flex-col transition-all duration-200 shrink-0 ${
          sidebarOpen ? "w-60" : "w-[74px]"
        } ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand */}
        <div className="h-[72px] px-5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#F2C97D]" />
            </div>
            {sidebarOpen && (
              <div className="min-w-0">
                <div className="text-[15px] font-extrabold tracking-wide text-white truncate uppercase">
                  1win <span className="text-[#F2C97D]">Mgr</span>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-white/70 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="hidden lg:flex w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 items-center justify-center text-white/80 cursor-pointer"
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Navigation Links (Solid White Active Pill!) */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setActiveSection(item.key);
                  setSelectedPartnerId(null);
                  setMobileMenuOpen(false);
                }}
                title={!sidebarOpen ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition cursor-pointer ${
                  active
                    ? "bg-white text-[#2D3B4E] shadow-sm"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#2D3B4E]" : "text-white/75"}`} />
                {sidebarOpen && <span className="truncate flex-1 text-left">{item.label}</span>}
                {sidebarOpen && item.key === "notifications" && unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E85D75] text-white text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
                {sidebarOpen && item.key === "applications" && appCounts.pending > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F2C97D] text-[#2D3B4E] text-[10px] font-bold">
                    {appCounts.pending}
                  </span>
                )}
                {sidebarOpen && item.key === "withdrawals" && pendingWdCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F2C97D] text-[#2D3B4E] text-[10px] font-bold">
                    {pendingWdCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Pinned Settings & Logout */}
        <div className="p-3 space-y-1 shrink-0 border-t border-white/10">
          {settingsNav && (
            <button
              onClick={() => {
                setActiveSection("settings");
                setSelectedPartnerId(null);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition cursor-pointer ${
                activeSection === "settings"
                  ? "bg-white text-[#2D3B4E] shadow-sm"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span>Settings</span>}
            </button>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-white/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 gap-4 p-3 lg:p-0">
        {/* Floating Pure White Top Header Card */}
        <header className="bg-white rounded-2xl border border-[#E8EDF3] shadow-[0_2px_14px_rgba(30,41,59,0.04)] px-4 lg:px-6 h-[68px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden text-[#3B4B5E] hover:text-[#2D3B4E]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg lg:text-xl font-extrabold text-[#2D3B4E] truncate tracking-tight">
              {currentNavLabel}
            </h1>
          </div>

          {/* Centered Pill Search Bar */}
          <form
            onSubmit={handleGlobalSearchSubmit}
            className="hidden md:flex items-center relative flex-1 max-w-md mx-4"
          >
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search partners, players, applications…"
              className="w-full h-10 rounded-xl border border-[#E8EDF3] bg-[#F7F9FC] pl-10 pr-4 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]/40 focus:bg-white transition"
            />
          </form>

          <div className="flex items-center gap-3 shrink-0">
            {hasPerm("manager.notifications.manage") && (
              <button
                onClick={() => setActiveSection("notifications")}
                className="relative w-9 h-9 rounded-full hover:bg-[#F4F6F9] flex items-center justify-center text-[#3B4B5E] cursor-pointer transition"
                aria-label="Notifications"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E85D75] text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
            )}
            <div
              title={`${manager.fullName} · ${manager.roleLabel}`}
              className="w-9 h-9 rounded-full bg-[#3B4B5E] text-white text-xs font-bold flex items-center justify-center shadow-sm select-none"
            >
              {initialsOf(manager.fullName)}
            </div>
          </div>
        </header>

        {/* Custom Date Range Picker Bar */}
        {dateRange === "custom" && (activeSection === "overview" || activeSection === "analytics" || activeSection === "finance") && (
          <div className="bg-white rounded-2xl border border-[#E8EDF3] px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs shadow-sm">
            <span className="text-[#64748B] font-medium">Custom Range:</span>
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[#2D3B4E]" />
            <span className="text-[#94A3B8]">to</span>
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[#2D3B4E]" />
            <button onClick={() => (activeSection === "finance" ? loadFinance() : loadOverview())} className="rounded-lg bg-[#3B4B5E] px-3 py-1 font-semibold text-white cursor-pointer">
              Apply
            </button>
          </div>
        )}

        {/* Active Section Body */}
        <main className="flex-1 w-full space-y-4">
          {/* 1. OVERVIEW (EXACT REFERENCE COMPOSITION) */}
          {activeSection === "overview" && (
            <>
              {/* Row 1: 4 Soft Icon KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  {
                    label: "Partners",
                    value: overviewLoading && !overview ? "…" : fmtNum(overview?.partners.total ?? 0),
                    sub: `${overview?.partners.active ?? 0} active · ${overview?.partners.subPartners ?? 0} sub`,
                    icon: Users,
                    bg: "bg-[#EBF4FC]",
                    fg: "text-[#3B73A8]",
                  },
                  {
                    label: "Referred Players",
                    value: fmtNum(overview?.players.totalReferred ?? 0),
                    sub: `${overview?.players.newRegistrations ?? 0} new (${overview?.label ?? "30d"})`,
                    icon: UserPlus,
                    bg: "bg-[#FCECF0]",
                    fg: "text-[#E0627A]",
                  },
                  {
                    label: "First Depositors",
                    value: fmtNum(overview?.players.ftds ?? 0),
                    sub: `${fmtNum(overview?.players.totalClicks ?? 0)} link clicks`,
                    icon: CheckCircle2,
                    bg: "bg-[#ECF8F3]",
                    fg: "text-[#1E9E6E]",
                  },
                  {
                    label: "Eligible NGR",
                    value: fmtTzs(overview?.finance.eligibleNgr ?? 0),
                    sub: `Deposits: ${fmtTzs(overview?.finance.totalDeposits ?? 0)}`,
                    icon: Wallet,
                    bg: "bg-[#FFF6E5]",
                    fg: "text-[#D19A36]",
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="rounded-2xl border border-[#E8EDF3] bg-white px-5 py-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex items-center gap-4"
                    >
                      <div className={`w-12 h-12 rounded-2xl ${card.bg} ${card.fg} flex items-center justify-center shrink-0`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[#94A3B8]">{card.label}</div>
                        <div className="text-xl font-extrabold text-[#2D3B4E] tabular-nums truncate">
                          {card.value}
                        </div>
                        <div className="text-[10px] text-[#94A3B8] truncate">{card.sub}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Row 2: 8/4 Dual-Bar Chart + Mini Events Calendar */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-8">
                  <DualEarningsBarChart
                    title="Total Deposits & Turnover"
                    primaryLabel="Turnover"
                    secondaryLabel="Deposits"
                    data={(overview?.series || []).map((d) => ({
                      label: d.date,
                      primary: d.turnover,
                      secondary: d.deposits,
                    }))}
                    rangeSelector={
                      <select
                        value={dateRange}
                        onChange={(e) => setDateRange(e.target.value)}
                        className="rounded-lg border border-[#F2D9B3] bg-[#FFF8EE] px-2.5 py-1 text-xs font-semibold text-[#8C6120] focus:outline-none cursor-pointer"
                      >
                        {DATE_PRESETS.map((p) => (
                          <option key={p.key} value={p.key}>{p.label}</option>
                        ))}
                      </select>
                    }
                  />
                </div>
                <div className="xl:col-span-4">
                  <MiniEventsCalendar
                    pendingCount={overview?.partners.pending ?? 0}
                    activePartners={overview?.partners.active ?? 0}
                    onOpenApplications={() => setActiveSection("applications")}
                    onOpenPartners={() => setActiveSection("partners")}
                  />
                </div>
              </div>

              {/* Row 3: 6/3/3 Top Performer + Concentric Ring + Dark Promo CTA Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[15px] font-bold text-[#2D3B4E]">Top Performers</h3>
                    <button
                      onClick={() => setActiveSection("partners")}
                      className="text-xs font-semibold text-[#3B4B5E] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[11px] text-[#94A3B8] border-b border-[#EEF2F6]">
                        <tr>
                          <th className="py-2 pr-2 font-medium">Partner</th>
                          <th className="py-2 pr-2 font-medium">ID</th>
                          <th className="py-2 pr-2 font-medium">Regs</th>
                          <th className="py-2 font-medium w-32">NGR Rank</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(overview?.topPartners || []).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-[#94A3B8]">
                              No partner performance data yet.
                            </td>
                          </tr>
                        ) : (
                          (overview?.topPartners || []).slice(0, 4).map((p) => {
                            const pct = Math.max(8, Math.min(100, Math.round((Math.max(0, p.ngr) / topMaxNgr) * 100)));
                            return (
                              <tr key={p.id} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                                <td className="py-2.5 pr-2">
                                  <button
                                    onClick={() => handleOpenPartner(p.id)}
                                    className="flex items-center gap-2.5 font-semibold text-[#2D3B4E] hover:text-[#3B73A8] cursor-pointer text-left"
                                  >
                                    <span className="w-8 h-8 rounded-full bg-[#3B4B5E] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                      {initialsOf(p.companyName)}
                                    </span>
                                    <span className="truncate max-w-[140px]">{p.companyName}</span>
                                  </button>
                                </td>
                                <td className="py-2.5 pr-2 font-mono text-[11px] text-[#64748B]">
                                  {p.affiliateCode}
                                </td>
                                <td className="py-2.5 pr-2 tabular-nums font-semibold text-[#2D3B4E]">
                                  {fmtNum(p.registrations)}
                                </td>
                                <td className="py-2.5">
                                  <div className="text-[10px] font-semibold text-[#E85D75] tabular-nums mb-1">
                                    {fmtTzs(p.ngr)}
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#E85D75]"
                                      style={{ width: `${pct}%` }}
                                    />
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

                <div className="lg:col-span-3">
                  <ConcentricActivityRing
                    title="Activity Rate"
                    outerLabel="Partners"
                    outerPct={activePartnersPct}
                    innerLabel="Players"
                    innerPct={activePlayersPct}
                  />
                </div>

                {/* Signature Dark Slate-Navy Promo Card */}
                <div className="lg:col-span-3 rounded-2xl bg-[#3B4B5E] p-5 text-white relative overflow-hidden flex flex-col justify-between shadow-[0_8px_24px_rgba(45,59,78,0.18)]">
                  <div className="pointer-events-none absolute -right-12 -bottom-12 w-36 h-36 rounded-full border-[14px] border-[#F2C97D]" />
                  <div className="pointer-events-none absolute -right-3 -bottom-14 w-24 h-24 rounded-full border-[12px] border-[#56C3E8]" />
                  <div className="relative space-y-1.5">
                    <div className="text-[15px] font-bold leading-snug">
                      Provision partner demo logins in one click…
                    </div>
                    <p className="text-[11px] text-white/70">
                      Deposits &amp; withdrawals stay strictly blocked.
                    </p>
                  </div>
                  <div className="relative pt-6">
                    <button
                      type="button"
                      onClick={() => setActiveSection("demo-accounts")}
                      className="rounded-xl bg-white hover:bg-[#F4F6F9] px-4 py-2 text-xs font-bold text-[#2D3B4E] shadow-sm cursor-pointer transition"
                    >
                      Open Demo Logins
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 2. PARTNERS & INDIVIDUAL PARTNER PROFILE */}
          {activeSection === "partners" &&
            (selectedPartnerId ? (
              <PartnerProfileView
                affiliateId={selectedPartnerId}
                canManage={hasPerm("manager.partners.manage")}
                onBack={() => setSelectedPartnerId(null)}
                onOpenPartner={(id) => setSelectedPartnerId(id)}
                onInvestigatePlayer={handleInvestigatePlayer}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={partnerSearch}
                      onChange={(e) => setPartnerSearch(e.target.value)}
                      placeholder="Search by partner ID, name, email or phone…"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
                    />
                  </div>
                  <select value={partnerStatus} onChange={(e) => setPartnerStatus(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#2D3B4E]">
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="under_review">Under Review</option>
                    <option value="suspended">Suspended</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <select value={partnerTier} onChange={(e) => setPartnerTier(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#2D3B4E]">
                    <option value="all">All Tiers</option>
                    <option value="master">Master Partners</option>
                    <option value="sub_partner">Sub-Partners</option>
                  </select>
                  <button onClick={loadPartners} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#3B4B5E] cursor-pointer hover:bg-[#F8FAFC]">
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>

                <div className="rounded-2xl border border-[#E8EDF3] bg-white overflow-hidden shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
                        <tr>
                          <th className="p-3.5 font-semibold">Partner</th>
                          <th className="p-3.5 font-semibold">Country</th>
                          <th className="p-3.5 font-semibold">Status</th>
                          <th className="p-3.5 text-right font-semibold">Subs</th>
                          <th className="p-3.5 text-right font-semibold">Players</th>
                          <th className="p-3.5 text-right font-semibold">FTDs</th>
                          <th className="p-3.5 text-right font-semibold">Deposits</th>
                          <th className="p-3.5 text-right font-semibold">Turnover</th>
                          <th className="p-3.5 text-right font-semibold">Revenue</th>
                          <th className="p-3.5 text-right font-semibold">Trend (30d)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partners.length === 0 ? (
                          <tr><td colSpan={10} className="p-8 text-center text-[#94A3B8]">No partners found.</td></tr>
                        ) : (
                          partners.map((p) => (
                            <tr
                              key={p.id}
                              onClick={() => setSelectedPartnerId(p.id)}
                              className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC] cursor-pointer transition"
                            >
                              <td className="p-3.5">
                                <div className="font-bold text-[#2D3B4E]">{p.companyName}</div>
                                <div className="text-[10px] text-[#94A3B8]">
                                  <span className="font-mono text-[#3B4B5E] font-semibold">{p.affiliateCode}</span> · {p.email}
                                </div>
                              </td>
                              <td className="p-3.5 font-medium">{p.countryCode}</td>
                              <td className="p-3.5">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusClasses(p.status)}`}>
                                  {formatStatusLabel(p.status)}
                                </span>
                              </td>
                              <td className="p-3.5 text-right tabular-nums">{p.subPartnersCount}</td>
                              <td className="p-3.5 text-right tabular-nums">{fmtNum(p.totalPlayers)}</td>
                              <td className="p-3.5 text-right tabular-nums">{fmtNum(p.ftds)}</td>
                              <td className="p-3.5 text-right tabular-nums">{fmtTzs(p.totalDeposits)}</td>
                              <td className="p-3.5 text-right tabular-nums">{fmtTzs(p.bettingTurnover)}</td>
                              <td className="p-3.5 text-right tabular-nums font-bold text-[#2D3B4E]">{fmtTzs(p.eligibleRevenue)}</td>
                              <td className="p-3.5 text-right"><TrendBadge pct={p.trendPct} /></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}

          {/* 3. SUB-PARTNERS */}
          {activeSection === "sub-partners" && (
            <SubPartnersPanel
              canManage={hasPerm("manager.hierarchy.manage")}
              onOpenPartner={handleOpenPartner}
            />
          )}

          {/* 4. PARTNER APPLICATIONS */}
          {activeSection === "applications" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  ["all", `All (${appCounts.total})`],
                  ["pending", `Pending (${appCounts.pending})`],
                  ["under_review", `Under Review (${appCounts.under_review})`],
                  ["active", `Approved/Active (${appCounts.approved})`],
                  ["rejected", `Rejected (${appCounts.rejected})`],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setAppStatus(k)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                      appStatus === k
                        ? "bg-[#3B4B5E] text-white shadow-sm"
                        : "bg-white border border-[#E2E8F0] text-[#516176] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search application by email, name, phone or APP ID…"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
                />
              </div>

              <div className="rounded-2xl border border-[#E8EDF3] bg-white overflow-x-auto shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
                    <tr>
                      <th className="p-3.5 font-semibold">App ID</th>
                      <th className="p-3.5 font-semibold">Applicant</th>
                      <th className="p-3.5 font-semibold">Tier / Parent</th>
                      <th className="p-3.5 font-semibold">Platform / Source</th>
                      <th className="p-3.5 font-semibold">Applied</th>
                      <th className="p-3.5 font-semibold">Status</th>
                      <th className="p-3.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.length === 0 ? (
                      <tr><td colSpan={7} className="p-8 text-center text-[#94A3B8]">No applications found.</td></tr>
                    ) : (
                      applications.map((a) => (
                        <tr key={a.id} className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC]">
                          <td className="p-3.5 font-mono font-semibold text-[#3B4B5E]">{a.applicationId}</td>
                          <td className="p-3.5">
                            <div className="font-bold text-[#2D3B4E]">{a.companyName}</div>
                            <div className="text-[11px] text-[#64748B]">{a.email}</div>
                            {a.contactPhone && <div className="text-[10px] text-[#94A3B8]">{a.contactPhone}</div>}
                          </td>
                          <td className="p-3.5">
                            <div className="font-medium">{a.partnerTier === "sub_partner" ? "Sub-Partner" : "Master"}</div>
                            {a.parentCompanyName && (
                              <div className="text-[10px] text-[#3B73A8]">Under {a.parentCompanyName}</div>
                            )}
                          </td>
                          <td className="p-3.5 text-[#516176]">
                            <div>{a.trafficSource}</div>
                            {a.websiteUrl && <div className="text-[10px] text-[#94A3B8] truncate max-w-[180px]">{a.websiteUrl}</div>}
                          </td>
                          <td className="p-3.5 text-[#64748B] whitespace-nowrap">{fmtDate(a.createdAt)}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusClasses(a.status)}`}>
                              {formatStatusLabel(a.status)}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <button
                              onClick={() => {
                                setReviewApp(a);
                                setReviewNotes(a.reviewNotes || "");
                                setRejectionReason(a.rejectionReason || "");
                              }}
                              className="rounded-lg bg-[#3B4B5E] hover:bg-[#2E3C4D] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Application Review Modal */}
              {reviewApp && (
                <div className="fixed inset-0 z-50 bg-[#1E293B]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
                  <div className="w-full max-w-lg rounded-2xl border border-[#E8EDF3] bg-white p-6 space-y-4 shadow-2xl">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#2D3B4E]">{reviewApp.companyName}</h3>
                        <p className="text-xs text-[#64748B] font-mono">{reviewApp.applicationId} · {reviewApp.email}</p>
                      </div>
                      <button onClick={() => setReviewApp(null)} className="text-[#94A3B8] hover:text-[#2D3B4E] cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-[#F8FAFC] border border-[#E8EDF3] rounded-xl p-3.5">
                      <div><span className="text-[#94A3B8]">Contact:</span> <strong>{reviewApp.contactName || "—"}</strong></div>
                      <div><span className="text-[#94A3B8]">Phone:</span> <strong>{reviewApp.contactPhone || "—"}</strong></div>
                      <div><span className="text-[#94A3B8]">Country:</span> <strong>{reviewApp.countryCode}</strong></div>
                      <div><span className="text-[#94A3B8]">Model:</span> <strong>{reviewApp.commissionModel.toUpperCase()}</strong></div>
                      <div><span className="text-[#94A3B8]">Source:</span> <strong>{reviewApp.trafficSource}</strong></div>
                      <div><span className="text-[#94A3B8]">Current:</span> <strong>{formatStatusLabel(reviewApp.status)}</strong></div>
                      {reviewApp.websiteUrl && (
                        <div className="col-span-2 truncate"><span className="text-[#94A3B8]">Site/Social:</span> {reviewApp.websiteUrl}</div>
                      )}
                      {reviewApp.platformInfo && (
                        <div className="col-span-2"><span className="text-[#94A3B8]">Platform Info:</span> {reviewApp.platformInfo}</div>
                      )}
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <label className="block font-semibold text-[#475569] mb-1">Internal Review Notes</label>
                        <textarea
                          rows={2}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Verification checks, traffic quality notes…"
                          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[#2D3B4E]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#475569] mb-1">Rejection Reason (only if rejecting)</label>
                        <input
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="e.g., Insufficient traffic source verification"
                          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
                      <button
                        disabled={reviewBusy}
                        onClick={() => submitApplicationDecision("under_review")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFE6F7] bg-[#EBF8FF] px-3 py-2 text-xs font-semibold text-[#1D78A3] cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" /> Under Review
                      </button>
                      <button
                        disabled={reviewBusy}
                        onClick={() => submitApplicationDecision("reject")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#F7C3CE] bg-[#FFF0F3] px-3 py-2 text-xs font-semibold text-[#C83755] cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        disabled={reviewBusy}
                        onClick={() => submitApplicationDecision("approve")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#F2C97D]" /> Approve &amp; Activate
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4B. PARTNER DEMO ACCOUNTS */}
          {activeSection === "demo-accounts" && (
            <DemoAccountsPanel onOpenPartner={handleOpenPartner} />
          )}

          {/* 4C. PARTNER BONUS CARDS (VISA-STYLE VOUCHERS) */}
          {activeSection === "bonus-cards" && <BonusVouchersPanel />}

          {/* 5. PLAYER TRACKING & REFERRAL INVESTIGATION */}
          {activeSection === "players" && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => searchPlayer(e)}
                className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
              >
                <label className="block text-sm font-bold text-[#2D3B4E] mb-1">
                  Player Referral Attribution Lookup
                </label>
                <p className="text-xs text-[#64748B] mb-3">
                  Enter any 1win betting account ID (public ID, numeric ID, username, or email) to verify which partner link brought the player.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <div className="relative flex-1 min-w-[240px]">
                    <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={playerQuery}
                      onChange={(e) => setPlayerQuery(e.target.value)}
                      placeholder="Enter Player Account ID"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2.5 text-sm text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E] focus:bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={playerLoading}
                    className="rounded-xl bg-[#3B4B5E] hover:bg-[#2F3D4E] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                  >
                    {playerLoading ? "Searching…" : "Investigate Player"}
                  </button>
                </div>
              </form>

              {playerResult && !playerResult.found && (
                <div className="rounded-2xl border border-[#F3D59B] bg-[#FFF6E5] p-6 text-center text-sm font-semibold text-[#9A6814]">
                  {playerResult.message || "Player account not found."}
                </div>
              )}

              {playerResult?.found && playerResult.player && playerResult.attribution && playerResult.activity && (
                <div className="space-y-4">
                  {/* Prominent Top Summary Banner: Which Partner Registered This Player */}
                  {playerResult.attribution.status === "attributed" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BFE6D0] bg-[#F2FBF6] px-5 py-3.5 shadow-[0_2px_10px_rgba(16,185,129,0.06)]">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold tracking-wide text-[#1D7F4E] uppercase">
                          Registered By Partner
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-bold text-[#1E293B]">
                            {playerResult.attribution.partnerName || "Partner"}
                          </span>
                          {playerResult.attribution.partnerCode && (
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#1D7F4E] ring-1 ring-[#BFE6D0]">
                              {playerResult.attribution.partnerCode}
                            </span>
                          )}
                          {playerResult.attribution.partnerEmail && (
                            <span className="text-xs text-[#475569]">
                              {playerResult.attribution.partnerEmail}
                            </span>
                          )}
                        </div>
                        {(playerResult.attribution.referralLinkUsed || playerResult.attribution.promoCodeUsed) && (
                          <p className="text-[11px] text-[#475569]">
                            Via{" "}
                            <span className="font-mono font-semibold text-[#1E293B]">
                              {playerResult.attribution.referralLinkUsed || `Promo: ${playerResult.attribution.promoCodeUsed}`}
                            </span>
                            {playerResult.attribution.parentPartner && (
                              <>
                                {" "}· Master:{" "}
                                <span className="font-semibold text-[#1E293B]">
                                  {playerResult.attribution.parentPartner.companyName} ({playerResult.attribution.parentPartner.affiliateCode})
                                </span>
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      {playerResult.attribution.partnerId && (
                        <button
                          type="button"
                          onClick={() => handleOpenPartner(playerResult.attribution!.partnerId!)}
                          className="shrink-0 rounded-xl bg-[#2D3B4E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3B4B5E] cursor-pointer"
                        >
                          View Partner Profile →
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
                      <div>
                        <p className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                          Registered By Partner
                        </p>
                        <p className="text-sm font-semibold text-[#475569]">
                          Organic / No Affiliate Attribution
                        </p>
                      </div>
                      <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B]">
                        Direct Sign-Up
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#2D3B4E]">Player Account</h3>
                      {playerResult.player.isPartnerDemo && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#F3D59B] bg-[#FFF6E5] px-2 py-0.5 text-[10px] font-semibold text-[#9A6814]">
                          <Lock className="w-2.5 h-2.5" /> Partner Demo
                        </span>
                      )}
                    </div>
                    {playerResult.player.isPartnerDemo && (
                      <div className="rounded-lg border border-[#F3D59B] bg-[#FFF6E5] p-2 text-[11px] text-[#9A6814]">
                        Deposits &amp; withdrawals disabled. Managed from Demo Accounts.
                      </div>
                    )}
                    {[
                      ["Account ID", playerResult.player.displayId || playerResult.player.publicId],
                      ["Ref ID", playerResult.player.publicId],
                      ["Username", playerResult.player.username],
                      ["Email", playerResult.player.email],
                      ["Status", formatStatusLabel(playerResult.player.status)],
                      ["KYC Status", formatStatusLabel(playerResult.player.kycStatus)],
                      ["Country", playerResult.player.countryCode],
                      ["Registered", fmtDateTime(playerResult.player.registeredAt)],
                      ["Last Login", fmtDateTime(playerResult.player.lastLoginAt)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                        <span className="text-[#94A3B8]">{k}</span>
                        <span className="text-[#2D3B4E] font-semibold">{v}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                      <span className="text-[#94A3B8]">Registered By</span>
                      {playerResult.attribution.status === "attributed" && playerResult.attribution.partnerId ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPartner(playerResult.attribution!.partnerId!)}
                          className="text-[#3B73A8] hover:underline font-bold cursor-pointer text-right"
                        >
                          {playerResult.attribution.partnerName} ({playerResult.attribution.partnerCode})
                        </button>
                      ) : (
                        <span className="text-[#64748B] font-medium">Organic / Direct</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#2D3B4E]">Referral Attribution</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusClasses(playerResult.attribution.status === "attributed" ? "active" : "unknown")}`}>
                        {playerResult.attribution.status === "attributed" ? "Attributed" : "Organic"}
                      </span>
                    </div>

                    {playerResult.attribution.status === "organic" ? (
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E8EDF3] p-4 text-center text-[#64748B] font-medium">
                        Organic / No Affiliate Attribution
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Partner</span>
                          <button
                            onClick={() => playerResult.attribution?.partnerId && handleOpenPartner(playerResult.attribution.partnerId)}
                            className="text-[#3B73A8] hover:underline font-bold cursor-pointer"
                          >
                            {playerResult.attribution.partnerName} ({playerResult.attribution.partnerCode})
                          </button>
                        </div>
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Partner Email</span>
                          <span className="text-[#2D3B4E] font-medium">{playerResult.attribution.partnerEmail || "—"}</span>
                        </div>
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Partner Status</span>
                          <span className="text-[#2D3B4E] font-medium">
                            {playerResult.attribution.partnerStatus
                              ? formatStatusLabel(playerResult.attribution.partnerStatus)
                              : "—"}
                          </span>
                        </div>
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Referral Link</span>
                          <span className="font-mono text-[#3B4B5E] font-semibold">{playerResult.attribution.referralLinkUsed || "—"}</span>
                        </div>
                        {playerResult.attribution.promoCodeUsed && (
                          <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                            <span className="text-[#94A3B8]">Promo Code</span>
                            <span className="font-mono text-[#3B4B5E] font-semibold">
                              {playerResult.attribution.promoCodeUsed}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Campaign</span>
                          <span className="text-[#2D3B4E] font-medium">{playerResult.attribution.campaignName || playerResult.attribution.campaignCode || "—"}</span>
                        </div>
                        <div className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                          <span className="text-[#94A3B8]">Parent Master</span>
                          <span className="text-[#2D3B4E] font-medium">
                            {playerResult.attribution.parentPartner
                              ? `${playerResult.attribution.parentPartner.companyName} (${playerResult.attribution.parentPartner.affiliateCode})`
                              : "Direct Master"}
                          </span>
                        </div>
                        <div className="flex justify-between pb-1">
                          <span className="text-[#94A3B8]">First Deposit</span>
                          <span className="text-[#2D3B4E] font-semibold">
                            {fmtDate(playerResult.attribution.firstDepositAt)} ({fmtTzs(playerResult.attribution.firstDepositAmount)})
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] space-y-2.5 text-xs">
                    <h3 className="text-sm font-bold text-[#2D3B4E]">Verified Betting Activity</h3>
                    {[
                      ["Total Deposits", `${fmtTzs(playerResult.activity.totalDeposits)} (${playerResult.activity.depositCount} tx)`],
                      ["Total Withdrawals", `${fmtTzs(playerResult.activity.totalWithdrawals)} (${playerResult.activity.withdrawalCount} tx)`],
                      ["Bets Placed", fmtNum(playerResult.activity.totalBetsPlaced)],
                      ["Settled Bets", fmtNum(playerResult.activity.settledBets)],
                      ["Betting Turnover", fmtTzs(playerResult.activity.bettingTurnover)],
                      ["Total Payouts", fmtTzs(playerResult.activity.totalPayouts)],
                      ["Net GGR", fmtTzs(playerResult.activity.ggr)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between border-b border-[#F1F5F9] pb-1.5">
                        <span className="text-[#94A3B8]">{k}</span>
                        <span className="text-[#2D3B4E] font-bold tabular-nums">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
                </div>
              )}
            </div>
          )}

          {/* 6. PERFORMANCE ANALYTICS */}
          {activeSection === "analytics" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AreaMetricChart
                  title="Partner Growth"
                  subtitle="New partner registrations per day"
                  data={(overview?.series || []).map((d) => ({ label: d.date, value: d.partners }))}
                  accentColor="#56C3E8"
                />
                <AreaMetricChart
                  title="Player Registrations Trend"
                  subtitle="Referred players over selected period"
                  data={(overview?.series || []).map((d) => ({ label: d.date, value: d.registrations }))}
                  accentColor="#3B4B5E"
                />
                <BarMetricChart
                  title="Deposits Trend"
                  subtitle="Daily referred player deposits"
                  data={(overview?.series || []).map((d) => ({ label: d.date, value: d.deposits }))}
                  isCurrency
                  accentColor="#F2C97D"
                />
                <BarMetricChart
                  title="Revenue (GGR)"
                  subtitle="Daily net gaming revenue"
                  data={(overview?.series || []).map((d) => ({ label: d.date, value: d.revenue }))}
                  isCurrency
                  accentColor="#3B4B5E"
                />
              </div>

              <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                <h3 className="text-sm font-bold text-[#2D3B4E] mb-3">Partner Growth / Decline Monitor (30d)</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#94A3B8] border-b border-[#E8EDF3]">
                      <tr>
                        <th className="py-2 pr-2">Partner</th>
                        <th className="py-2 pr-2 text-right">Clicks</th>
                        <th className="py-2 pr-2 text-right">Players</th>
                        <th className="py-2 pr-2 text-right">Deposits</th>
                        <th className="py-2 pr-2 text-right">Revenue</th>
                        <th className="py-2 text-right">30d Trend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {partners.map((p) => (
                        <tr key={p.id} className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC]">
                          <td className="py-2.5 pr-2">
                            <button onClick={() => handleOpenPartner(p.id)} className="text-[#2D3B4E] font-bold hover:text-[#3B73A8] cursor-pointer">
                              {p.companyName}
                            </button>
                          </td>
                          <td className="py-2.5 pr-2 text-right tabular-nums">{fmtNum(p.clicks)}</td>
                          <td className="py-2.5 pr-2 text-right tabular-nums">{fmtNum(p.totalPlayers)}</td>
                          <td className="py-2.5 pr-2 text-right tabular-nums">{fmtTzs(p.totalDeposits)}</td>
                          <td className="py-2.5 pr-2 text-right tabular-nums font-bold text-[#2D3B4E]">{fmtTzs(p.eligibleRevenue)}</td>
                          <td className="py-2.5 text-right"><TrendBadge pct={p.trendPct} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. CAMPAIGNS */}
          {activeSection === "campaigns" && (
            <CampaignsPanel
              canManage={hasPerm("manager.campaigns.manage")}
              onOpenPartner={handleOpenPartner}
            />
          )}

          {/* 7B. PLAYER WITHDRAWAL APPROVALS */}
          {activeSection === "withdrawals" && (
            <WithdrawalsPanel
              canManage={hasPerm("manager.finance.manage")}
              onInvestigatePlayer={handleInvestigatePlayer}
              onOpenPartner={handleOpenPartner}
              onPendingCountChange={setPendingWdCount}
            />
          )}

          {/* 8. FINANCIAL STATISTICS */}
          {activeSection === "finance" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2.5">
                <select value={finPartnerId} onChange={(e) => setFinPartnerId(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#2D3B4E]">
                  <option value="">All Partners</option>
                  {(financeData?.partnersList || []).map((p) => (
                    <option key={p.id} value={String(p.id)}>{p.companyName} ({p.affiliateCode})</option>
                  ))}
                </select>
                <select value={finCountry} onChange={(e) => setFinCountry(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#2D3B4E]">
                  <option value="all">All Countries</option>
                  <option value="TZ">Tanzania (TZ)</option>
                  <option value="KE">Kenya (KE)</option>
                  <option value="UG">Uganda (UG)</option>
                </select>
                <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="rounded-xl border border-[#F2D9B3] bg-[#FFF8EE] px-3 py-2 text-xs font-semibold text-[#8C6120]">
                  {DATE_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </select>
              </div>

              {financeData?.formula && (
                <div className="rounded-2xl border border-[#F2D9B3] bg-[#FFF9F0] p-3.5 text-xs text-[#705324]">
                  <strong className="text-[#3B4B5E]">Commissionable Revenue Policy:</strong>{" "}
                  GGR = {financeData.formula.ggr}. NGR = {financeData.formula.ngr}. {financeData.formula.note}
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  ["Total Deposits", fmtTzs(financeData?.summary.totalDeposits ?? 0)],
                  ["Total Withdrawals", fmtTzs(financeData?.summary.totalWithdrawals ?? 0)],
                  ["Betting Turnover", fmtTzs(financeData?.summary.bettingTurnover ?? 0)],
                  ["Eligible GGR", fmtTzs(financeData?.summary.eligibleGgr ?? 0)],
                  ["Settled Stakes", fmtTzs(financeData?.summary.settledStakes ?? 0)],
                  ["Settled Payouts", fmtTzs(financeData?.summary.settledPayouts ?? 0)],
                  ["Eligible NGR", fmtTzs(financeData?.summary.eligibleNgr ?? 0)],
                  ["Commissions Generated", fmtTzs(financeData?.summary.totalCommissions ?? 0)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-2xl border border-[#E8EDF3] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                    <div className="text-[11px] font-medium text-[#94A3B8]">{k}</div>
                    <div className="text-base font-extrabold text-[#2D3B4E] tabular-nums mt-1">{v}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 overflow-x-auto shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                  <h3 className="text-sm font-bold text-[#2D3B4E] mb-3">Partner Revenue Contribution</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#94A3B8] border-b border-[#E8EDF3]">
                      <tr>
                        <th className="py-2 pr-2">Partner</th>
                        <th className="py-2 pr-2 text-right">Deposits</th>
                        <th className="py-2 pr-2 text-right">Turnover</th>
                        <th className="py-2 pr-2 text-right">NGR</th>
                        <th className="py-2 text-right">Commission</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(financeData?.partnerBreakdown || []).map((p) => (
                        <tr key={p.id} className="border-b border-[#F1F5F9]">
                          <td className="py-2.5 pr-2">
                            <button onClick={() => handleOpenPartner(p.id)} className="text-[#2D3B4E] hover:text-[#3B73A8] font-semibold cursor-pointer">
                              {p.companyName}
                            </button>
                          </td>
                          <td className="py-2.5 pr-2 text-right tabular-nums">{fmtTzs(p.deposits)}</td>
                          <td className="py-2.5 pr-2 text-right tabular-nums">{fmtTzs(p.turnover)}</td>
                          <td className="py-2.5 pr-2 text-right tabular-nums font-semibold text-[#3B4B5E]">{fmtTzs(p.ngr)}</td>
                          <td className="py-2.5 text-right tabular-nums font-bold text-[#2D3B4E]">{fmtTzs(p.commissions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 overflow-x-auto shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                  <h3 className="text-sm font-bold text-[#2D3B4E] mb-3">Partner Payout Requests</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#94A3B8] border-b border-[#E8EDF3]">
                      <tr>
                        <th className="py-2 pr-2">Partner</th>
                        <th className="py-2 pr-2 text-right">Amount</th>
                        <th className="py-2 pr-2">Status</th>
                        {hasPerm("manager.finance.manage") && <th className="py-2 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {(financeData?.payouts || []).length === 0 ? (
                        <tr><td colSpan={4} className="py-6 text-center text-[#94A3B8]">No payout requests yet.</td></tr>
                      ) : (
                        (financeData?.payouts || []).map((pay) => (
                          <tr key={pay.id} className="border-b border-[#F1F5F9]">
                            <td className="py-2.5 pr-2">
                              <div className="font-semibold text-[#2D3B4E]">{pay.companyName}</div>
                              <div className="text-[10px] text-[#94A3B8]">{pay.payoutMethod} · {pay.payoutAccount}</div>
                            </td>
                            <td className="py-2.5 pr-2 text-right tabular-nums font-bold">{fmtTzs(pay.amount)}</td>
                            <td className="py-2.5 pr-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusClasses(pay.status)}`}>
                                {formatStatusLabel(pay.status)}
                              </span>
                            </td>
                            {hasPerm("manager.finance.manage") && (
                              <td className="py-2.5 text-right space-x-1">
                                {pay.status === "pending" && (
                                  <>
                                    <button onClick={() => processPayout(pay.id, "paid")} className="px-2.5 py-1 rounded-lg bg-[#3B4B5E] text-white text-[10px] font-semibold cursor-pointer">Paid</button>
                                    <button onClick={() => processPayout(pay.id, "rejected")} className="px-2.5 py-1 rounded-lg bg-[#FFF0F3] text-[#C83755] text-[10px] font-semibold cursor-pointer">Reject</button>
                                  </>
                                )}
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 9. REPORTS */}
          {activeSection === "reports" && <ReportsPanel />}

          {/* 10. NOTIFICATIONS */}
          {activeSection === "notifications" && (
            <NotificationsPanel onUnreadChange={setUnreadCount} />
          )}

          {/* 11. SETTINGS */}
          {activeSection === "settings" && <SettingsPanel />}

          {/* 12. AUDIT LOGS */}
          {activeSection === "audit" && <AuditLogsPanel />}
        </main>
      </div>
    </div>
  );
}
