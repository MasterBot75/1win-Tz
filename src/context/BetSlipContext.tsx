"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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

export interface DeletedSlipSnapshot {
  items: BetSlipItem[];
  mode: BetSlipMode;
  id: number;
}

export interface FlyDotPayload {
  id: number;
  x: number;
  y: number;
}

export interface PlacedBetReceipt {
  betIds: number[];
  betCodes: string[];
  mode: BetSlipMode;
  totalOdds: number;
  stake: number;
  totalStake: number;
  potentialReturn: number;
  items: BetSlipItem[];
  placedAt: string;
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
  placedReceipt: PlacedBetReceipt | null;
  dismissPlacedReceipt: () => void;
  clearFeedback: () => void;
  toggleSelection: (
    item: Omit<BetSlipItem, "initialOdds">,
    tapOrigin?: { x: number; y: number }
  ) => void;
  removeSelection: (selectionId: number) => void;
  clearSlip: () => void;
  deletedSnapshot: DeletedSlipSnapshot | null;
  undoCountdown: number;
  undoDelete: () => void;
  dismissUndo: () => void;
  flyDot: FlyDotPayload | null;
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
  loadSelectionsFromCode: (code: string) => Promise<{ ok: boolean; error?: string; count?: number }>;
}

const BetSlipContext = createContext<BetSlipContextValue | undefined>(undefined);

const STORAGE_KEY = "1wintz_betslip_v1";

export function BetSlipProvider({ children }: { children: React.ReactNode }) {
  const { refreshUser } = useAuth();
  const [items, setItems] = useState<BetSlipItem[]>([]);
  const [mode, setMode] = useState<BetSlipMode>("accumulator");
  const [stake, setStake] = useState<number>(0);
  const [acceptOddsChanges, setAcceptOddsChanges] = useState<boolean>(true);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [placing, setPlacing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [placedReceipt, setPlacedReceipt] = useState<PlacedBetReceipt | null>(null);
  const [deletedSnapshot, setDeletedSnapshot] = useState<DeletedSlipSnapshot | null>(null);
  const [undoCountdown, setUndoCountdown] = useState<number>(0);
  const [flyDot, setFlyDot] = useState<FlyDotPayload | null>(null);
  const placingRef = useRef(false);
  const itemsRef = useRef<BetSlipItem[]>(items);
  const modeRef = useRef<BetSlipMode>(mode);

  itemsRef.current = items;
  modeRef.current = mode;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (typeof parsed.stake === "number" && parsed.stake >= 0) setStake(parsed.stake);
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

  // 4-second countdown for "The event has been deleted" Undo banner
  useEffect(() => {
    if (!deletedSnapshot) {
      setUndoCountdown(0);
      return;
    }
    setUndoCountdown(4);
    const interval = setInterval(() => {
      setUndoCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setDeletedSnapshot(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [deletedSnapshot]);

  const dismissPlacedReceipt = useCallback(() => {
    setPlacedReceipt(null);
    setSuccessMessage(null);
  }, []);

  const clearFeedback = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
    setPlacedReceipt(null);
  }, []);

  const dismissUndo = useCallback(() => {
    setDeletedSnapshot(null);
    setUndoCountdown(0);
  }, []);

  const undoDelete = useCallback(() => {
    if (!deletedSnapshot) return;
    setItems(deletedSnapshot.items);
    setMode(deletedSnapshot.mode);
    setDeletedSnapshot(null);
    setUndoCountdown(0);
  }, [deletedSnapshot]);

  const toggleSelection = useCallback(
    (incoming: Omit<BetSlipItem, "initialOdds">, tapOrigin?: { x: number; y: number }) => {
      setError(null);
      setSuccessMessage(null);
      setPlacedReceipt(null);
      setDeletedSnapshot(null);
      const prev = itemsRef.current;
      const exists = prev.find((i) => i.selectionId === incoming.selectionId);
      if (exists) {
        const next = prev.filter((i) => i.selectionId !== incoming.selectionId);
        setItems(next);
        if (next.length <= 1) setMode("single");
        return;
      }

      if (tapOrigin) {
        const id = Date.now();
        setFlyDot({ id, x: tapOrigin.x, y: tapOrigin.y });
        setTimeout(() => {
          setFlyDot((cur) => (cur?.id === id ? null : cur));
        }, 460);
      }

      const withoutSameMarket = prev.filter((i) => i.marketId !== incoming.marketId);
      const next = [...withoutSameMarket, { ...incoming, initialOdds: incoming.odds }];
      setItems(next);
      if (next.length === 1) {
        setMode("single");
      } else if (next.length >= 2) {
        setMode("accumulator");
      }
    },
    []
  );

  const removeSelection = useCallback((selectionId: number) => {
    setError(null);
    const prev = itemsRef.current;
    if (prev.length === 0) return;
    setDeletedSnapshot({
      items: prev,
      mode: modeRef.current,
      id: Date.now(),
    });
    const next = prev.filter((i) => i.selectionId !== selectionId);
    setItems(next);
    if (next.length === 1) setMode("single");
  }, []);

  const clearSlip = useCallback(() => {
    const prev = itemsRef.current;
    if (prev.length > 0) {
      setDeletedSnapshot({
        items: prev,
        mode: modeRef.current,
        id: Date.now(),
      });
    }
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

    if (!Number.isFinite(stake) || stake <= 0) {
      setError("Enter a bet amount first.");
      return { ok: false, error: "Enter a bet amount" };
    }

    if (hasSuspendedSelection) {
      setError("Remove suspended selections before placing a bet.");
      return { ok: false, error: "Suspended selection" };
    }

    if (hasSameMatchConflict) {
      setError("Multiple cannot combine markets from the same match. Switch to Single.");
      return { ok: false, error: "Same match conflict" };
    }

    if (hasOddsChanged && !acceptOddsChanges) {
      setError("Odds have changed. Confirm the updated odds or enable auto-accept.");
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
        credentials: "include",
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
        const msg = data.error || "Failed to place bet";
        setError(msg);
        return {
          ok: false,
          error: msg,
          oddsChanged: Boolean(data.oddsChanged),
          updatedSelections: data.updatedSelections,
        };
      }

      const placedSnapshot: PlacedBetReceipt = {
        betIds: Array.isArray(data.betIds) ? data.betIds : [],
        betCodes: Array.isArray(data.betCodes) ? data.betCodes : [],
        mode: effectiveMode,
        totalOdds,
        stake,
        totalStake,
        potentialReturn,
        items: [...items],
        placedAt: new Date().toISOString(),
      };
      setItems([]);
      setDeletedSnapshot(null);
      setPlacedReceipt(placedSnapshot);
      setSuccessMessage(
        data.message || `Bet placed! Ticket #${(data.betIds || []).join(", #")}`
      );
      await refreshUser();
      return { ok: true, betIds: data.betIds };
    } catch {
      setError("Network error while placing bet.");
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
    totalOdds,
    totalStake,
    potentialReturn,
    refreshUser,
    updateLiveSelectionOdds,
  ]);

  const loadSelectionsFromCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; error?: string; count?: number }> => {
      const code = rawCode.trim();
      if (!code) return { ok: false, error: "Enter a bet code." };
      try {
        const res = await fetch(`/api/bets/share?code=${encodeURIComponent(code)}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok || !Array.isArray(data.items) || data.items.length === 0) {
          return {
            ok: false,
            error: data?.error || "Bet code not found or expired.",
          };
        }
        setError(null);
        setSuccessMessage(null);
        setPlacedReceipt(null);
        setDeletedSnapshot(null);
        setItems(data.items);
        setMode(data.items.length > 1 ? (data.mode === "single" ? "single" : "accumulator") : "single");
        return { ok: true, count: data.items.length };
      } catch {
        return { ok: false, error: "Unable to load bet code right now." };
      }
    },
    []
  );

  // Auto-load shared ?betcode=... links directly into the Betslip
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const sharedCode = params.get("betcode")?.trim();
    if (!sharedCode) return;
    void loadSelectionsFromCode(sharedCode).then((res) => {
      if (res.ok && window.innerWidth < 1280) {
        setMobileOpen(true);
      }
    });
  }, [loadSelectionsFromCode]);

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
        placedReceipt,
        dismissPlacedReceipt,
        clearFeedback,
        toggleSelection,
        removeSelection,
        clearSlip,
        deletedSnapshot,
        undoCountdown,
        undoDelete,
        dismissUndo,
        flyDot,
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
        loadSelectionsFromCode,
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
