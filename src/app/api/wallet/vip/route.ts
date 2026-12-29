import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import { getCurrentUser } from "@/lib/auth/session";
import { roundMoney } from "@/lib/utils";

export interface VipTierDef {
  id: string;
  name: string;
  metal: "bronze" | "silver" | "gold";
  requiredXp: number;
  cashbackUnlock: boolean;
  rakebackUnlock: boolean;
  vipClubUnlock: boolean;
}

const VIP_TIERS: VipTierDef[] = [
  { id: "bronze_1", name: "Bronze 1", metal: "bronze", requiredXp: 0, cashbackUnlock: false, rakebackUnlock: false, vipClubUnlock: false },
  { id: "bronze_2", name: "Bronze 2", metal: "bronze", requiredXp: 10_000, cashbackUnlock: true, rakebackUnlock: false, vipClubUnlock: false },
  { id: "bronze_3", name: "Bronze 3", metal: "bronze", requiredXp: 25_000, cashbackUnlock: true, rakebackUnlock: false, vipClubUnlock: false },
  { id: "silver_1", name: "Silver 1", metal: "silver", requiredXp: 60_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "silver_2", name: "Silver 2", metal: "silver", requiredXp: 120_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "silver_3", name: "Silver 3", metal: "silver", requiredXp: 250_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_1", name: "Gold 1", metal: "gold", requiredXp: 400_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_2", name: "Gold 2", metal: "gold", requiredXp: 500_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: false },
  { id: "gold_3", name: "Gold 3", metal: "gold", requiredXp: 1_000_000, cashbackUnlock: true, rakebackUnlock: true, vipClubUnlock: true },
];

export async function GET() {
  const user = await getCurrentUser();
  let totalXp = 0;

  if (user && user.wallet.walletType === "real" && !user.isPartnerDemo) {
    const db = await ensureDatabaseReady();
    const res = await db.execute(
      sql`SELECT COALESCE(SUM(ABS(amount)), 0) AS total
          FROM wallet_transactions
          WHERE user_id = ${user.id}
            AND wallet_id = ${user.wallet.id}
            AND tx_type = 'bet_stake'`
    );
    const totalStaked = roundMoney(parseFloat(String((res.rows[0] as { total?: string })?.total || "0")));
    // 1 XP per TZS 100 wagered on real balance (scaled cleanly)
    const mult = user.wallet.currency === "KES" ? 20 : user.wallet.currency === "UGX" ? 0.7 : 1;
    totalXp = Math.floor((totalStaked * mult) / 100);
  }

  let currentIndex = 0;
  for (let i = 0; i < VIP_TIERS.length; i++) {
    if (totalXp >= VIP_TIERS[i].requiredXp) currentIndex = i;
  }

  const currentTier = VIP_TIERS[currentIndex];
  const nextTier = VIP_TIERS[currentIndex + 1] ?? null;
  const progressPct = nextTier
    ? Math.min(
        100,
        Math.max(
          0,
          Number(
            (
              ((totalXp - currentTier.requiredXp) /
                Math.max(1, nextTier.requiredXp - currentTier.requiredXp)) *
              100
            ).toFixed(2)
          )
        )
      )
    : 100;

  return NextResponse.json({
    authenticated: Boolean(user),
    totalXp,
    currentIndex,
    currentTier,
    nextTier,
    progressPct,
    tiers: VIP_TIERS,
  });
}
