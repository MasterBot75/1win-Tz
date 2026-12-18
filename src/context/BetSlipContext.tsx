"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { BetSlipItem } from "@/types/sportsbook";
import { roundMoney, roundOdds } from "@/lib/utils";
import { useAuth } from "./AuthContext";

export type BetSlipMode = "single" | "accumulator";

interface PlaceBetResult {
  ok: boolean;
  betIds?: number[];
  error?: string;
  oddsChanged?: boolean;
  updatedSelections?: Array<{ selectionId: number; currentOdds: number; status: string }>;
}

interface BetSlipContextValue {
  items: BetSlipItem[];
  mode: BetSlipMode;
  setMode: (mode: BetSlipMode) => void;
  stake: number;
  setStake: (stake: number) => void;
  acceptOddsChanges: boolean;
  setAcceptOddsChanges: (accept: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  placing: boolean;
  error: string | null;
  successMessage: string | null;
  clearFeedback: () => void;
  toggleSelection: (item: Omit<BetSlipItem, "initialOdds">) => void;
  removeSelection: (selectionId: number) => void;
  clearSlip: () => void;
  isSelected: (selectionId: number) => boolean;
  updateLiveSelectionOdds: (selectionId: number, newOdds: number, status?: BetSlipItem["status"]) => void;
  confirmOddsChanges: () => void;
  hasOddsChanged: boolean;
  hasSuspendedSelection: boolean;
  hasSameMatchConflict: boolean;
  totalOdds: number;
  potentialReturn: number;
  totalStake: number;
  placeDemoBet: () => Promise<PlaceBetResult>;
}

const BetSlipContext = createContext<BetSlipContextValue | undefined>(undefined);

const STORAGE_KEY = "1wintz_betslip_v1";

export function BetSlipProvider({ children }: { children: React.ReactNode }) {
  const { refreshUser } = useAuth();
  const [items, setItems] = useState<BetSlipItem[]>([]);
  const [mode, setMode] = useState<BetSlipMode>("accumulator");
  const [stake, setStake] = useState<number>(5000);
  const [acceptOddsChanges, setAcceptOddsChanges] = useState<boolean>(true);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [placing, setPlacing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const placingRef = React.useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (typeof parsed.stake === "number" && parsed.stake > 0) setStake(parsed.stake);
      }
    } catch {
      // Ignore corrupted localStorage
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, stake }));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, stake]);

  const clearFeedback = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
  }, []);

  const toggleSelection = useCallback((incoming: Omit<BetSlipItem, "initialOdds">) => {
    setError(null);
    setSuccessMessage(null);
    setItems((prev) => {
      const exists = prev.find((i) => i.selectionId === incoming.selectionId);
      if (exists) {
        return prev.filter((i) => i.selectionId !== incoming.selectionId);
      }
      // Replace another selection from the exact same market on the same match
      const withoutSameMarket = prev.filter((i) => i.marketId !== incoming.marketId);
      const next = [...withoutSameMarket, { ...incoming, initialOdds: incoming.odds }];
      if (next.length === 1) {
        setMode("single");
      } else if (next.length >= 2) {
        setMode("accumulator");
      }
      return next;
    });
  }, []);

  const removeSelection = useCallback((selectionId: number) => {
    setError(null);
    setItems((prev) => {
      const next = prev.filter((i) => i.selectionId !== selectionId);
      if (next.length <= 1) setMode("single");
      return next;
    });
  }, []);

  const clearSlip = useCallback(() => {
    setItems([]);
    setError(null);
    setSuccessMessage(null);
  }, []);

  const isSelected = useCallback(
    (selectionId: number) => items.some((i) => i.selectionId === selectionId),
    [items]
  );

  const updateLiveSelectionOdds = useCallback(
    (selectionId: number, newOdds: number, status?: BetSlipItem["status"]) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.selectionId !== selectionId) return item;
          return {
            ...item,
            odds: newOdds,
            initialOdds: acceptOddsChanges ? newOdds : item.initialOdds,
            status: status ?? item.status,
          };
        })
      );
    },
    [acceptOddsChanges]
  );

  const confirmOddsChanges = useCallback(() => {
    setItems((prev) => prev.map((item) => ({ ...item, initialOdds: item.odds })));
    setError(null);
  }, []);

  const hasOddsChanged = useMemo(
    () => items.some((i) => Math.abs(i.odds - i.initialOdds) > 0.0001),
    [items]
  );

  const hasSuspendedSelection = useMemo(
    () => items.some((i) => i.status !== "open"),
    [items]
  );

  const hasSameMatchConflict = useMemo(() => {
    if (mode !== "accumulator" || items.length < 2) return false;
    const matchIds = new Set(items.map((i) => i.matchId));
    return matchIds.size < items.length;
  }, [items, mode]);

  const effectiveMode: BetSlipMode = items.length <= 1 ? "single" : mode;

  const totalOdds = useMemo(() => {
    if (items.length === 0) return 0;
    if (effectiveMode === "single") {
      return roundOdds(items.reduce((sum, i) => sum + i.odds, 0) / items.length);
    }
    return roundOdds(items.reduce((acc, i) => acc * i.odds, 1));
  }, [items, effectiveMode]);

  const totalStake = useMemo(() => {
    if (items.length === 0 || stake <= 0) return 0;
    return effectiveMode === "single" ? roundMoney(stake * items.length) : roundMoney(stake);
  }, [items.length, stake, effectiveMode]);

  const potentialReturn = useMemo(() => {
    if (items.length === 0 || stake <= 0) return 0;
    if (effectiveMode === "single") {
      return roundMoney(items.reduce((sum, i) => sum + stake * i.odds, 0));
    }
    return roundMoney(stake * totalOdds);
  }, [items, stake, effectiveMode, totalOdds]);

  const placeDemoBet = useCallback(async (): Promise<PlaceBetResult> => {
    if (placingRef.current) {
      return { ok: false, error: "Bet submission already in progress." };
    }
    setError(null);
    setSuccessMessage(null);

    if (items.length === 0) {
      setError("Add at least one selection first.");
      return { ok: false, error: "Empty bet slip" };
    }

    if (hasSuspendedSelection) {
      setError("Remove suspended selections before placing a demo bet.");
      return { ok: false, error: "Suspended selection" };
    }

    if (hasSameMatchConflict) {
      setError("Accumulator cannot combine multiple markets from the same match. Switch to Single.");
      return { ok: false, error: "Same match conflict" };
    }

    if (hasOddsChanged && !acceptOddsChanges) {
      setError("Odds have changed. Confirm the updated odds or enable 'Accept odds changes'.");
      return { ok: false, error: "Odds changed", oddsChanged: true };
    }

    placingRef.current = true;
    setPlacing(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? `slip_${crypto.randomUUID()}`
          : `slip_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

      const res = await fetch("/api/bets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betType: effectiveMode,
          stake,
          acceptOddsChanges,
          idempotencyKey,
          selections: items.map((item) => ({
            selectionId: item.selectionId,
            expectedOdds: item.odds,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.updatedSelections && Array.isArray(data.updatedSelections)) {
          for (const upd of data.updatedSelections) {
            updateLiveSelectionOdds(upd.selectionId, upd.currentOdds, upd.status);
          }
        }
        const msg = data.error || "Failed to place demo bet";
        setError(msg);
        return {
          ok: false,
          error: msg,
          oddsChanged: Boolean(data.oddsChanged),
          updatedSelections: data.updatedSelections,
        };
      }

      setItems([]);
      setSuccessMessage(
        data.message || `Demo bet placed! Reference #${(data.betIds || []).join(", #")}`
      );
      await refreshUser();
      return { ok: true, betIds: data.betIds };
    } catch {
      setError("Network error while placing demo bet.");
      return { ok: false, error: "Network error" };
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  }, [
    items,
    hasSuspendedSelection,
    hasSameMatchConflict,
    hasOddsChanged,
    acceptOddsChanges,
    effectiveMode,
    stake,
    refreshUser,
    updateLiveSelectionOdds,
  ]);

  return (
    <BetSlipContext.Provider
      value={{
        items,
        mode: effectiveMode,
        setMode,
        stake,
        setStake,
        acceptOddsChanges,
        setAcceptOddsChanges,
        mobileOpen,
        setMobileOpen,
        placing,
        error,
        successMessage,
        clearFeedback,
        toggleSelection,
        removeSelection,
        clearSlip,
        isSelected,
        updateLiveSelectionOdds,
        confirmOddsChanges,
        hasOddsChanged,
        hasSuspendedSelection,
        hasSameMatchConflict,
        totalOdds,
        potentialReturn,
        totalStake,
        placeDemoBet,
      }}
    >
      {children}
    </BetSlipContext.Provider>
  );
}

export function useBetSlip() {
  const ctx = useContext(BetSlipContext);
  if (!ctx) {
    throw new Error("useBetSlip must be used inside BetSlipProvider");
  }
  return ctx;
}
