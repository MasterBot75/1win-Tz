import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { AFFILIATE_MIN_PAYOUT_TZS, getAffiliateDashboardData } from "@/lib/affiliates/service";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const dashboard = await getAffiliateDashboardData(user.id);
  return NextResponse.json({
    enrolled: Boolean(dashboard),
    minPayoutTzs: AFFILIATE_MIN_PAYOUT_TZS,
    dashboard,
  });
}
