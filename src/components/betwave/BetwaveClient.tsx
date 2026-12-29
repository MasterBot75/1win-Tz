"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Heart,
  MessageCircle,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import { useBetSlip } from "@/context/BetSlipContext";
import { cn, formatOdds } from "@/lib/utils";
import type { BetwaveLeg, BetwavePredictionItem } from "@/app/api/betwave/route";

function fmtKickoff(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dayMonth = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    day: "numeric",
    month: "long",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${dayMonth}, ${time}`;
}

function CrestDot({ name, logo }: { name: string; logo: string | null }) {
  if (logo) {
    return (
      <img
        src={logo}
        alt={name}
        className="h-5 w-5 shrink-0 rounded-full bg-white object-contain ring-1 ring-slate-200"
      />
    );
  }
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[9px] font-black text-[#334155]">
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function BetwaveClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { openAuthModal } = useModal();
  const { toggleSelection, isSelected, setMode } = useBetSlip();

  const urlFilter = (searchParams.get("filter") || "all").toLowerCase();
  const urlCreate = searchParams.get("create") === "1";

  const [predictions, setPredictions] = useState<BetwavePredictionItem[]>([]);
  const [availableLegs, setAvailableLegs] = useState<BetwaveLeg[]>([]);
  const [counts, setCounts] = useState({ all: 0, multiple: 0, soccer: 0 });
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState<"all" | "multiples" | "soccer">(
    urlFilter === "multiples" ? "multiples" : "all"
  );
  const [q, setQ] = useState("");
  const [days, setDays] = useState("7");
  const [sort, setSort] = useState("newest");
  const [minOdds, setMinOdds] = useState("1.01");
  const [maxOdds, setMaxOdds] = useState("151");
  const [authorFilters, setAuthorFilters] = useState<Record<string, boolean>>({
    pro: true,
    community: true,
    ai: true,
    celebrity: true,
    subscriptions: true,
  });

  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(urlCreate);
  const [pickedSelIds, setPickedSelIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (urlCreate) setCreateOpen(true);
    if (urlFilter === "multiples") setCategory("multiples");
    else if (urlFilter === "all") setCategory("all");
  }, [urlCreate, urlFilter]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const effectiveFilter =
        urlFilter === "today" || urlFilter === "tomorrow" || urlFilter === "profile"
          ? urlFilter
          : category === "multiples"
          ? "multiples"
          : "all";
      const params = new URLSearchParams({
        filter: effectiveFilter,
        days,
        sort,
        minOdds: String(Number(minOdds) || 1.01),
        maxOdds: String(Number(maxOdds) || 151),
      });
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(`/api/betwave?${params.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      setPredictions(data.predictions || []);
      setCounts(data.counts || { all: 0, multiple: 0, soccer: 0 });
      setAvailableLegs(data.availableLegs || []);
    } finally {
      setLoading(false);
    }
  }, [urlFilter, category, days, sort, minOdds, maxOdds, q]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const visiblePredictions = useMemo(() => {
    return predictions.filter((p) => {
      if (p.subscribed && authorFilters.subscriptions) return true;
      return Boolean(authorFilters[p.authorType]);
    });
  }, [predictions, authorFilters]);

  function handlePlaceFromCard(pred: BetwavePredictionItem) {
    if (pred.legs.length === 0) return;
    setMode(pred.legs.length > 1 ? "accumulator" : "single");
    for (const leg of pred.legs) {
      if (!isSelected(leg.selectionId)) {
        toggleSelection({
          selectionId: leg.selectionId,
          marketId: leg.marketId,
          matchId: leg.matchId,
          matchTitle: `${leg.homeTeamName} - ${leg.awayTeamName}`,
          competitionName: leg.competitionName,
          marketName: leg.marketName,
          selectionLabel: leg.selectionLabel,
          odds: leg.odds,
          isLive: false,
          status: "open",
          kickoffAt: leg.kickoffAt,
          sportName: leg.sportName,
          homeTeamName: leg.homeTeamName,
          awayTeamName: leg.awayTeamName,
        });
      }
    }
    router.push("/football");
  }

  async function handleToggleLike(pred: BetwavePredictionItem) {
    if (pred.isSystemAi) return;
    if (!user) {
      openAuthModal("login");
      return;
    }
    const res = await fetch("/api/betwave", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "like", predictionId: Number(pred.id) }),
    });
    if (res.ok) {
      const data = await res.json();
      setPredictions((prev) =>
        prev.map((p) =>
          p.id === pred.id
            ? {
                ...p,
                liked: Boolean(data.liked),
                likesCount: Math.max(0, p.likesCount + (data.liked ? 1 : -1)),
              }
            : p
        )
      );
    }
  }

  async function handleToggleSubscribe(pred: BetwavePredictionItem) {
    if (pred.isSystemAi || !pred.authorId) return;
    if (!user) {
      openAuthModal("login");
      return;
    }
    const res = await fetch("/api/betwave", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "subscribe", authorUserId: pred.authorId }),
    });
    if (res.ok) {
      const data = await res.json();
      setPredictions((prev) =>
        prev.map((p) =>
          p.authorId === pred.authorId
            ? {
                ...p,
                subscribed: Boolean(data.subscribed),
                subscribersCount: Math.max(0, p.subscribersCount + (data.subscribed ? 1 : -1)),
              }
            : p
        )
      );
    }
  }

  async function handleCreatePrediction() {
    if (!user) {
      openAuthModal("login");
      return;
    }
    if (pickedSelIds.length === 0) {
      setCreateError("Select at least 1 match outcome.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/betwave", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", selectionIds: pickedSelIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateError(data.error || "Could not publish prediction.");
        return;
      }
      setPickedSelIds([]);
      setCreateOpen(false);
      await loadFeed();
    } finally {
      setCreating(false);
    }
  }

  function handleShare(pred: BetwavePredictionItem) {
    const url = `${window.location.origin}/betwave?filter=all`;
    void navigator.clipboard?.writeText(url);
    setCopiedId(pred.id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  return (
    <div className="mx-auto max-w-[1380px] pb-12">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_290px]">
        {/* ================= LEFT / MAIN COLUMN ================= */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#11374A] px-3.5 text-xs font-semibold text-[#DCEAF2] transition hover:bg-[#1B4A62] hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>To home page</span>
            </Link>

            <button
              type="button"
              onClick={() => (user ? setCreateOpen(true) : openAuthModal("login"))}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#006CDF] px-4 text-xs font-bold text-white transition hover:bg-[#1882F2] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create prediction
            </button>
          </div>

          <h1 className="text-[28px] font-bold tracking-tight text-white">
            Prediction feed
          </h1>

          {/* Search Bar + Days Selector */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7F9CAC]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search"
                className="h-[42px] w-full rounded-xl bg-[#051721] pr-4 pl-10 text-sm text-white placeholder-[#7F9CAC] ring-1 ring-white/[0.06] outline-none focus:ring-[#006CDF]"
              />
            </div>

            <div className="relative shrink-0">
              <select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="h-[42px] appearance-none rounded-xl bg-[#11374A] pr-8 pl-3.5 text-xs font-bold text-white ring-1 ring-white/[0.06] outline-none cursor-pointer"
              >
                <option value="1">1 day</option>
                <option value="3">3 days</option>
                <option value="7">7 days</option>
                <option value="14">14 days</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9AB4C3]" />
            </div>
          </div>

          {/* Horizontal Category Pills (All | Multiple | Soccer) */}
          <div className="no-scrollbar flex items-center gap-2.5 overflow-x-auto pb-1">
            {[
              { id: "all", label: "All", count: counts.all, emoji: "🔥" },
              { id: "multiples", label: "Multiple", count: counts.multiple, emoji: "🎟️" },
              { id: "soccer", label: "Soccer", count: counts.soccer, emoji: "⚽" },
            ].map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id as typeof category)}
                  className={cn(
                    "relative flex h-[62px] min-w-[116px] shrink-0 flex-col justify-between overflow-hidden rounded-xl p-2.5 text-left transition cursor-pointer",
                    active
                      ? "bg-[#153E54] ring-1.5 ring-[#38BDF8]"
                      : "bg-[#0B2838] ring-1 ring-white/[0.06] hover:bg-[#11374A]"
                  )}
                >
                  <span className="text-[12.5px] font-bold text-white">{cat.label}</span>
                  <span className="text-[11px] font-semibold text-[#9AB4C3] tabular-nums">
                    {cat.count}
                  </span>
                  <span className="pointer-events-none absolute right-1.5 -bottom-1 text-2xl opacity-90">
                    {cat.emoji}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Count + Sort Header */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <h2 className="text-[20px] font-bold text-white tabular-nums">
              {visiblePredictions.length} predictions
            </h2>

            <div className="relative">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="h-9 appearance-none rounded-xl bg-[#11374A] pr-8 pl-3.5 text-xs font-semibold text-white ring-1 ring-white/[0.06] outline-none cursor-pointer"
              >
                <option value="newest">Newest first</option>
                <option value="highest_odds">Highest odds</option>
                <option value="lowest_odds">Lowest odds</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9AB4C3]" />
            </div>
          </div>

          {/* Prediction Cards Feed (Crisp White Cards Matching Screenshot) */}
          {loading ? (
            <div className="rounded-2xl bg-white/95 p-10 text-center text-sm font-medium text-slate-500">
              Loading predictions…
            </div>
          ) : visiblePredictions.length === 0 ? (
            <div className="rounded-2xl bg-white/95 p-10 text-center">
              <p className="text-base font-bold text-[#0F172A]">No predictions match your filters</p>
              <p className="mt-1 text-xs text-slate-500">
                Try adjusting the odds range or create your own prediction from live upcoming matches.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePredictions.map((pred) => {
                const isExpanded = expandedCards.has(pred.id);
                const visibleLegs = isExpanded ? pred.legs : pred.legs.slice(0, 2);
                const hiddenCount = Math.max(0, pred.legs.length - 2);

                return (
                  <article
                    key={pred.id}
                    className="rounded-2xl bg-white p-4 text-[#0F172A] shadow-lg sm:p-5"
                  >
                    {/* Author Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#64748B] text-sm font-bold text-white">
                          {pred.authorName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13.5px] font-bold text-[#0F172A]">
                              {pred.authorName}
                            </span>
                            <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide text-[#006CDF] uppercase">
                              {pred.authorType}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-slate-500">
                            {pred.subscribersCount} subscribers
                          </p>
                        </div>
                      </div>

                      {!pred.isSystemAi && pred.authorId !== user?.id && (
                        <button
                          type="button"
                          onClick={() => void handleToggleSubscribe(pred)}
                          className={cn(
                            "h-8 rounded-lg px-3.5 text-xs font-bold transition cursor-pointer",
                            pred.subscribed
                              ? "bg-[#EFF6FF] text-[#006CDF]"
                              : "bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]"
                          )}
                        >
                          {pred.subscribed ? "Subscribed" : "Subscribe"}
                        </button>
                      )}
                    </div>

                    {/* Type Pill */}
                    <div className="mt-3">
                      <span className="inline-flex items-center rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {pred.isMultiple ? `Multiple • ${pred.legs.length} events` : "Single • 1 event"}
                      </span>
                    </div>

                    {/* Match Legs */}
                    <div className="mt-2.5 space-y-2">
                      {visibleLegs.map((leg) => (
                        <div
                          key={`${pred.id}-${leg.selectionId}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F3F6FA] px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#0F172A]">
                              <CrestDot name={leg.homeTeamName} logo={leg.homeTeamLogo} />
                              <span className="truncate">{leg.homeTeamName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#0F172A]">
                              <CrestDot name={leg.awayTeamName} logo={leg.awayTeamLogo} />
                              <span className="truncate">{leg.awayTeamName}</span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {leg.sportName} • {fmtKickoff(leg.kickoffAt)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <span className="max-w-[200px] text-right text-[12px] font-semibold text-[#1E293B]">
                              {leg.marketName} - {leg.selectionLabel}
                            </span>
                            <span className="inline-flex h-7 min-w-[48px] items-center justify-center rounded-lg bg-[#DBEAFE] px-2.5 text-[12.5px] font-bold text-[#006CDF] tabular-nums">
                              {formatOdds(leg.odds)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Expand / Collapse extra legs */}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedCards((prev) => {
                            const next = new Set(prev);
                            if (next.has(pred.id)) next.delete(pred.id);
                            else next.add(pred.id);
                            return next;
                          });
                        }}
                        className="mt-2 flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold text-slate-600 hover:text-[#0F172A] cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            Hide extra events <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            {hiddenCount} more event{hiddenCount > 1 ? "s" : ""}{" "}
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    )}

                    {/* Total Odds Bar */}
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#F3F6FA] px-3.5 py-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Total odds:
                      </span>
                      <span className="inline-flex h-7 min-w-[54px] items-center justify-center rounded-lg bg-[#006CDF] px-3 text-[13px] font-bold text-white tabular-nums">
                        {formatOdds(pred.totalOdds)}
                      </span>
                    </div>

                    {/* Footer Actions: Bet | Share | Like | Placed bets */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePlaceFromCard(pred)}
                          className="h-9 rounded-lg bg-[#006CDF] px-4 text-xs font-bold text-white transition hover:bg-[#1882F2] cursor-pointer"
                        >
                          Bet
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShare(pred)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3.5 text-xs font-bold text-[#0F172A] transition hover:bg-[#E2E8F0] cursor-pointer"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          {copiedId === pred.id ? "Copied" : "Share"}
                        </button>
                      </div>

                      <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(pred)}
                          className={cn(
                            "inline-flex items-center gap-1 transition cursor-pointer",
                            pred.liked ? "text-rose-500" : "hover:text-slate-700"
                          )}
                        >
                          <Heart className={cn("h-3.5 w-3.5", pred.liked && "fill-rose-500")} />
                          <span className="tabular-nums">{pred.likesCount}</span>
                        </button>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3.5 w-3.5" />0
                        </span>
                        <span className="tabular-nums">Placed bets: {pred.placedBetsCount}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* ================= RIGHT FILTERS PANEL ================= */}
        <aside className="space-y-3 xl:sticky xl:top-[76px] xl:self-start">
          <div className="flex items-center gap-2 text-white">
            <SlidersHorizontal className="h-4.5 w-4.5" />
            <h2 className="text-[20px] font-bold">Filters</h2>
          </div>

          {/* Authors Card */}
          <div className="rounded-2xl bg-white p-4 text-[#0F172A] shadow-lg">
            <p className="mb-3 text-xs font-bold text-slate-700">Authors</p>
            <div className="space-y-2.5 text-[13px] font-medium">
              {[
                { key: "pro", label: "PRO" },
                { key: "community", label: "Community" },
                { key: "ai", label: "AI" },
                { key: "celebrity", label: "Celebrities" },
                { key: "subscriptions", label: "Subscriptions" },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-center gap-2.5 select-none"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(authorFilters[opt.key])}
                    onChange={(e) =>
                      setAuthorFilters((prev) => ({
                        ...prev,
                        [opt.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded accent-[#006CDF]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Odds Range Card */}
          <div className="rounded-2xl bg-white p-4 text-[#0F172A] shadow-lg space-y-3">
            <p className="text-xs font-bold text-slate-700">Odds</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#EFF3F8] px-2.5 py-1.5">
                <span className="block text-[10px] text-slate-500">Min</span>
                <input
                  type="number"
                  step="0.01"
                  min="1.01"
                  value={minOdds}
                  onChange={(e) => setMinOdds(e.target.value)}
                  className="w-full bg-transparent text-xs font-bold outline-none tabular-nums"
                />
              </div>
              <div className="rounded-lg bg-[#EFF3F8] px-2.5 py-1.5">
                <span className="block text-[10px] text-slate-500">Max</span>
                <input
                  type="number"
                  step="1"
                  min="1.1"
                  value={maxOdds}
                  onChange={(e) => setMaxOdds(e.target.value)}
                  className="w-full bg-transparent text-xs font-bold outline-none tabular-nums"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMinOdds("1.80");
                setMaxOdds("3.00");
              }}
              className="flex w-full items-center justify-between rounded-lg bg-[#F3F6FA] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-[#E2E8F0] cursor-pointer"
            >
              <span>Popular odds:</span>
              <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 font-bold text-[#006CDF]">
                1.80 - 3.00
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Create Prediction Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl bg-[#0B2838] p-5 text-white shadow-2xl ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold">Create prediction</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-[#9AB4C3] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto py-3">
              <p className="text-xs text-[#9AB4C3]">
                Pick 1 to 6 live/upcoming match outcomes to share on Betwave:
              </p>
              {availableLegs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#9AB4C3]">
                  No open upcoming matches available right now.
                </p>
              ) : (
                availableLegs.map((leg) => {
                  const picked = pickedSelIds.includes(leg.selectionId);
                  return (
                    <button
                      key={leg.selectionId}
                      type="button"
                      onClick={() => {
                        setPickedSelIds((prev) =>
                          prev.includes(leg.selectionId)
                            ? prev.filter((id) => id !== leg.selectionId)
                            : prev.length < 6
                            ? [...prev, leg.selectionId]
                            : prev
                        );
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition cursor-pointer",
                        picked
                          ? "bg-[#006CDF]/25 ring-1.5 ring-[#006CDF]"
                          : "bg-[#0F3245] hover:bg-[#154259]"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          {leg.homeTeamName} vs {leg.awayTeamName}
                        </p>
                        <p className="truncate text-[11px] text-[#9AB4C3]">
                          {leg.marketName}: {leg.selectionLabel}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-[#006CDF] px-2 py-1 font-bold text-white tabular-nums">
                        {formatOdds(leg.odds)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {createError && (
              <p className="mb-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {createError}
              </p>
            )}

            <button
              type="button"
              disabled={creating || pickedSelIds.length === 0}
              onClick={() => void handleCreatePrediction()}
              className="h-11 w-full rounded-xl bg-[#006CDF] text-sm font-bold text-white transition hover:bg-[#1882F2] disabled:opacity-50 cursor-pointer"
            >
              {creating ? "Publishing..." : `Publish prediction (${pickedSelIds.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
