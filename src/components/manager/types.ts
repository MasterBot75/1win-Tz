export type ManagerNavSection =
  | "overview"
  | "partners"
  | "sub-partners"
  | "applications"
  | "demo-accounts"
  | "bonus-cards"
  | "players"
  | "analytics"
  | "campaigns"
  | "withdrawals"
  | "finance"
  | "reports"
  | "notifications"
  | "settings"
  | "audit";

export interface ManagerSessionInfo {
  id: number;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  roleLabel: string;
  permissions: string[];
}

export interface OverviewResponse {
  range: string;
  label: string;
  partners: {
    total: number;
    active: number;
    pending: number;
    suspended: number;
    masters: number;
    subPartners: number;
  };
  players: {
    totalReferred: number;
    newRegistrations: number;
    newRegistrationsTrend: number;
    verified: number;
    ftds: number;
    ftdsTrend: number;
    active: number;
    inactive: number;
    totalClicks: number;
  };
  finance: {
    totalDeposits: number;
    depositsTrend: number;
    totalWithdrawals: number;
    withdrawalsTrend: number;
    bettingTurnover: number;
    turnoverTrend: number;
    eligibleGgr: number;
    eligibleNgr: number;
    ggrTrend: number;
    totalCommissions: number;
  };
  series: Array<{
    date: string;
    registrations: number;
    partners: number;
    deposits: number;
    turnover: number;
    revenue: number;
  }>;
  topPartners: Array<{
    id: number;
    affiliateCode: string;
    companyName: string;
    partnerTier: string;
    status: string;
    registrations: number;
    ftds: number;
    deposits: number;
    ngr: number;
    commissions: number;
  }>;
}

export interface PartnerListItem {
  id: number;
  applicationId: string;
  affiliateCode: string;
  companyName: string;
  contactName: string;
  contactPhone: string | null;
  email: string;
  countryCode: string;
  trafficSource: string;
  commissionModel: string;
  revshareRate: number;
  cpaAmountTzs: number;
  partnerTier: string;
  parentAffiliateId: number | null;
  parentCompanyName: string | null;
  status: string;
  createdAt: string;
  activatedAt: string | null;
  subPartnersCount: number;
  clicks: number;
  totalPlayers: number;
  registrations: number;
  ftds: number;
  totalDeposits: number;
  bettingTurnover: number;
  eligibleRevenue: number;
  commissions: number;
  trendPct: number;
}

export interface ApplicationItem {
  id: number;
  userId: number;
  applicationId: string;
  affiliateCode: string;
  companyName: string;
  contactName: string | null;
  contactPhone: string | null;
  email: string;
  username: string;
  websiteUrl: string | null;
  platformInfo: string | null;
  countryCode: string;
  trafficSource: string;
  commissionModel: string;
  partnerTier: string;
  parentAffiliateId: number | null;
  parentAffiliateCode: string | null;
  parentCompanyName: string | null;
  status: string;
  reviewNotes: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  activatedAt: string | null;
  createdAt: string;
}

export const DATE_PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 Days" },
  { key: "30d", label: "Last 30 Days" },
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "this_year", label: "This Year" },
  { key: "custom", label: "Custom" },
] as const;

export function fmtTzs(val: number | string | null | undefined): string {
  const n = typeof val === "string" ? parseFloat(val) : Number(val ?? 0);
  if (!Number.isFinite(n)) return "TZS 0";
  const sign = n < 0 ? "-" : "";
  return `${sign}TZS ${Math.abs(n).toLocaleString("en-US", {
    maximumFractionDigits: Math.abs(n) < 100 && n !== 0 ? 2 : 0,
  })}`;
}

export function fmtNum(val: number | string | null | undefined): string {
  const n = typeof val === "string" ? parseFloat(val) : Number(val ?? 0);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function fmtDate(val: string | Date | null | undefined): string {
  if (!val) return "—";
  const d = typeof val === "string" ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function fmtDateTime(val: string | Date | null | undefined): string {
  if (!val) return "—";
  const d = typeof val === "string" ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getStatusClasses(status: string): string {
  const s = (status || "").toLowerCase();
  if (s === "active" || s === "approved" || s === "paid" || s === "processed" || s === "verified") {
    return "bg-emerald-50 text-emerald-700 border border-emerald-200";
  }
  if (s === "pending" || s === "awaiting_approval") {
    return "bg-[#FFF6E5] text-[#B7791F] border border-[#F3D59B]";
  }
  if (s === "under_review") {
    return "bg-[#EBF8FF] text-[#1D78A3] border border-[#BFE6F7]";
  }
  if (s === "suspended" || s === "disabled") {
    return "bg-orange-50 text-orange-700 border border-orange-200";
  }
  if (s === "rejected" || s === "failed" || s === "reversed") {
    return "bg-[#FFF0F3] text-[#C83755] border border-[#F7C3CE]";
  }
  return "bg-slate-100 text-slate-600 border border-slate-200";
}

export function formatStatusLabel(status: string): string {
  return (status || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
