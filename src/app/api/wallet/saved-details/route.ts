import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit, verifySameOrigin } from "@/lib/auth/rate-limit";
import {
  isEmailProviderConfigured,
  sendWithdrawalVerificationEmail,
} from "@/lib/email/mailer";
import {
  createWithdrawalEmailOtp,
  deleteSavedWithdrawalDetail,
  listSavedWithdrawalDetails,
  normalizeNamePart,
} from "@/lib/payments/saved-withdrawal-details";
import {
  normalizeEastAfricaMsisdn,
  type EastAfricaCountryCode,
} from "@/lib/payments/snippe";

const sendOtpSchema = z.object({
  action: z.literal("send_otp"),
  channel: z.enum([
    "mpesa",
    "airtel_money",
    "mixx_by_yas",
    "halopesa",
    "mpesa_ke",
    "airtel_money_ke",
    "mtn_momo_ug",
    "airtel_money_ug",
  ]),
  firstName: z.string().trim().min(2, "Enter your first name.").max(60),
  lastName: z.string().trim().min(2, "Enter your last name.").max(60),
  phoneNumber: z.string().trim().min(9).max(20),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.isPartnerDemo) {
    return NextResponse.json({ details: [] });
  }
  const url = new URL(req.url);
  const channel = url.searchParams.get("channel") || undefined;
  const details = await listSavedWithdrawalDetails(user.id, channel);
  return NextResponse.json({ details });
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

  const rl = checkRateLimit(`wd_otp:${user.id}`, 6, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many code requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = sendOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid withdrawal details." },
      { status: 400 }
    );
  }

  const activeCurrency = (user.wallet.currency || "TZS").toUpperCase();
  const country: EastAfricaCountryCode =
    activeCurrency === "KES" ? "KE" : activeCurrency === "UGX" ? "UG" : "TZ";
  const checkedPhone = normalizeEastAfricaMsisdn(parsed.data.phoneNumber, country);
  if (!checkedPhone.valid) {
    return NextResponse.json(
      { error: checkedPhone.error || "Enter a valid mobile number." },
      { status: 400 }
    );
  }

  const isLiveMode = process.env.PLATFORM_MODE === "live";
  const emailConfigured = isEmailProviderConfigured();
  if (isLiveMode && !emailConfigured) {
    return NextResponse.json(
      {
        error:
          "Email verification service is temporarily unavailable. Please contact 24/7 support.",
        code: "EMAIL_PROVIDER_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const code = await createWithdrawalEmailOtp({
    userId: user.id,
    channel: parsed.data.channel,
    phoneNumber: checkedPhone.msisdn,
    firstName: normalizeNamePart(parsed.data.firstName),
    lastName: normalizeNamePart(parsed.data.lastName),
  });

  let demoCode: string | undefined;
  if (emailConfigured) {
    const mailRes = await sendWithdrawalVerificationEmail(user.email, code);
    if (!mailRes.sent && isLiveMode) {
      return NextResponse.json(
        {
          error:
            mailRes.error ||
            "Could not send verification email right now. Please try again shortly.",
        },
        { status: 502 }
      );
    }
    if (!mailRes.sent && !isLiveMode) {
      demoCode = code;
    }
  } else {
    demoCode = code;
  }

  return NextResponse.json({
    ok: true,
    email: user.email,
    cooldownSeconds: 60,
    message: `Verification code sent to ${user.email}.`,
    demoCode,
  });
}

export async function DELETE(req: Request) {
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

  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid saved detail ID." }, { status: 400 });
  }

  const res = await deleteSavedWithdrawalDetail(user.id, id);
  if (!res.deleted) {
    return NextResponse.json(
      { error: res.error || "Could not delete payment detail." },
      { status: res.status || 400 }
    );
  }

  const channel = url.searchParams.get("channel") || undefined;
  const details = await listSavedWithdrawalDetails(user.id, channel);
  return NextResponse.json({ ok: true, details });
}
