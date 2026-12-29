import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { userProfiles, wallets } from "@/db/schema";
import { getCurrentUser, getUserWithAuthDetails } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";
import { isDemoEmail } from "@/lib/auth/demo";

const switchSchema = z.object({
  currency: z.enum(["TZS", "KES", "UGX"]),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select TZS, KES, or UGX." }, { status: 400 });
  }

  const nextCurrency = parsed.data.currency;
  const walletType = isDemoEmail(user.email) ? "demo" : "real";
  const db = await ensureDatabaseReady();

  const [existingWallet] = await db
    .select()
    .from(wallets)
    .where(
      and(
        eq(wallets.userId, user.id),
        eq(wallets.walletType, walletType),
        eq(wallets.currency, nextCurrency)
      )
    )
    .limit(1);

  if (!existingWallet) {
    await db
      .insert(wallets)
      .values({
        userId: user.id,
        walletType,
        currency: nextCurrency,
        balance: walletType === "demo" ? "500000.00" : "0.00",
      })
      .onConflictDoNothing();
  }

  await db
    .update(userProfiles)
    .set({ currency: nextCurrency, updatedAt: new Date() })
    .where(eq(userProfiles.userId, user.id));

  const refreshed = await getUserWithAuthDetails(user.id);
  return NextResponse.json({ ok: true, user: refreshed });
}
