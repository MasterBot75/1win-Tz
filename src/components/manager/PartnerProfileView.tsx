"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Ban,
  Edit3,
  MessageSquarePlus,
  Link2,
  Users,
  TrendingUp,
  TrendingDown,
  Save,
  X,
  Copy,
  Check,
  Plus,
} from "lucide-react";
import {
  fmtDate,
  fmtDateTime,
  fmtNum,
  fmtTzs,
  formatStatusLabel,
  getStatusClasses,
} from "./types";
import DemoAccountsPanel from "./DemoAccountsPanel";

interface PartnerProfileData {
  partner: {
    id: number;
    applicationId: string;
    affiliateCode: string;
    companyName: string;
    contactName: string | null;
    contactPhone: string | null;
    websiteUrl: string | null;
    platformInfo: string | null;
    email: string;
    username: string;
    countryCode: string;
    trafficSource: string;
    commissionModel: string;
    revshareRate: number;
    cpaAmountTzs: number;
    cpaMinDepositTzs: number;
    partnerTier: string;
    status: string;
    payoutMethod: string;
    payoutAccount: string;
    createdAt: string;
    activatedAt: string | null;
    parent: { id: number; affiliateCode: string; companyName: string } | null;
  };
  metrics: {
    totalClicks: number;
    uniqueVisitors: number;
    registrations: number;
    ftds: number;
    repeatDepositors: number;
    activePlayers: number;
    inactivePlayers: number;
    totalDeposits: number;
    totalWithdrawals: number;
    bettingTurnover: number;
    eligibleGgr: number;
    eligibleNgr: number;
    commissionGenerated: number;
  };
  comparison: {
    label: string;
    registrations: { current: number; previous: number; changePct: number };
    ftds: { current: number; previous: number; changePct: number };
    deposits: { current: number; previous: number; changePct: number };
    turnover: { current: number; previous: number; changePct: number };
  };
  alerts: Array<{ severity: "warning" | "critical" | "success"; code: string; message: string }>;
  links: Array<{
    id: number;
    slug: string;
    campaignName: string;
    campaignCode: string | null;
    targetPath?: string;
    promoCode: string | null;
    status: string;
    clicksCount: number;
  }>;
  subPartners: Array<{
    id: number;
    affiliateCode: string;
    companyName: string;
    status: string;
    createdAt: string;
  }>;
  players: Array<{
    userId: number;
    publicId: string;
    username: string;
    countryCode: string;
    promoCodeUsed?: string | null;
    registeredAt: string;
    firstDepositAt: string | null;
    totalDeposits: number;
    totalStakes: number;
    ngr: number;
  }>;
  notes: Array<{
    id: number;
    category: string;
    noteText: string;
    previousStatus: string | null;
    newStatus: string | null;
    createdAt: string;
    authorUsername: string;
  }>;
}

const COMPARE_OPTIONS = [
  { key: "today", label: "Today vs Yesterday" },
  { key: "7d", label: "This Week vs Last Week" },
  { key: "this_month", label: "This Month vs Last Month" },
  { key: "30d", label: "Last 30 Days vs Prior 30" },
];

export default function PartnerProfileView({
  affiliateId,
  canManage,
  onBack,
  onOpenPartner,
  onInvestigatePlayer,
}: {
  affiliateId: number;
  canManage: boolean;
  onBack: () => void;
  onOpenPartner: (id: number) => void;
  onInvestigatePlayer: (publicId: string) => void;
}) {
  const [compare, setCompare] = useState("this_month");
  const [data, setData] = useState<PartnerProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [noteText, setNoteText] = useState("");
  const [noteCategory, setNoteCategory] = useState<
    "general" | "performance" | "compliance" | "support" | "fraud_review"
  >("performance");

  const [editing, setEditing] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkForm, setLinkForm] = useState({
    campaignName: "Player Registration",
    targetPath: "/",
    customSlug: "",
    promoCode: "",
  });
  const [linkFeedback, setLinkFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    companyName: "",
    contactName: "",
    contactPhone: "",
    commissionModel: "revshare",
    revshareRate: "30",
    cpaAmountTzs: "15000",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}?compare=${compare}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load partner profile.");
      setData(json);
      setEditForm({
        companyName: json.partner.companyName || "",
        contactName: json.partner.contactName || "",
        contactPhone: json.partner.contactPhone || "",
        commissionModel: json.partner.commissionModel || "revshare",
        revshareRate: String(json.partner.revshareRate ?? 0),
        cpaAmountTzs: String(json.partner.cpaAmountTzs ?? 0),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profile.");
    } finally {
      setLoading(false);
    }
  }, [affiliateId, compare]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStatus(status: string, reason?: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_status", status, reason }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error || "Could not update partner status.");
      } else {
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          companyName: editForm.companyName,
          contactName: editForm.contactName,
          contactPhone: editForm.contactPhone,
          commissionModel: editForm.commissionModel,
          revshareRate: Number(editForm.revshareRate),
          cpaAmountTzs: Number(editForm.cpaAmountTzs),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error || "Failed to update partner.");
      } else {
        setEditing(false);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_note",
          noteText: noteText.trim(),
          category: noteCategory,
        }),
      });
      if (res.ok) {
        setNoteText("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLinkFeedback(null);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_link",
          campaignName: linkForm.campaignName.trim() || "Player Registration",
          targetPath: linkForm.targetPath,
          customSlug: linkForm.customSlug.trim() || undefined,
          promoCode: linkForm.promoCode.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLinkFeedback({ type: "err", text: json.error || "Could not generate registration link." });
        return;
      }
      const origin = typeof window !== "undefined" ? window.location.origin : "https://1whf.cc";
      const fullUrl = `${origin}/go/${json.link.slug}`;
      setLinkFeedback({ type: "ok", text: `Generated: ${fullUrl}` });
      navigator.clipboard?.writeText(fullUrl).catch(() => {});
      setCopiedLinkId(json.link.id);
      setTimeout(() => setCopiedLinkId(null), 2000);
      setShowLinkForm(false);
      setLinkForm({
        campaignName: "Player Registration",
        targetPath: "/",
        customSlug: "",
        promoCode: "",
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleLink(linkId: number, currentStatus: string) {
    const nextStatus = currentStatus === "active" ? "disabled" : "active";
    setBusy(true);
    setLinkFeedback(null);
    try {
      const res = await fetch(`/api/manager/partners/${affiliateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_link",
          linkId,
          status: nextStatus,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLinkFeedback({ type: "err", text: json.error || "Could not update link status." });
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  function handleCopyLink(linkId: number, slug: string) {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://1whf.cc";
    navigator.clipboard?.writeText(`${origin}/go/${slug}`).catch(() => {});
    setCopiedLinkId(linkId);
    setTimeout(() => setCopiedLinkId(null), 1600);
  }

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-10 text-center text-sm text-[#64748B]">
        Loading partner profile…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs text-[#516176] hover:text-[#1E293B] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Partners
        </button>
        <div className="rounded-2xl border border-[#F7C3CE] bg-rose-500/10 p-6 text-sm text-[#C83755]">
          {error || "Partner not found."}
        </div>
      </div>
    );
  }

  const { partner, metrics, comparison, alerts, links, subPartners, players, notes } = data;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] hover:border-[#BFE6D5] flex items-center justify-center text-[#516176] hover:text-[#1E293B] transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[#2D3B4E]">{partner.companyName}</h2>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getStatusClasses(partner.status)}`}>
                {formatStatusLabel(partner.status)}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#EEF2F6] text-[#516176] border border-[#E8EDF3]">
                {partner.partnerTier === "sub_partner" ? "Sub-Partner" : "Master Partner"}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              {partner.affiliateCode} · {partner.applicationId} · {partner.email}
            </p>
          </div>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {partner.status !== "active" && (
              <button
                disabled={busy}
                onClick={() => updateStatus("active", "Activated by manager from profile view")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve / Activate
              </button>
            )}
            {partner.status === "active" && (
              <button
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt("Reason for suspending this partner:");
                  if (reason !== null) updateStatus("suspended", reason || "Suspended by manager");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" /> Suspend
              </button>
            )}
            <button
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] hover:border-[#BFE6D5] px-3 py-1.5 text-xs font-semibold text-[#3B4B5E] cursor-pointer"
            >
              {editing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              {editing ? "Cancel Edit" : "Edit Terms"}
            </button>
          </div>
        )}
      </div>

      {/* Automatic Performance Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((al, i) => (
            <div
              key={`${al.code}-${i}`}
              className={`rounded-lg border p-3 flex items-center gap-2.5 text-xs ${
                al.severity === "critical"
                  ? "border-[#F7C3CE] bg-[#FFF0F3] text-[#C83755]"
                  : al.severity === "success"
                  ? "border-[#BFE6D5] bg-[#ECF8F3] text-[#1E8A60]"
                  : "border-[#F3D59B] bg-[#FFF6E5] text-[#9A6814]"
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{al.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Edit Terms Panel */}
      {editing && (
        <form
          onSubmit={saveProfile}
          className="rounded-2xl border border-[#BFE6D5] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          <div>
            <label className="text-[11px] text-[#64748B]">Company / Partner Name</label>
            <input
              value={editForm.companyName}
              onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#64748B]">Contact Name</label>
            <input
              value={editForm.contactName}
              onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#64748B]">Contact Phone</label>
            <input
              value={editForm.contactPhone}
              onChange={(e) => setEditForm({ ...editForm, contactPhone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#64748B]">Commission Model</label>
            <select
              value={editForm.commissionModel}
              onChange={(e) => setEditForm({ ...editForm, commissionModel: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            >
              <option value="revshare">RevShare</option>
              <option value="cpa">CPA</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-[#64748B]">RevShare Rate (%)</label>
            <input
              type="number"
              min={0}
              max={70}
              step="0.5"
              value={editForm.revshareRate}
              onChange={(e) => setEditForm({ ...editForm, revshareRate: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#64748B]">CPA Amount (TZS)</label>
            <input
              type="number"
              min={0}
              value={editForm.cpaAmountTzs}
              onChange={(e) => setEditForm({ ...editForm, cpaAmountTzs: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#2D3B4E]"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save Changes
            </button>
          </div>
        </form>
      )}

      {/* General Info + Period Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 space-y-2.5 text-xs">
          <h3 className="text-sm font-semibold text-[#2D3B4E] mb-2">Partner Details</h3>
          {[
            ["Partner ID", partner.affiliateCode],
            ["Full / Contact", partner.contactName || partner.companyName],
            ["Phone", partner.contactPhone || "—"],
            ["Country", partner.countryCode],
            ["Traffic Source", partner.trafficSource],
            ["Registered", fmtDate(partner.createdAt)],
            ["Activated", fmtDate(partner.activatedAt)],
            ["Commission", `${partner.commissionModel.toUpperCase()} · ${partner.revshareRate}% / ${fmtTzs(partner.cpaAmountTzs)}`],
            ["Payout", `${partner.payoutMethod.toUpperCase()} · ${partner.payoutAccount}`],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 border-b border-[#EEF2F6] pb-1.5">
              <span className="text-[#64748B]">{k}</span>
              <span className="text-[#2D3B4E] font-medium text-right">{v}</span>
            </div>
          ))}
          {partner.parent && (
            <div className="flex justify-between gap-2 pt-1">
              <span className="text-[#64748B]">Parent Partner</span>
              <button
                onClick={() => onOpenPartner(partner.parent!.id)}
                className="text-[#3B4B5E] hover:underline font-medium cursor-pointer"
              >
                {partner.parent.companyName} ({partner.parent.affiliateCode})
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-2 rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#2D3B4E]">Period Comparison</h3>
              <p className="text-xs text-[#64748B]">{comparison.label}</p>
            </div>
            <select
              value={compare}
              onChange={(e) => setCompare(e.target.value)}
              className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#3B4B5E]"
            >
              {COMPARE_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {[
              { label: "Registrations", obj: comparison.registrations, curr: false },
              { label: "First-Time Depositors", obj: comparison.ftds, curr: false },
              { label: "Deposits", obj: comparison.deposits, curr: true },
              { label: "Turnover", obj: comparison.turnover, curr: true },
            ].map((item) => {
              const up = item.obj.changePct >= 0;
              return (
                <div key={item.label} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] text-[#64748B]">{item.label}</div>
                  <div className="text-base font-bold text-[#2D3B4E] tabular-nums mt-1">
                    {item.curr ? fmtTzs(item.obj.current) : fmtNum(item.obj.current)}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                    Prev: {item.curr ? fmtTzs(item.obj.previous) : fmtNum(item.obj.previous)}
                  </div>
                  <div
                    className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${
                      up ? "text-[#3B4B5E]" : "text-[#E85D75]"
                    }`}
                  >
                    {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {up ? "+" : ""}
                    {item.obj.changePct}%
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lifetime KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 text-xs">
            {[
              ["Total Clicks", fmtNum(metrics.totalClicks)],
              ["Unique Visitors", fmtNum(metrics.uniqueVisitors)],
              ["Registrations", fmtNum(metrics.registrations)],
              ["FTDs", fmtNum(metrics.ftds)],
              ["Repeat Depositors", fmtNum(metrics.repeatDepositors)],
              ["Active Players", fmtNum(metrics.activePlayers)],
              ["Inactive Players", fmtNum(metrics.inactivePlayers)],
              ["Deposits", fmtTzs(metrics.totalDeposits)],
              ["Withdrawals", fmtTzs(metrics.totalWithdrawals)],
              ["Turnover", fmtTzs(metrics.bettingTurnover)],
              ["Eligible GGR", fmtTzs(metrics.eligibleGgr)],
              ["Eligible NGR", fmtTzs(metrics.eligibleNgr)],
              ["Commission", fmtTzs(metrics.commissionGenerated)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-[#F8FAFC] border border-[#E8EDF3] px-2.5 py-2">
                <div className="text-[10px] text-[#64748B]">{k}</div>
                <div className="font-semibold text-[#2D3B4E] tabular-nums mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Partner Demo Accounts */}
      {canManage && (
        <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
          <DemoAccountsPanel
            fixedAffiliateId={partner.id}
            fixedPartnerName={partner.companyName}
            compact
          />
        </div>
      )}

      {/* Partner-Created Promo Codes */}
      {(() => {
        const promoLinks = links.filter((l) => l.promoCode && l.promoCode.trim().length > 0);
        return (
          <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-[#0075FF]" />
                <h3 className="text-sm font-semibold text-[#2D3B4E]">
                  Partner Promo Codes ({promoLinks.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#64748B]">
                Synced from partner dashboard
              </span>
            </div>
            {promoLinks.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-2">
                This partner has not created any custom promo codes yet.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {promoLinks.map((l) => {
                  const codeUpper = (l.promoCode || "").toUpperCase();
                  const regsWithCode = players.filter(
                    (p) => (p.promoCodeUsed || "").toUpperCase() === codeUpper
                  ).length;
                  return (
                    <div
                      key={`promo-${l.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-extrabold tracking-wider text-[#2D3B4E]">
                            {codeUpper}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              l.status === "active"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {l.status}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {l.campaignName} · {fmtNum(l.clicksCount)} clicks · {regsWithCode} reg
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(codeUpper);
                          setCopiedLinkId(l.id);
                          setTimeout(() => setCopiedLinkId(null), 1500);
                        }}
                        className="shrink-0 rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#3B4B5E] hover:bg-[#F1F5F9] cursor-pointer"
                        title="Copy promo code"
                      >
                        {copiedLinkId === l.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Links & Sub-Partners */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#3B4B5E]" />
              <h3 className="text-sm font-semibold text-[#2D3B4E]">
                Player Registration &amp; Referral Links ({links.length})
              </h3>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowLinkForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                {showLinkForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                {showLinkForm ? "Cancel" : "Generate Registration Link"}
              </button>
            )}
          </div>

          {linkFeedback && (
            <div
              className={`mb-3 rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                linkFeedback.type === "ok"
                  ? "border-[#BFE6D5] bg-[#ECF8F3] text-[#1E8A60]"
                  : "border-[#F7C3CE] bg-[#FFF0F3] text-[#C83755]"
              }`}
            >
              <span className="break-all font-medium">{linkFeedback.text}</span>
              <button type="button" onClick={() => setLinkFeedback(null)} className="cursor-pointer shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showLinkForm && canManage && (
            <form
              onSubmit={handleGenerateLink}
              className="mb-3 rounded-xl border border-[#E8EDF3] bg-[#F8FAFC] p-3 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Campaign Name</label>
                  <input
                    required
                    value={linkForm.campaignName}
                    onChange={(e) => setLinkForm({ ...linkForm, campaignName: e.target.value })}
                    placeholder="Player Registration"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[#2D3B4E]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Landing Page</label>
                  <select
                    value={linkForm.targetPath}
                    onChange={(e) => setLinkForm({ ...linkForm, targetPath: e.target.value })}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[#2D3B4E]"
                  >
                    <option value="/">Home Page (Unregistered View)</option>
                    <option value="/auth/register">Direct Register Form (/auth/register)</option>
                    <option value="/casino">Casino (/casino)</option>
                    <option value="/football">Football (/football)</option>
                    <option value="/live">Live Betting (/live)</option>
                    <option value="/promotions">Promotions (/promotions)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Custom Slug (optional)</label>
                  <input
                    value={linkForm.customSlug}
                    onChange={(e) => setLinkForm({ ...linkForm, customSlug: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[#2D3B4E]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#64748B] mb-1">Promo Code (optional)</label>
                  <input
                    value={linkForm.promoCode}
                    onChange={(e) => setLinkForm({ ...linkForm, promoCode: e.target.value })}
                    placeholder="e.g. DARBONUS"
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[#2D3B4E] uppercase"
                  />
                </div>
              </div>
              {partner.status !== "active" && (
                <div className="text-[10px] text-[#9A6814] bg-[#FFF6E5] border border-[#F3D59B] rounded-md px-2.5 py-1.5">
                  This partner is currently <strong>{formatStatusLabel(partner.status)}</strong>. The link will be created as disabled until you approve &amp; activate the partner.
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Link2 className="w-3 h-3" /> {busy ? "Creating…" : "Create & Copy Link"}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#64748B] border-b border-[#E8EDF3]">
                <tr>
                  <th className="py-2 pr-2">Campaign</th>
                  <th className="py-2 pr-2">Registration URL</th>
                  <th className="py-2 pr-2 text-right">Clicks</th>
                  <th className="py-2 pr-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {links.length === 0 ? (
                  <tr><td colSpan={5} className="py-4 text-center text-[#94A3B8]">No links created yet.</td></tr>
                ) : (
                  links.map((l) => (
                    <tr key={l.id} className="border-b border-[#F1F5F9]">
                      <td className="py-2 pr-2">
                        <div className="font-semibold text-[#2D3B4E]">{l.campaignName}</div>
                        <div className="text-[10px] text-[#94A3B8]">
                          → {l.targetPath || "/"}
                          {l.promoCode ? ` · Promo: ${l.promoCode}` : ""}
                        </div>
                      </td>
                      <td className="py-2 pr-2 font-mono text-[#3B4B5E] whitespace-nowrap">
                        /go/{l.slug}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{fmtNum(l.clicksCount)}</td>
                      <td className="py-2 pr-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusClasses(l.status)}`}>
                          {formatStatusLabel(l.status)}
                        </span>
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(l.id, l.slug)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EEF2F6] px-2 py-1 text-[10px] font-semibold text-[#3B4B5E] cursor-pointer"
                            title="Copy full URL"
                          >
                            {copiedLinkId === l.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            {copiedLinkId === l.id ? "Copied" : "Copy"}
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleLink(l.id, l.status)}
                              className={`rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                                l.status === "active"
                                  ? "bg-[#FFF0F3] text-[#C83755] hover:bg-[#FFE0E7]"
                                  : "bg-[#ECF8F3] text-[#1E8A60] hover:bg-[#D8F1E6]"
                              }`}
                            >
                              {l.status === "active" ? "Disable" : "Enable"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-[#3B4B5E]" />
            <h3 className="text-sm font-semibold text-[#2D3B4E]">Sub-Partners ({subPartners.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#64748B] border-b border-[#E8EDF3]">
                <tr>
                  <th className="py-2 pr-2">Code</th>
                  <th className="py-2 pr-2">Partner</th>
                  <th className="py-2 pr-2">Joined</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {subPartners.length === 0 ? (
                  <tr><td colSpan={4} className="py-4 text-center text-[#94A3B8]">No sub-partners recruited yet.</td></tr>
                ) : (
                  subPartners.map((sp) => (
                    <tr key={sp.id} className="border-b border-[#F1F5F9]">
                      <td className="py-2 pr-2 font-mono text-[#3B4B5E]">{sp.affiliateCode}</td>
                      <td className="py-2 pr-2">
                        <button onClick={() => onOpenPartner(sp.id)} className="text-[#2D3B4E] hover:text-[#3B4B5E] hover:underline cursor-pointer">
                          {sp.companyName}
                        </button>
                      </td>
                      <td className="py-2 pr-2 text-[#64748B]">{fmtDate(sp.createdAt)}</td>
                      <td className="py-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(sp.status)}`}>
                          {formatStatusLabel(sp.status)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Referred Players & Private Notes */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
          <h3 className="text-sm font-semibold text-[#2D3B4E] mb-3">
            Referred Players ({players.length})
          </h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="text-[#64748B] border-b border-[#E8EDF3] sticky top-0 bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
                <tr>
                  <th className="py-2 pr-2">Player ID</th>
                  <th className="py-2 pr-2">Registered</th>
                  <th className="py-2 pr-2">FTD</th>
                  <th className="py-2 pr-2">Deposits</th>
                  <th className="py-2">NGR</th>
                </tr>
              </thead>
              <tbody>
                {players.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-[#94A3B8]">No referred players yet.</td></tr>
                ) : (
                  players.map((pl) => (
                    <tr key={pl.userId} className="border-b border-[#F1F5F9] hover:bg-[#F4F7FA]">
                      <td className="py-2 pr-2">
                        <button
                          onClick={() => onInvestigatePlayer(pl.publicId)}
                          className="font-mono text-[#3B4B5E] hover:underline cursor-pointer"
                        >
                          {pl.publicId}
                        </button>
                      </td>
                      <td className="py-2 pr-2 text-[#516176]">{fmtDate(pl.registeredAt)}</td>
                      <td className="py-2 pr-2 text-[#516176]">{fmtDate(pl.firstDepositAt)}</td>
                      <td className="py-2 pr-2 tabular-nums">{fmtTzs(pl.totalDeposits)}</td>
                      <td className={`py-2 tabular-nums font-medium ${pl.ngr >= 0 ? "text-[#3B4B5E]" : "text-[#E85D75]"}`}>
                        {fmtTzs(pl.ngr)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-2 rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <MessageSquarePlus className="w-4 h-4 text-[#3B4B5E]" />
            <h3 className="text-sm font-semibold text-[#2D3B4E]">Private Manager Notes</h3>
          </div>
          <p className="text-[11px] text-[#94A3B8] mb-3">
            Internal only — never visible to partners.
          </p>

          {canManage && (
            <form onSubmit={addNote} className="space-y-2 mb-4">
              <div className="flex gap-2">
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value as typeof noteCategory)}
                  className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] text-[#3B4B5E]"
                >
                  <option value="performance">Performance</option>
                  <option value="general">General</option>
                  <option value="compliance">Compliance</option>
                  <option value="support">Support</option>
                  <option value="fraud_review">Fraud Review</option>
                </select>
                <button
                  type="submit"
                  disabled={busy || !noteText.trim()}
                  className="ml-auto rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Add Note
                </button>
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g., Performance declined this month. Follow up with partner..."
                className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
              />
            </form>
          )}

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {notes.length === 0 ? (
              <p className="text-xs text-[#94A3B8] text-center py-4">No internal notes recorded.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748B] mb-1">
                    <span className="font-semibold text-[#3B4B5E] uppercase">{n.category.replace(/_/g, " ")}</span>
                    <span>{fmtDateTime(n.createdAt)}</span>
                  </div>
                  <p className="text-[#3B4B5E] leading-relaxed">{n.noteText}</p>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    By {n.authorUsername}
                    {n.previousStatus && n.newStatus ? ` · ${n.previousStatus} → ${n.newStatus}` : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
