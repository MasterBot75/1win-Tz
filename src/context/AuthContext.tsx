"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AuthUserDTO } from "@/types/sportsbook";

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  demoTopUp: (amount: number) => Promise<{ ok: boolean; error?: string; balance?: number }>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ADMIN_ROLES = new Set([
  "super_admin",
  "administrator",
  "support_agent",
  "sports_analyst",
  "casino_manager",
]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const refParam = sp.get("ref");
      const promoParam = sp.get("promo");
      if (refParam) window.sessionStorage.setItem("1wintz_ref", refParam.trim());
      if (promoParam) window.sessionStorage.setItem("1wintz_promo", promoParam.trim().toUpperCase());
    }
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  const demoTopUp = useCallback(
    async (amount: number) => {
      try {
        const res = await fetch("/api/wallet/demo-deposit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || "Demo top-up failed" };
        }
        await refreshUser();
        return { ok: true, balance: data.balance };
      } catch {
        return { ok: false, error: "Network error during demo top-up" };
      }
    },
    [refreshUser]
  );

  const isAdmin = Boolean(user?.roles?.some((r) => ADMIN_ROLES.has(r)));

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout, demoTopUp, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export function useOptionalAuth() {
  return useContext(AuthContext) ?? null;
}
