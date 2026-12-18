"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function PlatformError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#FF3B5C]/35 bg-[#0E2431] p-10 text-center">
      <AlertTriangle className="mb-3 h-10 w-10 text-[#FF3B5C]" />
      <h2 className="text-base font-black text-white">Something went wrong loading this view</h2>
      <p className="mt-1 max-w-md text-xs text-[#8EA8B8]">
        {error.message || "Unexpected platform error. Your demo wallet and bets remain safely persisted."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-4 py-2 text-xs font-black text-white"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Try Again
      </button>
    </div>
  );
}
