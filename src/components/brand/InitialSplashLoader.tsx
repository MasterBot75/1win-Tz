"use client";

import React, { useEffect, useState } from "react";
import { PageLoadingScreen } from "./PageLoadingScreen";

/**
 * Displays the branded 1win skeleton loading screen immediately on initial page load
 * and smoothly fades it out once the app hydrates.
 */
export function InitialSplashLoader() {
  const [phase, setPhase] = useState<"visible" | "fading" | "hidden">("visible");

  useEffect(() => {
    const fadeTimer = setTimeout(() => setPhase("fading"), 450);
    const hideTimer = setTimeout(() => setPhase("hidden"), 780);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (phase === "hidden") return null;
  return <PageLoadingScreen fading={phase === "fading"} />;
}
