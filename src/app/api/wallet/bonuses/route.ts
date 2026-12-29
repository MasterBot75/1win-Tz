import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { wallets, walletTransactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { formatMoney, roundMoney } from "@/lib/utils";

const RAKEBACK_RATE = 0.005; // 0.5% turnover rakeback on real settled/casino stakes

function getNextMondayEatIso(): string {
  // Weekly Cashback resets every Monday at 00:00 EAT (UTC+3)
  const now = new Date();
  const eatMs = now.getTime() + 3 * 3600 * 1000;
  const eatDate = new Date(eatMs);
  const day = eatDate.getUTCDay(); // 0=Sun, 1=Mon, ...
  const daysUntilNextMon = day === 0 ? 1 : 8 - day;
  const targetEatMidnightUtc = Date.UTC(
    eatDate.getUTCFullYear(),
    eatDate.getUTCMonth(),
    eatDate.getUTCDate() + daysUntilNextMon,
    0,
    0,
    0
  );
  return new Date(targetEatMidnightUtc - 3 * 3600 * 1000).toISOString();
}

async function computeRakebackState(db: AppDatabase, userId: number, walletId: number, isDemo: boolean) {
  if (isDemo) {
    return { totalStaked: 0, earned: 0, claimed: 0, claimable: 0 };
  }
  const [stakedRes, claimedRes] = await Promise.all([
    db.execute(
      sql`SELECT COALESCE(SUM(ABS(amount)), 0) AS total
          FROM wallet_transactions
          WHERE user_id = ${userId}
            AND wallet_id = ${walletId}
            AND tx_type = 'bet_stake'`
    ),
    db.execute(
      sql`SELECT COALESCE(SUM(ABS(amount)), 0) AS total
          FROM wallet_transactions
          WHERE user_id = ${userId}
            AND wallet_id = ${walletId}
            AND tx_type = 'bonus_credit'
            AND reference_type = 'rakeback'`
    ),
  ]);
  const totalStaked = roundMoney(parseFloat(String((stakedRes.rows[0] as { total?: string })?.total || "0")));
  const earned = roundMoney(totalStaked * RAKEBACK_RATE);
  const claimed = roundMoney(parseFloat(String((claimedRes.rows[0] as { total?: string })?.total || "0")));
  const claimable = roundMoney(Math.max(0, earned - claimed));
  return { totalStaked, earned, claimed, claimable };
}

export async function GET() {
  const user = await getCurrentUser();
  const nextCashbackAt = getNextMondayEatIso();
  if (!user) {
    return NextResponse.json({
      authenticated: false,
      currency: "TZS",
      rakeback: { totalStaked: 0, earned: 0, claimed: 0, claimable: 0, ratePercent: RAKEBACK_RATE * 100 },
      nextCashbackAt,
    });
  }

  const db = await ensureDatabaseReady();
  const isDemo = user.wallet.walletType === "demo" || Boolean(user.isPartnerDemo);
  const rakeback = await computeRakebackState(db, user.id, user.wallet.id, isDemo);

  return NextResponse.json({
    authenticated: true,
    currency: user.wallet.currency || "TZS",
    rakeback: { ...rakeback, ratePercent: RAKEBACK_RATE * 100 },
    nextCashbackAt,
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in to claim rakeback." }, { status: 401 });
  }
  if (user.wallet.walletType === "demo" || user.isPartnerDemo) {
    return NextResponse.json({ error: "No claimable rakeback available yet." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const res = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const lockedRes = await dbTx.execute(
      sql`SELECT id, balance, currency FROM wallets WHERE id = ${user.wallet.id} AND user_id = ${user.id} FOR UPDATE`
    );
    const w = lockedRes.rows[0] as { id: number; balance: string; currency: string } | undefined;
    if (!w) throw new Error("WALLET_NOT_FOUND");

    const rb = await computeRakebackState(dbTx, user.id, w.id, false);
    if (rb.claimable < 10) {
      return { claimed: false, amount: 0, currency: w.currency, balanceAfter: parseFloat(w.balance) };
    }

    const before = roundMoney(parseFloat(w.balance));
    const after = roundMoney(before + rb.claimable);
    const now = new Date();
    const idem = `rakeback_${user.id}_${w.id}_${Math.floor(Date.now() / 5000)}`;

    await dbTx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: now })
      .where(and(eq(wallets.id, w.id), eq(wallets.userId, user.id)));

    await dbTx.insert(walletTransactions).values({
      walletId: w.id,
      userId: user.id,
      txType: "bonus_credit",
      amount: rb.claimable.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "rakeback",
      referenceId: idem,
      idempotencyKey: idem,
      description: `Rakeback bonus claimed (${RAKEBACK_RATE * 100}%)`,
      metadata: { totalStaked: rb.totalStaked, earned: rb.earned },
    });

    return { claimed: true, amount: rb.claimable, currency: w.currency, balanceAfter: after };
  }).catch(() => null);

  if (!res) {
    return NextResponse.json({ error: "Could not claim rakeback right now." }, { status: 500 });
  }
  if (!res.claimed) {
    return NextResponse.json(
      { error: "Keep playing to accumulate at least 10 in claimable rakeback." },
      { status: 400 }
    );
  }
  return NextResponse.json({
    ok: true,
    ...res,
    message: `${formatMoney(res.amount, res.currency)} rakeback credited to your balance!`,
  });
}
