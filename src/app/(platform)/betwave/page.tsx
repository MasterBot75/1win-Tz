import React, { Suspense } from "react";
import { BetwaveClient } from "@/components/betwave/BetwaveClient";

export const metadata = {
  title: "Betwave — Prediction Feed | 1win",
  description: "Explore community and AI sports predictions on Betwave.",
};

export default function BetwavePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#9AB4C3]">Loading Betwave…</div>}>
      <BetwaveClient />
    </Suspense>
  );
}
