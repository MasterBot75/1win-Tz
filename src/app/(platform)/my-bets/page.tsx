"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  Lock,
  RefreshCw,
  Search,
  Settings,
  Share,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useModal } from "@/context/ModalContext";
import {
  calculateWinningTax,
  cn,
  formatOdds,
  getCurrencyPrefix,
  normalizeCurrency,
} from "@/lib/utils";
import { EastAfricaFlagSvg } from "@/components/payments/MobileMoneyLogos";

interface UserBetRecord {
  id: number;
  betCode: string;
  betType: string;
  stake: number;
  totalOdds: number;
  potentialReturn: number;
  payout: number;
  currency: string;
  status: string;
  placedAt: string;
  settledAt: string | null;
  cashOut: {
    available: boolean;
    amount: number;
    trend?: "up" | "down" | null;
    reason?: string;
  } | null;
  selections: Array<{
    id: number;
    matchId: number;
    matchTitle: string;
    marketName: string;
    selectionLabel: string;
    oddsAtPlacement: number;
    status: string;
    sportName?: string;
    countryName?: string;
    competitionName?: string;
    homeTeam?: string;
    awayTeam?: string;
    kickoffAt?: string | null;
    matchStatus?: string | null;
    clockMinute?: number | null;
    homeScore?: number | null;
    awayScore?: number | null;
    htHomeScore?: number | null;
    htAwayScore?: number | null;
  }>;
}

type MainFilter = "all" | "open" | "settled";
type SettledSubFilter = "all" | "won" | "lost" | "cashed_out" | "void";

function formatTwoDec(amount: number, currencyRaw?: string): string {
  const currency = normalizeCurrency(currencyRaw);
  const prefix = getCurrencyPrefix(currency);
  return `${prefix} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function formatHistoryDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const month = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(d);
  const year = d.getFullYear();
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .toLowerCase();
  return `${day} ${month} ${year} at ${time}`;
}

function formatEventDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getDate();
  const month = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .toLowerCase();
  return `${day} ${month}, ${time}`;
}

function formatMatchEmDash(title: string): string {
  return title.replace(/\s+(?:-|vs\.?)\s+/i, " — ");
}

function CashOutTrendArrow({
  direction,
  className,
}: {
  direction: "up" | "down";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 10 6"
      aria-hidden="true"
      className={cn(
        "h-[6px] w-[9px] shrink-0 fill-current",
        direction === "up" && "rotate-180",
        className
      )}
    >
      <path d="M5 6L0 0h10L5 6z" />
    </svg>
  );
}

export default function MyBetsPage() {
  const { user, loading, refreshUser } = useAuth();
  const { openAuthModal } = useModal();
  const [mainFilter, setMainFilter] = useState<MainFilter>("all");
  const [settledSubFilter, setSettledSubFilter] = useState<SettledSubFilter>("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bets, setBets] = useState<UserBetRecord[]>([]);
  const [selectedBetId, setSelectedBetId] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  const [expandedBetIds, setExpandedBetIds] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<number | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharedCode, setSharedCode] = useState("");
  const [sharedLink, setSharedLink] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmBetId, setConfirmBetId] = useState<number | null>(null);
  const [cashingOutId, setCashingOutId] = useState<number | null>(null);
  const [cashOutFlash, setCashOutFlash] = useState<Record<number, "up" | "down">>({});
  const prevCashOutRef = useRef<Map<number, number>>(new Map());
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadBets = useCallback(async (silent = false) => {
    if (!silent) setFetching(true);
    try {
      const res = await fetch("/api/bets?status=all", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        const nextBets: UserBetRecord[] = json.bets || [];
        const newFlashes: Record<number, "up" | "down"> = {};
        for (const b of nextBets) {
          if (b.status === "open" && b.cashOut?.available) {
            const prevAmt = prevCashOutRef.current.get(b.id);
            if (prevAmt !== undefined && Math.abs(b.cashOut.amount - prevAmt) > 0.01) {
              newFlashes[b.id] = b.cashOut.amount > prevAmt ? "up" : "down";
            }
            prevCashOutRef.current.set(b.id, b.cashOut.amount);
          } else {
            prevCashOutRef.current.delete(b.id);
          }
        }
        if (Object.keys(newFlashes).length > 0) {
          setCashOutFlash((cur) => ({ ...cur, ...newFlashes }));
          const changedIds = Object.keys(newFlashes).map(Number);
          window.setTimeout(() => {
            setCashOutFlash((cur) => {
              const next = { ...cur };
              for (const id of changedIds) delete next[id];
              return next;
            });
          }, 2200);
        }
        setBets(nextBets);
      }
    } finally {
      if (!silent) setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadBets();
  }, [user, loadBets]);

  // Periodically refresh open bets so live Cash Out offers stay up to date
  useEffect(() => {
    if (!user) return;
    if (mainFilter === "settled") return;
    const interval = setInterval(() => {
      void loadBets(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [user, mainFilter, loadBets]);

  const filteredBets = useMemo(() => {
    return bets.filter((b) => {
      if (mainFilter === "open") return b.status === "open";
      if (mainFilter === "settled") {
        if (b.status === "open") return false;
        if (settledSubFilter !== "all" && b.status !== settledSubFilter) return false;
        return true;
      }
      if (settledSubFilter !== "all" && b.status !== settledSubFilter) return false;
      return true;
    });
  }, [bets, mainFilter, settledSubFilter]);

  async function handleCopyId(idText: string) {
    try {
      await navigator.clipboard.writeText(idText);
      setCopiedId(idText);
      window.setTimeout(() => setCopiedId((cur) => (cur === idText ? null : cur)), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleShareBet(bet: UserBetRecord) {
    setShareModalOpen(true);
    setShareLoading(true);
    setShareError(null);
    setSharedCode("");
    setSharedLink("");
    setCopiedCode(false);
    setCopiedLink(false);
    setSharedId(bet.id);
    try {
      const res = await fetch("/api/bets/share", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ betId: bet.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.code) {
        // Fallback cleanly to placed betCode if match selections are no longer shareable
        const fallbackCode = bet.betCode || String(bet.id);
        const origin = typeof window !== "undefined" ? window.location.origin : "https://1whf.cc";
        setSharedCode(fallbackCode);
        setSharedLink(`${origin}/football?betcode=${encodeURIComponent(fallbackCode)}`);
      } else {
        setSharedCode(data.code);
        setSharedLink(data.shareUrl);
      }
    } catch {
      setShareError("Could not generate share link. Please try again.");
    } finally {
      setShareLoading(false);
      window.setTimeout(() => setSharedId((cur) => (cur === bet.id ? null : cur)), 1800);
    }
  }

  async function handleCopyShareCode() {
    if (!sharedCode) return;
    try {
      await navigator.clipboard.writeText(sharedCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleShareLink() {
    if (!sharedLink) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "1WIN Bet",
          text: `Check out my bet slip — code: ${sharedCode}`,
          url: sharedLink,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(sharedLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleConfirmCashOut(bet: UserBetRecord) {
    if (!bet.cashOut?.available || cashingOutId !== null) return;
    setCashingOutId(bet.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/bets/${bet.id}/cashout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedAmount: bet.cashOut.amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Could not complete Cash Out.",
        });
        setConfirmBetId(null);
        await loadBets(true);
        return;
      }
      setConfirmBetId(null);
      setFeedback({
        type: "ok",
        text: `Cashed out ${formatTwoDec(data.cashOutAmount, data.currency)} on ${data.betCode}!`,
      });
      await Promise.all([refreshUser(), loadBets(true)]);
    } catch {
      setFeedback({ type: "err", text: "Network error while cashing out." });
    } finally {
      setCashingOutId(null);
    }
  }

  const toggleExpand = (id: number) => {
    setExpandedBetIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedBet = useMemo(
    () => (selectedBetId !== null ? bets.find((b) => b.id === selectedBetId) ?? null : null),
    [bets, selectedBetId]
  );

  // Exact 1win Share Bet Modal (rendered in both Bet History list & Detail view)
  const shareModal = shareModalOpen ? (
    <div
      className="fixed inset-0 z-[125] flex items-end justify-center sm:items-center sm:p-4"
      onClick={() => setShareModalOpen(false)}
    >
      <div className="fixed inset-0 bg-black/75 backdrop-blur-[1px]" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share bet"
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full rounded-t-[24px] bg-[#0B2230] px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl ring-1 ring-white/[0.08] sm:max-w-[390px] sm:rounded-2xl sm:pb-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[19px] font-bold tracking-tight text-white">
            Share bet
          </h3>
          <button
            type="button"
            onClick={() => setShareModalOpen(false)}
            aria-label="Close share bet"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#9BB7C7] transition hover:bg-white/[0.06] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-[13.5px] text-[#8AA7B8]">
          Copy the code or share a link
        </p>

        {shareError ? (
          <div className="mt-3 rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 p-3 text-xs text-rose-200">
            {shareError}
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-2">
              <div className="flex h-[46px] flex-1 items-center rounded-xl bg-[#07161F] px-3.5 text-[15px] font-medium tracking-wide text-[#8AA7B8] ring-1 ring-white/[0.06]">
                {shareLoading ? (
                  <span className="h-3.5 w-24 animate-pulse rounded bg-white/10" />
                ) : (
                  <span className="select-all font-mono text-[#CBDCE7]">{sharedCode}</span>
                )}
              </div>

              <button
                type="button"
                disabled={shareLoading || !sharedCode}
                onClick={() => void handleCopyShareCode()}
                aria-label="Copy bet code"
                className="flex h-[46px] w-[48px] shrink-0 items-center justify-center rounded-xl bg-[#4F748B] text-white transition hover:bg-[#5E86A0] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="h-5 w-5 text-white stroke-[2.5]" />
                ) : (
                  <Copy className="h-5 w-5" />
                )}
              </button>
            </div>

            <div className="my-3.5 text-center text-[11px] font-bold tracking-wider text-white/90 uppercase">
              OR
            </div>

            <button
              type="button"
              disabled={shareLoading || !sharedLink}
              onClick={() => void handleShareLink()}
              className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#4F748B] text-[14.5px] font-semibold text-white transition hover:bg-[#5E86A0] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-[#1ED760]" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Share className="h-4 w-4" />
                  <span>Share a link</span>
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  ) : null;

  // Full Betslip Detail View (Exact 1win screenshot layout when tapping any betslip)
  if (selectedBet) {
    const betCurr = selectedBet.currency || user?.wallet.currency;
    const isOpen = selectedBet.status === "open";
    const isWon = selectedBet.status === "won" || selectedBet.status === "cashed_out";
    const isLost = selectedBet.status === "lost";
    const isMultiple =
      selectedBet.betType === "accumulator" || selectedBet.selections.length > 1;
    const displayId = selectedBet.betCode || String(selectedBet.id);

    const statusLabel =
      selectedBet.status === "open"
        ? "Opened"
        : selectedBet.status === "won"
        ? "Won"
        : selectedBet.status === "cashed_out"
        ? "Cashed out"
        : selectedBet.status === "lost"
        ? "Lost"
        : "Void";

    const statusColor = isOpen
      ? "text-[#1D85FF]"
      : isWon
      ? "text-[#32C567]"
      : "text-[#8CA4B5]";

    const oddsBadgeClass = isOpen
      ? "bg-[#1474F6] text-white"
      : isWon
      ? "bg-[#22B85B] text-white"
      : isLost
      ? "bg-[#9BB0BE] text-[#0B1E2B]"
      : "bg-[#244E66] text-white";

    const summaryAmount = isOpen
      ? selectedBet.potentialReturn
      : isLost
      ? 0
      : selectedBet.payout;

    return (
      <div className="space-y-4">
        {/* Top Bar: < Back | Centered Date + ID [copy] */}
        <div className="relative flex min-h-[42px] items-center justify-center">
          <button
            type="button"
            onClick={() => setSelectedBetId(null)}
            className="absolute left-0 inline-flex items-center gap-1 rounded-[8px] px-2 py-1.5 text-[14px] font-semibold text-white transition hover:bg-white/[0.06]"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
            <span>Back</span>
          </button>

          <div className="text-center leading-snug">
            <p className="text-[13.5px] font-bold text-white sm:text-[14.5px]">
              {formatHistoryDate(selectedBet.placedAt)}
            </p>
            <button
              type="button"
              onClick={() => void handleCopyId(displayId)}
              title="Copy bet ID"
              className="mt-0.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7F9CAC] transition hover:text-white"
            >
              <span className="tabular-nums">ID {displayId}</span>
              {copiedId === displayId ? (
                <Check className="h-3.5 w-3.5 text-[#32C567]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={cn(
              "flex items-center gap-2 rounded-[10px] border px-3.5 py-2.5 text-xs font-semibold",
              feedback.type === "ok"
                ? "border-[#1ED760]/40 bg-[#1ED760]/10 text-[#A7F3D0]"
                : "border-[#FF3B6B]/40 bg-[#FF3B6B]/10 text-[#FF7A9A]"
            )}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Main Betslip Summary Card with subtle 1win watermark */}
        <div className="relative overflow-hidden rounded-[10px] border border-white/[0.04] bg-[#0F2A3B] p-4 sm:p-5">
          {/* Subtle centered 1win watermark */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[34px] font-black tracking-tight text-white/[0.045] italic select-none"
          >
            1win
          </span>

          <div className="relative z-10">
            {/* Row 1: Status • Type | Total Odds Badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center text-[14px] font-bold">
                <span className={statusColor}>{statusLabel}</span>
                <span className="mx-1.5 text-[#7F9CAC]">•</span>
                <span className="text-white">{isMultiple ? "Multiple" : "Single"}</span>
              </div>
              <span
                className={cn(
                  "rounded-[6px] px-2.5 py-0.5 text-[13px] font-bold tabular-nums",
                  oddsBadgeClass
                )}
              >
                {formatOdds(selectedBet.totalOdds)}
              </span>
            </div>

            {/* Row 2: Bet amount */}
            <div className="mt-4 flex items-center justify-between gap-2 text-[13.5px]">
              <span className="text-[#8CA4B5]">Bet amount</span>
              <span className="font-bold text-white tabular-nums">
                {formatTwoDec(selectedBet.stake, betCurr)}
              </span>
            </div>

            {/* Row 3: Profit amount / Possible win */}
            <div className="mt-3">
              <p className="text-[13px] text-[#8CA4B5]">
                {isOpen ? "Possible win" : "Profit amount"}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[24px] leading-tight font-bold tracking-tight tabular-nums sm:text-[26px]",
                  isWon ? "text-[#32C567]" : isLost ? "text-[#9AB0BE]" : "text-white"
                )}
              >
                {formatTwoDec(summaryAmount, betCurr)}
              </p>
              {(isOpen || isWon) && selectedBet.totalOdds > 1 && (() => {
                const grossEst = selectedBet.stake * selectedBet.totalOdds;
                const taxInfo = calculateWinningTax(selectedBet.stake, grossEst, betCurr);
                if (taxInfo.taxAmount <= 0) return null;
                return (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[11.5px] text-[#8CA4B5]">
                    <EastAfricaFlagSvg
                      country={taxInfo.country}
                      className="h-3 w-4.5 rounded-[2px] ring-1 ring-white/20"
                    />
                    <span>
                      Includes {taxInfo.label}:{" "}
                      <strong className="text-[#FBBF24] tabular-nums">
                        -{formatTwoDec(taxInfo.taxAmount, betCurr)}
                      </strong>
                    </span>
                  </p>
                );
              })()}
            </div>

            {/* Actions for Open Bets */}
            {isOpen && (
              <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
                {selectedBet.cashOut?.available ? (
                  (() => {
                    const liveDir = cashOutFlash[selectedBet.id] ?? selectedBet.cashOut.trend ?? null;
                    const flashDir = cashOutFlash[selectedBet.id];
                    return (
                      <button
                        type="button"
                        onClick={() => setConfirmBetId(selectedBet.id)}
                        className={cn(
                          "inline-flex h-[40px] flex-1 items-center justify-center gap-2 rounded-[8px] px-4 text-[13.5px] font-semibold text-white tabular-nums transition active:scale-[0.99] sm:flex-none",
                          flashDir === "up"
                            ? "bg-[#0075FF] ring-2 ring-[#1ED760]/70 hover:bg-[#1A88FF]"
                            : flashDir === "down"
                            ? "bg-[#0075FF] ring-2 ring-[#FF3B6B]/70 hover:bg-[#1A88FF]"
                            : "bg-[#0075FF] hover:bg-[#1A88FF]"
                        )}
                      >
                        <span>Cash out for {formatTwoDec(selectedBet.cashOut.amount, betCurr)}</span>
                        {liveDir && (
                          <CashOutTrendArrow
                            direction={liveDir}
                            className={
                              flashDir === "up"
                                ? "text-[#1ED760]"
                                : flashDir === "down"
                                ? "text-[#FF6B8A]"
                                : "text-white"
                            }
                          />
                        )}
                      </button>
                    );
                  })()
                ) : (
                  <button
                    type="button"
                    disabled
                    title={selectedBet.cashOut?.reason || "Cash out is currently unavailable."}
                    className="inline-flex h-[40px] flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-[8px] bg-[#15426B]/65 px-5 text-[13.5px] font-semibold text-[#7CA0C0] sm:flex-none sm:min-w-[144px]"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>Cash out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleShareBet(selectedBet)}
                  aria-label="Share bet"
                  title="Share bet"
                  className="inline-flex h-[40px] items-center justify-center gap-1.5 rounded-[8px] bg-[#1A394C] px-3.5 text-[13px] font-semibold text-[#D3E4EE] transition hover:bg-[#234A61] hover:text-white"
                >
                  {sharedId === selectedBet.id ? (
                    <Check className="h-4 w-4 text-[#32C567]" />
                  ) : (
                    <Share className="h-4 w-4" />
                  )}
                  <span>Share bet</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Events Heading + Count Pill */}
        <div className="flex items-center gap-2 pt-1">
          <h2 className="text-[17px] font-bold tracking-tight text-white">Events</h2>
          <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-[#18374A] px-1.5 text-[11.5px] font-bold text-[#B5CAD8] tabular-nums">
            {selectedBet.selections.length}
          </span>
        </div>

        {/* Event Cards List */}
        <div className="space-y-3">
          {selectedBet.selections.map((leg) => {
            const legWon = leg.status === "won";
            const legLost = leg.status === "lost";
            const legVoid = leg.status === "void";
            const legStatusLabel = legWon
              ? "Won"
              : legLost
              ? "Lost"
              : legVoid
              ? "Void"
              : "Opened";

            const legStatusColor = legWon
              ? "text-[#2CE072]"
              : legLost
              ? "text-[#7F9CAC]"
              : legVoid
              ? "text-[#FACC15]"
              : "text-[#38BDF8]";

            const legOddsBadge = legWon
              ? "bg-[#115E3C] text-[#35E67A]"
              : legLost
              ? "bg-[#1D3B4D] text-[#9BB0BE]"
              : legVoid
              ? "bg-[#4A3B12] text-[#FDE047]"
              : "bg-[#1474F6] text-white";

            const titleParts = leg.matchTitle.split(/\s+(?:vs\.?|[-—])\s+/i);
            const homeName = leg.homeTeam || titleParts[0] || leg.matchTitle;
            const awayName = leg.awayTeam || titleParts[1] || "";
            const showScores =
              leg.matchStatus === "finished" ||
              leg.matchStatus === "live" ||
              leg.matchStatus === "halftime";
            const hScore = leg.homeScore ?? 0;
            const aScore = leg.awayScore ?? 0;
            const hasHt = leg.htHomeScore !== null && leg.htHomeScore !== undefined && leg.htAwayScore !== null && leg.htAwayScore !== undefined;
            const h2Score = hasHt ? Math.max(0, hScore - (leg.htHomeScore ?? 0)) : null;
            const a2Score = hasHt ? Math.max(0, aScore - (leg.htAwayScore ?? 0)) : null;

            return (
              <div
                key={leg.id}
                className="overflow-hidden rounded-[10px] border border-white/[0.04] bg-[#0F2A3B]"
              >
                <Link
                  href={`/football/${leg.matchId}`}
                  className="block px-4 pt-3.5 pb-3 transition hover:bg-white/[0.02]"
                >
                  {/* Breadcrumb: Sport • Country • Competition */}
                  <p className="truncate text-[12px] font-medium text-[#7F9CAC]">
                    {leg.sportName || "Football"} • {leg.countryName || "International"} •{" "}
                    {leg.competitionName || "League Match"}
                  </p>

                  {/* Teams + Scores */}
                  <div className="mt-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-[14px] font-bold text-white">{homeName}</p>
                      {awayName && (
                        <p className="truncate text-[14px] font-bold text-white">{awayName}</p>
                      )}
                    </div>

                    {showScores && (
                      <div className="shrink-0 space-y-0.5 text-right text-[13px] tabular-nums">
                        <div className="flex items-center justify-end gap-2.5">
                          {hasHt && (
                            <span className="text-[#7F9CAC]">{leg.htHomeScore}</span>
                          )}
                          {h2Score !== null && (
                            <span className="font-semibold text-white">{h2Score}</span>
                          )}
                          <span className="font-bold text-white">{hScore}</span>
                        </div>
                        <div className="flex items-center justify-end gap-2.5">
                          {hasHt && (
                            <span className="text-[#7F9CAC]">{leg.htAwayScore}</span>
                          )}
                          {a2Score !== null && (
                            <span className="font-semibold text-white">{a2Score}</span>
                          )}
                          <span className="font-bold text-white">{aScore}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Match Date/Time + Leg Status */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-[#7F9CAC]">
                      {leg.matchStatus === "live" && leg.clockMinute
                        ? `Live · ${leg.clockMinute}'`
                        : formatEventDate(leg.kickoffAt) || formatHistoryDate(selectedBet.placedAt)}
                    </span>
                    <span className={cn("font-semibold", legStatusColor)}>
                      {legStatusLabel}
                    </span>
                  </div>
                </Link>

                {/* Bottom Market + Odds Row */}
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3">
                  <p className="truncate text-[13.5px] font-bold text-white">
                    {leg.marketName}, {leg.selectionLabel}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 rounded-[6px] px-2.5 py-0.5 text-[12.5px] font-bold tabular-nums",
                      legOddsBadge
                    )}
                  >
                    {formatOdds(leg.oddsAtPlacement)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Keep Cash Out Confirmation Modal available inside Detail View */}
        {(() => {
          const modalBet = confirmBetId ? bets.find((b) => b.id === confirmBetId) : null;
          if (!modalBet || !modalBet.cashOut?.available) return null;
          const modalCurr = modalBet.currency || user?.wallet.currency;
          const modalBusy = cashingOutId === modalBet.id;

          return (
            <div
              className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
              onClick={() => {
                if (!modalBusy) setConfirmBetId(null);
              }}
            >
              <div className="fixed inset-0 bg-black/75 backdrop-blur-[1px]" />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Cash out"
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 w-full rounded-t-[20px] bg-[#0F2A3A] px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl ring-1 ring-white/[0.08] sm:max-w-[380px] sm:rounded-[16px] sm:p-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-bold tracking-tight text-white">Cash out</h2>
                  <button
                    type="button"
                    disabled={modalBusy}
                    onClick={() => setConfirmBetId(null)}
                    aria-label="Close cash out"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#8FA9B9] transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-4 text-[24px] font-bold tracking-tight text-white tabular-nums">
                  {formatTwoDec(modalBet.cashOut.amount, modalCurr)}
                </p>
                <p className="mt-1 text-[13.5px] font-normal text-[#8FA9B9]">
                  For the cash out of a bet
                </p>
                <button
                  type="button"
                  disabled={modalBusy}
                  onClick={() => void handleConfirmCashOut(modalBet)}
                  className="mt-5 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-[#0075FF] text-[15px] font-semibold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
                >
                  {modalBusy ? "Cashing out..." : "Cash out"}
                </button>
              </div>
            </div>
          );
        })()}

        {shareModal}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Row 1: Sports Sub-Nav Bar (Top | Live | Upcoming | NEW TOP Bets | Esports | Bet history + Search) */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pr-8">
          <Link
            href="/football"
            className="inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            Top
          </Link>
          <Link
            href="/football?status=live"
            className="inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            Live
          </Link>
          <Link
            href="/football?status=upcoming"
            className="inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            Upcoming
          </Link>
          <Link
            href="/football?status=top"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            <span className="rounded-full bg-[#F05A3B] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-white">
              NEW
            </span>
            <span>TOP Bets</span>
          </Link>
          <Link
            href="/football?sport=esports"
            className="inline-flex shrink-0 items-center rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#D3E4EE] transition hover:text-white"
          >
            Esports
          </Link>
          <span className="inline-flex shrink-0 items-center rounded-xl bg-[#153547] px-3.5 py-2 text-[15px] font-semibold text-white">
            Bet history
          </span>
        </div>

        <Link
          href="/football"
          aria-label="Search matches"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#D3E4EE] transition hover:bg-[#153547] hover:text-white"
        >
          <Search className="h-4.5 w-4.5" />
        </Link>
      </div>

      {/* Row 2: Segmented Tabs [All | Open | Settled] + Settings Button */}
      <div className="relative flex items-center gap-2">
        <div className="grid flex-1 grid-cols-3 rounded-[8px] bg-[#102635] p-1">
          {(
            [
              { key: "all", label: "All" },
              { key: "open", label: "Open" },
              { key: "settled", label: "Settled" },
            ] as const
          ).map((tab) => {
            const active = mainFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setMainFilter(tab.key);
                  if (tab.key === "open") setSettledSubFilter("all");
                }}
                className={cn(
                  "rounded-[6px] py-2 text-[13.5px] font-semibold transition",
                  active
                    ? "bg-[#244E66] text-white"
                    : "text-[#D3E4EE] hover:text-white"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Filter bet history"
          className={cn(
            "flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[8px] bg-[#102635] text-[#9BB7C7] transition hover:bg-[#173649] hover:text-white",
            (settingsOpen || settledSubFilter !== "all") && "bg-[#1A3D52] text-white"
          )}
        >
          <Settings className="h-4.5 w-4.5" />
        </button>

        {settingsOpen && (
          <div className="absolute top-[48px] right-0 z-30 w-52 rounded-xl border border-white/[0.08] bg-[#0F2A3B] p-2 shadow-2xl">
            <p className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#7F9CAC] uppercase">
              Status filter
            </p>
            {(
              [
                { key: "all", label: "All statuses" },
                { key: "won", label: "Won only" },
                { key: "lost", label: "Lost only" },
                { key: "cashed_out", label: "Cashed out" },
                { key: "void", label: "Void" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setSettledSubFilter(opt.key);
                  if (opt.key !== "all" && mainFilter === "open") {
                    setMainFilter("settled");
                  }
                  setSettingsOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition",
                  settledSubFilter === opt.key
                    ? "bg-[#244E66] text-white"
                    : "text-[#CFE0EA] hover:bg-white/[0.06]"
                )}
              >
                <span>{opt.label}</span>
                {settledSubFilter === opt.key && <Check className="h-3.5 w-3.5 text-[#32C567]" />}
              </button>
            ))}
            <div className="mt-1.5 border-t border-white/[0.06] pt-1.5">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  void loadBets();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[#38BDF8] hover:bg-white/[0.06]"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", fetching && "animate-spin")} />
                <span>Refresh history</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
            feedback.type === "ok"
              ? "border-[#1ED760]/40 bg-[#1ED760]/10 text-[#A7F3D0]"
              : "border-[#FF3B6B]/40 bg-[#FF3B6B]/10 text-[#FF7A9A]"
          )}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Content */}
      {loading || (fetching && bets.length === 0) ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-[172px] animate-pulse rounded-[12px] bg-[#0F2A3B]/80"
            />
          ))}
        </div>
      ) : !user ? (
        <div className="rounded-[12px] bg-[#0F2A3B] p-10 text-center">
          <Ticket className="mx-auto mb-3 h-10 w-10 text-[#38BDF8]" />
          <h1 className="text-[17px] font-bold text-white">Log in to view Bet history</h1>
          <p className="mt-1 text-[13px] text-[#7F9CAC]">
            Track your open bets, live cash out offers, and settled results.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="mt-4 inline-block rounded-xl bg-[#0075FF] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1A88FF]"
          >
            Log in
          </button>
        </div>
      ) : filteredBets.length === 0 ? (
        <div className="rounded-[12px] bg-[#0F2A3B] p-12 text-center">
          <p className="text-[16px] font-bold text-white">No bets found</p>
          <p className="mt-1 text-[13px] text-[#7F9CAC]">
            Select any outcome in Sports to place a single or multiple bet.
          </p>
          <Link
            href="/football"
            className="mt-4 inline-block rounded-xl bg-[#0075FF] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1A88FF]"
          >
            Go to Sports
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBets.map((bet) => {
            const betCurr = bet.currency || user.wallet.currency;
            const isOpen = bet.status === "open";
            const isWon = bet.status === "won" || bet.status === "cashed_out";
            const isLost = bet.status === "lost";
            const isMultiple = bet.betType === "accumulator" || bet.selections.length > 1;
            const isExpanded = Boolean(expandedBetIds[bet.id]);
            const displayId = bet.betCode || String(bet.id);

            const statusLabel =
              bet.status === "open"
                ? "Opened"
                : bet.status === "won"
                ? "Won"
                : bet.status === "cashed_out"
                ? "Cashed out"
                : bet.status === "lost"
                ? "Lost"
                : "Void";

            const statusColor = isOpen
              ? "text-[#1D85FF]"
              : isWon
              ? "text-[#32C567]"
              : "text-[#7F9CAC]";

            const oddsBadgeClass = isOpen
              ? "bg-[#1474F6] text-white"
              : isWon
              ? "bg-[#22B85B] text-white"
              : isLost
              ? "bg-[#8FA6B5] text-[#0B1E2B]"
              : "bg-[#244E66] text-white";

            const rightAmount = isOpen
              ? bet.potentialReturn
              : isLost
              ? 0
              : bet.payout;

            return (
              <div
                key={bet.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedBetId(bet.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedBetId(bet.id);
                  }
                }}
                className="cursor-pointer overflow-hidden rounded-[8px] border border-white/[0.04] bg-[#0F2A3B] transition hover:border-white/[0.12] hover:bg-[#123145]"
              >
                {/* Top Meta Bar: Date/Time | ID + Copy */}
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5 text-[12px] text-[#7F9CAC]">
                  <span>{formatHistoryDate(bet.placedAt)}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleCopyId(displayId);
                    }}
                    title="Copy bet ID"
                    className="inline-flex items-center gap-1.5 font-medium text-[#7F9CAC] transition hover:text-white"
                  >
                    <span className="tabular-nums">ID {displayId}</span>
                    {copiedId === displayId ? (
                      <Check className="h-3.5 w-3.5 text-[#32C567]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Card Body */}
                <div className="px-4 py-3.5">
                  {/* Status • Type | Odds Badge */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center text-[13.5px] font-bold">
                      <span className={statusColor}>{statusLabel}</span>
                      <span className="mx-1.5 text-[#7F9CAC]">•</span>
                      <span className="text-white">{isMultiple ? "Multiple" : "Single"}</span>
                    </div>

                    <span
                      className={cn(
                        "rounded-[6px] px-2.5 py-0.5 text-[12.5px] font-bold tabular-nums",
                        oddsBadgeClass
                      )}
                    >
                      {formatOdds(bet.totalOdds)}
                    </span>
                  </div>

                  {/* Inner Event Summary Box */}
                  {!isMultiple && bet.selections.length === 1 ? (
                    <div className="mt-2.5 rounded-[6px] bg-[#1A394C] px-3.5 py-2.5">
                      <p className="truncate text-[12px] font-normal text-[#8FA8B8]">
                        {formatMatchEmDash(bet.selections[0].matchTitle)}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] font-bold text-white">
                        {bet.selections[0].marketName}, {bet.selections[0].selectionLabel}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2.5 overflow-hidden rounded-[6px] bg-[#1A394C]">
                      <div className="flex w-full items-center justify-between px-3.5 py-2.5 text-left">
                        <span className="text-[13px] font-bold text-white">
                          {bet.selections.length} events
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(bet.id);
                          }}
                          aria-label={isExpanded ? "Collapse events" : "Expand events"}
                          className="rounded p-0.5 text-[#8FA8B8] transition hover:bg-white/[0.06] hover:text-white"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                          {bet.selections.map((leg) => (
                            <div
                              key={leg.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[12px] text-[#8FA8B8]">
                                  {formatMatchEmDash(leg.matchTitle)}
                                </p>
                                <p className="mt-0.5 truncate text-[12.5px] font-semibold text-white">
                                  {leg.marketName}, {leg.selectionLabel}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={cn(
                                    "rounded-[6px] px-2 py-0.5 text-[12px] font-bold tabular-nums",
                                    leg.status === "won"
                                      ? "bg-[#22B85B] text-white"
                                      : leg.status === "lost"
                                      ? "bg-[#8FA6B5] text-[#0B1E2B]"
                                      : "bg-[#1474F6] text-white"
                                  )}
                                >
                                  {formatOdds(leg.oddsAtPlacement)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bottom Row: Bet / Possible win (or Profit amount) + Cash out & Share */}
                  <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-[11.5px] font-normal text-[#7F9CAC]">
                        {isOpen ? "Bet / Possible win" : "Bet / Profit amount"}
                      </p>
                      <p className="mt-0.5 text-[15px] font-bold tabular-nums">
                        <span className="text-white">
                          {formatTwoDec(bet.stake, betCurr)}
                        </span>
                        <span className="mx-1.5 font-normal text-[#7F9CAC]">»</span>
                        <span className={isLost ? "text-[#7F9CAC]" : "text-white"}>
                          {formatTwoDec(rightAmount, betCurr)}
                        </span>
                      </p>
                    </div>

                    {isOpen && (
                      <div className="flex w-full flex-row-reverse items-center gap-2 sm:w-auto sm:flex-row">
                        {bet.cashOut?.available ? (
                          (() => {
                            const liveDir = cashOutFlash[bet.id] ?? bet.cashOut.trend ?? null;
                            const flashDir = cashOutFlash[bet.id];
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmBetId(bet.id);
                                }}
                                className={cn(
                                  "inline-flex h-[38px] flex-1 items-center justify-center gap-2 rounded-[8px] px-4 text-[13.5px] font-semibold text-white tabular-nums transition active:scale-[0.99] sm:h-[36px] sm:flex-none sm:text-[13px]",
                                  flashDir === "up"
                                    ? "bg-[#0075FF] ring-2 ring-[#1ED760]/70 hover:bg-[#1A88FF]"
                                    : flashDir === "down"
                                    ? "bg-[#0075FF] ring-2 ring-[#FF3B6B]/70 hover:bg-[#1A88FF]"
                                    : "bg-[#0075FF] hover:bg-[#1A88FF]"
                                )}
                              >
                                <span>Cash out for {formatTwoDec(bet.cashOut.amount, betCurr)}</span>
                                {liveDir && (
                                  <CashOutTrendArrow
                                    direction={liveDir}
                                    className={
                                      flashDir === "up"
                                        ? "text-[#1ED760]"
                                        : flashDir === "down"
                                        ? "text-[#FF6B8A]"
                                        : "text-white"
                                    }
                                  />
                                )}
                              </button>
                            );
                          })()
                        ) : (
                          <button
                            type="button"
                            disabled
                            onClick={(e) => e.stopPropagation()}
                            title={bet.cashOut?.reason || "Cash out is currently unavailable."}
                            className="inline-flex h-[38px] flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-[8px] bg-[#15426B]/65 px-5 text-[13.5px] font-semibold text-[#7CA0C0] sm:h-[36px] sm:min-w-[144px] sm:flex-none sm:text-[13px]"
                          >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>Cash out</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleShareBet(bet);
                          }}
                          aria-label="Share bet"
                          title="Share bet"
                          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[8px] bg-[#1A394C] text-[#9CB5C5] transition hover:bg-[#234A61] hover:text-white sm:h-[36px] sm:w-[36px]"
                        >
                          {sharedId === bet.id ? (
                            <Check className="h-4 w-4 text-[#32C567]" />
                          ) : (
                            <Share className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Exact Cash Out Confirmation Bottom-Sheet / Modal */}
      {(() => {
        const modalBet = confirmBetId ? bets.find((b) => b.id === confirmBetId) : null;
        if (!modalBet || !modalBet.cashOut?.available) return null;
        const modalCurr = modalBet.currency || user?.wallet.currency;
        const modalBusy = cashingOutId === modalBet.id;

        return (
          <div
            className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
            onClick={() => {
              if (!modalBusy) setConfirmBetId(null);
            }}
          >
            <div className="fixed inset-0 bg-black/75 backdrop-blur-[1px]" />

            <div
              role="dialog"
              aria-modal="true"
              aria-label="Cash out"
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full rounded-t-[20px] bg-[#0F2A3A] px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl ring-1 ring-white/[0.08] sm:max-w-[380px] sm:rounded-[16px] sm:p-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-bold tracking-tight text-white">
                  Cash out
                </h2>
                <button
                  type="button"
                  disabled={modalBusy}
                  onClick={() => setConfirmBetId(null)}
                  aria-label="Close cash out"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#8FA9B9] transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mt-4 text-[24px] font-bold tracking-tight text-white tabular-nums">
                {formatTwoDec(modalBet.cashOut.amount, modalCurr)}
              </p>
              <p className="mt-1 text-[13.5px] font-normal text-[#8FA9B9]">
                For the cash out of a bet
              </p>

              <button
                type="button"
                disabled={modalBusy}
                onClick={() => void handleConfirmCashOut(modalBet)}
                className="mt-5 flex h-[46px] w-full items-center justify-center rounded-[10px] bg-[#0075FF] text-[15px] font-semibold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:opacity-60"
              >
                {modalBusy ? "Cashing out..." : "Cash out"}
              </button>
            </div>
          </div>
        );
      })()}

      {shareModal}
    </div>
  );
}
