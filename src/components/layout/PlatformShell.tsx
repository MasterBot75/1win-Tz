"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { DemoModeBanner } from "@/components/brand/DemoModeBanner";
import { Header, MobileNavDrawer } from "./Header";
import { LeftSidebar } from "./LeftSidebar";
import { RightBetSlip } from "./RightBetSlip";
import { MobileBottomNav } from "./MobileBottomNav";
import { MobileBetSlipSheet } from "./MobileBetSlipSheet";
import { Footer } from "./Footer";

interface PlatformShellProps {
  children: React.ReactNode;
  hideBetSlip?: boolean;
}

export function PlatformShell({ children, hideBetSlip = false }: PlatformShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("1wintz_sidebar_collapsed");
      if (saved === "1") setSidebarCollapsed(true);
    } catch {
      // ignore storage access issues
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("1wintz_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };
  const isCasinoRoute =
    pathname === "/casino" ||
    pathname.startsWith("/casino/") ||
    pathname === "/live-casino" ||
    pathname.startsWith("/live-casino/");
  const isHomeRoute = pathname === "/";
  const isFullWidthRoute =
    pathname === "/bonuses" ||
    pathname.startsWith("/bonuses/") ||
    pathname === "/betwave" ||
    pathname.startsWith("/betwave/") ||
    pathname === "/vip" ||
    pathname.startsWith("/vip/") ||
    pathname === "/vip-club" ||
    pathname.startsWith("/vip-club/");
  const shouldHideBetSlip = hideBetSlip || isCasinoRoute || isHomeRoute || isFullWidthRoute;

  return (
    <div className="flex min-h-screen bg-[#082432] text-white">
      {/* Fixed full-height desktop left sidebar (collapsible 240px <-> 64px) */}
      <LeftSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
      />

      <div
        className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out ${
          sidebarCollapsed ? "lg:pl-[64px]" : "lg:pl-[240px]"
        }`}
      >
        <DemoModeBanner />
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <MobileNavDrawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

        <div className="mx-auto flex w-full max-w-[1640px] flex-1 gap-4 px-3 pt-4 sm:px-5 lg:px-6">
          <main className="min-w-0 flex-1 pb-24 xl:pb-10">{children}</main>
          {!shouldHideBetSlip && <RightBetSlip />}
        </div>

        <Footer />
      </div>

      {!shouldHideBetSlip && <MobileBetSlipSheet />}
      <MobileBottomNav onOpenMenu={() => setMobileMenuOpen(true)} />
    </div>
  );
}
