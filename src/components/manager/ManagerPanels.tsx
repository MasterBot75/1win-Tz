"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Download,
  Printer,
  FileSpreadsheet,
  ShieldCheck,
  CheckCheck,
  AlertCircle,
  UserPlus,
  Link2,
  Ban,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import {
  DATE_PRESETS,
  fmtDate,
  fmtDateTime,
  fmtNum,
  fmtTzs,
  formatStatusLabel,
  getStatusClasses,
} from "./types";

/* ================= SUB-PARTNERS & HIERARCHY TREE ================= */
export function SubPartnersPanel({
  canManage,
  onOpenPartner,
}: {
  canManage: boolean;
  onOpenPartner: (id: number) => void;
}) {
  const [data, setData] = useState<{
    tree: Array<{
      id: number;
      affiliateCode: string;
      companyName: string;
      email: string;
      status: string;
      playersCount: number;
      deposits: number;
      ngr: number;
      children: Array<{
        id: number;
        affiliateCode: string;
        companyName: string;
        email: string;
        status: string;
        playersCount: number;
        deposits: number;
        ngr: number;
      }>;
    }>;
    allPartners: Array<{ id: number; companyName: string; affiliateCode: string; status: string }>;
    auditHistory: Array<{
      id: number;
      affiliateId: number;
      previousParentId: number | null;
      newParentId: number | null;
      reason: string;
      createdAt: string;
      changedBy: string;
    }>;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [reassignTarget, setReassignTarget] = useState<number | null>(null);
  const [newParentId, setNewParentId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/manager/sub-partners");
    if (res.ok) {
      const json = await res.json();
      setData(json);
      setExpanded(new Set((json.tree || []).slice(0, 12).map((m: { id: number }) => m.id)));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTarget) return;
    setMsg(null);
    const res = await fetch("/api/manager/sub-partners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        affiliateId: reassignTarget,
        newParentAffiliateId: newParentId === "" ? null : Number(newParentId),
        reason,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(j.error || "Reassignment failed.");
    } else {
      setReassignTarget(null);
      setReason("");
      await load();
    }
  }

  const q = search.trim().toLowerCase();
  const filteredTree = (data?.tree || []).filter((m) => {
    if (!q) return true;
    const matchMaster = `${m.companyName} ${m.affiliateCode} ${m.email}`.toLowerCase().includes(q);
    const matchChild = m.children.some((c) =>
      `${c.companyName} ${c.affiliateCode} ${c.email}`.toLowerCase().includes(q)
    );
    return matchMaster || matchChild;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search master or sub-partner…"
            className="w-full rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
          />
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] px-3 py-2 text-xs text-[#3B4B5E] hover:border-[#BFE6D5] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Tree
        </button>
      </div>

      {msg && (
        <div className="rounded-lg border border-[#F7C3CE] bg-rose-500/10 p-3 text-xs text-[#C83755]">
          {msg}
        </div>
      )}

      {reassignTarget && canManage && (
        <form
          onSubmit={handleReassign}
          className="rounded-2xl border border-[#BFE6D5] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 space-y-3"
        >
          <div className="text-xs font-semibold text-[#2D3B4E]">
            Audited Hierarchy Reassignment — Partner #{reassignTarget}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
              className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-xs text-[#2D3B4E]"
            >
              <option value="">Promote to Master Partner (No Parent)</option>
              {(data?.allPartners || [])
                .filter((p) => p.id !== reassignTarget && p.status === "active")
                .map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.companyName} ({p.affiliateCode})
                  </option>
                ))}
            </select>
            <input
              required
              minLength={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Audit reason for moving this partner…"
              className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-xs text-[#2D3B4E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReassignTarget(null)}
              className="rounded-lg border border-[#E8EDF3] px-3 py-1.5 text-xs text-[#516176] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Confirm Reassignment
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 space-y-2.5">
        <div className="flex items-center gap-2 mb-2 text-sm font-semibold text-[#2D3B4E]">
          <GitBranch className="w-4 h-4 text-[#3B4B5E]" />
          Partner Network Hierarchy ({filteredTree.length} Masters)
        </div>
        {filteredTree.length === 0 ? (
          <p className="text-xs text-[#94A3B8] py-8 text-center">No partners match your search.</p>
        ) : (
          filteredTree.map((master) => {
            const isOpen = expanded.has(master.id);
            return (
              <div key={master.id} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() =>
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (next.has(master.id)) next.delete(master.id);
                          else next.add(master.id);
                          return next;
                        })
                      }
                      className="text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                    >
                      {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => onOpenPartner(master.id)}
                      className="font-semibold text-sm text-[#2D3B4E] hover:text-[#3B4B5E] truncate cursor-pointer"
                    >
                      {master.companyName}
                    </button>
                    <span className="font-mono text-[11px] text-[#3B4B5E]">{master.affiliateCode}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(master.status)}`}>
                      {formatStatusLabel(master.status)}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs tabular-nums">
                    <span className="text-[#64748B]">
                      Subs: <strong className="text-[#2D3B4E]">{master.children.length}</strong>
                    </span>
                    <span className="text-[#64748B]">
                      Players: <strong className="text-[#2D3B4E]">{fmtNum(master.playersCount)}</strong>
                    </span>
                    <span className="text-[#3B4B5E] font-semibold">{fmtTzs(master.ngr)}</span>
                    {canManage && (
                      <button
                        onClick={() => {
                          setReassignTarget(master.id);
                          setNewParentId("");
                        }}
                        className="text-[11px] text-[#2B7EA8] hover:underline cursor-pointer"
                      >
                        Reassign
                      </button>
                    )}
                  </div>
                </div>
                {isOpen && (
                  <div className="border-t border-[#E8EDF3] pl-9 pr-3 py-2 space-y-1.5 bg-[#F4F7FA]">
                    {master.children.length === 0 ? (
                      <div className="text-[11px] text-[#94A3B8] py-1">No sub-partners under this master.</div>
                    ) : (
                      master.children.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#EEF2F6] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)]/70 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[#3B4B5E]">└─</span>
                            <button
                              onClick={() => onOpenPartner(sub.id)}
                              className="font-medium text-[#2D3B4E] hover:text-[#3B4B5E] cursor-pointer"
                            >
                              {sub.companyName}
                            </button>
                            <span className="font-mono text-[10px] text-[#64748B]">{sub.affiliateCode}</span>
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${getStatusClasses(sub.status)}`}>
                              {formatStatusLabel(sub.status)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="text-[#64748B]">Players: {fmtNum(sub.playersCount)}</span>
                            <span className="text-[#3B4B5E]">{fmtTzs(sub.ngr)}</span>
                            {canManage && (
                              <button
                                onClick={() => {
                                  setReassignTarget(sub.id);
                                  setNewParentId(String(master.id));
                                }}
                                className="text-[11px] text-[#2B7EA8] hover:underline cursor-pointer"
                              >
                                Move
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Hierarchy Audit Log */}
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
        <h3 className="text-sm font-semibold text-[#2D3B4E] mb-2">Hierarchy Reassignment Audit</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="py-2 pr-2">Partner ID</th>
                <th className="py-2 pr-2">Change</th>
                <th className="py-2 pr-2">Reason</th>
                <th className="py-2 pr-2">By</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {(data?.auditHistory || []).length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-center text-[#94A3B8]">No hierarchy reassignments recorded yet.</td></tr>
              ) : (
                (data?.auditHistory || []).map((a) => (
                  <tr key={a.id} className="border-b border-[#F1F5F9]">
                    <td className="py-2 pr-2 font-mono text-[#3B4B5E]">#{a.affiliateId}</td>
                    <td className="py-2 pr-2">{a.previousParentId ?? "Master"} → {a.newParentId ?? "Master"}</td>
                    <td className="py-2 pr-2 text-[#516176]">{a.reason}</td>
                    <td className="py-2 pr-2 text-[#64748B]">{a.changedBy}</td>
                    <td className="py-2 text-[#94A3B8]">{fmtDateTime(a.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ================= CAMPAIGNS PANEL ================= */
export function CampaignsPanel({
  canManage,
  onOpenPartner,
}: {
  canManage: boolean;
  onOpenPartner: (id: number) => void;
}) {
  const [campaigns, setCampaigns] = useState<
    Array<{
      id: number;
      affiliateId: number;
      slug: string;
      campaignName: string;
      campaignCode: string;
      promoCode: string | null;
      status: string;
      disabledReason: string | null;
      clicksCount: number;
      registrations: number;
      ftds: number;
      deposits: number;
      ngr: number;
      conversionPct: number;
      companyName: string;
      affiliateCode: string;
    }>
  >([]);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/manager/campaigns?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const json = await res.json();
      setCampaigns(json.campaigns || []);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleStatus(id: number, current: string) {
    const next = current === "active" ? "disabled" : "active";
    const reason =
      next === "disabled"
        ? window.prompt("Reason for disabling this referral link:") || "Disabled by manager"
        : undefined;
    const res = await fetch("/api/manager/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linkId: id, status: next, disabledReason: reason }),
    });
    if (res.ok) load();
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search campaign, link slug, promo or partner…"
          className="w-full rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
        />
      </div>

      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3">Campaign</th>
                <th className="p-3">Partner</th>
                <th className="p-3">Referral Link</th>
                <th className="p-3 text-right">Clicks</th>
                <th className="p-3 text-right">Regs</th>
                <th className="p-3 text-right">Conv %</th>
                <th className="p-3 text-right">Deposits</th>
                <th className="p-3 text-right">NGR</th>
                <th className="p-3">Status</th>
                {canManage && <th className="p-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 ? (
                <tr><td colSpan={10} className="p-8 text-center text-[#94A3B8]">No campaigns found.</td></tr>
              ) : (
                campaigns.map((c) => (
                  <tr key={c.id} className="border-b border-[#EEF2F6] hover:bg-[#F4F7FA]">
                    <td className="p-3">
                      <div className="font-semibold text-[#2D3B4E]">{c.campaignName}</div>
                      <div className="text-[10px] font-mono text-[#64748B]">{c.campaignCode}</div>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => onOpenPartner(c.affiliateId)}
                        className="text-[#3B4B5E] hover:underline font-medium cursor-pointer"
                      >
                        {c.companyName}
                      </button>
                    </td>
                    <td className="p-3 font-mono text-[#3B4B5E] flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-[#3B4B5E]" /> /go/{c.slug}
                    </td>
                    <td className="p-3 text-right tabular-nums">{fmtNum(c.clicksCount)}</td>
                    <td className="p-3 text-right tabular-nums">{fmtNum(c.registrations)}</td>
                    <td className="p-3 text-right tabular-nums text-[#3B4B5E]">{c.conversionPct}%</td>
                    <td className="p-3 text-right tabular-nums">{fmtTzs(c.deposits)}</td>
                    <td className="p-3 text-right tabular-nums font-semibold">{fmtTzs(c.ngr)}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(c.status)}`}>
                        {formatStatusLabel(c.status)}
                      </span>
                    </td>
                    {canManage && (
                      <td className="p-3 text-right">
                        <button
                          onClick={() => toggleStatus(c.id, c.status)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            c.status === "active"
                              ? "bg-[#FFF0F3] text-[#C83755] hover:bg-[#FFE0E7]"
                              : "bg-[#ECF8F3] text-[#1E8A60] hover:bg-[#D8F1E6]"
                          }`}
                        >
                          {c.status === "active" ? <Ban className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {c.status === "active" ? "Disable" : "Enable"}
                        </button>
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
  );
}

/* ================= REPORTS PANEL (12 REPORT TYPES + CSV / EXCEL / PDF) ================= */
export function ReportsPanel() {
  const [reportType, setReportType] = useState("overall_partners");
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<{
    title: string;
    range: string;
    generatedAt: string;
    headers: string[];
    rows: Array<Array<unknown>>;
    availableReports: Array<{ key: string; label: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/manager/reports?type=${reportType}&range=${range}&format=json`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [reportType, range]);

  useEffect(() => {
    load();
  }, [load]);

  function download(format: "csv" | "excel") {
    window.open(`/api/manager/reports?type=${reportType}&range=${range}&format=${format}`, "_blank");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4 flex flex-wrap items-end gap-3 print:hidden">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-[11px] text-[#64748B] mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-xs text-[#2D3B4E]"
          >
            {(data?.availableReports || [
              { key: "overall_partners", label: "Overall Partner Performance" },
              { key: "individual_partner", label: "Individual Partner Performance" },
              { key: "sub_partners", label: "Sub-Partner Performance" },
              { key: "hierarchy", label: "Partner Hierarchy Report" },
              { key: "registrations", label: "Player Registrations Report" },
              { key: "ftds", label: "First-Time Deposits Report" },
              { key: "deposits_withdrawals", label: "Deposits & Withdrawals Report" },
              { key: "turnover", label: "Betting Turnover Report" },
              { key: "revenue", label: "Revenue (GGR / NGR) Report" },
              { key: "commissions", label: "Commission Report" },
              { key: "inactive_partners", label: "Inactive Partners Report" },
              { key: "comparison", label: "Performance Comparison Report" },
            ]).map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#64748B] mb-1">Date Range</label>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-xs text-[#2D3B4E]"
          >
            {DATE_PRESETS.filter((d) => d.key !== "custom").map((d) => (
              <option key={d.key} value={d.key}>{d.label}</option>
            ))}
          </select>
        </div>

        <button
          onClick={() => download("csv")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
        <button
          onClick={() => download("excel")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFE6D5] bg-[#ECF8F3] hover:bg-[#3B4B5E]/20 px-3 py-2 text-xs font-semibold text-[#1E8A60] cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
        </button>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] hover:border-slate-500 px-3 py-2 text-xs font-semibold text-[#3B4B5E] cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print / PDF
        </button>
      </div>

      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-4">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#2D3B4E]">{data?.title || "Report Preview"}</h3>
            <p className="text-[11px] text-[#64748B]">
              {data?.range} · {data?.rows.length || 0} row(s)
            </p>
          </div>
          {data?.generatedAt && (
            <span className="text-[11px] text-[#94A3B8]">Generated {fmtDateTime(data.generatedAt)}</span>
          )}
        </div>

        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3] sticky top-0">
              <tr>
                {(data?.headers || []).map((h) => (
                  <th key={h} className="p-2.5 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="p-8 text-center text-[#64748B]">Generating report…</td></tr>
              ) : (data?.rows || []).length === 0 ? (
                <tr><td colSpan={12} className="p-8 text-center text-[#94A3B8]">No records in this period.</td></tr>
              ) : (
                (data?.rows || []).map((r, ri) => (
                  <tr key={ri} className="border-b border-[#F1F5F9] hover:bg-[#F4F7FA]">
                    {r.map((cell, ci) => (
                      <td key={ci} className="p-2.5 whitespace-nowrap tabular-nums text-[#3B4B5E]">
                        {String(cell ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ================= NOTIFICATIONS PANEL ================= */
export function NotificationsPanel({ onUnreadChange }: { onUnreadChange: (n: number) => void }) {
  const [items, setItems] = useState<
    Array<{
      id: number;
      notificationType: string;
      severity: string;
      title: string;
      message: string;
      isRead: boolean;
      createdAt: string;
    }>
  >([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/manager/notifications");
    if (res.ok) {
      const json = await res.json();
      setItems(json.notifications || []);
      onUnreadChange(json.unreadCount ?? 0);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id?: number, markAll?: boolean) {
    const res = await fetch("/api/manager/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, markAll }),
    });
    if (res.ok) load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#64748B]">
          Real-time alerts for partner applications, activations, performance shifts, and webhook failures.
        </p>
        <button
          onClick={() => markRead(undefined, true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFE6D5] bg-[#ECF8F3] px-3 py-1.5 text-xs font-semibold text-[#1E8A60] hover:bg-[#3B4B5E]/20 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" /> Mark all read
        </button>
      </div>

      <div className="space-y-2.5">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-10 text-center text-xs text-[#94A3B8]">
            No notifications yet.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                n.isRead
                  ? "border-[#E8EDF3] bg-[#F8FAFC]"
                  : "border-[#BFE6D5] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)]"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#E85D75]" />}
                  <span className="text-xs font-semibold text-[#2D3B4E]">{n.title}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] ${getStatusClasses(n.severity === "critical" ? "failed" : n.severity === "success" ? "active" : "pending")}`}>
                    {n.severity}
                  </span>
                </div>
                <p className="text-xs text-[#516176]">{n.message}</p>
                <div className="text-[10px] text-[#94A3B8]">{fmtDateTime(n.createdAt)}</div>
              </div>
              {!n.isRead && (
                <button
                  onClick={() => markRead(n.id, false)}
                  className="text-[11px] text-[#3B4B5E] hover:underline shrink-0 cursor-pointer"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ================= SETTINGS & RBAC PANEL ================= */
export function SettingsPanel() {
  const [thresholds, setThresholds] = useState({
    inactivityDays: 14,
    declinePercent: 25,
    growthPercent: 40,
    lowActivityPlayers: 2,
    attributionPolicy: "first_click_30d",
  });
  const [managers, setManagers] = useState<
    Array<{
      userId: number;
      username: string;
      email: string;
      status: string;
      lastLoginAt: string | null;
      roleCode: string;
      roleName: string;
    }>
  >([]);
  const [canManageRbac, setCanManageRbac] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [newMgr, setNewMgr] = useState({
    username: "",
    email: "",
    fullName: "",
    password: "",
    roleCode: "manager",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/manager/settings");
    if (res.ok) {
      const json = await res.json();
      if (json.thresholds) setThresholds(json.thresholds);
      setManagers(json.managers || []);
      setCanManageRbac(Boolean(json.canManageRbac));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveThresholds(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/manager/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(thresholds),
    });
    const j = await res.json().catch(() => ({}));
    setNotice(res.ok ? "Alert thresholds & attribution policy saved." : j.error || "Failed to save.");
  }

  async function createManager(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/manager/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newMgr),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) {
      setNotice(`Created ${newMgr.roleCode} account: ${newMgr.email}`);
      setNewMgr({ username: "", email: "", fullName: "", password: "", roleCode: "manager" });
      load();
    } else {
      setNotice(j.error || "Failed to create manager.");
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-lg border border-[#BFE6D5] bg-[#ECF8F3] p-3 text-xs text-[#1E8A60] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={saveThresholds} className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#2D3B4E]">Performance Alert Thresholds &amp; Attribution Policy</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[#64748B] mb-1">Inactivity Days</label>
            <input
              type="number"
              min={1}
              max={180}
              value={thresholds.inactivityDays}
              onChange={(e) => setThresholds({ ...thresholds, inactivityDays: Number(e.target.value) })}
              className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Decline Alert (%)</label>
            <input
              type="number"
              min={5}
              max={95}
              value={thresholds.declinePercent}
              onChange={(e) => setThresholds({ ...thresholds, declinePercent: Number(e.target.value) })}
              className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Growth Alert (%)</label>
            <input
              type="number"
              min={5}
              max={500}
              value={thresholds.growthPercent}
              onChange={(e) => setThresholds({ ...thresholds, growthPercent: Number(e.target.value) })}
              className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Low Active Players</label>
            <input
              type="number"
              min={0}
              max={100}
              value={thresholds.lowActivityPlayers}
              onChange={(e) => setThresholds({ ...thresholds, lowActivityPlayers: Number(e.target.value) })}
              className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Attribution Policy</label>
            <select
              value={thresholds.attributionPolicy}
              onChange={(e) => setThresholds({ ...thresholds, attributionPolicy: e.target.value })}
              className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
            >
              <option value="first_click_30d">First Click (30d)</option>
              <option value="last_click_30d">Last Click (30d)</option>
              <option value="lifetime_first_click">Lifetime First Click</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          Save Settings
        </button>
      </form>

      {/* Integration Webhook Docs */}
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-5 space-y-2 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#2D3B4E]">
          <ShieldCheck className="w-4 h-4 text-[#3B4B5E]" />
          Betting Platform Webhook Integration
        </div>
        <p className="text-[#516176]">
          Send verified, idempotent player &amp; betting events to{" "}
          <code className="px-1.5 py-0.5 rounded bg-[#F8FAFC] text-[#3B4B5E]">
            POST /api/manager/integrations/events
          </code>{" "}
          signed with HMAC-SHA256 using <code className="text-[#3B4B5E]">MANAGER_WEBHOOK_SECRET</code>.
        </p>
        <pre className="mt-2 rounded-lg bg-[#F8FAFC] border border-[#E8EDF3] p-3 overflow-x-auto text-[11px] text-[#516176]">
{`Headers:
  Content-Type: application/json
  x-1win-signature: sha256=<HMAC_SHA256_HEX_OF_RAW_BODY>

Supported eventType values:
  player.registered | deposit.completed | withdrawal.completed | bet.settled | bet.voided | player.status_changed`}
        </pre>
      </div>

      {/* RBAC Manager Accounts */}
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#2D3B4E]">Authorised Manager Accounts</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="py-2 pr-2">Username</th>
                <th className="py-2 pr-2">Email</th>
                <th className="py-2 pr-2">Role</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2">Last Login</th>
              </tr>
            </thead>
            <tbody>
              {managers.map((m) => (
                <tr key={`${m.userId}-${m.roleCode}`} className="border-b border-[#F1F5F9]">
                  <td className="py-2 pr-2 font-medium text-[#2D3B4E]">{m.username}</td>
                  <td className="py-2 pr-2 text-[#516176]">{m.email}</td>
                  <td className="py-2 pr-2 text-[#3B4B5E] font-medium">{m.roleName}</td>
                  <td className="py-2 pr-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(m.status)}`}>
                      {formatStatusLabel(m.status)}
                    </span>
                  </td>
                  <td className="py-2 text-[#64748B]">{fmtDateTime(m.lastLoginAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManageRbac && (
          <form onSubmit={createManager} className="pt-4 border-t border-[#E8EDF3] space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2D3B4E]">
              <UserPlus className="w-4 h-4 text-[#3B4B5E]" /> Create New Manager Account (Super Admin)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <input required placeholder="Full Name" value={newMgr.fullName} onChange={(e) => setNewMgr({ ...newMgr, fullName: e.target.value })} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]" />
              <input required placeholder="Username" value={newMgr.username} onChange={(e) => setNewMgr({ ...newMgr, username: e.target.value })} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]" />
              <input required type="email" placeholder="Email" value={newMgr.email} onChange={(e) => setNewMgr({ ...newMgr, email: e.target.value })} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]" />
              <input required minLength={8} type="password" placeholder="Password (8+ chars)" value={newMgr.password} onChange={(e) => setNewMgr({ ...newMgr, password: e.target.value })} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]" />
              <select value={newMgr.roleCode} onChange={(e) => setNewMgr({ ...newMgr, roleCode: e.target.value })} className="rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]">
                <option value="manager">Affiliate Manager</option>
                <option value="finance_manager">Finance Manager</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <button type="submit" className="rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-2 text-xs font-bold text-white cursor-pointer">
              Create Manager
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/* ================= AUDIT LOGS PANEL ================= */
export function AuditLogsPanel() {
  const [tab, setTab] = useState<"activity" | "hierarchy" | "integrations">("activity");
  const [data, setData] = useState<{
    activityLogs: Array<{ id: number; action: string; targetType: string; targetId: string | null; summary: string; actor: string; ipAddress: string | null; createdAt: string }>;
    hierarchyAudit: Array<{ id: number; affiliateId: number; previousParentId: number | null; newParentId: number | null; reason: string; actor: string; createdAt: string }>;
    integrationEvents: Array<{ id: number; eventId: string; source: string; eventType: string; status: string; attempts: number; errorMessage: string | null; createdAt: string }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/manager/audit")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j));
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { key: "activity", label: "Manager Activity" },
          { key: "hierarchy", label: "Hierarchy Audit" },
          { key: "integrations", label: "Integration Events" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.key
                ? "bg-[#3B4B5E] text-white"
                : "bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] text-[#516176] border border-[#E8EDF3]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] overflow-x-auto">
        {tab === "activity" && (
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Manager</th>
                <th className="p-3">Action</th>
                <th className="p-3">Summary</th>
                <th className="p-3">IP</th>
              </tr>
            </thead>
            <tbody>
              {(data?.activityLogs || []).map((a) => (
                <tr key={a.id} className="border-b border-[#F1F5F9]">
                  <td className="p-3 text-[#64748B] whitespace-nowrap">{fmtDateTime(a.createdAt)}</td>
                  <td className="p-3 text-[#2D3B4E] font-medium">{a.actor}</td>
                  <td className="p-3 font-mono text-[#3B4B5E]">{a.action}</td>
                  <td className="p-3 text-[#3B4B5E]">{a.summary}</td>
                  <td className="p-3 text-[#94A3B8]">{a.ipAddress || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "hierarchy" && (
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Partner</th>
                <th className="p-3">Reassignment</th>
                <th className="p-3">Reason</th>
                <th className="p-3">Actor</th>
              </tr>
            </thead>
            <tbody>
              {(data?.hierarchyAudit || []).length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">No hierarchy changes logged.</td></tr>
              ) : (
                (data?.hierarchyAudit || []).map((h) => (
                  <tr key={h.id} className="border-b border-[#F1F5F9]">
                    <td className="p-3 text-[#64748B]">{fmtDateTime(h.createdAt)}</td>
                    <td className="p-3 font-mono text-[#3B4B5E]">#{h.affiliateId}</td>
                    <td className="p-3">{h.previousParentId ?? "Master"} → {h.newParentId ?? "Master"}</td>
                    <td className="p-3">{h.reason}</td>
                    <td className="p-3 text-[#516176]">{h.actor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === "integrations" && (
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Event ID</th>
                <th className="p-3">Type</th>
                <th className="p-3">Attempts</th>
                <th className="p-3">Status</th>
                <th className="p-3">Error</th>
              </tr>
            </thead>
            <tbody>
              {(data?.integrationEvents || []).length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-[#94A3B8]">No webhook integration events received yet.</td></tr>
              ) : (
                (data?.integrationEvents || []).map((ev) => (
                  <tr key={ev.id} className="border-b border-[#F1F5F9]">
                    <td className="p-3 text-[#64748B]">{fmtDate(ev.createdAt)}</td>
                    <td className="p-3 font-mono text-[#3B4B5E]">{ev.eventId}</td>
                    <td className="p-3 text-[#2D3B4E]">{ev.eventType}</td>
                    <td className="p-3 tabular-nums">{ev.attempts}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(ev.status)}`}>
                        {formatStatusLabel(ev.status)}
                      </span>
                    </td>
                    <td className="p-3 text-[#C83755]">{ev.errorMessage || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
