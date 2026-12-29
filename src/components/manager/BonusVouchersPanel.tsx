"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { formatMoney } from "@/lib/utils";
import { fmtDateTime } from "./types";
import { BonusVoucherTicket, downloadBonusCardPng } from "./BonusVoucherTicket";

interface VoucherItem {
  id: number;
  code: string;
  label: string | null;
  amount: number;
  currency: string;
  maxClaims: number;
  claimsCount: number;
  totalPool: number;
  status: "active" | "exhausted" | "disabled" | "expired";
  expiresAt: string | null;
  createdAt: string;
  partner: { id: number; companyName: string; affiliateCode: string } | null;
  recentClaims: Array<{
    id: number;
    username: string;
    amount: number;
    currency: string;
    claimedAt: string;
  }>;
}

interface PartnerOpt {
  id: number;
  companyName: string;
  affiliateCode: string;
  status: string;
}

export default function BonusVouchersPanel() {
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [partners, setPartners] = useState<PartnerOpt[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    totalClaims: 0,
    totalIssuedPoolTzs: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadedId, setDownloadedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = useState({
    affiliateId: "",
    label: "",
    amount: "5000",
    currency: "TZS",
    maxClaims: "10",
    customCode: "",
    expiresAt: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/manager/bonus-vouchers?${params.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setVouchers(data.vouchers || []);
      setPartners(data.partners || []);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, q]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/bonus-vouchers", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          affiliateId: form.affiliateId ? Number(form.affiliateId) : null,
          label: form.label.trim() || undefined,
          amount: Number(form.amount),
          currency: form.currency,
          maxClaims: Number(form.maxClaims),
          customCode: form.customCode.trim() || undefined,
          expiresAt: form.expiresAt || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Could not create bonus card." });
        return;
      }
      setShowCreate(false);
      setForm({
        affiliateId: "",
        label: "",
        amount: "5000",
        currency: "TZS",
        maxClaims: "10",
        customCode: "",
        expiresAt: "",
      });
      setFeedback({
        type: "ok",
        text: `Bonus card ${data.voucher?.code || ""} generated successfully.`,
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStatus(v: VoucherItem) {
    const next = v.status === "disabled" ? "active" : "disabled";
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/bonus-vouchers", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voucherId: v.id, status: next }),
      });
      if (res.ok) {
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyCard(v: VoucherItem) {
    const shareText = `${v.code}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(v.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard blocked
    }
  }

  async function handleDownloadCard(v: VoucherItem) {
    setDownloadingId(v.id);
    setFeedback(null);
    try {
      await downloadBonusCardPng({
        code: v.code,
        amount: v.amount,
        currency: v.currency,
        maxClaims: v.maxClaims,
      });
      setDownloadedId(v.id);
      setTimeout(() => setDownloadedId(null), 2000);
    } catch {
      setFeedback({ type: "err", text: "Could not export bonus card image. Please try again." });
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Total Bonus Cards</p>
          <p className="mt-1 text-2xl font-bold text-[#2D3B4E] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-700">Active Cards</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
            {summary.active}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Players Credited</p>
          <p className="mt-1 text-2xl font-bold text-[#2D3B4E] tabular-nums">
            {summary.totalClaims}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Issued Pool (TZS eq.)</p>
          <p className="mt-1 text-2xl font-bold text-[#2D3B4E] tabular-nums">
            {formatMoney(summary.totalIssuedPoolTzs, "TZS")}
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "active", "exhausted", "disabled", "expired"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                statusFilter === s
                  ? "bg-[#2D3B4E] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search code or partner..."
              className="h-9 rounded-full border border-slate-200 bg-white pr-3.5 pl-8 text-xs text-slate-800 outline-none focus:border-[#0075FF]"
            />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowCreate(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0075FF] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#1A88FF] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Generate Bonus Card
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Modern 1win Ticket Bonus Card Grid */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading bonus cards…
        </div>
      ) : vouchers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CreditCard className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <p className="text-sm font-bold text-[#2D3B4E]">No bonus cards generated yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Click <strong>Generate Bonus Card</strong> to issue a downloadable 1win bonus card for a specific partner.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {vouchers.map((v) => {
            const pct = Math.min(100, Math.round((v.claimsCount / Math.max(1, v.maxClaims)) * 100));
            return (
              <div
                key={v.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                {/* ================= MODERN 1WIN PERFORATED BONUS TICKET ================= */}
                <BonusVoucherTicket
                  voucher={{
                    code: v.code,
                    amount: v.amount,
                    currency: v.currency,
                    maxClaims: v.maxClaims,
                  }}
                />

                {/* Card Footer: Meta + Progress + Actions + Recent Claims */}
                <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#2D3B4E]">
                        {v.partner ? v.partner.companyName : "All Players (General)"}
                      </p>
                      {v.label && (
                        <p className="truncate text-[10.5px] text-slate-500">{v.label}</p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[9.5px] font-black tracking-wider uppercase ${
                        v.status === "active"
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                          : v.status === "exhausted"
                          ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                          : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#0075FF]" />
                        {v.claimsCount} of {v.maxClaims} players claimed
                      </span>
                      <span>Pool: {formatMoney(v.totalPool, v.currency)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#0075FF] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {v.expiresAt && (
                      <p className="text-[10.5px] text-slate-500">
                        Expires: {fmtDateTime(v.expiresAt)}
                      </p>
                    )}
                  </div>

                  {v.recentClaims.length > 0 && (
                    <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-[10.5px] text-slate-600">
                      <p className="mb-1 text-[9.5px] font-bold text-slate-500 uppercase">
                        Latest claims
                      </p>
                      {v.recentClaims.slice(0, 3).map((c) => (
                        <div key={c.id} className="flex justify-between gap-2 py-0.5">
                          <span className="truncate font-semibold text-slate-800">{c.username}</span>
                          <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                            +{formatMoney(c.amount, c.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={downloadingId === v.id}
                      onClick={() => void handleDownloadCard(v)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0075FF] px-3 text-[11.5px] font-bold text-white transition hover:bg-[#1A88FF] disabled:opacity-60 cursor-pointer"
                    >
                      {downloadedId === v.id ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Saved
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          {downloadingId === v.id ? "Saving..." : "Download"}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCard(v)}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#2D3B4E] px-3 text-[11.5px] font-bold text-white transition hover:bg-[#1E293B] cursor-pointer"
                    >
                      {copiedId === v.id ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    {v.status !== "exhausted" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleStatus(v)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-bold transition cursor-pointer ${
                          v.status === "disabled"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        <Ban className="h-3 w-3" />
                        {v.status === "disabled" ? "Enable" : "Disable"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Generate Bonus Card Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[1px]"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-[480px] space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#0075FF]" />
                <h3 className="text-base font-bold text-[#2D3B4E]">
                  Generate Partner Bonus Card
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Live Card Preview */}
            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-xs">
              <BonusVoucherTicket
                compact
                voucher={{
                  code: form.customCode.trim() || "1W-AUTOXXXXXX",
                  amount: Number(form.amount) || 0,
                  currency: form.currency,
                  maxClaims: Number(form.maxClaims) || 0,
                }}
              />
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Assign to Partner
                </label>
                <select
                  value={form.affiliateId}
                  onChange={(e) => setForm((f) => ({ ...f, affiliateId: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                >
                  <option value="">General (All Players)</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.companyName} ({p.affiliateCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Amount per Player
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    max={5000000}
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Currency</label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                  >
                    <option value="TZS">TZS (Tanzania)</option>
                    <option value="KES">KES (Kenya)</option>
                    <option value="UGX">UGX (Uganda)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Number of Players
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000}
                    value={form.maxClaims}
                    onChange={(e) => setForm((f) => ({ ...f, maxClaims: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Expiry Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Custom Special Code (Optional — leave blank to auto-generate)
                </label>
                <input
                  type="text"
                  maxLength={24}
                  placeholder="e.g. 1W-LG12X7X3F9"
                  value={form.customCode}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      customCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono tracking-wider text-slate-800 outline-none focus:border-[#0075FF]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Campaign Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="e.g. Telegram Giveaway"
                  value={form.label}
                  onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-800 outline-none focus:border-[#0075FF]"
                />
              </div>

              <div className="rounded-xl bg-blue-50 px-3.5 py-2.5 text-[11.5px] font-semibold text-blue-800">
                Total Card Value:{" "}
                {formatMoney(
                  (Number(form.amount) || 0) * (Number(form.maxClaims) || 0),
                  form.currency
                )}{" "}
                ({form.maxClaims || 0} players ×{" "}
                {formatMoney(Number(form.amount) || 0, form.currency)})
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-10 rounded-xl bg-[#0075FF] px-5 text-xs font-bold text-white hover:bg-[#1A88FF] disabled:opacity-50 cursor-pointer"
              >
                {busy ? "Generating..." : "Create Bonus Card"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
