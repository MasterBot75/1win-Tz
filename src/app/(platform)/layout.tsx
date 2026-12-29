import React from "react";
import { PlatformShell } from "@/components/layout/PlatformShell";
import { InitialSplashLoader } from "@/components/brand/InitialSplashLoader";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <InitialSplashLoader />
      <PlatformShell>{children}</PlatformShell>
    </>
  );
}
