"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  HelpCircle,
  Lock,
  Radio,
  RefreshCw,
  Share,
  Ticket,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useBetSlip } from "@/context/BetSlipContext";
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

interface OpenBetMini {
  id: number;
  betCode: string;
  betType: string;
  stake: number;
  totalOdds: number;
  potentialReturn: number;
  currency?: string;
  cashOut?: {
    available: boolean;
    amount: number;
    trend?: "up" | "down" | null;
    reason?: string;
  } | null;
  selections: Array<{ id: number; matchTitle: string; selectionLabel: string }>;
}

function formatTwoDec(amount: number, currency: "TZS" | "KES" | "UGX"): string {
  const prefix = getCurrencyPrefix(currency);
  return `${prefix} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function formatReceiptKickoff(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate();
  const month = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(date);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .toLowerCase();
  return `${day} ${month}, ${time}`;
}

function splitReceiptTeams(item: {
  homeTeamName?: string;
  awayTeamName?: string;
  matchTitle: string;
}): [string, string] {
  if (item.homeTeamName && item.awayTeamName) {
    return [item.homeTeamName, item.awayTeamName];
  }
  const parts = item.matchTitle.split(/\s+(?:-|vs\.?)\s+/i);
  if (parts.length >= 2) {
    return [parts[0].trim(), parts.slice(1).join(" - ").trim()];
  }
  return [item.matchTitle, ""];
}

export function BetSlipContent({
  onClose,
  isMobileSheet = false,
}: {
  onClose?: () => void;
  isMobileSheet?: boolean;
}) {
  const { user, refreshUser } = useAuth();
  const { openAuthModal, openDepositModal } = useModal();
  const {
    items,
    mode,
    setMode,
    stake,
    setStake,
    acceptOddsChanges,
    setAcceptOddsChanges,
    placing,
    error,
    successMessage,
    placedReceipt,
    dismissPlacedReceipt,
    removeSelection,
    clearSlip,
    deletedSnapshot,
    undoCountdown,
    undoDelete,
    confirmOddsChanges,
    hasOddsChanged,
    hasSuspendedSelection,
    hasSameMatchConflict,
    totalOdds,
    potentialReturn,
    totalStake,
    placeDemoBet,
    loadSelectionsFromCode,
  } = useBetSlip();

  const [panelTab, setPanelTab] = useState<"slip" | "open_bets">("slip");
  const [seriesNotice, setSeriesNotice] = useState(false);
  const [bonusTooltipOpen, setBonusTooltipOpen] = useState(false);
  const [openBets, setOpenBets] = useState<OpenBetMini[]>([]);
  const [loadingOpen, setLoadingOpen] = useState(false);
  const [cashingOutBetId, setCashingOutBetId] = useState<number | null>(null);
  const [betCodeLookup, setBetCodeLookup] = useState("");
  const [betCodeLoading, setBetCodeLoading] = useState(false);
  const [betCodeError, setBetCodeError] = useState<string | null>(null);

  // Share Bet modal state (Exact reference video flow!)
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharedCode, setSharedCode] = useState("");
  const [sharedLink, setSharedLink] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadOpenBets = useCallback(async () => {
    if (!user) return;
    setLoadingOpen(true);
    try {
      const res = await fetch("/api/bets?status=open", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setOpenBets((json.bets || []).slice(0, 8));
      }
    } finally {
      setLoadingOpen(false);
    }
  }, [user]);

  useEffect(() => {
    if (panelTab === "open_bets" && user) {
      void loadOpenBets();
    }
  }, [panelTab, user, loadOpenBets]);

  const walletCurrency = normalizeCurrency(user?.wallet.currency);
  const minStake = walletCurrency === "KES" ? 15 : walletCurrency === "UGX" ? 370 : 260;
  const maxStakeCap = walletCurrency === "KES" ? 250000 : 5000000;
  const isBelowMinStake = stake > 0 && stake < minStake;

  const handlePlace = async () => {
    const res = await placeDemoBet();
    if (res.ok && user) {
      void loadOpenBets();
    }
  };

  const handleOpenShareModal = async (
    targetItems = items,
    targetMode = mode
  ) => {
    if (targetItems.length === 0) return;
    setShareModalOpen(true);
    setShareLoading(true);
    setShareError(null);
    setSharedCode("");
    setSharedLink("");
    setCopiedCode(false);
    setCopiedLink(false);

    try {
      const res = await fetch("/api/bets/share", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: targetMode,
          selectionIds: targetItems.map((i) => i.selectionId),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.code) {
        setShareError(data?.error || "Unable to generate bet code right now.");
      } else {
        setSharedCode(data.code);
        setSharedLink(
          data.shareUrl || `${window.location.origin}/football?betcode=${encodeURIComponent(data.code)}`
        );
      }
    } catch {
      setShareError("Network error while generating bet code.");
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyBetCode = async () => {
    if (!sharedCode) return;
    try {
      await navigator.clipboard.writeText(sharedCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleShareBetLink = async () => {
    if (!sharedLink) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "1WIN Bet Slip",
          text: `Bet code: ${sharedCode}`,
          url: sharedLink,
        });
        return;
      } catch {
        // User dismissed or share unavailable; fall back to copying link
      }
    }
    try {
      await navigator.clipboard.writeText(sharedLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleLookupBetCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = betCodeLookup.trim();
    if (!trimmed) return;
    setBetCodeLoading(true);
    setBetCodeError(null);
    const res = await loadSelectionsFromCode(trimmed);
    setBetCodeLoading(false);
    if (res.ok) {
      setBetCodeLookup("");
    } else {
      setBetCodeError(res.error || "Bet code not found.");
    }
  };

  const bonusPct =
    mode === "accumulator" && items.length >= 5
      ? Math.min(15, (items.length - 4) * 2 + 5)
      : 0;
  const bonusPreviewAmount = bonusPct > 0 ? (potentialReturn * bonusPct) / 100 : 0;

  const showPlacedReceiptView = items.length === 0 && !deletedSnapshot && Boolean(placedReceipt);
  const showEmptyOutcomeView = items.length === 0 && !deletedSnapshot && !placedReceipt;
  const showDeletedEmptyBar = items.length === 0 && Boolean(deletedSnapshot);

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden bg-[#0A1E2B]",
        isMobileSheet
          ? "max-h-[86vh] rounded-t-[24px] border-t border-white/[0.08] pb-[env(safe-area-inset-bottom)]"
          : "h-full rounded-[10px] border border-white/[0.07]"
      )}
    >
      {/* Header Row: [v Betslip] ... [Wallet TZS 3,311,045.82] */}
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 text-[16px] font-semibold tracking-tight text-white"
            >
              <ChevronDown className="h-4.5 w-4.5 text-[#9DB6C5]" />
              <span>Betslip</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPanelTab("slip")}
              className={cn(
                "text-[15px] font-semibold tracking-tight transition",
                panelTab === "slip" ? "text-white" : "text-[#7F9CAC] hover:text-white"
              )}
            >
              Betslip
            </button>
          )}

          {!isMobileSheet && (
            <button
              type="button"
              onClick={() => setPanelTab("open_bets")}
              className={cn(
                "rounded-lg px-2 py-0.5 text-[11px] font-medium transition",
                panelTab === "open_bets"
                  ? "bg-[#244E66] text-white"
                  : "bg-[#133243] text-[#8EA8B8] hover:text-white"
              )}
            >
              Open Bets
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => (user ? openDepositModal() : openAuthModal("login"))}
          className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-[13.5px] font-semibold text-white tabular-nums transition hover:bg-white/5"
          title="Account wallet balance"
        >
          <Wallet className="h-4 w-4 text-white" />
          <span>{formatTwoDec(user ? user.wallet.balance : 0, walletCurrency)}</span>
        </button>
      </div>

      {/* OPEN BETS PANEL (Desktop tab) */}
      {panelTab === "open_bets" ? (
        <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {!user ? (
            <div className="py-10 text-center text-xs text-[#8EA8B8]">
              <p>Log in to view your open bets.</p>
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="mt-3 inline-block rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1A88FF]"
              >
                Log in
              </button>
            </div>
          ) : loadingOpen ? (
            <div className="py-10 text-center text-xs text-[#8EA8B8]">Loading open bets...</div>
          ) : openBets.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8EA8B8]">
              No open bets yet. Select odds to place your first bet.
            </div>
          ) : (
            <>
              {openBets.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl bg-[#112F40] p-3 text-xs ring-1 ring-white/[0.05]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-[#38BDF8]">
                      {b.betCode}
                    </span>
                    <span className="rounded-md bg-[#0075FF]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#60AFFF] uppercase">
                      {b.betType} ({b.selections.length})
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {b.selections.map((s) => (
                      <p key={s.id} className="truncate text-[11.5px] text-[#CFE2EC]">
                        {s.matchTitle} ·{" "}
                        <span className="font-semibold text-white">{s.selectionLabel}</span>
                      </p>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 text-[11.5px]">
                    <span className="text-[#9AB4C3]">
                      {formatTwoDec(b.stake, walletCurrency)} @ {formatOdds(b.totalOdds)}
                    </span>
                    <span className="font-semibold text-[#1ED760] tabular-nums">
                      {formatTwoDec(b.potentialReturn, walletCurrency)}
                    </span>
                  </div>
                  {b.cashOut?.available ? (
                    <button
                      type="button"
                      disabled={cashingOutBetId === b.id}
                      onClick={async () => {
                        setCashingOutBetId(b.id);
                        try {
                          const res = await fetch(`/api/bets/${b.id}/cashout`, {
                            method: "POST",
                            credentials: "include",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ expectedAmount: b.cashOut?.amount }),
                          });
                          if (res.ok) {
                            await Promise.all([refreshUser(), loadOpenBets()]);
                          } else {
                            await loadOpenBets();
                          }
                        } finally {
                          setCashingOutBetId(null);
                        }
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0075FF] px-2.5 py-2 text-[12px] font-semibold text-white tabular-nums transition hover:bg-[#1A88FF] disabled:opacity-50"
                    >
                      <span>
                        {cashingOutBetId === b.id
                          ? "Cashing out..."
                          : `Cash out for ${formatTwoDec(b.cashOut.amount, walletCurrency)}`}
                      </span>
                      {cashingOutBetId !== b.id && b.cashOut.trend && (
                        <svg
                          viewBox="0 0 10 6"
                          aria-hidden="true"
                          className={cn(
                            "h-[6px] w-[9px] shrink-0 fill-current",
                            b.cashOut.trend === "up" && "rotate-180"
                          )}
                        >
                          <path d="M5 6L0 0h10L5 6z" />
                        </svg>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title={b.cashOut?.reason || "Cash out is currently unavailable."}
                      className="mt-2 flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-lg bg-[#15426B]/65 px-2.5 py-2 text-[12px] font-semibold text-[#7CA0C0]"
                    >
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>Cash out</span>
                    </button>
                  )}
                </div>
              ))}
              <Link
                href="/my-bets"
                className="block rounded-xl bg-[#133243] py-2.5 text-center text-xs font-semibold text-[#38BDF8] transition hover:bg-[#1B4258]"
              >
                View Full Bet History →
              </Link>
            </>
          )}
        </div>
      ) : showPlacedReceiptView && placedReceipt ? (
        /* ================= BET PLACED RECEIPT STATE ================= */
        <div className="flex flex-1 flex-col overflow-y-auto px-4 pt-5 pb-4">
          {/* Green Check + Bet placed + Go to history */}
          <div className="flex flex-col items-center pb-5 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#32C567] text-[#0A1E2B]">
              <Check className="h-5 w-5 stroke-[3]" />
            </div>
            <h3 className="mt-3 text-[18px] font-bold tracking-tight text-white">
              Bet placed
            </h3>
            <Link
              href="/my-bets"
              onClick={() => {
                dismissPlacedReceipt();
                onClose?.();
              }}
              className="mt-1 text-[13px] font-medium text-[#1D85FF] transition hover:text-[#4BA1FF]"
            >
              Go to history
            </Link>
          </div>

          {/* Ticket Summary Card */}
          <div className="relative overflow-hidden rounded-[8px] bg-[#133245] px-3.5 py-3">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -skew-x-12 text-[34px] font-extrabold tracking-tighter text-white/[0.035] select-none"
            >
              1win
            </span>

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center text-[12.5px] font-semibold">
                <span className="text-[#1D85FF]">Opened</span>
                <span className="mx-1.5 text-[#7F9CAC]">•</span>
                <span className="text-white">
                  {placedReceipt.mode === "accumulator" ? "Multiple" : "Single"}
                </span>
              </div>
              <span className="rounded-[6px] bg-[#1474F6] px-2.5 py-0.5 text-[12.5px] font-bold text-white tabular-nums">
                {formatOdds(placedReceipt.totalOdds)}
              </span>
            </div>

            <div className="relative z-10 mt-6">
              <p className="text-[11.5px] font-normal text-[#7F9CAC]">
                Bet amount / Possible win
              </p>
              <p className="mt-0.5 text-[13.5px] font-bold text-white tabular-nums">
                <span>{formatTwoDec(placedReceipt.totalStake, walletCurrency)}</span>
                <span className="mx-1.5 font-normal text-[#7F9CAC]">»</span>
                <span>
                  {formatTwoDec(
                    calculateWinningTax(
                      placedReceipt.totalStake,
                      placedReceipt.potentialReturn,
                      walletCurrency
                    ).netPayout,
                    walletCurrency
                  )}
                </span>
              </p>
            </div>
          </div>

          {/* Event Header */}
          <div className="mt-4 mb-2 flex items-center gap-2">
            <span className="text-[15px] font-bold text-white">Event</span>
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#1C3B4E] px-1.5 text-[11px] font-semibold text-[#9CB5C5] tabular-nums">
              {placedReceipt.items.length}
            </span>
          </div>

          {/* Placed Event Card(s) */}
          <div className="space-y-2">
            {placedReceipt.items.map((item) => {
              const [homeName, awayName] = splitReceiptTeams(item);
              const breadcrumb = [
                item.sportName || "Football",
                item.countryName,
                item.competitionName,
              ]
                .filter(Boolean)
                .join(" • ");

              return (
                <div
                  key={item.selectionId}
                  className="overflow-hidden rounded-[8px] bg-[#133245]"
                >
                  <div className="px-3.5 py-3">
                    <p className="truncate text-[11.5px] font-normal text-[#7F9CAC]">
                      {breadcrumb}
                    </p>
                    <div className="mt-1.5 space-y-0.5 text-[13.5px] font-bold leading-snug text-white">
                      <p className="truncate">{homeName}</p>
                      {awayName && <p className="truncate">{awayName}</p>}
                    </div>
                    <p className="mt-1.5 text-[11.5px] font-normal text-[#7F9CAC]">
                      {formatReceiptKickoff(item.kickoffAt || placedReceipt.placedAt)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3.5 py-2.5">
                    <span className="min-w-0 truncate text-[12.5px] font-semibold text-white">
                      {item.marketName}, {item.selectionLabel}
                    </span>
                    <span className="shrink-0 rounded-[6px] bg-[#1474F6] px-2.5 py-0.5 text-[12.5px] font-bold text-white tabular-nums">
                      {formatOdds(item.odds)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Share Bet Button */}
          <button
            type="button"
            onClick={() => void handleOpenShareModal(placedReceipt.items, placedReceipt.mode)}
            className="mt-3 flex h-[42px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#193A4E] text-[13.5px] font-semibold text-white transition hover:bg-[#214B64] active:scale-[0.99]"
          >
            <Share className="h-4 w-4 text-[#C6DAE6]" />
            <span>Share bet</span>
          </button>
        </div>
      ) : showEmptyOutcomeView ? (
        /* ================= EMPTY OUTCOME STATE (Exact 00:16) ================= */
        <div className="flex flex-1 flex-col justify-between px-4 pt-6 pb-5">
          {successMessage && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 p-3 text-xs text-[#A7F3D0]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1ED760]" />
              <div>
                <p className="font-semibold text-white">{successMessage}</p>
                <Link
                  href="/my-bets"
                  onClick={onClose}
                  className="mt-1 inline-block text-[11.5px] font-semibold text-[#1ED760] underline"
                >
                  View in My Bets →
                </Link>
              </div>
            </div>
          )}

          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0075FF] text-white">
              <Ticket className="h-5 w-5" />
            </div>
            <p className="text-[16px] font-semibold leading-snug text-white">
              Select an outcome
            </p>
            <p className="text-[16px] font-semibold leading-snug text-white">
              to place a bet
            </p>
          </div>

          <form onSubmit={handleLookupBetCode} className="mt-4 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={betCodeLookup}
                onChange={(e) => {
                  setBetCodeLookup(e.target.value);
                  if (betCodeError) setBetCodeError(null);
                }}
                placeholder="Bet code"
                className="h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0B2230] px-3.5 text-[14px] text-white placeholder-[#7F98A8] outline-none focus:border-[#0075FF]"
              />
              <button
                type="submit"
                disabled={betCodeLoading || !betCodeLookup.trim()}
                className="flex h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#133243] px-4 text-[13.5px] font-semibold text-[#0085FF] transition hover:bg-[#1A4258] disabled:opacity-50"
              >
                {betCodeLoading ? "Loading..." : "View bet"}
              </button>
            </div>
            {betCodeError && (
              <p className="px-1 text-[11.5px] font-medium text-[#FF6B8E]">{betCodeError}</p>
            )}
          </form>
        </div>
      ) : (
        /* ================= ACTIVE BETSLIP / UNDO STATE (Exact 00:05 - 00:15) ================= */
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Segmented Tabs: Single | Multiple | Series + Trash Button */}
          <div className="flex items-center gap-2 px-4 pt-3 pb-2.5">
            <div className="grid flex-1 grid-cols-3 rounded-xl bg-[#0D2534] p-1">
              <button
                type="button"
                onClick={() => {
                  setSeriesNotice(false);
                  setMode("single");
                }}
                className={cn(
                  "rounded-lg py-2 text-[13px] font-semibold transition",
                  !seriesNotice && mode === "single"
                    ? "bg-[#244E66] text-white"
                    : "text-[#96B1C1] hover:text-white"
                )}
              >
                Single
              </button>
              <button
                type="button"
                disabled={items.length < 2 && !showDeletedEmptyBar}
                onClick={() => {
                  setSeriesNotice(false);
                  setMode("accumulator");
                }}
                className={cn(
                  "rounded-lg py-2 text-[13px] font-semibold transition disabled:opacity-50",
                  !seriesNotice && (mode === "accumulator" || showDeletedEmptyBar)
                    ? "bg-[#244E66] text-white"
                    : "text-[#96B1C1] hover:text-white"
                )}
              >
                Multiple
              </button>
              <button
                type="button"
                onClick={() => setSeriesNotice(true)}
                className={cn(
                  "rounded-lg py-2 text-[13px] font-semibold transition",
                  seriesNotice
                    ? "bg-[#244E66] text-white"
                    : "text-[#96B1C1] hover:text-white"
                )}
              >
                Series
              </button>
            </div>

            <button
              type="button"
              disabled={items.length === 0}
              onClick={clearSlip}
              aria-label="Clear betslip"
              title="Clear selections"
              className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl bg-[#133243] text-[#8FA9B9] transition hover:bg-[#1B4258] hover:text-white disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {seriesNotice && items.length > 0 && (
            <div className="mx-4 mb-2 rounded-xl bg-[#112F40] px-3.5 py-2 text-[12px] text-[#9AB4C3]">
              Series bets place each outcome independently. Use{" "}
              <button
                type="button"
                onClick={() => {
                  setSeriesNotice(false);
                  setMode("single");
                }}
                className="font-semibold text-[#0085FF] underline"
              >
                Single
              </button>{" "}
              or{" "}
              <button
                type="button"
                onClick={() => {
                  setSeriesNotice(false);
                  if (items.length >= 2) setMode("accumulator");
                }}
                className="font-semibold text-[#0085FF] underline"
              >
                Multiple
              </button>{" "}
              to place your bet.
            </div>
          )}

          {error && (
            <div className="mx-4 mb-2 flex items-start gap-2 rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 p-2.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B6B]" />
              <span>{error}</span>
            </div>
          )}

          {/* Unified Selections Card + Final Odds Row */}
          {items.length > 0 && (
            <div className="flex-1 overflow-y-auto px-4 pb-2">
              <div className="relative divide-y divide-white/[0.06] overflow-hidden rounded-[8px] bg-[#112F40]">
                {/* Subtle centered 1win watermark inside card */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -skew-x-12 text-5xl font-bold tracking-tighter text-white/[0.03] select-none"
                >
                  1win
                </span>

                {items.map((item) => {
                  const changed = Math.abs(item.odds - item.initialOdds) > 0.0001;
                  const increased = item.odds > item.initialOdds;
                  const suspended = item.status !== "open";

                  return (
                    <div
                      key={item.selectionId}
                      className={cn(
                        "relative z-10 px-3.5 py-3",
                        suspended && "bg-[#3A1C2A]/70"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/football/${item.matchId}`}
                          onClick={onClose}
                          className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-normal text-[#8FA9B9] hover:text-white"
                        >
                          {item.isLive && (
                            <Radio className="live-dot h-3 w-3 shrink-0 text-[#FF3B6B]" />
                          )}
                          <span className="truncate">{item.matchTitle}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeSelection(item.selectionId)}
                          aria-label="Remove selection"
                          className="shrink-0 rounded p-0.5 text-[#8FA9B9] transition hover:bg-white/10 hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-[13.5px] font-semibold text-white">
                          {item.marketName} , {item.selectionLabel}
                        </p>

                        {suspended ? (
                          <span className="shrink-0 rounded-lg bg-[#FF3B6B]/25 px-2 py-1 text-[10.5px] font-semibold text-[#FF7A9A]">
                            SUSPENDED
                          </span>
                        ) : (
                          <div className="flex shrink-0 items-center gap-1.5">
                            {changed && (
                              <span className="text-[11px] text-[#8EA8B8] line-through tabular-nums">
                                {formatOdds(item.initialOdds)}
                              </span>
                            )}
                            <span
                              className={cn(
                                "rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white tabular-nums",
                                changed
                                  ? increased
                                    ? "bg-[#159947]"
                                    : "bg-[#D92D53]"
                                  : "bg-[#0075FF]"
                              )}
                            >
                              {formatOdds(item.odds)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Final Odds Summary Row (exact match to 00:05 when Multiple with 2+ selections) */}
                {mode === "accumulator" && items.length >= 2 && (
                  <div className="relative z-10 flex items-center justify-between px-3.5 py-3">
                    <span className="text-[13.5px] font-medium text-[#CFE0EA]">
                      Final odds
                    </span>
                    <span className="rounded-lg bg-[#0075FF] px-2.5 py-1 text-[13px] font-semibold text-white tabular-nums">
                      {formatOdds(totalOdds)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="space-y-2.5 px-4 pt-2 pb-4">
            {items.length > 0 && (
              <>
                {hasOddsChanged && (
                  <button
                    type="button"
                    onClick={confirmOddsChanges}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Confirm updated odds
                  </button>
                )}

                {/* Multiple bet bonus strip */}
                <button
                  type="button"
                  onClick={() => setBonusTooltipOpen((v) => !v)}
                  className="flex w-full items-center justify-between rounded-[8px] bg-[#112F40] px-3.5 py-2.5 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#CFE0EA]">
                    <span>Multiple bet bonus</span>
                    <HelpCircle className="h-3.5 w-3.5 text-[#7F9CAC]" />
                  </span>
                  <span className="text-[12.5px] font-semibold tabular-nums">
                    <span className="text-white">{bonusPct}% = </span>
                    <span className="text-[#1ED760]">
                      {formatTwoDec(bonusPreviewAmount, walletCurrency)}
                    </span>
                  </span>
                </button>

                {bonusTooltipOpen && (
                  <p className="px-1 text-[11px] text-[#8FA9B9]">
                    Combine 5+ events in Multiple mode to qualify for accumulator bonus boosts.
                  </p>
                )}

                {/* Bet amount input + blue MAX */}
                <div className="space-y-1.5">
                  <div
                    className={cn(
                      "flex h-[44px] items-center justify-between rounded-[8px] border bg-[#0B2230] px-3.5 transition",
                      isBelowMinStake
                        ? "border-[#E06A3E]"
                        : "border-white/[0.08] focus-within:border-[#0075FF]"
                    )}
                  >
                    <input
                      id="betslip-stake"
                      type="number"
                      inputMode="numeric"
                      min={minStake}
                      max={maxStakeCap}
                      placeholder="Bet amount"
                      value={stake > 0 ? stake : ""}
                      onChange={(e) => setStake(Math.max(0, Number(e.target.value)))}
                      className="w-full bg-transparent text-[14px] font-medium text-white placeholder-[#7F98A8] tabular-nums outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const maxBal = user ? Math.min(user.wallet.balance, maxStakeCap) : 0;
                        setStake(Math.floor(maxBal));
                      }}
                      className="ml-2 shrink-0 text-[12.5px] font-bold tracking-wide text-[#0085FF] transition hover:text-[#38BDF8]"
                    >
                      MAX
                    </button>
                  </div>

                  {isBelowMinStake && (
                    <p className="px-0.5 text-[12.5px] font-medium text-[#E06A3E]">
                      Minimum bet amount: {minStake}
                    </p>
                  )}
                </div>

                {/* East Africa Withholding Tax (TRA / KRA / URA 10%) + Possible Win */}
                {(() => {
                  const taxCalc = calculateWinningTax(totalStake, potentialReturn, walletCurrency);
                  return (
                    <div className="space-y-1.5 px-0.5">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 text-[#8FA9B9]">
                          <EastAfricaFlagSvg
                            country={taxCalc.country}
                            className="h-3 w-4.5 rounded-[2px] ring-1 ring-white/20"
                          />
                          <span>{taxCalc.label}</span>
                        </span>
                        <span className="font-semibold text-[#FBBF24] tabular-nums">
                          -{formatTwoDec(taxCalc.taxAmount, walletCurrency)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-normal text-[#8FA9B9]">
                          {mode === "single" && items.length > 1
                            ? `Possible win (${items.length} × ${formatTwoDec(totalStake / items.length, walletCurrency)})`
                            : "Possible win"}
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#1ED760] tabular-nums">
                          {formatTwoDec(taxCalc.netPayout, walletCurrency)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {/* Undo Toast Bar: "[4] The event has been deleted    Cancel" (Exact 00:09 - 00:15) */}
            {deletedSnapshot && undoCountdown > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-[#133243] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#8FA9B9] text-[11px] font-semibold text-[#CFE0EA] tabular-nums">
                    {undoCountdown}
                  </span>
                  <span className="text-[13px] font-medium text-white">
                    The event has been deleted
                  </span>
                </div>
                <button
                  type="button"
                  onClick={undoDelete}
                  className="text-[13px] font-semibold text-[#0085FF] transition hover:text-[#38BDF8]"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Bottom Action Bar: [Share] + [Place a bet] (zero shadow on blue button!) */}
            {items.length > 0 && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleOpenShareModal()}
                  title="Share bet code"
                  aria-label="Share bet code"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-[#133243] text-[#9DB6C5] transition hover:bg-[#1B4258] hover:text-white"
                >
                  <Share className="h-4.5 w-4.5" />
                </button>

                {user ? (
                  <button
                    type="button"
                    disabled={placing || hasSuspendedSelection || hasSameMatchConflict || isBelowMinStake}
                    onClick={() => {
                      if (stake < minStake) {
                        const input = document.getElementById("betslip-stake");
                        input?.focus();
                        return;
                      }
                      void handlePlace();
                    }}
                    className="h-[46px] flex-1 rounded-xl bg-[#0075FF] text-[15px] font-semibold text-white transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {placing ? "Placing bet..." : "Place a bet"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="h-[46px] flex-1 rounded-xl bg-[#0075FF] text-[15px] font-semibold text-white transition hover:bg-[#1A88FF]"
                  >
                    Place a bet
                  </button>
                )}
              </div>
            )}

            {!isMobileSheet && items.length > 0 && (
              <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#7F9CAC]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={acceptOddsChanges}
                    onChange={(e) => setAcceptOddsChanges(e.target.checked)}
                    className="h-3 w-3 rounded accent-[#0075FF]"
                  />
                  <span>Auto-accept odds</span>
                </label>
                {user?.wallet.walletType === "demo" && !user?.isPartnerDemo && (
                  <span className="font-semibold text-amber-300/90">DEMO ACCOUNT</span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Share Bet Bottom-Sheet / Modal (Exact Reference Video Flow!) */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-[115] flex items-end justify-center sm:items-center sm:p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div className="fixed inset-0 bg-black/70 backdrop-blur-[1px]" />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share bet"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full rounded-t-[24px] bg-[#0B2230] px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-2xl ring-1 ring-white/[0.08] sm:max-w-[390px] sm:rounded-2xl sm:pb-5"
          >
            {/* Header: Share bet | X */}
            <div className="flex items-center justify-between">
              <h3 className="text-[19px] font-bold tracking-tight text-white">
                Share bet
              </h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                aria-label="Close share bet"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#9BB7C7] transition hover:bg-white/[0.06] hover:text-white"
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
                {/* Bet Code Box + Square Copy Button */}
                <div className="mt-3 flex items-center gap-2">
                  <div className="flex h-[46px] flex-1 items-center rounded-xl bg-[#07161F] px-3.5 text-[15px] font-medium tracking-wide text-[#8AA7B8] ring-1 ring-white/[0.06]">
                    {shareLoading ? (
                      <span className="h-3.5 w-24 animate-pulse rounded bg-white/10" />
                    ) : (
                      <span className="select-all font-mono text-[#9CB7C7]">{sharedCode}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={shareLoading || !sharedCode}
                    onClick={() => void handleCopyBetCode()}
                    aria-label="Copy bet code"
                    className="flex h-[46px] w-[48px] shrink-0 items-center justify-center rounded-xl bg-[#27516A] text-white transition hover:bg-[#316482] active:scale-[0.97] disabled:opacity-50"
                  >
                    {copiedCode ? (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#27516A]">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    ) : (
                      <Copy className="h-5 w-5" />
                    )}
                  </button>
                </div>

                {/* Centered OR Divider */}
                <div className="my-3.5 text-center text-[11px] font-bold tracking-wider text-white/90 uppercase">
                  OR
                </div>

                {/* Share a link CTA */}
                <button
                  type="button"
                  disabled={shareLoading || !sharedLink}
                  onClick={() => void handleShareBetLink()}
                  className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#27516A] text-[14.5px] font-semibold text-white transition hover:bg-[#316482] active:scale-[0.99] disabled:opacity-50"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4.5 w-4.5 text-[#1ED760]" />
                      <span>Link copied</span>
                    </>
                  ) : (
                    <>
                      <Share className="h-4.5 w-4.5" />
                      <span>Share a link</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RightBetSlip() {
  return (
    <aside className="hidden w-[356px] shrink-0 xl:block">
      <div className="sticky top-[84px] max-h-[calc(100vh-98px)]">
        <BetSlipContent />
      </div>
    </aside>
  );
}
