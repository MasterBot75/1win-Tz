import React from "react";

export default function PlatformLoading() {
  return (
    <div className="space-y-4">
      <div className="h-44 animate-pulse rounded-2xl border border-[#1A3B4E] bg-[#0E2431]" />
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-9 w-28 animate-pulse rounded-xl bg-[#132F3F]" />
        ))}
      </div>
      <div className="space-y-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-[#1A3B4E] bg-[#0E2431]"
          />
        ))}
      </div>
    </div>
  );
}
