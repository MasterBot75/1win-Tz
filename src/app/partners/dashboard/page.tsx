import React from "react";
import type { Metadata } from "next";
import { PartnerDashboardClient } from "@/components/partners/PartnerDashboardClient";

export const metadata: Metadata = {
  title: "Partner Dashboard — 1WIN TZ Partners (RevShare & CPA)",
  manifest: "/partners-manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "1WIN Partners",
  },
};

export default function PartnerDashboardPage() {
  return <PartnerDashboardClient />;
}
