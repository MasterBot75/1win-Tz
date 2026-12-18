import React from "react";
import type { Metadata } from "next";
import { PartnersLandingClient } from "@/components/partners/PartnersLandingClient";

export const metadata: Metadata = {
  title: "1WIN TZ Partners — RevShare (Up to 60%) & CPA Affiliate Program",
  description:
    "Monetize Tanzania, Kenya, and Uganda sportsbook & casino traffic with 1WIN TZ Partners. Choose RevShare, CPA, or Hybrid commission plans.",
};

export default function PartnersPage() {
  return <PartnersLandingClient />;
}
