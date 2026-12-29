import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  consumeWithdrawalEmailOtp,
  findVerifiedSavedDetail,
  getVerifiedSavedDetailById,
  normalizeNamePart,
  touchSavedWithdrawalDetail,
  upsertVerifiedSavedDetail,
} from "@/lib/payments/saved-withdrawal-details";
import {
  getSnippeRuntimeStatus,
  getUserWithdrawals,
  initiateSnippeMobileWithdrawal,
  normalizeEastAfricaMsisdn,
  verifyAndReconcileSnippeWithdrawal,
  type EastAfricaCountryCode,
} from "@/lib/payments/snippe";
import { RegulatoryPaymentLockError } from "@/lib/payments/tanzania-stub";
import {
  getUserWageringStatus,
  WageringRequirementError,
} from "@/lib/wallet/wagering";

const withdrawSchema = z.object({
  phoneNumber: z.string().min(9).max(20).optional(),
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  recipientName: z.string().trim().min(2).max(120).optional(),
  savedDetailId: z.number().int().positive().optional(),
  saveForFuture: z.boolean().optional(),
  verificationCode: z.string().trim().regex(/^\d{6}$/).optional(),
  amount: z.number().positive(),
  network: z
    .enum([
      "mpesa",
      "airtel_money",
      "mixx_by_yas",
      "halopesa",
      "mpesa_ke",
      "airtel_money_ke",
      "mtn_momo_ug",
      "airtel_money_ug",
    ])
    .optional(),
  idempotencyKey: z.string().min(6).max(30).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const status = getSnippeRuntimeStatus();
  let rows = await getUserWithdrawals(user.id, 15);
  let updatedCount = 0;

  if (status.liveReady && rows.length > 0) {
    const activeRows = rows
      .filter((r) => r.status === "pending" || r.status === "processing")
      .slice(0, 3);
    for (const row of activeRows) {
      try {
        const res = await verifyAndReconcileSnippeWithdrawal(row.id, user.id);
        if (res.changed) updatedCount += 1;
      } catch {
        // Non-blocking auto-reconcile
      }
    }
    if (updatedCount > 0) {
      rows = await getUserWithdrawals(user.id, 15);
    }
  }

  const wagering = await getUserWageringStatus(user.id, user.wallet.currency);

  return NextResponse.json({
    updatedCount,
    wagering,
    withdrawals: rows.map((r) => ({
      id: r.id,
      countryCode: r.countryCode,
      channel: r.channel,
      recipientName: r.recipientName,
      phoneNumber: r.phoneNumber,
      amount: parseFloat(r.amount),
      currency: r.currency,
      status: r.status,
      providerReference: r.providerReference,
      failureReason: r.failureReason,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.isPartnerDemo) {
    return NextResponse.json(
      {
        error: "Withdrawals are temporarily unavailable for this account. Please contact 24/7 support.",
        code: "WITHDRAWAL_UNAVAILABLE",
      },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`snippe_wd:${user.id}`, 8, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many withdrawal attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const activeCurrency = (user.wallet.currency || "TZS").toUpperCase();
  const registeredCountry: EastAfricaCountryCode =
    activeCurrency === "KES"
      ? "KE"
      : activeCurrency === "UGX"
      ? "UG"
      : "TZ";
  const countryName =
    registeredCountry === "KE"
      ? "Kenya"
      : registeredCountry === "UG"
      ? "Uganda"
      : "Tanzania";

  const body = await req.json().catch(() => ({}));
  const parsed = withdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: `Enter a valid first name, last name, ${countryName} mobile number, and withdrawal amount.`,
      },
      { status: 400 }
    );
  }

  try {
    let channel = parsed.data.network;
    let firstName = parsed.data.firstName ? normalizeNamePart(parsed.data.firstName) : "";
    let lastName = parsed.data.lastName ? normalizeNamePart(parsed.data.lastName) : "";
    let phoneNumber = parsed.data.phoneNumber || "";
    let matchedSavedId: number | null = null;
    let usedSavedDetail = false;

    // 1. If user picked a saved verified credential pill, skip email OTP completely
    if (parsed.data.savedDetailId) {
      const saved = await getVerifiedSavedDetailById(user.id, parsed.data.savedDetailId);
      if (!saved) {
        return NextResponse.json(
          { error: "Selected saved payment detail was not found." },
          { status: 404 }
        );
      }
      channel = saved.channel as typeof parsed.data.network;
      firstName = saved.firstName;
      lastName = saved.lastName;
      phoneNumber = `+${saved.phoneNumber}`;
      matchedSavedId = saved.id;
      usedSavedDetail = true;
    } else {
      // Fallback split if only legacy recipientName was supplied
      if ((!firstName || !lastName) && parsed.data.recipientName) {
        const parts = normalizeNamePart(parsed.data.recipientName).split(" ");
        firstName = firstName || parts[0] || "";
        lastName = lastName || parts.slice(1).join(" ") || parts[0] || "";
      }
      if (!firstName || !lastName || !phoneNumber) {
        return NextResponse.json(
          { error: `Enter your first name, last name, and ${countryName} mobile number.` },
          { status: 400 }
        );
      }

      const checkedPhone = normalizeEastAfricaMsisdn(phoneNumber, registeredCountry);
      if (!checkedPhone.valid) {
        return NextResponse.json(
          { error: checkedPhone.error || `Enter a valid ${countryName} mobile number.` },
          { status: 400 }
        );
      }
      const effectiveChannel = channel || checkedPhone.network || "mpesa";
      channel = effectiveChannel;
      phoneNumber = `+${checkedPhone.msisdn}`;

      // 2. Auto-match manually typed details against already-verified saved details -> skip OTP!
      const existingVerified = await findVerifiedSavedDetail({
        userId: user.id,
        channel: effectiveChannel,
        phoneNumber: checkedPhone.msisdn,
        firstName,
        lastName,
      });
      if (existingVerified) {
        matchedSavedId = existingVerified.id;
        usedSavedDetail = true;
      } else {
        // 3. New or changed details require 6-digit email verification code!
        if (!parsed.data.verificationCode) {
          return NextResponse.json(
            {
              error: "Verify these withdrawal details with the code sent to your email.",
              code: "OTP_REQUIRED",
            },
            { status: 409 }
          );
        }
        const otpRes = await consumeWithdrawalEmailOtp({
          userId: user.id,
          channel: effectiveChannel,
          phoneNumber: checkedPhone.msisdn,
          firstName,
          lastName,
          code: parsed.data.verificationCode,
        });
        if (!otpRes.ok) {
          return NextResponse.json(
            { error: otpRes.error || "Invalid verification code." },
            { status: otpRes.status || 400 }
          );
        }
      }
    }

    const fullRecipientName = `${firstName} ${lastName}`.trim();
    const result = await initiateSnippeMobileWithdrawal({
      userId: user.id,
      country: registeredCountry,
      phoneNumber,
      recipientName: fullRecipientName,
      amountLocal: parsed.data.amount,
      preferredNetwork: channel,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    // Save/touch verified credential AFTER withdrawal request succeeds
    if (matchedSavedId) {
      await touchSavedWithdrawalDetail(user.id, matchedSavedId).catch(() => {});
    } else if (parsed.data.saveForFuture !== false && channel) {
      await upsertVerifiedSavedDetail({
        userId: user.id,
        countryCode: registeredCountry,
        channel,
        firstName,
        lastName,
        phoneNumber,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      usedSavedDetail,
      withdrawal: result,
    });
  } catch (err) {
    if (err instanceof WageringRequirementError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          wagering: err.wagering,
        },
        { status: err.statusCode }
      );
    }
    if (err instanceof RegulatoryPaymentLockError) {
      return NextResponse.json(
        { error: err.message, code: "PAYMENTS_DISABLED" },
        { status: err.statusCode }
      );
    }
    const msg = err instanceof Error ? err.message : "Could not process withdrawal.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
