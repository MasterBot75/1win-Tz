import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import {
  bonusVoucherClaims,
  bonusVouchers,
  wallets,
  walletTransactions,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";
import { formatMoney, roundMoney } from "@/lib/utils";

const redeemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Enter a valid bonus code.")
    .max(32, "Bonus code is too long."),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in to activate a bonus code." }, { status: 401 });
  }

  const rl = checkRateLimit(`bonus_redeem:${user.id}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many activation attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = redeemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Enter a valid bonus code." },
      { status: 400 }
    );
  }

  const normalizedCode = parsed.data.code.trim().toUpperCase();
  const db = await ensureDatabaseReady();

  try {
    const result = await db.transaction(async (tx) => {
      const dbTx = tx as unknown as AppDatabase;

      // Lock voucher row FOR UPDATE to prevent race-condition over-claiming
      const voucherRes = await dbTx.execute(
        sql`SELECT id, code, affiliate_id, amount, currency, max_claims, claims_count, status, expires_at
            FROM bonus_vouchers
            WHERE UPPER(code) = ${normalizedCode}
            FOR UPDATE`
      );
      const v = voucherRes.rows[0] as
        | {
            id: number;
            code: string;
            affiliate_id: number | null;
            amount: string;
            currency: string;
            max_claims: number;
            claims_count: number;
            status: string;
            expires_at: string | Date | null;
          }
        | undefined;

      if (!v) {
        throw new Error("NOT_FOUND");
      }
      if (v.status === "disabled") {
        throw new Error("DISABLED");
      }
      if (v.expires_at && new Date(v.expires_at).getTime() < Date.now()) {
        await dbTx
          .update(bonusVouchers)
          .set({ status: "expired", updatedAt: new Date() })
          .where(eq(bonusVouchers.id, v.id));
        throw new Error("EXPIRED");
      }
      if (v.status === "exhausted" || Number(v.claims_count) >= Number(v.max_claims)) {
        throw new Error("EXHAUSTED");
      }

      // Check duplicate claim by this player
      const [alreadyClaimed] = await dbTx
        .select({ id: bonusVoucherClaims.id })
        .from(bonusVoucherClaims)
        .where(
          and(
            eq(bonusVoucherClaims.voucherId, v.id),
            eq(bonusVoucherClaims.userId, user.id)
          )
        )
        .limit(1);
      if (alreadyClaimed) {
        throw new Error("ALREADY_CLAIMED");
      }

      // Locate or create player's wallet in the voucher's currency
      const targetCurrency = (v.currency || "TZS").toUpperCase();
      const targetWalletType = user.wallet.walletType === "demo" ? "demo" : "real";

      let [wallet] = await dbTx
        .select()
        .from(wallets)
        .where(
          and(
            eq(wallets.userId, user.id),
            eq(wallets.walletType, targetWalletType),
            eq(wallets.currency, targetCurrency)
          )
        )
        .limit(1);

      if (!wallet) {
        const [createdWallet] = await dbTx
          .insert(wallets)
          .values({
            userId: user.id,
            walletType: targetWalletType,
            currency: targetCurrency,
            balance: "0.00",
          })
          .returning();
        wallet = createdWallet;
      }

      const lockedWalletRes = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${wallet.id} FOR UPDATE`
      );
      const lockedW = lockedWalletRes.rows[0] as { id: number; balance: string };
      const creditAmount = roundMoney(parseFloat(v.amount));
      const before = roundMoney(parseFloat(lockedW.balance));
      const after = roundMoney(before + creditAmount);
      const now = new Date();

      await dbTx
        .update(wallets)
        .set({ balance: after.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, lockedW.id));

      await dbTx.insert(walletTransactions).values({
        walletId: lockedW.id,
        userId: user.id,
        txType: "bonus_credit",
        amount: creditAmount.toFixed(2),
        balanceBefore: before.toFixed(2),
        balanceAfter: after.toFixed(2),
        referenceType: "bonus_voucher",
        referenceId: v.code,
        idempotencyKey: `voucher_claim_${v.id}_${user.id}`,
        description: `Bonus code activated · ${v.code}`,
        metadata: {
          voucherId: v.id,
          code: v.code,
          affiliateId: v.affiliate_id,
        },
      });

      await dbTx.insert(bonusVoucherClaims).values({
        voucherId: v.id,
        userId: user.id,
        walletId: lockedW.id,
        amountCredited: creditAmount.toFixed(2),
        currency: targetCurrency,
        claimedAt: now,
      });

      const nextClaims = Number(v.claims_count) + 1;
      const nextStatus = nextClaims >= Number(v.max_claims) ? "exhausted" : "active";
      await dbTx
        .update(bonusVouchers)
        .set({ claimsCount: nextClaims, status: nextStatus, updatedAt: now })
        .where(eq(bonusVouchers.id, v.id));

      return {
        code: v.code,
        amount: creditAmount,
        currency: targetCurrency,
        balanceAfter: after,
      };
    });

    return NextResponse.json({
      ok: true,
      ...result,
      message: `${formatMoney(result.amount, result.currency)} credited to your account! Wager 1× before withdrawing.`,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Bonus code not found. Please check and try again." }, { status: 404 });
    }
    if (code === "DISABLED") {
      return NextResponse.json({ error: "This bonus code is no longer active." }, { status: 400 });
    }
    if (code === "EXPIRED") {
      return NextResponse.json({ error: "This bonus code has expired." }, { status: 400 });
    }
    if (code === "EXHAUSTED") {
      return NextResponse.json({ error: "This bonus code has reached its maximum number of players." }, { status: 400 });
    }
    if (code === "ALREADY_CLAIMED") {
      return NextResponse.json({ error: "You have already activated this bonus code." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not activate bonus code right now." }, { status: 500 });
  }
}
