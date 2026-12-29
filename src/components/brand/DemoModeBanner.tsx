"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import { useOptionalAuth } from "@/context/AuthContext";

/**
 * Only displays when logged into a designated demo email account (@1wintz.demo).
 * Hidden for all live visitors and real registered user accounts.
 */
export function DemoModeBanner() {
  const auth = useOptionalAuth();
  if (auth?.user?.wallet.walletType !== "demo" || auth?.user?.isPartnerDemo) return null;

  return (
    <div className="w-full border-b border-white/5 bg-[#06141C] px-3 py-1 text-[10px] font-medium text-[#9BB7C7]">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-300 ring-1 ring-amber-400/25">
            <ShieldAlert className="h-2.5 w-2.5" />
            DEMO ACCOUNT
          </span>
          <span className="hidden truncate text-[#8EA8B8] sm:inline">
            Signed into demo account ({auth.user.email}) — virtual credits only.
          </span>
        </div>
        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-bold text-white/85">
          18+
        </span>
      </div>
    </div>
  );
}
