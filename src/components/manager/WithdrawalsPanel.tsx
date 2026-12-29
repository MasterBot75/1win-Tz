"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Wallet,
  XCircle,
  X,
} from "lucide-react";
import {
  fmtDateTime,
  fmtTzs,
  formatStatusLabel,
  getStatusClasses,
} from "./types";

interface PlayerWithdrawalItem {
  id: number;
  userId: number;
  publicId: string;
  username: string;
  email: string;
  countryCode: string;
  channel: string;
  recipientName: string;
  phoneNumber: string;
  amount: number;
  currency: string;
  amountTzs: number;
  status: string;
  providerReference: string | null;
  failureReason: string | null;
  managerNotes: string | null;
  createdAt: string;
  completedAt: string | null;
  partner: { affiliateId: number; companyName: string; affiliateCode: string } | null;
}

export default function WithdrawalsPanel({
  canManage,
  onInvestigatePlayer,
  onOpenPartner,
  onPendingCountChange,
}: {
  canManage: boolean;
  onInvestigatePlayer: (publicId: string) => void;
  onOpenPartner: (affiliateId: number) => void;
  onPendingCountChange?: (n: number) => void;
}) {
  const [rows, setRows] = useState<PlayerWithdrawalItem[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    awaiting_approval: 0,
    processing: 0,
    completed: 0,
    rejected: 0,
    failed: 0,
  });
  const [totals, setTotals] = useState({ pendingTzs: 0, completedTzs: 0, rejectedTzs: 0 });
  const [statusFilter, setStatusFilter] = useState("awaiting_approval");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: statusFilter });
      if (q.trim()) qs.set("q", q.trim());
      const res = await fetch(`/api/manager/withdrawals?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setRows(json.withdrawals || []);
        if (json.counts) {
          setCounts(json.counts);
          onPendingCountChange?.(json.counts.awaiting_approval ?? 0);
        }
        if (json.totals) setTotals(json.totals);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, q, onPendingCountChange]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  async function handleApprove(item: PlayerWithdrawalItem) {
    if (
      !window.confirm(
        `Approve and immediately send ${item.currency} ${item.amount.toLocaleString()} to ${item.recipientName} (${item.phoneNumber})?`
      )
    ) {
      return;
    }
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approve",
          withdrawalId: item.id,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Could not approve withdrawal." });
      } else {
        setFeedback({ type: "ok", text: json.result?.message || `Withdrawal #${item.id} approved & sent.` });
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(item: PlayerWithdrawalItem) {
    const reason = window.prompt(
      `Reject withdrawal #${item.id} and refund ${item.currency} ${item.amount.toLocaleString()} to ${item.username}?\nEnter rejection reason:`
    );
    if (!reason || reason.trim().length < 3) return;
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "reject",
          withdrawalId: item.id,
          reason: reason.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Could not reject withdrawal." });
      } else {
        setFeedback({
          type: "ok",
          text: `Withdrawal #${item.id} rejected and refunded to ${item.username}.`,
        });
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[#F3D59B] bg-[#FFF9EE] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9A6814]">
            <Clock className="w-3.5 h-3.5" /> Awaiting Approval
          </div>
          <div className="text-2xl font-extrabold text-[#2D3B4E] tabular-nums mt-1">
            {counts.awaiting_approval}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8EDF3] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
          <div className="text-[11px] font-medium text-[#94A3B8]">Pending Amount</div>
          <div className="text-lg font-extrabold text-[#2D3B4E] tabular-nums mt-1">
            {fmtTzs(totals.pendingTzs)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8EDF3] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#1E8A60]">
            <Wallet className="w-3.5 h-3.5" /> Paid Out ({counts.completed})
          </div>
          <div className="text-lg font-extrabold text-[#2D3B4E] tabular-nums mt-1">
            {fmtTzs(totals.completedTzs)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8EDF3] bg-white p-4 shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
          <div className="text-[11px] font-medium text-[#C83755]">
            Rejected / Failed ({counts.rejected + counts.failed})
          </div>
          <div className="text-lg font-extrabold text-[#2D3B4E] tabular-nums mt-1">
            {fmtTzs(totals.rejectedTzs)}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            ["awaiting_approval", `Awaiting (${counts.awaiting_approval})`],
            ["processing", `Processing (${counts.processing})`],
            ["completed", `Completed (${counts.completed})`],
            ["rejected", `Rejected (${counts.rejected})`],
            ["failed", `Failed (${counts.failed})`],
            ["all", `All (${counts.total})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                statusFilter === key
                  ? "bg-[#3B4B5E] text-white shadow-sm"
                  : "bg-white border border-[#E2E8F0] text-[#516176] hover:bg-[#F8FAFC]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-sm">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search player, phone, ID or partner…"
              className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
            />
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#3B4B5E] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Action Feedback */}
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
            feedback.type === "ok"
              ? "border-[#BFE6D5] bg-[#ECF8F3] text-[#1E8A60]"
              : "border-[#F7C3CE] bg-[#FFF0F3] text-[#C83755]"
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Requests Table */}
      <div className="rounded-2xl border border-[#E8EDF3] bg-white overflow-hidden shadow-[0_2px_14px_rgba(30,41,59,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3.5 font-semibold">ID / Date</th>
                <th className="p-3.5 font-semibold">Player</th>
                <th className="p-3.5 font-semibold">Partner</th>
                <th className="p-3.5 font-semibold">Destination</th>
                <th className="p-3.5 text-right font-semibold">Amount</th>
                <th className="p-3.5 font-semibold">Status</th>
                {canManage && <th className="p-3.5 text-right font-semibold">Decision</th>}
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#94A3B8]">
                    Loading withdrawal requests…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#94A3B8]">
                    No player withdrawals match this filter.
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.id} className="border-b border-[#F1F5F9] hover:bg-[#F8FAFC]">
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#3B4B5E]">#{item.id}</div>
                      <div className="text-[10px] text-[#94A3B8]">{fmtDateTime(item.createdAt)}</div>
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => onInvestigatePlayer(item.publicId)}
                        className="font-bold text-[#2D3B4E] hover:text-[#3B73A8] cursor-pointer text-left"
                      >
                        {item.username}
                      </button>
                      <div className="text-[10px] font-mono text-[#64748B]">{item.publicId}</div>
                    </td>
                    <td className="p-3.5">
                      {item.partner ? (
                        <button
                          type="button"
                          onClick={() => onOpenPartner(item.partner!.affiliateId)}
                          className="text-[#3B73A8] hover:underline font-semibold cursor-pointer text-left"
                        >
                          {item.partner.companyName}
                        </button>
                      ) : (
                        <span className="text-[#94A3B8]">Organic</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-[#2D3B4E]">{item.recipientName}</div>
                      <div className="text-[10px] text-[#64748B] font-mono">
                        {item.channel.toUpperCase()} · {item.phoneNumber}
                      </div>
                    </td>
                    <td className="p-3.5 text-right tabular-nums whitespace-nowrap">
                      <div className="font-extrabold text-[#2D3B4E]">
                        {item.currency} {item.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </div>
                      {item.currency !== "TZS" && (
                        <div className="text-[10px] text-[#94A3B8]">≈ {fmtTzs(item.amountTzs)}</div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getStatusClasses(item.status)}`}>
                        {formatStatusLabel(item.status)}
                      </span>
                      {item.failureReason && (
                        <div className="text-[10px] text-[#C83755] mt-1 max-w-[180px] truncate" title={item.failureReason}>
                          {item.failureReason}
                        </div>
                      )}
                    </td>
                    {canManage && (
                      <td className="p-3.5 text-right whitespace-nowrap">
                        {item.status === "awaiting_approval" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleApprove(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#F2C97D]" />
                              {busyId === item.id ? "Sending…" : "Approve"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleReject(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#F7C3CE] bg-[#FFF0F3] hover:bg-[#FFE0E7] px-2.5 py-1.5 text-[11px] font-semibold text-[#C83755] cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#94A3B8]">
                            {item.providerReference ? item.providerReference.slice(0, 12) : "—"}
                          </span>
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
  );
}
