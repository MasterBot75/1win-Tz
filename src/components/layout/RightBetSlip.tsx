"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HelpCircle,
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
import { cn, formatMoney, formatOdds, normalizeCurrency } from "@/lib/utils";

const QUICK_STAKES_BY_CURRENCY: Record<"TZS" | "KES" | "UGX", number[]> = {
  TZS: [1000, 5000, 10000, 50000],
  KES: [50, 200, 500, 2000],
  UGX: [2000, 10000, 25000, 100000],
};

interface OpenBetMini {
  id: number;
  betCode: string;
  betType: string;
  stake: number;
  totalOdds: number;
  potentialReturn: number;
  selections: Array<{ id: number; matchTitle: string; selectionLabel: string }>;
}

export function BetSlipContent({ onClose }: { onClose?: () => void }) {
  const { user } = useAuth();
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
    removeSelection,
    clearSlip,
    confirmOddsChanges,
    hasOddsChanged,
    hasSuspendedSelection,
    hasSameMatchConflict,
    totalOdds,
    potentialReturn,
    totalStake,
    placeDemoBet,
  } = useBetSlip();

  const [panelTab, setPanelTab] = useState<"slip" | "open_bets">("slip");
  const [openBets, setOpenBets] = useState<OpenBetMini[]>([]);
  const [loadingOpen, setLoadingOpen] = useState(false);
  const [betCodeLookup, setBetCodeLookup] = useState("");
  const [copiedSlip, setCopiedSlip] = useState(false);

  const loadOpenBets = useCallback(async () => {
    if (!user) return;
    setLoadingOpen(true);
    try {
      const res = await fetch("/api/bets?status=open", { cache: "no-store" });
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
  const quickStakes = QUICK_STAKES_BY_CURRENCY[walletCurrency];

  const handlePlace = async () => {
    const res = await placeDemoBet();
    if (res.ok && user) {
      void loadOpenBets();
    }
  };

  const handleShareSlip = async () => {
    if (items.length === 0) return;
    const summary = items
      .map((i) => `${i.matchTitle} | ${i.marketName}: ${i.selectionLabel} @ ${formatOdds(i.odds)}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(
        `1WIN Betslip (${mode === "accumulator" ? "Multiple" : "Single"} @ ${formatOdds(totalOdds)})\n${summary}`
      );
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  // Multi-bet bonus preview tier (visual demo preview only; actual payout computed server-side)
  const bonusPct =
    mode === "accumulator" && items.length >= 5
      ? Math.min(15, (items.length - 4) * 2 + 5)
      : 0;
  const bonusPreviewAmount = bonusPct > 0 ? (potentialReturn * bonusPct) / 100 : 0;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#102938] shadow-2xl">
      {/* Exact 1win Betslip Header: "Betslip" + Wallet TZS Balance */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelTab("slip")}
            className={cn(
              "text-[15px] font-black tracking-tight transition",
              panelTab === "slip" ? "text-white" : "text-[#7F9CAC] hover:text-white"
            )}
          >
            Betslip
          </button>
          <button
            type="button"
            onClick={() => setPanelTab("open_bets")}
            className={cn(
              "rounded-lg px-2 py-0.5 text-[11px] font-bold transition",
              panelTab === "open_bets"
                ? "bg-[#3C667E] text-white"
                : "bg-[#163445] text-[#8EA8B8] hover:text-white"
            )}
          >
            Open Bets
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (user ? openDepositModal() : openAuthModal("login"))}
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-xs font-extrabold text-white tabular-nums transition hover:bg-white/5"
            title="Account wallet balance"
          >
            <Wallet className="h-3.5 w-3.5 text-[#8EA8B8]" />
            <span>{formatMoney(user ? user.wallet.balance : 0, walletCurrency)}</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bet slip"
              className="rounded-lg p-1 text-[#8EA8B8] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* OPEN BETS PANEL */}
      {panelTab === "open_bets" ? (
        <div className="flex-1 space-y-2 overflow-y-auto px-3.5 pb-4">
          {!user ? (
            <div className="py-10 text-center text-xs text-[#8EA8B8]">
              <p>Log in to view your open bets.</p>
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="mt-3 inline-block rounded-xl bg-[#0075FF] px-5 py-2.5 text-xs font-black text-white shadow-[0_4px_16px_rgba(0,117,255,0.4)] hover:bg-[#1A88FF]"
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
                  className="rounded-xl bg-[#193A4C] p-3 text-xs ring-1 ring-white/[0.05]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-black text-[#38BDF8]">
                      {b.betCode}
                    </span>
                    <span className="rounded-md bg-[#0075FF]/20 px-1.5 py-0.5 text-[9.5px] font-bold text-[#60AFFF] uppercase">
                      {b.betType} ({b.selections.length})
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {b.selections.map((s) => (
                      <p key={s.id} className="truncate text-[11px] text-[#CFE2EC]">
                        {s.matchTitle} ·{" "}
                        <span className="font-bold text-white">{s.selectionLabel}</span>
                      </p>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 text-[11px]">
                    <span className="text-[#9AB4C3]">
                      {formatMoney(b.stake, walletCurrency)} @ {formatOdds(b.totalOdds)}
                    </span>
                    <span className="font-black text-[#1ED760] tabular-nums">
                      {formatMoney(b.potentialReturn, walletCurrency)}
                    </span>
                  </div>
                </div>
              ))}
              <Link
                href="/my-bets"
                className="block rounded-xl bg-[#163445] py-2.5 text-center text-xs font-extrabold text-[#38BDF8] transition hover:bg-[#1D4359]"
              >
                View Full Bet History →
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          {/* Exact 1win Segmented Tabs (Single | Multiple) + Square Trash Icon */}
          <div className="flex items-center gap-2 px-3.5 pb-3">
            <div className="grid flex-1 grid-cols-2 rounded-xl bg-[#0B202C] p-1">
              <button
                type="button"
                onClick={() => setMode("single")}
                className={cn(
                  "rounded-lg py-1.5 text-xs font-extrabold transition",
                  mode === "single"
                    ? "bg-[#3C667E] text-white shadow-xs"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                Single
              </button>
              <button
                type="button"
                disabled={items.length < 2}
                onClick={() => setMode("accumulator")}
                className={cn(
                  "rounded-lg py-1.5 text-xs font-extrabold transition disabled:opacity-45",
                  mode === "accumulator" && items.length >= 2
                    ? "bg-[#3C667E] text-white shadow-xs"
                    : "text-[#8EA8B8] hover:text-white"
                )}
              >
                Multiple {items.length >= 2 ? `(${items.length})` : ""}
              </button>
            </div>

            <button
              type="button"
              disabled={items.length === 0}
              onClick={clearSlip}
              aria-label="Clear betslip"
              title="Clear selections"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#18384A] text-[#9AB4C3] transition hover:bg-[#224B62] hover:text-[#FF5E84] disabled:opacity-35"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {/* Feedback Alerts */}
          {successMessage && (
            <div className="mx-3.5 mb-2.5 flex items-start gap-2 rounded-xl border border-[#1ED760]/35 bg-[#1ED760]/10 p-2.5 text-xs text-[#A7F3D0]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1ED760]" />
              <div>
                <p className="font-bold text-white">{successMessage}</p>
                <button
                  type="button"
                  onClick={() => setPanelTab("open_bets")}
                  className="mt-1 inline-block text-[11px] font-extrabold text-[#1ED760] underline"
                >
                  Inspect Open Bets →
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mx-3.5 mb-2.5 flex items-start gap-2 rounded-xl border border-[#FF3B6B]/40 bg-[#FF3B6B]/10 p-2.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B6B]" />
              <span>{error}</span>
            </div>
          )}

          {/* Selections List OR Sleek Empty State */}
          <div className="flex-1 space-y-2 overflow-y-auto px-3.5 pb-2.5">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-between py-6 text-center">
                <div className="my-5 flex flex-col items-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0075FF] text-white shadow-[0_6px_22px_rgba(0,117,255,0.45)]">
                    <Ticket className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-black text-white">Select an outcome</p>
                  <p className="text-sm font-black text-white">to place a bet</p>
                </div>

                {/* Bet Code Lookup Row */}
                <div className="mt-4 flex w-full items-center gap-2 pt-3">
                  <input
                    type="text"
                    value={betCodeLookup}
                    onChange={(e) => setBetCodeLookup(e.target.value)}
                    placeholder="Bet code"
                    className="w-full rounded-xl border border-white/[0.08] bg-[#163445] px-3 py-2 text-xs text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
                  />
                  <Link
                    href={
                      betCodeLookup.trim()
                        ? `/my-bets?code=${encodeURIComponent(betCodeLookup.trim())}`
                        : "/my-bets"
                    }
                    className="shrink-0 rounded-xl bg-[#0075FF] px-3.5 py-2 text-xs font-extrabold text-white shadow-[0_4px_14px_rgba(0,117,255,0.4)] transition hover:bg-[#1A88FF]"
                  >
                    View bet
                  </Link>
                </div>
              </div>
            ) : (
              items.map((item) => {
                const changed = Math.abs(item.odds - item.initialOdds) > 0.0001;
                const increased = item.odds > item.initialOdds;
                const suspended = item.status !== "open";

                return (
                  <div
                    key={item.selectionId}
                    className={cn(
                      "relative overflow-hidden rounded-xl px-3 py-2.5 transition",
                      suspended
                        ? "bg-[#3A1C2A] ring-1 ring-[#FF3B6B]/50"
                        : changed
                        ? "bg-[#193A4C] ring-1 ring-amber-400/50"
                        : "bg-[#193A4C]"
                    )}
                  >
                    {/* Subtle diagonal 1win watermark matching screenshot */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-10 -translate-y-1/2 -skew-x-12 text-3xl font-black tracking-tighter text-white/[0.04] select-none"
                    >
                      1win
                    </span>

                    {/* Top Row: Live badge + Match Title + Remove × */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <Link
                        href={`/football/${item.matchId}`}
                        className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[#9AB4C3] hover:text-white"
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
                        className="shrink-0 rounded p-0.5 text-[#8EA8B8] transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Bottom Row: Market, Selection + Bright Royal Blue Odds Pill */}
                    <div className="relative z-10 mt-2 flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-xs font-extrabold text-white">
                        <span className="font-semibold text-[#CFE2EC]">{item.marketName}, </span>
                        {item.selectionLabel}
                      </p>

                      {suspended ? (
                        <span className="shrink-0 rounded-lg bg-[#FF3B6B]/25 px-2 py-1 text-[10px] font-black text-[#FF7A9A]">
                          SUSPENDED
                        </span>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {changed && (
                            <span className="text-[10px] text-[#8EA8B8] line-through tabular-nums">
                              {formatOdds(item.initialOdds)}
                            </span>
                          )}
                          <span
                            className={cn(
                              "rounded-lg px-2.5 py-1 text-xs font-black text-white tabular-nums shadow-xs",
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
              })
            )}
          </div>

          {/* Footer: Multiple Bet Bonus + Bet Amount + Possible Win + Share & Place CTA */}
          {items.length > 0 && (
            <div className="space-y-2.5 px-3.5 pt-1 pb-3.5">
              {hasOddsChanged && (
                <button
                  type="button"
                  onClick={confirmOddsChanges}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Confirm updated odds
                </button>
              )}

              {/* Multiple Bet Bonus Strip (Exact Screenshot Row!) */}
              <div
                title="Add 5+ selections in Multiple mode to preview accumulator bonus boost (Demo)"
                className="flex items-center justify-between rounded-xl bg-[#163445] px-3 py-2 text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#CFE2EC]">
                  <span>Multiple bet bonus</span>
                  <HelpCircle className="h-3.5 w-3.5 text-[#7F9CAC]" />
                </span>
                <span className="font-extrabold text-[#1ED760] tabular-nums">
                  {bonusPct}% = {formatMoney(bonusPreviewAmount, walletCurrency)}
                </span>
              </div>

              {/* Bet Amount Input with Right-Aligned Blue MAX Button */}
              <div>
                <div className="flex items-center justify-between rounded-xl bg-[#193A4C] px-3.5 py-2.5 ring-1 ring-white/[0.06] transition focus-within:ring-[#0075FF]">
                  <input
                    id="betslip-stake"
                    type="number"
                    min={walletCurrency === "KES" ? 25 : 500}
                    max={walletCurrency === "KES" ? 250000 : 5000000}
                    step={walletCurrency === "KES" ? 25 : 500}
                    placeholder="Bet amount"
                    value={stake || ""}
                    onChange={(e) => setStake(Math.max(0, Number(e.target.value)))}
                    className="w-full bg-transparent text-sm font-extrabold text-white placeholder-[#7F9CAC] tabular-nums outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const maxBal = user ? Math.min(user.wallet.balance, 250000) : 100000;
                      setStake(Math.max(walletCurrency === "KES" ? 25 : 500, Math.floor(maxBal)));
                    }}
                    className="ml-2 shrink-0 text-xs font-black tracking-wide text-[#1E90FF] transition hover:text-[#60AFFF]"
                  >
                    MAX
                  </button>
                </div>

                {/* Compact Quick Stake Chips */}
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {quickStakes.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setStake(amount)}
                      className={cn(
                        "rounded-lg py-1 text-[11px] font-bold tabular-nums transition",
                        stake === amount
                          ? "bg-[#3C667E] text-white"
                          : "bg-[#163445] text-[#9AB4C3] hover:bg-[#1E4459] hover:text-white"
                      )}
                    >
                      {amount >= 1000 ? `${amount / 1000}k` : amount}
                    </button>
                  ))}
                </div>
              </div>

              {/* Odds + Possible Win Summary */}
              <div className="space-y-1 px-0.5 text-xs">
                {mode === "accumulator" && items.length >= 2 && (
                  <div className="flex items-center justify-between text-[11px] text-[#9AB4C3]">
                    <span>Combined odds ({items.length} legs)</span>
                    <span className="font-extrabold text-white tabular-nums">
                      {formatOdds(totalOdds)}
                    </span>
                  </div>
                )}
                {mode === "single" && items.length > 1 && (
                  <div className="flex items-center justify-between text-[11px] text-[#9AB4C3]">
                    <span>Total stake ({items.length} singles)</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatMoney(totalStake, walletCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#9AB4C3]">Possible win</span>
                  <span className="text-sm font-black text-[#1ED760] tabular-nums">
                    {formatMoney(potentialReturn, walletCurrency)}
                  </span>
                </div>
              </div>

              {/* Exact 1win Bottom Action Bar: [Share] + [Place a bet] */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleShareSlip()}
                  title="Copy betslip"
                  aria-label="Share betslip"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1A3F53] text-[#CFE2EC] transition hover:bg-[#235068] hover:text-white"
                >
                  {copiedSlip ? (
                    <Check className="h-4.5 w-4.5 text-[#1ED760]" />
                  ) : (
                    <Share className="h-4.5 w-4.5" />
                  )}
                </button>

                {user ? (
                  <button
                    type="button"
                    disabled={
                      placing ||
                      hasSuspendedSelection ||
                      hasSameMatchConflict ||
                      stake < (walletCurrency === "KES" ? 25 : 500)
                    }
                    onClick={() => void handlePlace()}
                    className="h-11 flex-1 rounded-xl bg-[#0075FF] text-sm font-black text-white shadow-[0_6px_22px_rgba(0,117,255,0.45)] transition hover:bg-[#1A88FF] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {placing ? "Placing bet..." : "Place a bet"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="h-11 flex-1 rounded-xl bg-[#0075FF] text-sm font-black text-white shadow-[0_6px_22px_rgba(0,117,255,0.45)] transition hover:bg-[#1A88FF]"
                  >
                    Log in to place a bet
                  </button>
                )}
              </div>

              {/* Discrete Auto-Accept & Demo Mode Caption */}
              <div className="flex items-center justify-between pt-0.5 text-[10px] text-[#7F9CAC]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={acceptOddsChanges}
                    onChange={(e) => setAcceptOddsChanges(e.target.checked)}
                    className="h-3 w-3 rounded accent-[#0075FF]"
                  />
                  <span>Auto-accept odds</span>
                </label>
                {user?.wallet.walletType === "demo" && (
                  <span className="font-bold text-amber-300/90">DEMO ACCOUNT</span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function RightBetSlip() {
  return (
    <aside className="hidden w-[320px] shrink-0 xl:block">
      <div className="sticky top-[74px] max-h-[calc(100vh-88px)]">
        <BetSlipContent />
      </div>
    </aside>
  );
}
