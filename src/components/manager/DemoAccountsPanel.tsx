"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import {
  fmtDateTime,
  fmtTzs,
  formatStatusLabel,
  getStatusClasses,
} from "./types";

interface DemoAccountItem {
  id: number;
  publicId: string;
  username: string;
  email: string;
  status: string;
  label: string;
  currency: string;
  countryCode: string;
  balance: number;
  totalRecharged: number;
  affiliateId: number | null;
  partnerCode: string | null;
  partnerName: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

interface CredentialsReveal {
  username: string;
  email: string;
  password: string;
  currency?: string;
  balance?: number;
  partnerName?: string | null;
  isReset?: boolean;
}

function fmtCurrency(val: number, curr: string) {
  if (curr === "TZS") return fmtTzs(val);
  return `${curr} ${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export default function DemoAccountsPanel({
  fixedAffiliateId,
  fixedPartnerName,
  onOpenPartner,
  compact = false,
}: {
  fixedAffiliateId?: number;
  fixedPartnerName?: string;
  onOpenPartner?: (id: number) => void;
  compact?: boolean;
}) {
  const [accounts, setAccounts] = useState<DemoAccountItem[]>([]);
  const [partnersList, setPartnersList] = useState<
    Array<{ id: number; affiliateCode: string; companyName: string; status: string }>
  >([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, totalBalance: 0, totalRecharged: 0 });
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    affiliateId: fixedAffiliateId ? String(fixedAffiliateId) : "",
    label: "",
    currency: "TZS",
    initialBalance: "500000",
    username: "",
    email: "",
    password: "",
  });

  const [revealed, setRevealed] = useState<CredentialsReveal | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [rechargeTarget, setRechargeTarget] = useState<DemoAccountItem | null>(null);
  const [rechargeMode, setRechargeMode] = useState<"recharge" | "set_balance">("recharge");
  const [rechargeAmount, setRechargeAmount] = useState("500000");
  const [rechargeReason, setRechargeReason] = useState("");

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (fixedAffiliateId) qs.set("affiliateId", String(fixedAffiliateId));
      if (q.trim()) qs.set("q", q.trim());
      const res = await fetch(`/api/manager/demo-accounts?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setAccounts(json.accounts || []);
        setPartnersList(json.partnersList || []);
        if (json.summary) setSummary(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [fixedAffiliateId, q]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/demo-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          affiliateId: fixedAffiliateId ?? (createForm.affiliateId ? Number(createForm.affiliateId) : null),
          label: createForm.label.trim() || undefined,
          currency: createForm.currency,
          initialBalance: Number(createForm.initialBalance) || 0,
          username: createForm.username.trim() || undefined,
          email: createForm.email.trim() || undefined,
          password: createForm.password.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Failed to generate demo login." });
        return;
      }
      setRevealed({
        username: data.credentials.username,
        email: data.credentials.email,
        password: data.credentials.password,
        currency: data.credentials.currency,
        balance: data.credentials.balance,
        partnerName: data.credentials.partnerName,
      });
      setShowCreate(false);
      setCreateForm({
        affiliateId: fixedAffiliateId ? String(fixedAffiliateId) : "",
        label: "",
        currency: "TZS",
        initialBalance: "500000",
        username: "",
        email: "",
        password: "",
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleRechargeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rechargeTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/demo-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: rechargeMode,
          userId: rechargeTarget.id,
          amount: Number(rechargeAmount),
          reason: rechargeReason.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Could not update balance." });
        return;
      }
      setFeedback({
        type: "ok",
        text: `${rechargeTarget.username}: ${fmtCurrency(data.balanceBefore, data.currency)} → ${fmtCurrency(data.balanceAfter, data.currency)}`,
      });
      setRechargeTarget(null);
      setRechargeReason("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(acc: DemoAccountItem) {
    if (!window.confirm(`Generate a new password for ${acc.username}? Their current session will be signed out.`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/manager/demo-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", userId: acc.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.credentials) {
        setRevealed({
          username: data.credentials.username,
          email: data.credentials.email,
          password: data.credentials.password,
          partnerName: acc.partnerName,
          isReset: true,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStatus(acc: DemoAccountItem) {
    const nextStatus = acc.status === "active" ? "suspended" : "active";
    setBusy(true);
    try {
      const res = await fetch("/api/manager/demo-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", userId: acc.id, status: nextStatus }),
      });
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  const originUrl = typeof window !== "undefined" ? `${window.location.origin}/auth/login` : "https://1whf.cc/auth/login";

  return (
    <div className="space-y-4">
      {/* Header / Summary */}
      {!compact && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-3.5">
            <div className="text-[11px] text-[#64748B]">Demo Accounts</div>
            <div className="text-xl font-bold text-[#2D3B4E] tabular-nums mt-1">{summary.total}</div>
          </div>
          <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-3.5">
            <div className="text-[11px] text-[#64748B]">Active Logins</div>
            <div className="text-xl font-bold text-[#3B4B5E] tabular-nums mt-1">{summary.active}</div>
          </div>
          <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] p-3.5">
            <div className="text-[11px] text-[#64748B]">Live Demo Balance</div>
            <div className="text-xl font-bold text-[#2D3B4E] tabular-nums mt-1">{fmtTzs(summary.totalBalance)}</div>
          </div>
          <div className="rounded-2xl border border-[#F3D59B] bg-[#FFF9EE] p-3.5">
            <div className="text-[11px] text-[#B7791F] flex items-center gap-1">
              <Lock className="w-3 h-3" /> Deposit &amp; Withdrawal
            </div>
            <div className="text-xs font-semibold text-[#9A6814] mt-1.5">
              Permanently Blocked (Manager Recharge Only)
            </div>
          </div>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {!compact ? (
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search demo username, email, label or partner…"
              className="w-full rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] pl-9 pr-3 py-2 text-xs text-[#2D3B4E] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B4B5E]"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm font-semibold text-[#2D3B4E]">
            <KeyRound className="w-4 h-4 text-[#3B4B5E]" />
            <span>Partner Demo Logins ({accounts.length})</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-[#FFF6E5] text-[#B7791F] border border-[#F3D59B]">
              <Lock className="w-2.5 h-2.5" /> No Deposit / Withdraw
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] px-3 py-2 text-xs text-[#3B4B5E] hover:border-[#BFE6D5] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3.5 py-2 text-xs font-bold text-white cursor-pointer shadow-lg shadow-[#3B4B5E]/15"
          >
            <Plus className="w-4 h-4" /> Generate Demo Login
          </button>
        </div>
      </div>

      {/* Inline Status Feedback */}
      {feedback && (
        <div
          className={`rounded-lg border p-3 text-xs flex items-center justify-between gap-2 ${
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

      {/* One-Time Generated Credentials Card */}
      {revealed && (
        <div className="rounded-2xl border border-[#BFE6D5] bg-[#ECF8F3] p-4 space-y-3 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1E9E6E]">
                {revealed.isReset ? "Password Reset — Save These Credentials" : "Demo Login Generated — Copy & Share Now"}
              </h3>
              <p className="text-[11px] text-[#516176] mt-0.5">
                This password is shown only once. Deposits and withdrawals are automatically blocked on this account.
              </p>
            </div>
            <button onClick={() => setRevealed(null)} className="text-[#64748B] hover:text-[#1E293B] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            {[
              ["email", "Login Email", revealed.email],
              ["username", "Username", revealed.username],
              ["password", "Password", revealed.password],
            ].map(([k, lbl, val]) => (
              <div key={k} className="rounded-lg bg-[#F8FAFC] border border-[#E8EDF3] p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#64748B]">{lbl}</div>
                  <div className="font-mono font-bold text-[#2D3B4E] truncate">{val}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(k, val)}
                  className="shrink-0 w-7 h-7 rounded bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] border border-[#E8EDF3] flex items-center justify-center text-[#3B4B5E] hover:bg-[#3B4B5E]/20 cursor-pointer"
                  title={`Copy ${lbl}`}
                >
                  {copiedKey === k ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-[#1E8A60]">
              {revealed.partnerName ? `Partner: ${revealed.partnerName} · ` : ""}
              {revealed.currency && revealed.balance !== undefined
                ? `Balance: ${fmtCurrency(revealed.balance, revealed.currency)}`
                : ""}
            </span>
            <button
              type="button"
              onClick={() =>
                copyText(
                  "all",
                  `1win Partner Demo Account\nLogin URL: ${originUrl}\nEmail: ${revealed.email}\nUsername: ${revealed.username}\nPassword: ${revealed.password}\n${revealed.currency && revealed.balance !== undefined ? `Balance: ${fmtCurrency(revealed.balance, revealed.currency)}\n` : ""}Note: Deposits & withdrawals are disabled on this demo account. Contact your manager to recharge.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {copiedKey === "all" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === "all" ? "Copied Full Message!" : "Copy All for Partner"}
            </button>
          </div>
        </div>
      )}

      {/* Demo Accounts Table */}
      <div className="rounded-2xl border border-[#E8EDF3] bg-white shadow-[0_2px_14px_rgba(30,41,59,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E8EDF3]">
              <tr>
                <th className="p-3">Demo Login</th>
                {!compact && <th className="p-3">Partner</th>}
                <th className="p-3 text-right">Balance</th>
                <th className="p-3 text-right">Total Recharged</th>
                <th className="p-3">Status</th>
                <th className="p-3">Last Login</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-[#64748B]">
                    Loading partner demo accounts…
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#94A3B8]">
                    No partner demo accounts generated yet. Click <strong>Generate Demo Login</strong> to create one.
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => (
                  <tr key={acc.id} className="border-b border-[#F1F5F9] hover:bg-[#F4F7FA]">
                    <td className="p-3">
                      <div className="font-semibold text-[#2D3B4E]">{acc.username}</div>
                      <div className="text-[11px] text-[#64748B]">{acc.email}</div>
                      <div className="text-[10px] text-[#B7791F] flex items-center gap-1 mt-0.5">
                        <Lock className="w-2.5 h-2.5" /> {acc.label}
                      </div>
                    </td>
                    {!compact && (
                      <td className="p-3">
                        {acc.affiliateId && acc.partnerName ? (
                          <button
                            onClick={() => onOpenPartner?.(acc.affiliateId!)}
                            className="text-[#3B4B5E] hover:underline font-medium cursor-pointer text-left"
                          >
                            <div>{acc.partnerName}</div>
                            <div className="text-[10px] font-mono text-[#64748B]">{acc.partnerCode}</div>
                          </button>
                        ) : (
                          <span className="text-[#94A3B8]">Unassigned</span>
                        )}
                      </td>
                    )}
                    <td className="p-3 text-right tabular-nums font-bold text-[#1E9E6E]">
                      {fmtCurrency(acc.balance, acc.currency)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-[#516176]">
                      {fmtCurrency(acc.totalRecharged, acc.currency)}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${getStatusClasses(acc.status)}`}>
                        {formatStatusLabel(acc.status)}
                      </span>
                    </td>
                    <td className="p-3 text-[#64748B] whitespace-nowrap">
                      {fmtDateTime(acc.lastLoginAt)}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRechargeTarget(acc);
                            setRechargeMode("recharge");
                            setRechargeAmount("500000");
                            setRechargeReason("");
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-[#ECF8F3] hover:bg-[#D8F1E6] border border-[#BFE6D5] px-2 py-1 text-[11px] font-semibold text-[#1E8A60] cursor-pointer"
                        >
                          <Wallet className="w-3 h-3" /> Recharge
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResetPassword(acc)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#EBF8FF] hover:bg-[#DCF1FC] border border-[#BFE6F7] px-2 py-1 text-[11px] font-semibold text-[#1D78A3] cursor-pointer"
                          title="Reset password"
                        >
                          <KeyRound className="w-3 h-3" /> Reset
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleStatus(acc)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            acc.status === "active"
                              ? "bg-orange-50 text-orange-700 hover:bg-orange-100"
                              : "bg-[#ECF8F3] text-[#1E8A60] hover:bg-[#D8F1E6]"
                          }`}
                          title={acc.status === "active" ? "Suspend login" : "Activate login"}
                        >
                          {acc.status === "active" ? <Ban className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Demo Login Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-[#1E293B]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[#E8EDF3] bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2D3B4E]">Generate Partner Demo Login</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {fixedPartnerName
                    ? `For partner: ${fixedPartnerName}`
                    : "Deposits and withdrawals are strictly blocked for all partner demo accounts."}
                </p>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#64748B] hover:text-[#1E293B] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {!fixedAffiliateId && (
                <div className="sm:col-span-2">
                  <label className="block text-[#64748B] mb-1">Assign to Partner (Optional)</label>
                  <select
                    value={createForm.affiliateId}
                    onChange={(e) => setCreateForm({ ...createForm, affiliateId: e.target.value })}
                    className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                  >
                    <option value="">Standalone / Unassigned Demo</option>
                    {partnersList.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.companyName} ({p.affiliateCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[#64748B] mb-1">Currency</label>
                <select
                  value={createForm.currency}
                  onChange={(e) => setCreateForm({ ...createForm, currency: e.target.value })}
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                >
                  <option value="TZS">TZS (Tanzania)</option>
                  <option value="KES">KES (Kenya)</option>
                  <option value="UGX">UGX (Uganda)</option>
                </select>
              </div>

              <div>
                <label className="block text-[#64748B] mb-1">Initial Balance</label>
                <input
                  type="number"
                  min={0}
                  step="1000"
                  value={createForm.initialBalance}
                  onChange={(e) => setCreateForm({ ...createForm, initialBalance: e.target.value })}
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E] tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-1.5">
                {["100000", "500000", "1000000", "5000000"].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, initialBalance: amt })}
                    className="px-2.5 py-1 rounded-md border border-[#E8EDF3] bg-[#F8FAFC] hover:border-[#BFE6D5] text-[11px] text-[#1E8A60] tabular-nums cursor-pointer"
                  >
                    {Number(amt).toLocaleString()}
                  </button>
                ))}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#64748B] mb-1">Label / Purpose (Optional)</label>
                <input
                  value={createForm.label}
                  onChange={(e) => setCreateForm({ ...createForm, label: e.target.value })}
                  placeholder="e.g., TikTok Livestream Promo Account"
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                />
              </div>

              <div>
                <label className="block text-[#64748B] mb-1">Username (Blank = Auto)</label>
                <input
                  value={createForm.username}
                  onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                  placeholder="Auto-generated"
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                />
              </div>

              <div>
                <label className="block text-[#64748B] mb-1">Password (Blank = Auto)</label>
                <input
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="Auto-generated strong"
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                />
              </div>
            </div>

            <div className="rounded-lg border border-[#F3D59B] bg-[#FFF9EE] p-2.5 text-[11px] text-[#9A6814] flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Real deposits, self top-ups, and withdrawals are automatically blocked on this account.</span>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EDF3]">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[#E8EDF3] px-4 py-2 text-xs text-[#516176] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busy ? "Generating…" : "Generate Login"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recharge / Set Balance Modal */}
      {rechargeTarget && (
        <div className="fixed inset-0 z-50 bg-[#1E293B]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleRechargeSubmit}
            className="w-full max-w-md rounded-2xl border border-[#E8EDF3] bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2D3B4E]">Manage Demo Balance</h3>
                <p className="text-xs text-[#3B4B5E] font-mono">
                  {rechargeTarget.username} · Current: {fmtCurrency(rechargeTarget.balance, rechargeTarget.currency)}
                </p>
              </div>
              <button type="button" onClick={() => setRechargeTarget(null)} className="text-[#64748B] hover:text-[#1E293B] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-lg bg-[#F8FAFC] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRechargeMode("recharge")}
                className={`py-1.5 rounded-md cursor-pointer ${rechargeMode === "recharge" ? "bg-[#3B4B5E] text-white" : "text-[#64748B]"}`}
              >
                + Add Funds (Recharge)
              </button>
              <button
                type="button"
                onClick={() => setRechargeMode("set_balance")}
                className={`py-1.5 rounded-md cursor-pointer ${rechargeMode === "set_balance" ? "bg-[#3B4B5E] text-white" : "text-[#64748B]"}`}
              >
                = Set Exact Balance
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[#64748B] mb-1">
                  Amount ({rechargeTarget.currency})
                </label>
                <input
                  required
                  type="number"
                  min={rechargeMode === "recharge" ? 1 : 0}
                  step="100"
                  value={rechargeAmount}
                  onChange={(e) => setRechargeAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-sm font-bold text-[#2D3B4E] tabular-nums"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["100000", "500000", "1000000", "5000000"].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRechargeAmount(amt)}
                    className="px-2.5 py-1 rounded-md border border-[#E8EDF3] bg-[#F8FAFC] hover:border-[#BFE6D5] text-[11px] text-[#1E8A60] tabular-nums cursor-pointer"
                  >
                    {Number(amt).toLocaleString()}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-[#64748B] mb-1">Audit Note / Reason</label>
                <input
                  value={rechargeReason}
                  onChange={(e) => setRechargeReason(e.target.value)}
                  placeholder="e.g., Weekly livestream recharge"
                  className="w-full rounded-lg border border-[#E8EDF3] bg-[#F8FAFC] px-3 py-2 text-[#2D3B4E]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E8EDF3]">
              <button
                type="button"
                onClick={() => setRechargeTarget(null)}
                className="rounded-lg border border-[#E8EDF3] px-4 py-2 text-xs text-[#516176] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#3B4B5E] hover:bg-[#2F3D4E] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busy
                  ? "Applying…"
                  : rechargeMode === "recharge"
                  ? "Recharge Account"
                  : "Update Balance"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
