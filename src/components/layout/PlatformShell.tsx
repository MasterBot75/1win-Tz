"use client";

import React, { useState } from "react";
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

  return (
    <div className="flex min-h-screen flex-col bg-[#081922] text-white">
      <DemoModeBanner />
      <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
      <MobileNavDrawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

      {/* Full-width docked desktop shell matching Screenshot 4 */}
      <div className="mx-auto flex w-full max-w-[1720px] flex-1">
        <LeftSidebar />
        <div className="flex min-w-0 flex-1 gap-4 px-3 pt-4 sm:px-5">
          <main className="min-w-0 flex-1 pb-24 xl:pb-10">{children}</main>
          {!hideBetSlip && <RightBetSlip />}
        </div>
      </div>

      <Footer />
      {!hideBetSlip && <MobileBetSlipSheet />}
      <MobileBottomNav onOpenMenu={() => setMobileMenuOpen(true)} />
    </div>
  );
}
