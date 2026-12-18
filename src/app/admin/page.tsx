"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Dices,
  Gift,
  LayoutDashboard,
  Lock,
  RefreshCw,
  Shield,
  Ticket,
  Trophy,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { cn, formatEATDateTime, formatOdds, formatTZS } from "@/lib/utils";
import type { MatchDTO } from "@/types/sportsbook";

type AdminTab = "overview" | "users" | "sports" | "bets" | "casino" | "promotions" | "security";

export default function AdminDashboardPage() {
  const { user, loading, isAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Overview state
  const [overview, setOverview] = useState<{
    kpis: {
      totalUsers: number;
      activeUsers: number;
      totalDemoBets: number;
      openDemoBets: number;
      totalDemoStakes: number;
      totalDemoPayouts: number;
    };
    providerStatus: { activeProviderName: string; usingRealFeed: boolean };
    popularCompetitions: Array<{ id: number; name: string; slug: string }>;
    popularMatches: Array<{ id: number; title: string; status: string; score: string }>;
    recentActivities: Array<{
      id: number;
      action: string;
      summary: string;
      adminUsername: string;
      createdAt: string;
    }>;
  } | null>(null);

  // Users state
  const [userSearch, setUserSearch] = useState("");
  const [usersList, setUsersList] = useState<
    Array<{
      id: number;
      username: string;
      email: string;
      status: string;
      roles: string[];
      demoBalance: number;
      createdAt: string;
    }>
  >([]);

  // Sports state
  const [matchesList, setMatchesList] = useState<MatchDTO[]>([]);
  const [settleForm, setSettleForm] = useState({
    matchId: 0,
    finalStatus: "finished" as "finished" | "postponed" | "cancelled" | "abandoned",
    homeScore: 2,
    awayScore: 1,
  });

  // Bets state
  const [betStatusFilter, setBetStatusFilter] = useState("all");
  const [betSearch, setBetSearch] = useState("");
  const [betsList, setBetsList] = useState<
    Array<{
      id: number;
      betCode: string;
      betType: string;
      username: string;
      stake: number;
      totalOdds: number;
      potentialReturn: number;
      payout: number;
      status: string;
      placedAt: string;
      selections: Array<{ id: number; matchTitle: string; selectionLabel: string; status: string }>;
    }>
  >([]);

  // Casino state
  const [casinoAdmin, setCasinoAdmin] = useState<{
    providers: Array<{ id: number; code: string; name: string; integrationStatus: string; licenseNotes: string | null }>;
    games: Array<{ id: number; title: string; providerName: string; isDemoAvailable: boolean; isActive: boolean; isFeatured: boolean }>;
  } | null>(null);

  // Promotions state
  const [promosList, setPromosList] = useState<
    Array<{ id: number; title: string; promoType: string; badgeLabel: string; isActive: boolean }>
  >([]);
  const [newPromo, setNewPromo] = useState({
    title: "",
    subtitle: "",
    description: "",
    promoType: "sports",
    badgeLabel: "DEMO PREVIEW",
    termsSummary: "Virtual demo preview only. Requires GBT regulatory review prior to live offer.",
  });

  // Security state
  const [securityData, setSecurityData] = useState<{
    roles: Array<{ id: number; code: string; name: string; permissions: string[] }>;
    adminActivityLogs: Array<{
      id: number;
      action: string;
      summary: string;
      adminUsername: string;
      ipAddress: string | null;
      createdAt: string;
    }>;
    auditLogs: Array<{ id: number; action: string; ipAddress: string | null; createdAt: string }>;
  } | null>(null);

  const loadTabData = useCallback(
    async (activeTab: AdminTab) => {
      setError(null);
      try {
        if (activeTab === "overview") {
          const res = await fetch("/api/admin/overview", { cache: "no-store" });
          if (res.ok) setOverview(await res.json());
        } else if (activeTab === "users") {
          const res = await fetch(`/api/admin/users?q=${encodeURIComponent(userSearch)}`, {
            cache: "no-store",
          });
          if (res.ok) {
            const json = await res.json();
            setUsersList(json.users || []);
          }
        } else if (activeTab === "sports") {
          const res = await fetch("/api/admin/sports", { cache: "no-store" });
          if (res.ok) {
            const json = await res.json();
            setMatchesList(json.matches || []);
          }
        } else if (activeTab === "bets") {
          const res = await fetch(
            `/api/admin/bets?status=${betStatusFilter}&q=${encodeURIComponent(betSearch)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const json = await res.json();
            setBetsList(json.bets || []);
          }
        } else if (activeTab === "casino") {
          const res = await fetch("/api/admin/casino", { cache: "no-store" });
          if (res.ok) setCasinoAdmin(await res.json());
        } else if (activeTab === "promotions") {
          const res = await fetch("/api/admin/promotions", { cache: "no-store" });
          if (res.ok) {
            const json = await res.json();
            setPromosList(json.promotions || []);
          }
        } else if (activeTab === "security") {
          const res = await fetch("/api/admin/security", { cache: "no-store" });
          if (res.ok) setSecurityData(await res.json());
        }
      } catch {
        setError("Failed to load admin module.");
      }
    },
    [userSearch, betStatusFilter, betSearch]
  );

  useEffect(() => {
    if (isAdmin) {
      void loadTabData(tab);
    }
  }, [isAdmin, tab, loadTabData]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#081922] text-sm text-[#8EA8B8]">
        Verifying admin permissions...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#081922] p-6 text-center">
        <Shield className="mb-3 h-12 w-12 text-[#FF3B5C]" />
        <h1 className="text-xl font-black text-white">Restricted Admin Panel</h1>
        <p className="mt-1 max-w-md text-xs text-[#8EA8B8]">
          Sign in with an authorized 1WIN TZ Admin account (Super Admin, Administrator, Support
          Agent, Sports Analyst, or Casino Manager) to access this panel.
        </p>
        <div className="mt-5 flex gap-3">
          <Link
            href="/auth/login"
            className="rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white"
          >
            Admin Sign In
          </Link>
          <Link
            href="/"
            className="rounded-xl border border-[#21485F] bg-[#132F3F] px-5 py-2.5 text-xs font-bold text-white"
          >
            Back to Sportsbook
          </Link>
        </div>
      </div>
    );
  }

  const handleToggleUserStatus = async (targetUserId: number, nextStatus: "active" | "suspended") => {
    setNotice(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetUserId, status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setNotice(`User #${targetUserId} status changed to ${nextStatus}.`);
      await loadTabData("users");
    }
  };

  const handleToggleMarket = async (marketId: number, currentStatus: string) => {
    const nextStatus = currentStatus === "open" ? "suspended" : "open";
    const res = await fetch("/api/admin/sports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_market", marketId, status: nextStatus }),
    });
    if (res.ok) {
      setNotice(`Market #${marketId} set to ${nextStatus}.`);
      await loadTabData("sports");
    }
  };

  const handleSettleMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleForm.matchId) return;
    setNotice(null);
    setError(null);
    const res = await fetch("/api/admin/sports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "settle_match",
        matchId: settleForm.matchId,
        finalStatus: settleForm.finalStatus,
        homeScore: settleForm.homeScore,
        awayScore: settleForm.awayScore,
        resultSource: "admin-verified-demo",
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setNotice(
        `Match #${settleForm.matchId} settled (${settleForm.finalStatus}): ${json.result.settledBetsCount} demo bets settled, ${formatTZS(json.result.totalPayoutCredited)} credited.`
      );
      setSettleForm({ matchId: 0, finalStatus: "finished", homeScore: 2, awayScore: 1 });
      await loadTabData("sports");
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const res = await fetch("/api/admin/promotions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newPromo),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error);
    else {
      setNotice(`Promotion "${json.promotion.title}" created.`);
      setNewPromo({
        title: "",
        subtitle: "",
        description: "",
        promoType: "sports",
        badgeLabel: "DEMO PREVIEW",
        termsSummary:
          "Virtual demo preview only. Requires GBT regulatory review prior to live offer.",
      });
      await loadTabData("promotions");
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "users", label: "Users", icon: Users },
    { id: "sports", label: "Sports & Settlement", icon: Trophy },
    { id: "bets", label: "Demo Bets", icon: Ticket },
    { id: "casino", label: "Casino", icon: Dices },
    { id: "promotions", label: "Promotions", icon: Gift },
    { id: "security", label: "Security & RBAC", icon: Lock },
  ];

  return (
    <div className="min-h-screen bg-[#081922] text-[#F8FAFC]">
      {/* Top Admin Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1A3B4E] bg-[#0A1C27] px-4 py-3">
        <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo variant="compact" />
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-black tracking-wider text-[#38BDF8]">
              ADMIN PANEL · DEMO MODE
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[#9FB0CC] sm:inline">
              {user.username} ({user.roles.join(", ")})
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-1.5 text-xs font-bold text-white hover:border-[#0075FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Sportsbook
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1520px] flex-col gap-5 p-4 lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="w-full shrink-0 lg:w-60">
          <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition",
                    tab === item.id
                      ? "border-[#0075FF] bg-[#0075FF] text-white"
                      : "border-[#1A3B4E] bg-[#0E2431] text-[#CBD5E1] hover:border-[#0075FF]/40 hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-4">
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-[#38BDF8]" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === "overview" && overview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {[
                  { label: "Registered Users", val: overview.kpis.totalUsers },
                  { label: "Active Users", val: overview.kpis.activeUsers },
                  { label: "Total Demo Bets", val: overview.kpis.totalDemoBets },
                  { label: "Total Demo Stakes", val: formatTZS(overview.kpis.totalDemoStakes) },
                  { label: "Total Demo Payouts", val: formatTZS(overview.kpis.totalDemoPayouts) },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4"
                  >
                    <span className="text-[11px] font-semibold text-[#8EA8B8]">{kpi.label}</span>
                    <p className="mt-1 text-lg font-black text-white">{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                  <h2 className="mb-3 text-sm font-black text-white">Popular Matches & Feed Status</h2>
                  <p className="mb-3 text-xs text-[#8EA8B8]">
                    Active Data Provider:{" "}
                    <span className="font-bold text-[#38BDF8]">
                      {overview.providerStatus.activeProviderName}
                    </span>
                  </p>
                  <div className="space-y-2 text-xs">
                    {overview.popularMatches.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg bg-[#0A1C27] px-3 py-2"
                      >
                        <span className="font-bold text-white">{m.title}</span>
                        <span className="text-[#38BDF8]">
                          {m.status.toUpperCase()} ({m.score})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-white">
                    <Activity className="h-4 w-4 text-[#38BDF8]" />
                    Recent Admin Activities
                  </h2>
                  <div className="space-y-2 text-xs">
                    {overview.recentActivities.map((act) => (
                      <div key={act.id} className="rounded-lg bg-[#0A1C27] p-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-[#38BDF8]">{act.action}</span>
                          <span className="text-[#64748B]">{formatEATDateTime(act.createdAt)}</span>
                        </div>
                        <p className="mt-1 text-[#CBD5E1]">{act.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* USERS */}
          {tab === "users" && (
            <div className="space-y-3 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-white">User Management</h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search username or email..."
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-1.5 text-xs text-white outline-none focus:border-[#0075FF]"
                  />
                  <button
                    type="button"
                    onClick={() => void loadTabData("users")}
                    className="rounded-lg bg-[#163648] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Search
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1A3B4E] text-[10px] font-bold text-[#8EA8B8] uppercase">
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 pr-3">Roles</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Demo Balance</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182542]">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-white">{u.username}</p>
                          <p className="text-[11px] text-[#8EA8B8]">{u.email}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          {user.roles.includes("super_admin") && u.id !== user.id ? (
                            <select
                              aria-label={`Role for ${u.username}`}
                              value={u.roles[0] || "player"}
                              onChange={async (e) => {
                                const res = await fetch("/api/admin/users", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    userId: u.id,
                                    roleCode: e.target.value,
                                  }),
                                });
                                if (res.ok) {
                                  setNotice(`Updated role for ${u.username} to ${e.target.value}.`);
                                  await loadTabData("users");
                                }
                              }}
                              className="rounded-md border border-[#21485F] bg-[#132F3F] px-2 py-1 font-mono text-[11px] text-[#38BDF8]"
                            >
                              <option value="player">player</option>
                              <option value="support_agent">support_agent</option>
                              <option value="sports_analyst">sports_analyst</option>
                              <option value="casino_manager">casino_manager</option>
                              <option value="administrator">administrator</option>
                              <option value="super_admin">super_admin</option>
                            </select>
                          ) : (
                            <span className="font-mono text-[11px] text-[#38BDF8]">
                              {u.roles.join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={cn(
                              "rounded px-2 py-0.5 text-[10px] font-bold uppercase",
                              u.status === "active"
                                ? "bg-emerald-500/15 text-[#38BDF8]"
                                : "bg-rose-500/15 text-[#FF3B5C]"
                            )}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold tabular-nums">
                          {formatTZS(u.demoBalance)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleUserStatus(
                                u.id,
                                u.status === "active" ? "suspended" : "active"
                              )
                            }
                            className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#0075FF]"
                          >
                            {u.status === "active" ? "Suspend" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SPORTS & SETTLEMENT */}
          {tab === "sports" && (
            <div className="space-y-4">
              {/* Verified Demo Settlement Console */}
              <form
                onSubmit={handleSettleMatch}
                className="rounded-xl border border-[#0075FF]/30 bg-[#0E2431] p-4"
              >
                <h2 className="text-sm font-black text-white">
                  Idempotent Match Result & Bet Settlement Console
                </h2>
                <p className="mt-1 text-xs text-[#8EA8B8]">
                  Submit a verified final result (or postponed/cancelled/abandoned status) to settle
                  all open single & accumulator demo bets atomically without double-payout risk.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-5">
                  <select
                    value={settleForm.matchId}
                    onChange={(e) =>
                      setSettleForm({ ...settleForm, matchId: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-2 text-xs text-white sm:col-span-2"
                  >
                    <option value={0}>Select Match to Settle...</option>
                    {matchesList.map((m) => (
                      <option key={m.id} value={m.id}>
                        #{m.id} · {m.homeTeam.shortName} vs {m.awayTeam.shortName} ({m.status})
                      </option>
                    ))}
                  </select>
                  <select
                    value={settleForm.finalStatus}
                    onChange={(e) =>
                      setSettleForm({
                        ...settleForm,
                        finalStatus: e.target.value as typeof settleForm.finalStatus,
                      })
                    }
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="finished">Finished (Normal)</option>
                    <option value="postponed">Postponed (Void)</option>
                    <option value="cancelled">Cancelled (Void)</option>
                    <option value="abandoned">Abandoned (Void)</option>
                  </select>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={settleForm.homeScore}
                      onChange={(e) =>
                        setSettleForm({ ...settleForm, homeScore: Number(e.target.value) })
                      }
                      aria-label="Home score"
                      className="w-full rounded-lg border border-[#21485F] bg-[#132F3F] px-2 py-2 text-center text-xs font-bold text-white"
                    />
                    <span className="text-xs font-bold text-[#8EA8B8]">-</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={settleForm.awayScore}
                      onChange={(e) =>
                        setSettleForm({ ...settleForm, awayScore: Number(e.target.value) })
                      }
                      aria-label="Away score"
                      className="w-full rounded-lg border border-[#21485F] bg-[#132F3F] px-2 py-2 text-center text-xs font-bold text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!settleForm.matchId}
                    className="rounded-lg bg-[#0075FF] px-4 py-2 text-xs font-black text-white disabled:opacity-40"
                  >
                    Settle Bets
                  </button>
                </div>
              </form>

              {/* Match & Market Controls */}
              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-white">Matches & Market Suspension</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setNotice(null);
                        const r = await fetch("/api/sports/sync", { method: "POST" });
                        const j = await r.json();
                        if (r.ok) {
                          setNotice(j.message);
                          await loadTabData("sports");
                        } else {
                          setError(j.error || "Sync failed");
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0075FF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1A88FF]"
                    >
                      <RefreshCw className="h-3 w-3" /> Sync / Tick Live Odds
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadTabData("sports")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#163648] px-2.5 py-1.5 text-xs font-bold text-[#CBD5E1]"
                    >
                      <RefreshCw className="h-3 w-3" /> Refresh
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {matchesList.map((m) => {
                    const m1x2 = m.markets.find((mk) => mk.marketKey === "1x2");
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#182542] bg-[#0A1C27] px-3 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">
                            #{m.id} {m.homeTeam.name} vs {m.awayTeam.name}
                          </span>
                          <p className="text-[11px] text-[#8EA8B8]">
                            {m.competition.name} · Status: <strong>{m.status}</strong> · Score:{" "}
                            {m.homeScore}-{m.awayScore}
                          </p>
                        </div>
                        {m1x2 && (
                          <button
                            type="button"
                            onClick={() => void handleToggleMarket(m1x2.id, m1x2.status)}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-[11px] font-bold",
                              m1x2.status === "open"
                                ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                                : "bg-emerald-500/15 text-[#38BDF8] hover:bg-emerald-500/25"
                            )}
                          >
                            {m1x2.status === "open" ? "Suspend 1X2" : "Reopen 1X2"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* BETS */}
          {tab === "bets" && (
            <div className="space-y-3 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-white">Demo Bets & Settlement Inspector</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={betSearch}
                    onChange={(e) => setBetSearch(e.target.value)}
                    placeholder="Search bet code or username..."
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-1.5 text-xs text-white outline-none focus:border-[#0075FF]"
                  />
                  <select
                    value={betStatusFilter}
                    onChange={(e) => setBetStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-1.5 text-xs text-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="open">Open</option>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                    <option value="void">Void</option>
                  </select>
                </div>
              </div>
              {betsList.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8EA8B8]">No demo bets found yet.</p>
              ) : (
                <div className="space-y-2">
                  {betsList.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-[#182542] bg-[#0A1C27] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-black text-[#38BDF8]">{b.betCode}</span>
                        <span className="text-[#CBD5E1]">
                          {b.username} · {b.betType.toUpperCase()}
                        </span>
                        <span className="font-bold text-white">
                          Stake: {formatTZS(b.stake)} @ {formatOdds(b.totalOdds)} → Payout:{" "}
                          {formatTZS(b.payout)}
                        </span>
                        <span className="rounded bg-[#163648] px-2 py-0.5 text-[10px] font-bold uppercase">
                          {b.status}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {b.selections.map((s) => (
                          <span
                            key={s.id}
                            className="rounded bg-[#132F3F] px-2 py-1 text-[11px] text-[#9FB0CC]"
                          >
                            {s.matchTitle}: <strong className="text-white">{s.selectionLabel}</strong> (
                            {s.status})
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CASINO */}
          {tab === "casino" && casinoAdmin && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <h2 className="mb-3 text-sm font-black text-white">Casino Provider Agreements</h2>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {casinoAdmin.providers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-[#182542] bg-[#0A1C27] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{p.name}</span>
                        <span className="rounded bg-[#163648] px-2 py-0.5 text-[10px] font-bold text-[#38BDF8] uppercase">
                          {p.integrationStatus}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#8EA8B8]">{p.licenseNotes}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <h2 className="mb-3 text-sm font-black text-white">Game Listings</h2>
                <div className="space-y-1.5 text-xs">
                  {casinoAdmin.games.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between rounded-lg bg-[#0A1C27] px-3 py-2"
                    >
                      <div>
                        <span className="font-bold text-white">{g.title}</span>
                        <span className="ml-2 text-[#8EA8B8]">({g.providerName})</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch("/api/admin/casino", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              entity: "game",
                              id: g.id,
                              isActive: !g.isActive,
                            }),
                          });
                          await loadTabData("casino");
                        }}
                        className="rounded-lg border border-[#21485F] bg-[#132F3F] px-2.5 py-1 text-[11px] font-bold"
                      >
                        {g.isActive ? "Disable" : "Enable"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PROMOTIONS */}
          {tab === "promotions" && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreatePromo}
                className="space-y-3 rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4"
              >
                <h2 className="text-sm font-black text-white">Create Configurable Promotion</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Promotion Title"
                    value={newPromo.title}
                    onChange={(e) => setNewPromo({ ...newPromo, title: e.target.value })}
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    placeholder="Subtitle"
                    value={newPromo.subtitle}
                    onChange={(e) => setNewPromo({ ...newPromo, subtitle: e.target.value })}
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={newPromo.promoType}
                    onChange={(e) => setNewPromo({ ...newPromo, promoType: e.target.value })}
                    className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-2 text-xs text-white"
                  >
                    <option value="welcome">Welcome</option>
                    <option value="sports">Sports</option>
                    <option value="casino">Casino</option>
                    <option value="free_bet">Free Bet</option>
                    <option value="tournament">Tournament</option>
                    <option value="special_event">Special Event</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Description..."
                  value={newPromo.description}
                  onChange={(e) => setNewPromo({ ...newPromo, description: e.target.value })}
                  className="w-full rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
                >
                  Save Promotion (Demo Preview)
                </button>
              </form>

              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <h2 className="mb-3 text-sm font-black text-white">Configured Promotions</h2>
                <div className="space-y-2 text-xs">
                  {promosList.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-[#0A1C27] px-3 py-2.5"
                    >
                      <div>
                        <span className="font-bold text-white">{p.title}</span>
                        <span className="ml-2 rounded bg-[#163648] px-1.5 py-0.5 text-[10px] text-[#38BDF8] uppercase">
                          {p.promoType}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch("/api/admin/promotions", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: p.id, isActive: !p.isActive }),
                          });
                          await loadTabData("promotions");
                        }}
                        className="rounded-lg border border-[#21485F] bg-[#132F3F] px-3 py-1 text-[11px] font-bold"
                      >
                        {p.isActive ? "Disable" : "Enable"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECURITY & RBAC */}
          {tab === "security" && securityData && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <h2 className="mb-3 text-sm font-black text-white">RBAC Roles & Permission Matrix</h2>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {securityData.roles.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[#182542] bg-[#0A1C27] p-3 text-xs"
                    >
                      <p className="font-bold text-[#38BDF8]">{r.name}</p>
                      <p className="font-mono text-[10px] text-[#8EA8B8]">{r.code}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {r.permissions.length === 0 ? (
                          <span className="text-[10px] text-[#64748B]">Standard user scope</span>
                        ) : (
                          r.permissions.map((perm) => (
                            <span
                              key={perm}
                              className="rounded bg-[#163648] px-1.5 py-0.5 font-mono text-[9px] text-[#CBD5E1]"
                            >
                              {perm}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#1A3B4E] bg-[#0E2431] p-4">
                <h2 className="mb-3 text-sm font-black text-white">Immutable Admin Activity Logs</h2>
                <div className="space-y-2 text-xs">
                  {securityData.adminActivityLogs.map((l) => (
                    <div key={l.id} className="rounded-lg bg-[#0A1C27] p-2.5">
                      <div className="flex flex-wrap justify-between gap-1 text-[11px]">
                        <span className="font-mono font-bold text-[#38BDF8]">
                          {l.adminUsername} → {l.action}
                        </span>
                        <span className="text-[#64748B]">
                          {l.ipAddress || "local"} · {formatEATDateTime(l.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-[#CBD5E1]">{l.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
