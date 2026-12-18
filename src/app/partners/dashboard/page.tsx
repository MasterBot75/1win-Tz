import React from "react";
import type { Metadata } from "next";
import { PartnerDashboardClient } from "@/components/partners/PartnerDashboardClient";

export const metadata: Metadata = {
  title: "Partner Dashboard — 1WIN TZ Partners (RevShare & CPA)",
};

export default function PartnerDashboardPage() {
  return <PartnerDashboardClient />;
}
