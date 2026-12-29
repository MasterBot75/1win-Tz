import crypto from "crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import { auditLogs, managerNotifications, paymentIntents, users, wallets, walletTransactions, withdrawals } from "@/db/schema";
import { RegulatoryPaymentLockError } from "./tanzania-stub";
import { recordAffiliateDepositAndCpa } from "@/lib/affiliates/service";
import { isDemoEmail } from "@/lib/auth/demo";
import {
  getWalletWageringStatusTx,
  WageringRequirementError,
} from "@/lib/wallet/wagering";
import { roundMoney } from "@/lib/utils";

/**
 * Snippe East Africa Payment Gateway Adapter (Tanzania, Kenya & Uganda)
 * - Tanzania (TZ / TZS): Direct Mobile Money USSD Push via POST https://api.snippe.sh/v1/payments
 *   (Vodacom M-Pesa, Airtel Money, Mixx by Yas / Tigo, HaloPesa)
 * - Kenya (KE / KES) & Uganda (UG / UGX): Snippe Hosted Checkout Sessions via POST https://api.snippe.sh/api/v1/sessions
 *   (Safaricom M-Pesa Kenya, Airtel Money Kenya, MTN MoMo Uganda, Airtel Money Uganda & Cards)
 *
 * All wallet credits are reconciled idempotently inside PostgreSQL transactions
 * (`SELECT ... FOR UPDATE` + unique wallet_transactions idempotency keys).
 */

export type EastAfricaCountryCode = "TZ" | "KE" | "UG";

export type SnippeMobileNetwork =
  | "mpesa"
  | "airtel_money"
  | "mixx_by_yas"
  | "halopesa"
  | "mpesa_ke"
  | "airtel_money_ke"
  | "mtn_momo_ug"
  | "airtel_money_ug";

export const SNIPPE_MIN_DEPOSIT_TZS = 1_000;
export const SNIPPE_MAX_DEPOSIT_TZS = 3_000_000;
export const SNIPPE_MIN_WITHDRAW_TZS = 5_000;
export const SNIPPE_MAX_WITHDRAW_TZS = 3_000_000;
const WEBHOOK_TOLERANCE_SECONDS = 300; // 5-minute replay-attack window

// Approximate display conversion rates for KES / UGX UI helper (Snippe settles in TZS)
export const EAST_AFRICA_COUNTRIES: Array<{
  code: EastAfricaCountryCode;
  name: string;
  dialCode: string;
  localCurrency: "TZS" | "KES" | "UGX";
  approxPerTzs: number;
  flow: "direct_ussd" | "hosted_checkout";
  placeholder: string;
  networks: Array<{
    code: SnippeMobileNetwork;
    name: string;
    short: string;
    prefixes: string;
    badgeColor: string;
  }>;
}> = [
  {
    code: "TZ",
    name: "Tanzania",
    dialCode: "+255",
    localCurrency: "TZS",
    approxPerTzs: 1,
    flow: "direct_ussd",
    placeholder: "0754 123 456 or +255 754 123 456",
    networks: [
      { code: "mpesa", name: "Vodacom M-Pesa", short: "M-Pesa TZ", prefixes: "074, 075, 076", badgeColor: "#E60000" },
      { code: "airtel_money", name: "Airtel Money", short: "Airtel TZ", prefixes: "068, 069, 078, 079", badgeColor: "#ED1C24" },
      { code: "mixx_by_yas", name: "Mixx by Yas (Tigo)", short: "Mixx / Tigo", prefixes: "065, 067, 071, 077", badgeColor: "#0066CC" },
      { code: "halopesa", name: "HaloPesa", short: "HaloPesa", prefixes: "061, 062", badgeColor: "#FF6600" },
    ],
  },
  {
    code: "KE",
    name: "Kenya",
    dialCode: "+254",
    localCurrency: "KES",
    approxPerTzs: 0.05,
    flow: "hosted_checkout",
    placeholder: "0712 345 678 or +254 712 345 678",
    networks: [
      { code: "mpesa_ke", name: "Safaricom M-Pesa Kenya", short: "M-Pesa KE", prefixes: "070-072, 074, 079, 011", badgeColor: "#16A34A" },
      { code: "airtel_money_ke", name: "Airtel Money Kenya", short: "Airtel KE", prefixes: "073, 075, 078, 010", badgeColor: "#ED1C24" },
    ],
  },
  {
    code: "UG",
    name: "Uganda",
    dialCode: "+256",
    localCurrency: "UGX",
    approxPerTzs: 1.42,
    flow: "hosted_checkout",
    placeholder: "0772 123 456 or +256 772 123 456",
    networks: [
      { code: "mtn_momo_ug", name: "MTN MoMo Uganda", short: "MTN MoMo", prefixes: "077, 078, 076, 039", badgeColor: "#EAB308" },
      { code: "airtel_money_ug", name: "Airtel Money Uganda", short: "Airtel UG", prefixes: "070, 074, 075", badgeColor: "#ED1C24" },
    ],
  },
];

export const SNIPPE_TANZANIA_NETWORKS = EAST_AFRICA_COUNTRIES[0].networks;

export interface SnippeRuntimeStatus {
  provider: "snippe";
  baseUrl: string;
  platformMode: string;
  realMoneyEnabled: boolean;
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrl: string | null;
  gbtLicenseApproved: boolean;
  snippeGamblingApproved: boolean;
  liveReady: boolean;
  lockReason: string | null;
  supportedCountries: typeof EAST_AFRICA_COUNTRIES;
  supportedNetworks: typeof SNIPPE_TANZANIA_NETWORKS;
}

export function getConfiguredSnippeWebhookUrl(): string | null {
  const explicit = process.env.SNIPPE_WEBHOOK_URL?.trim();
  if (explicit && explicit.startsWith("https://")) {
    return explicit;
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl && appUrl.startsWith("https://")) {
    return `${appUrl.replace(/\/$/, "")}/api/webhooks/snippe`;
  }
  return null;
}

export function getSnippeRuntimeStatus(): SnippeRuntimeStatus {
  const baseUrl = process.env.SNIPPE_BASE_URL?.trim() || "https://api.snippe.sh";
  const platformMode = process.env.PLATFORM_MODE?.trim() || "demo";
  const realMoneyEnabled = process.env.REAL_MONEY_ENABLED === "true";
  const apiKeyConfigured = Boolean(process.env.SNIPPE_API_KEY?.trim());
  const webhookSecretConfigured = Boolean(process.env.SNIPPE_WEBHOOK_SECRET?.trim());
  const webhookUrl = getConfiguredSnippeWebhookUrl();
  const gbtLicenseApproved = process.env.GBT_LICENSE_APPROVED === "true";
  const snippeGamblingApproved = process.env.SNIPPE_GAMBLING_APPROVED === "true";

  let lockReason: string | null = null;
  if (!realMoneyEnabled) {
    lockReason =
      "Real payments are disabled (REAL_MONEY_ENABLED=false). Enable REAL_MONEY_ENABLED=true in server environment to process Snippe deposits.";
  } else if (!apiKeyConfigured) {
    lockReason = "SNIPPE_API_KEY is not configured in server environment variables.";
  }

  return {
    provider: "snippe",
    baseUrl,
    platformMode,
    realMoneyEnabled,
    apiKeyConfigured,
    webhookSecretConfigured,
    webhookUrl,
    gbtLicenseApproved,
    snippeGamblingApproved,
    liveReady: lockReason === null,
    lockReason,
    supportedCountries: EAST_AFRICA_COUNTRIES,
    supportedNetworks: SNIPPE_TANZANIA_NETWORKS,
  };
}

export function assertSnippeLiveAllowed(): SnippeRuntimeStatus {
  const status = getSnippeRuntimeStatus();
  if (!status.liveReady) {
    throw new RegulatoryPaymentLockError(status.lockReason || undefined);
  }
  return status;
}

/**
 * Normalizes a Tanzania (+255), Kenya (+254), or Uganda (+256) mobile number to Snippe's
 * international digits-only format without '+' and auto-detects the mobile money network.
 */
export function normalizeEastAfricaMsisdn(
  input: string,
  country: EastAfricaCountryCode = "TZ"
): {
  valid: boolean;
  country: EastAfricaCountryCode;
  msisdn: string;
  network: SnippeMobileNetwork | null;
  error?: string;
} {
  const digits = input.replace(/[^0-9]/g, "");
  let normalized = digits;

  const dial = country === "KE" ? "254" : country === "UG" ? "256" : "255";

  if (normalized.startsWith("0") && normalized.length === 10) {
    normalized = `${dial}${normalized.slice(1)}`;
  } else if (normalized.length === 9 && /^[1367]/.test(normalized)) {
    normalized = `${dial}${normalized}`;
  }

  if (country === "TZ") {
    if (!/^255[67][0-9]{8}$/.test(normalized)) {
      return {
        valid: false,
        country,
        msisdn: normalized,
        network: null,
        error: "Enter a valid Tanzania number (e.g. 0754 123 456 or +255 754 123 456).",
      };
    }
    const prefix = normalized.slice(3, 5);
    let network: SnippeMobileNetwork = "mpesa";
    if (["74", "75", "76"].includes(prefix)) network = "mpesa";
    else if (["68", "69", "78", "79"].includes(prefix)) network = "airtel_money";
    else if (["65", "67", "71", "77"].includes(prefix)) network = "mixx_by_yas";
    else if (["61", "62"].includes(prefix)) network = "halopesa";
    return { valid: true, country, msisdn: normalized, network };
  }

  if (country === "KE") {
    if (!/^254[17][0-9]{8}$/.test(normalized)) {
      return {
        valid: false,
        country,
        msisdn: normalized,
        network: null,
        error: "Enter a valid Kenya number (e.g. 0712 345 678 or +254 712 345 678).",
      };
    }
    const prefix = normalized.slice(3, 5);
    const network: SnippeMobileNetwork = ["73", "75", "78", "10"].includes(prefix)
      ? "airtel_money_ke"
      : "mpesa_ke";
    return { valid: true, country, msisdn: normalized, network };
  }

  // Uganda (UG)
  if (!/^256[37][0-9]{8}$/.test(normalized)) {
    return {
      valid: false,
      country,
      msisdn: normalized,
      network: null,
      error: "Enter a valid Uganda number (e.g. 0772 123 456 or +256 772 123 456).",
    };
  }
  const prefix = normalized.slice(3, 5);
  const network: SnippeMobileNetwork = ["70", "74", "75"].includes(prefix)
    ? "airtel_money_ug"
    : "mtn_momo_ug";
  return { valid: true, country, msisdn: normalized, network };
}

/** Backwards-compatible helper for Tanzania MSISDN normalization */
export function normalizeTanzaniaMsisdn(input: string) {
  const r = normalizeEastAfricaMsisdn(input, "TZ");
  return {
    valid: r.valid,
    msisdn: r.msisdn,
    network: r.network,
    ...(r.error ? { error: r.error } : {}),
  };
}

/**
 * Verifies Snippe's cryptographic HMAC-SHA256 webhook signature:
 *   X-Webhook-Signature = hex(HMAC-SHA256(signing_key, "{X-Webhook-Timestamp}.{rawBody}"))
 * Rejects stale timestamps (> 5 minutes) to prevent replay attacks.
 */
export function verifySnippeWebhookSignature(params: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  secret: string;
  nowUnixSeconds?: number;
}): { valid: boolean; reason?: string } {
  const { rawBody, timestamp, signature, secret } = params;
  if (!secret?.trim()) {
    return { valid: false, reason: "Webhook signing secret is not configured." };
  }
  if (!timestamp || !signature) {
    return { valid: false, reason: "Missing X-Webhook-Timestamp or X-Webhook-Signature header." };
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { valid: false, reason: "Invalid X-Webhook-Timestamp header." };
  }

  const nowSec = params.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > WEBHOOK_TOLERANCE_SECONDS) {
    return { valid: false, reason: "Webhook timestamp outside 5-minute replay tolerance window." };
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedHex = crypto
    .createHmac("sha256", secret.trim())
    .update(signedPayload, "utf8")
    .digest("hex");

  const providedHex = signature.trim().toLowerCase().replace(/^sha256=/, "");
  if (providedHex.length !== expectedHex.length) {
    return { valid: false, reason: "Invalid webhook signature." };
  }

  try {
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(providedHex, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "Webhook signature mismatch." };
    }
  } catch {
    return { valid: false, reason: "Malformed hex webhook signature." };
  }

  return { valid: true };
}

export interface SnippeDepositRequest {
  userId: number;
  country?: EastAfricaCountryCode;
  phoneNumber: string;
  amountTzs: number;
  preferredNetwork?: SnippeMobileNetwork;
  idempotencyKey?: string;
}

export interface SnippeDepositResponse {
  intentId: number;
  idempotencyKey: string;
  providerReference: string | null;
  status: string;
  country: EastAfricaCountryCode;
  flow: "direct_ussd" | "hosted_checkout";
  checkoutUrl?: string | null;
  amount: number;
  currency: "TZS";
  phoneNumber: string;
  network: SnippeMobileNetwork;
  message: string;
}

/**
 * Initiates a live Snippe deposit:
 *  - Tanzania (TZ): Direct Mobile Money USSD Push via POST https://api.snippe.sh/v1/payments
 *  - Kenya (KE) & Uganda (UG): Hosted Checkout Session via POST https://api.snippe.sh/api/v1/sessions
 */
export async function initiateSnippeMobileDeposit(
  req: SnippeDepositRequest
): Promise<SnippeDepositResponse> {
  const status = assertSnippeLiveAllowed();
  const country: EastAfricaCountryCode = req.country || "TZ";

  const amount = roundMoney(req.amountTzs);
  if (!Number.isFinite(amount) || amount < SNIPPE_MIN_DEPOSIT_TZS || amount > SNIPPE_MAX_DEPOSIT_TZS) {
    throw new Error(
      `Deposit amount must be between TZS ${SNIPPE_MIN_DEPOSIT_TZS.toLocaleString()} and TZS ${SNIPPE_MAX_DEPOSIT_TZS.toLocaleString()}.`
    );
  }

  const parsedPhone = normalizeEastAfricaMsisdn(req.phoneNumber, country);
  if (!parsedPhone.valid || !parsedPhone.network) {
    throw new Error(parsedPhone.error || "Invalid East African phone number.");
  }

  const db = await ensureDatabaseReady();
  const [userRow] = await db.select().from(users).where(eq(users.id, req.userId)).limit(1);
  if (!userRow || userRow.status !== "active") {
    throw new Error("Active user account is required.");
  }
  if (userRow.isPartnerDemo) {
    throw new Error("Deposits are disabled for partner demo accounts. Contact your manager to recharge.");
  }

  const preferredWalletType = isDemoEmail(userRow.email) ? "demo" : "real";
  const targetCurrency = country === "KE" ? "KES" : country === "UG" ? "UGX" : "TZS";

  let [walletRow] = await db
    .select()
    .from(wallets)
    .where(
      and(
        eq(wallets.userId, req.userId),
        eq(wallets.walletType, preferredWalletType),
        eq(wallets.currency, targetCurrency)
      )
    )
    .limit(1);

  if (!walletRow) {
    const [created] = await db
      .insert(wallets)
      .values({
        userId: req.userId,
        walletType: preferredWalletType,
        currency: targetCurrency,
        balance: preferredWalletType === "demo" ? "500000.00" : "0.00",
      })
      .returning();
    walletRow = created;
  }

  // Snippe enforces Idempotency-Key max 30 characters
  const rawKey = req.idempotencyKey?.trim() || `1wtz-${req.userId}-${crypto.randomBytes(6).toString("hex")}`;
  const idempotencyKey = rawKey.slice(0, 30);

  const [existingIntent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existingIntent) {
    const meta = (existingIntent.metadata || {}) as Record<string, string>;
    return {
      intentId: existingIntent.id,
      idempotencyKey: existingIntent.idempotencyKey,
      providerReference: existingIntent.providerReference,
      status: existingIntent.status,
      country: (meta.country as EastAfricaCountryCode) || country,
      flow: (meta.flow as "direct_ussd" | "hosted_checkout") || "direct_ussd",
      checkoutUrl: meta.checkoutUrl || null,
      amount: parseFloat(existingIntent.amount),
      currency: "TZS",
      phoneNumber: existingIntent.phoneNumber,
      network: existingIntent.channel as SnippeMobileNetwork,
      message: "Existing Snippe deposit request returned.",
    };
  }

  const channel = req.preferredNetwork || parsedPhone.network;
  const flow: "direct_ussd" | "hosted_checkout" =
    country === "TZ" ? "direct_ussd" : "hosted_checkout";

  const [intentRow] = await db
    .insert(paymentIntents)
    .values({
      userId: req.userId,
      walletId: walletRow.id,
      provider: "snippe",
      channel,
      phoneNumber: parsedPhone.msisdn,
      amount: amount.toFixed(2),
      currency: "TZS",
      idempotencyKey,
      status: "pending",
      isDemo: false,
      metadata: {
        country,
        flow,
        username: userRow.username,
        detectedNetwork: parsedPhone.network,
      },
    })
    .returning();

  const apiKey = process.env.SNIPPE_API_KEY!.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:3000";
  const webhookUrl = getConfiguredSnippeWebhookUrl() || undefined;

  const nameParts = (userRow.username || "1WIN Player").split(/[\s._-]+/);
  const firstname = nameParts[0] || "1WIN";
  const lastname = nameParts[1] || "Player";

  if (flow === "direct_ussd") {
    // Tanzania direct Mobile Money USSD push via POST /v1/payments
    const snippePayload: Record<string, unknown> = {
      payment_type: "mobile",
      details: {
        amount: Math.round(amount),
        currency: "TZS",
      },
      phone_number: parsedPhone.msisdn,
      customer: {
        firstname,
        lastname,
        email: userRow.email,
      },
      metadata: {
        intent_id: String(intentRow.id),
        user_id: String(req.userId),
        country: "TZ",
        idempotency_key: idempotencyKey,
      },
    };
    if (webhookUrl) snippePayload.webhook_url = webhookUrl;

    const res = await fetch(`${status.baseUrl.replace(/\/$/, "")}/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(snippePayload),
      cache: "no-store",
    });

    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      data?: { id?: string; reference?: string; external_reference?: string };
    };

    if (!res.ok) {
      const reason = body.message || `Snippe API error (HTTP ${res.status})`;
      await db
        .update(paymentIntents)
        .set({ status: "failed", failureReason: reason, updatedAt: new Date() })
        .where(eq(paymentIntents.id, intentRow.id));
      throw new Error(reason);
    }

    const providerRef = body.data?.reference || body.data?.id || null;
    const externalRef = body.data?.external_reference || null;

    await db
      .update(paymentIntents)
      .set({
        providerReference: providerRef,
        externalReference: externalRef,
        updatedAt: new Date(),
      })
      .where(eq(paymentIntents.id, intentRow.id));

    await db.insert(auditLogs).values({
      userId: req.userId,
      action: "payment.snippe_initiated",
      entityType: "payment_intent",
      entityId: String(intentRow.id),
      details: {
        provider: "snippe",
        country: "TZ",
        flow,
        channel,
        phoneNumber: parsedPhone.msisdn,
        amount,
        providerReference: providerRef,
      },
    });

    return {
      intentId: intentRow.id,
      idempotencyKey,
      providerReference: providerRef,
      status: "pending",
      country: "TZ",
      flow,
      checkoutUrl: null,
      amount,
      currency: "TZS",
      phoneNumber: parsedPhone.msisdn,
      network: channel,
      message:
        "Deposit prompt sent to your phone. Enter your Mobile Money PIN, then click Check Deposit Status.",
    };
  }

  // Kenya (KE) & Uganda (UG): Snippe Hosted Checkout Session via POST /api/v1/sessions
  const displayCurrency = country === "KE" ? "KES" : "UGX";
  const sessionPayload: Record<string, unknown> = {
    amount: Math.round(amount),
    currency: "TZS",
    display_currency: displayCurrency,
    allowed_methods: ["mobile_money", "card"],
    customer: {
      name: `${firstname} ${lastname}`,
      email: userRow.email,
      phone: parsedPhone.msisdn,
    },
    description: `1WIN TZ Deposit (${country === "KE" ? "Kenya" : "Uganda"} · ${channel})`,
    redirect_url: `${appUrl.replace(/\/$/, "")}/profile`,
    metadata: {
      intent_id: String(intentRow.id),
      user_id: String(req.userId),
      country,
      channel,
      idempotency_key: idempotencyKey,
    },
  };
  if (webhookUrl) sessionPayload.webhook_url = webhookUrl;

  const res = await fetch(`${status.baseUrl.replace(/\/$/, "")}/api/v1/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(sessionPayload),
    cache: "no-store",
  });

  const body = (await res.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: {
      id?: string;
      reference?: string;
      checkout_url?: string;
      payment_link_url?: string;
    };
  };

  if (!res.ok) {
    const reason = body.message || `Snippe Session API error (HTTP ${res.status})`;
    await db
      .update(paymentIntents)
      .set({ status: "failed", failureReason: reason, updatedAt: new Date() })
      .where(eq(paymentIntents.id, intentRow.id));
    throw new Error(reason);
  }

  const providerRef = body.data?.reference || body.data?.id || null;
  const checkoutUrl = body.data?.checkout_url || body.data?.payment_link_url || null;

  await db
    .update(paymentIntents)
    .set({
      providerReference: providerRef,
      metadata: {
        country,
        flow,
        username: userRow.username,
        detectedNetwork: parsedPhone.network,
        checkoutUrl,
        sessionId: body.data?.id || null,
      },
      updatedAt: new Date(),
    })
    .where(eq(paymentIntents.id, intentRow.id));

  await db.insert(auditLogs).values({
    userId: req.userId,
    action: "payment.snippe_session_created",
    entityType: "payment_intent",
    entityId: String(intentRow.id),
    details: {
      provider: "snippe",
      country,
      flow,
      channel,
      phoneNumber: parsedPhone.msisdn,
      amount,
      providerReference: providerRef,
    },
  });

  return {
    intentId: intentRow.id,
    idempotencyKey,
    providerReference: providerRef,
    status: "pending",
    country,
    flow,
    checkoutUrl,
    amount,
    currency: "TZS",
    phoneNumber: parsedPhone.msisdn,
    network: channel,
    message: `Your ${country === "KE" ? "Kenya" : "Uganda"} deposit link is ready. Tap Complete Deposit, then click Check Deposit Status.`,
  };
}

/**
 * Queries Snippe's server directly to check the authoritative status of a payment/session
 * (useful on localhost or when a webhook is delayed) and reconciles idempotently.
 */
export async function verifyAndReconcileSnippeIntent(intentId: number, userId: number) {
  const status = assertSnippeLiveAllowed();
  const db = await ensureDatabaseReady();

  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(and(eq(paymentIntents.id, intentId), eq(paymentIntents.userId, userId)))
    .limit(1);

  if (!intent) {
    throw new Error("Payment intent not found.");
  }

  if (intent.status === "completed") {
    return { status: "completed", alreadyCredited: true, intentId: intent.id, failureReason: null };
  }

  if (!intent.providerReference) {
    return {
      status: intent.status,
      alreadyCredited: false,
      intentId: intent.id,
      failureReason: intent.failureReason || null,
    };
  }

  const meta = (intent.metadata || {}) as Record<string, string | null>;
  const apiKey = process.env.SNIPPE_API_KEY!.trim();
  const base = status.baseUrl.replace(/\/$/, "");

  const isSession = meta.flow === "hosted_checkout";
  const endpoint = isSession
    ? `${base}/api/v1/sessions/${encodeURIComponent(meta.sessionId || intent.providerReference)}`
    : `${base}/v1/payments/${encodeURIComponent(intent.providerReference)}`;

  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  });

  if (!res.ok) {
    return { status: intent.status, alreadyCredited: false, intentId: intent.id };
  }

  const body = (await res.json().catch(() => ({}))) as {
    data?: {
      id?: string;
      reference?: string;
      external_reference?: string;
      status?: string;
      failure_reason?: string;
      completed_at?: string;
    };
  };

  const remoteStatus = (body.data?.status || "").toLowerCase();
  if (["completed", "paid", "succeeded", "success"].includes(remoteStatus)) {
    const rec = await reconcileSnippeWebhookEvent({
      event: "payment.completed",
      data: {
        id: body.data?.id,
        reference: body.data?.reference || intent.providerReference,
        external_reference: body.data?.external_reference,
        status: "completed",
        completed_at: body.data?.completed_at,
        metadata: { intent_id: String(intent.id) },
      },
    });
    return { status: rec.status, creditedNow: !rec.duplicate, intentId: intent.id };
  }

  if (["failed", "cancelled", "voided", "expired"].includes(remoteStatus)) {
    const ev =
      remoteStatus === "expired"
        ? "payment.expired"
        : remoteStatus === "voided" || remoteStatus === "cancelled"
        ? "payment.voided"
        : "payment.failed";
    const failureReason = body.data?.failure_reason || intent.failureReason || null;
    await reconcileSnippeWebhookEvent({
      event: ev,
      data: {
        reference: intent.providerReference,
        failure_reason: failureReason || remoteStatus,
        metadata: { intent_id: String(intent.id) },
      },
    });
    return { status: remoteStatus, creditedNow: false, intentId: intent.id, failureReason };
  }

  return {
    status: remoteStatus || intent.status,
    creditedNow: false,
    intentId: intent.id,
    failureReason: intent.failureReason || null,
  };
}

export interface SnippeWebhookEvent {
  id?: string;
  object?: string;
  type?: string;
  event?: string;
  api_version?: string;
  created_at?: string;
  data?: {
    id?: string;
    reference?: string;
    external_reference?: string;
    status?: string;
    amount?: { currency?: string; value?: number };
    channel?: { type?: string; provider?: string };
    metadata?: Record<string, string>;
    failure_reason?: string;
    completed_at?: string;
  };
}

/**
 * Idempotently reconciles a verified Snippe webhook notification or direct API verification.
 * Uses PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) and unique wallet transaction
 * idempotency keys so duplicate webhooks can NEVER credit a user twice.
 */
export async function reconcileSnippeWebhookEvent(
  event: SnippeWebhookEvent
): Promise<{ processed: boolean; status: string; intentId?: number; duplicate?: boolean }> {
  const db = await ensureDatabaseReady();
  const data = event.data;
  if (!data) {
    return { processed: false, status: "ignored_missing_data" };
  }

  const providerRef = data.reference || data.id || null;
  const metaIntentId = data.metadata?.intent_id ? Number(data.metadata.intent_id) : null;
  const metaIdemKey = data.metadata?.idempotency_key || null;

  const result = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;

    let intentRow = null;
    if (providerRef) {
      const [found] = await dbTx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.providerReference, providerRef))
        .limit(1);
      intentRow = found ?? null;
    }
    if (!intentRow && metaIntentId && Number.isFinite(metaIntentId)) {
      const [found] = await dbTx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, metaIntentId))
        .limit(1);
      intentRow = found ?? null;
    }
    if (!intentRow && metaIdemKey) {
      const [found] = await dbTx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.idempotencyKey, metaIdemKey))
        .limit(1);
      intentRow = found ?? null;
    }

    if (!intentRow) {
      return { processed: false, status: "intent_not_found" };
    }

    await dbTx.execute(sql`SELECT id FROM payment_intents WHERE id = ${intentRow.id} FOR UPDATE`);

    const [freshIntent] = await dbTx
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, intentRow.id))
      .limit(1);

    if (!freshIntent) return { processed: false, status: "intent_not_found" };

    if (freshIntent.status === "completed") {
      return { processed: true, status: "already_completed", intentId: freshIntent.id, duplicate: true };
    }

    const evType = (event.type || event.event || "").trim().toLowerCase();
    if (evType === "payment.completed" || evType === "session.completed") {
      const creditAmount = roundMoney(parseFloat(freshIntent.amount));
      const txIdemKey = `snippe-deposit:${freshIntent.id}:${providerRef || freshIntent.idempotencyKey}`;

      const [existingLedger] = await dbTx
        .select({ id: walletTransactions.id })
        .from(walletTransactions)
        .where(eq(walletTransactions.idempotencyKey, txIdemKey))
        .limit(1);

      if (!existingLedger) {
        const lockedWallet = await dbTx.execute(
          sql`SELECT id, balance, currency FROM wallets WHERE id = ${freshIntent.walletId} FOR UPDATE`
        );
        const walletRow = (lockedWallet.rows as Array<{ id: number; balance: string; currency?: string }>)[0];
        if (!walletRow) throw new Error("Target wallet missing during Snippe reconciliation.");

        const walletCurrency = (walletRow.currency || "TZS").toUpperCase();
        const creditInWalletCurrency =
          walletCurrency === "KES"
            ? roundMoney(creditAmount * 0.05)
            : walletCurrency === "UGX"
            ? roundMoney(creditAmount * 1.42)
            : creditAmount;

        const before = roundMoney(parseFloat(walletRow.balance));
        const after = roundMoney(before + creditInWalletCurrency);

        await dbTx
          .update(wallets)
          .set({ balance: after.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, freshIntent.walletId));

        await dbTx.insert(walletTransactions).values({
          walletId: freshIntent.walletId,
          userId: freshIntent.userId,
          txType: "snippe_deposit",
          amount: creditInWalletCurrency.toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: after.toFixed(2),
          referenceType: "payment_intent",
          referenceId: String(freshIntent.id),
          idempotencyKey: txIdemKey,
          description: `Mobile Money deposit (${data.channel?.provider || freshIntent.channel})`,
          metadata: {
            provider: "snippe",
            providerReference: providerRef,
            externalReference: data.external_reference || null,
            phoneNumber: freshIntent.phoneNumber,
            walletCurrency,
            settledAmountTzs: creditAmount,
          },
        });
      }

      await dbTx
        .update(paymentIntents)
        .set({
          status: "completed",
          providerReference: providerRef || freshIntent.providerReference,
          externalReference: data.external_reference || freshIntent.externalReference,
          rawWebhook: event as unknown as Record<string, unknown>,
          completedAt: data.completed_at ? new Date(data.completed_at) : new Date(),
          updatedAt: new Date(),
        })
        .where(eq(paymentIntents.id, freshIntent.id));

      await dbTx.insert(auditLogs).values({
        userId: freshIntent.userId,
        action: "payment.snippe_completed",
        entityType: "payment_intent",
        entityId: String(freshIntent.id),
        details: {
          amount: creditAmount,
          providerReference: providerRef,
          externalReference: data.external_reference || null,
        },
      });

      return {
        processed: true,
        status: "completed",
        intentId: freshIntent.id,
        creditedUserId: freshIntent.userId,
        creditedAmount: creditAmount,
      };
    }

    if (["payment.failed", "payment.voided", "payment.expired", "session.expired"].includes(evType)) {
      const mappedStatus =
        evType === "payment.voided"
          ? "voided"
          : evType.includes("expired")
          ? "expired"
          : "failed";

      await dbTx
        .update(paymentIntents)
        .set({
          status: mappedStatus,
          failureReason: data.failure_reason || evType,
          rawWebhook: event as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .where(eq(paymentIntents.id, freshIntent.id));

      return { processed: true, status: mappedStatus, intentId: freshIntent.id };
    }

    return { processed: false, status: `unhandled_event:${evType}`, intentId: freshIntent.id };
  });

  // Award one-time affiliate CPA commission if applicable (idempotent & non-blocking)
  if (
    result.status === "completed" &&
    "creditedUserId" in result &&
    typeof result.creditedUserId === "number" &&
    typeof result.creditedAmount === "number"
  ) {
    try {
      await recordAffiliateDepositAndCpa({
        userId: result.creditedUserId,
        amountTzs: result.creditedAmount,
        depositRef: String(result.intentId || ""),
      });
    } catch {
      // Non-blocking affiliate attribution
    }
  }

  return {
    processed: result.processed,
    status: result.status,
    intentId: result.intentId,
    duplicate: "duplicate" in result ? result.duplicate : undefined,
  };
}

export async function getUserSnippeDepositHistory(userId: number, limit = 15) {
  const db = await ensureDatabaseReady();
  return await db
    .select()
    .from(paymentIntents)
    .where(and(eq(paymentIntents.userId, userId), eq(paymentIntents.provider, "snippe")))
    .orderBy(desc(paymentIntents.createdAt))
    .limit(limit);
}

// ============================================================================
// MOBILE MONEY WITHDRAWALS (Snippe Disbursements API: POST /v1/payouts/send)
// ============================================================================

export interface SnippeWithdrawalRequest {
  userId: number;
  country: EastAfricaCountryCode;
  phoneNumber: string;
  recipientName: string;
  amountLocal: number; // In the user's wallet currency (TZS / KES / UGX)
  preferredNetwork?: SnippeMobileNetwork;
  idempotencyKey?: string;
}

export interface SnippeWithdrawalResponse {
  withdrawalId: number;
  idempotencyKey: string;
  providerReference: string | null;
  status: string;
  country: EastAfricaCountryCode;
  amount: number;
  currency: string;
  amountTzs: number;
  phoneNumber: string;
  recipientName: string;
  network: SnippeMobileNetwork;
  message: string;
}

function convertLocalToTzs(amountLocal: number, currency: string): number {
  const code = currency.toUpperCase();
  if (code === "KES") return roundMoney(amountLocal / 0.05);
  if (code === "UGX") return roundMoney(amountLocal / 1.42);
  return roundMoney(amountLocal);
}

async function refundFailedWithdrawalAtomic(
  db: AppDatabase,
  withdrawalId: number,
  reason: string,
  targetStatus: "failed" | "reversed" = "failed",
  rawWebhook?: Record<string, unknown>
): Promise<{ refunded: boolean; status: string }> {
  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    await dbTx.execute(sql`SELECT id FROM withdrawals WHERE id = ${withdrawalId} FOR UPDATE`);

    const [row] = await dbTx
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, withdrawalId))
      .limit(1);

    if (!row) return { refunded: false, status: "not_found" };
    if (row.status === "failed" || row.status === "reversed" || row.status === "rejected") {
      return { refunded: false, status: row.status };
    }

    const refundIdemKey = `snippe-withdraw-refund:${row.id}`;
    const [existingRefund] = await dbTx
      .select({ id: walletTransactions.id })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, refundIdemKey))
      .limit(1);

    let refunded = false;
    if (!existingRefund) {
      const lockedWallet = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${row.walletId} FOR UPDATE`
      );
      const walletRow = (lockedWallet.rows as Array<{ id: number; balance: string }>)[0];
      if (walletRow) {
        const refundAmt = roundMoney(parseFloat(row.amount));
        const before = roundMoney(parseFloat(walletRow.balance));
        const after = roundMoney(before + refundAmt);

        await dbTx
          .update(wallets)
          .set({ balance: after.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, row.walletId));

        await dbTx.insert(walletTransactions).values({
          walletId: row.walletId,
          userId: row.userId,
          txType: "withdrawal_refund",
          amount: refundAmt.toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: after.toFixed(2),
          referenceType: "withdrawal",
          referenceId: String(row.id),
          idempotencyKey: refundIdemKey,
          description: `Withdrawal refunded (${reason})`,
          metadata: {
            withdrawalId: row.id,
            providerReference: row.providerReference,
            reason,
          },
        });
        refunded = true;
      }
    }

    await dbTx
      .update(withdrawals)
      .set({
        status: targetStatus,
        failureReason: reason,
        ...(rawWebhook ? { rawWebhook } : {}),
        updatedAt: new Date(),
      })
      .where(eq(withdrawals.id, row.id));

    await dbTx.insert(auditLogs).values({
      userId: row.userId,
      action: `payment.withdrawal_${targetStatus}`,
      entityType: "withdrawal",
      entityId: String(row.id),
      details: { reason, refunded, providerReference: row.providerReference },
    });

    return { refunded, status: targetStatus };
  });
}

/**
 * Initiates an atomic Mobile Money withdrawal via Snippe Disbursements API (POST /v1/payouts/send).
 * 1. Locks wallet row (`FOR UPDATE`), verifies sufficient balance, debits wallet & creates `withdrawals` row.
 * 2. Sends disbursement request to Snippe.
 * 3. Immediately refunds wallet atomically if Snippe rejects the request, so funds are never lost.
 */
export async function initiateSnippeMobileWithdrawal(
  req: SnippeWithdrawalRequest
): Promise<SnippeWithdrawalResponse> {
  const status = assertSnippeLiveAllowed();
  const country: EastAfricaCountryCode = req.country;
  const recipientName = req.recipientName.trim();
  if (recipientName.length < 2) {
    throw new Error("Enter the recipient full name registered on your Mobile Money account.");
  }

  const parsedPhone = normalizeEastAfricaMsisdn(req.phoneNumber, country);
  if (!parsedPhone.valid || !parsedPhone.network) {
    throw new Error(parsedPhone.error || "Invalid mobile money number.");
  }

  const db = await ensureDatabaseReady();
  const [userRow] = await db.select().from(users).where(eq(users.id, req.userId)).limit(1);
  if (!userRow || userRow.status !== "active") {
    throw new Error("Active user account is required.");
  }
  if (userRow.isPartnerDemo) {
    throw new Error("Withdrawals are permanently disabled for partner demo accounts.");
  }
  if (isDemoEmail(userRow.email)) {
    throw new Error("Withdrawals are only available on real accounts, not demo accounts.");
  }

  const targetCurrency = country === "KE" ? "KES" : country === "UG" ? "UGX" : "TZS";
  const [walletRowInitial] = await db
    .select()
    .from(wallets)
    .where(
      and(
        eq(wallets.userId, req.userId),
        eq(wallets.walletType, "real"),
        eq(wallets.currency, targetCurrency)
      )
    )
    .limit(1);

  if (!walletRowInitial) {
    throw new Error(`No ${targetCurrency} balance available to withdraw.`);
  }

  const walletCurrency = (walletRowInitial.currency || "TZS").toUpperCase();
  const amountLocal = roundMoney(req.amountLocal);
  const amountTzs = convertLocalToTzs(amountLocal, walletCurrency);

  if (
    !Number.isFinite(amountLocal) ||
    amountLocal <= 0 ||
    amountTzs < SNIPPE_MIN_WITHDRAW_TZS ||
    amountTzs > SNIPPE_MAX_WITHDRAW_TZS
  ) {
    const minDisplay =
      walletCurrency === "KES"
        ? "KSh 250"
        : walletCurrency === "UGX"
        ? "UGX 7,100"
        : `TZS ${SNIPPE_MIN_WITHDRAW_TZS.toLocaleString()}`;
    const maxDisplay =
      walletCurrency === "KES"
        ? "KSh 150,000"
        : walletCurrency === "UGX"
        ? "UGX 4,200,000"
        : `TZS ${SNIPPE_MAX_WITHDRAW_TZS.toLocaleString()}`;
    throw new Error(`Withdrawal amount must be between ${minDisplay} and ${maxDisplay}.`);
  }

  const rawKey = req.idempotencyKey?.trim() || `1wwd-${req.userId}-${crypto.randomBytes(6).toString("hex")}`;
  const idempotencyKey = rawKey.slice(0, 30);

  const [existing] = await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.idempotencyKey, idempotencyKey))
    .limit(1);

  if (existing) {
    return {
      withdrawalId: existing.id,
      idempotencyKey: existing.idempotencyKey,
      providerReference: existing.providerReference,
      status: existing.status,
      country: existing.countryCode as EastAfricaCountryCode,
      amount: parseFloat(existing.amount),
      currency: existing.currency,
      amountTzs: parseFloat(existing.amountTzs),
      phoneNumber: existing.phoneNumber,
      recipientName: existing.recipientName,
      network: existing.channel as SnippeMobileNetwork,
      message: "Existing withdrawal request returned.",
    };
  }

  const channel = req.preferredNetwork || parsedPhone.network;

  // Step 1: Atomically lock wallet, check balance, debit & insert withdrawal record
  const created = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    const locked = await dbTx.execute(
      sql`SELECT id, balance, currency FROM wallets WHERE id = ${walletRowInitial.id} FOR UPDATE`
    );
    const wRow = (locked.rows as Array<{ id: number; balance: string; currency: string }>)[0];
    if (!wRow) throw new Error("Wallet not found.");

    const currentBal = roundMoney(parseFloat(wRow.balance));
    if (currentBal < amountLocal) {
      throw new Error(
        `Insufficient balance. Available: ${walletCurrency} ${currentBal.toLocaleString()}.`
      );
    }

    // Strict 100% deposit wagering requirement check inside locked wallet transaction
    const wagering = await getWalletWageringStatusTx(dbTx, req.userId, wRow.id, walletCurrency);
    if (!wagering.isUnlocked) {
      throw new WageringRequirementError(wagering);
    }

    const nextBal = roundMoney(currentBal - amountLocal);
    await dbTx
      .update(wallets)
      .set({ balance: nextBal.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wRow.id));

    const [wdRow] = await dbTx
      .insert(withdrawals)
      .values({
        userId: req.userId,
        walletId: wRow.id,
        provider: "snippe",
        countryCode: country,
        channel,
        recipientName,
        phoneNumber: parsedPhone.msisdn,
        amount: amountLocal.toFixed(2),
        currency: walletCurrency,
        amountTzs: amountTzs.toFixed(2),
        idempotencyKey,
        status: "awaiting_approval",
        metadata: {
          username: userRow.username,
          detectedNetwork: parsedPhone.network,
          approvalRequired: true,
        },
      })
      .returning();

    await dbTx.insert(walletTransactions).values({
      walletId: wRow.id,
      userId: req.userId,
      txType: "withdrawal",
      amount: (-amountLocal).toFixed(2),
      balanceBefore: currentBal.toFixed(2),
      balanceAfter: nextBal.toFixed(2),
      referenceType: "withdrawal",
      referenceId: String(wdRow.id),
      idempotencyKey: `snippe-withdraw:${idempotencyKey}`,
      description: `Mobile Money withdrawal (${channel} · ${parsedPhone.msisdn})`,
      metadata: {
        withdrawalId: wdRow.id,
        country,
        phoneNumber: parsedPhone.msisdn,
        recipientName,
        amountTzs,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: req.userId,
      action: "payment.withdrawal_awaiting_approval",
      entityType: "withdrawal",
      entityId: String(wdRow.id),
      details: {
        country,
        channel,
        phoneNumber: parsedPhone.msisdn,
        amountLocal,
        currency: walletCurrency,
        amountTzs,
      },
    });

    await dbTx.insert(managerNotifications).values({
      notificationType: "withdrawal_pending_approval",
      severity: "warning",
      title: `Withdrawal awaiting approval: ${walletCurrency} ${amountLocal.toLocaleString()}`,
      message: `${userRow.username} requested ${walletCurrency} ${amountLocal.toLocaleString()} to ${parsedPhone.msisdn} (${channel}).`,
      entityType: "withdrawal",
      entityId: String(wdRow.id),
    });

    return wdRow;
  });

  // Strict Manager Approval Gate: hold funds safely in PostgreSQL and wait for manager approval
  // before dispatching funds through Snippe POST /v1/payouts/send.
  return {
    withdrawalId: created.id,
    idempotencyKey,
    providerReference: null,
    status: "awaiting_approval",
    country,
    amount: amountLocal,
    currency: walletCurrency,
    amountTzs,
    phoneNumber: parsedPhone.msisdn,
    recipientName,
    network: channel,
    message: "Withdrawal request submitted",
  };
}

/**
 * Manager-only atomic approval + Snippe Mobile Money disbursement.
 * Locks the row (`FOR UPDATE`), transitions `awaiting_approval` -> `pending`, then dispatches once.
 */
export async function approveAndDispatchSnippeWithdrawal(params: {
  withdrawalId: number;
  managerUserId: number;
  notes?: string;
}): Promise<{
  withdrawalId: number;
  status: string;
  providerReference: string | null;
  message: string;
}> {
  const runtime = assertSnippeLiveAllowed();
  const db = await ensureDatabaseReady();

  // Step 1: Atomic single-winner lock (`awaiting_approval` -> `pending`)
  const lockedRow = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    await dbTx.execute(sql`SELECT id FROM withdrawals WHERE id = ${params.withdrawalId} FOR UPDATE`);
    const [row] = await dbTx
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, params.withdrawalId))
      .limit(1);

    if (!row) throw new Error("Withdrawal request not found.");
    if (row.status !== "awaiting_approval") {
      throw new Error(`Withdrawal #${row.id} cannot be approved (current status: ${row.status}).`);
    }

    const [updated] = await dbTx
      .update(withdrawals)
      .set({
        status: "pending",
        approvedByUserId: params.managerUserId,
        approvedAt: new Date(),
        managerNotes: params.notes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(withdrawals.id, row.id))
      .returning();

    return updated;
  });

  // Step 2: Dispatch disbursement to Snippe POST /v1/payouts/send
  const apiKey = process.env.SNIPPE_API_KEY!.trim();
  const webhookUrl = getConfiguredSnippeWebhookUrl() || undefined;
  const amountTzs = roundMoney(parseFloat(lockedRow.amountTzs));
  const payoutPayload: Record<string, unknown> = {
    amount: Math.round(amountTzs),
    channel: "mobile",
    recipient_phone: lockedRow.phoneNumber,
    recipient_name: lockedRow.recipientName,
    narration: `1WIN Withdrawal #${lockedRow.id}`,
    metadata: {
      withdrawal_id: String(lockedRow.id),
      user_id: String(lockedRow.userId),
      country: lockedRow.countryCode,
      idempotency_key: lockedRow.idempotencyKey,
      approved_by: String(params.managerUserId),
    },
  };
  if (webhookUrl) payoutPayload.webhook_url = webhookUrl;

  let res: Response;
  try {
    res = await fetch(`${runtime.baseUrl.replace(/\/$/, "")}/v1/payouts/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": lockedRow.idempotencyKey,
      },
      body: JSON.stringify(payoutPayload),
      cache: "no-store",
    });
  } catch (networkErr) {
    const reason =
      networkErr instanceof Error ? networkErr.message : "Network error reaching payout gateway.";
    await refundFailedWithdrawalAtomic(db, lockedRow.id, reason, "failed");
    throw new Error(`Snippe payout failed and player balance was refunded: ${reason}`);
  }

  const body = (await res.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { id?: string; reference?: string; external_reference?: string; status?: string };
  };

  if (!res.ok) {
    const rawReason = body.message || `Payout gateway error (HTTP ${res.status})`;
    await refundFailedWithdrawalAtomic(db, lockedRow.id, rawReason, "failed");
    throw new Error(`${rawReason}. Player balance has been automatically refunded.`);
  }

  const providerRef = body.data?.reference || body.data?.id || null;
  const externalRef = body.data?.external_reference || null;
  const remoteStatus = (body.data?.status || "").toLowerCase();
  const nextStatus = ["completed", "paid", "succeeded", "success"].includes(remoteStatus)
    ? "completed"
    : "processing";

  await db
    .update(withdrawals)
    .set({
      providerReference: providerRef,
      externalReference: externalRef,
      status: nextStatus,
      ...(nextStatus === "completed" ? { completedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(withdrawals.id, lockedRow.id));

  return {
    withdrawalId: lockedRow.id,
    status: nextStatus,
    providerReference: providerRef,
    message:
      nextStatus === "completed"
        ? `Withdrawal #${lockedRow.id} approved and sent to ${lockedRow.phoneNumber}.`
        : `Withdrawal #${lockedRow.id} approved and dispatched for processing.`,
  };
}

/**
 * Manager-only rejection with atomic idempotent refund back to the player's wallet.
 */
export async function rejectAndRefundSnippeWithdrawal(params: {
  withdrawalId: number;
  managerUserId: number;
  reason: string;
}): Promise<{ withdrawalId: number; refunded: boolean; status: string }> {
  const db = await ensureDatabaseReady();
  const reasonText = params.reason.trim() || "Rejected by manager review.";

  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;
    await dbTx.execute(sql`SELECT id FROM withdrawals WHERE id = ${params.withdrawalId} FOR UPDATE`);
    const [row] = await dbTx
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, params.withdrawalId))
      .limit(1);

    if (!row) throw new Error("Withdrawal request not found.");
    if (row.status !== "awaiting_approval") {
      throw new Error(`Withdrawal #${row.id} cannot be rejected (current status: ${row.status}).`);
    }

    const refundIdemKey = `snippe-withdraw-refund:${row.id}`;
    const [existingRefund] = await dbTx
      .select({ id: walletTransactions.id })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, refundIdemKey))
      .limit(1);

    let refunded = false;
    if (!existingRefund) {
      const lockedWallet = await dbTx.execute(
        sql`SELECT id, balance FROM wallets WHERE id = ${row.walletId} FOR UPDATE`
      );
      const wRow = (lockedWallet.rows as Array<{ id: number; balance: string }>)[0];
      if (wRow) {
        const amt = roundMoney(parseFloat(row.amount));
        const before = roundMoney(parseFloat(wRow.balance));
        const after = roundMoney(before + amt);
        await dbTx
          .update(wallets)
          .set({ balance: after.toFixed(2), updatedAt: new Date() })
          .where(eq(wallets.id, row.walletId));
        await dbTx.insert(walletTransactions).values({
          walletId: row.walletId,
          userId: row.userId,
          txType: "withdrawal_refund",
          amount: amt.toFixed(2),
          balanceBefore: before.toFixed(2),
          balanceAfter: after.toFixed(2),
          referenceType: "withdrawal",
          referenceId: String(row.id),
          idempotencyKey: refundIdemKey,
          description: `Withdrawal rejected & refunded (${reasonText})`,
          metadata: {
            withdrawalId: row.id,
            rejectedByUserId: params.managerUserId,
            reason: reasonText,
          },
        });
        refunded = true;
      }
    }

    await dbTx
      .update(withdrawals)
      .set({
        status: "rejected",
        failureReason: reasonText,
        rejectedByUserId: params.managerUserId,
        rejectedAt: new Date(),
        managerNotes: reasonText,
        updatedAt: new Date(),
      })
      .where(eq(withdrawals.id, row.id));

    await dbTx.insert(auditLogs).values({
      userId: row.userId,
      action: "payment.withdrawal_rejected",
      entityType: "withdrawal",
      entityId: String(row.id),
      details: { reason: reasonText, refunded, rejectedByUserId: params.managerUserId },
    });

    return { withdrawalId: row.id, refunded, status: "rejected" };
  });
}

/**
 * Reconciles Snippe payout.* webhooks (`payout.completed`, `payout.failed`, `payout.reversed`).
 * Automatically and idempotently refunds the user's wallet on failure or reversal.
 */
export async function reconcileSnippePayoutWebhookEvent(
  event: SnippeWebhookEvent
): Promise<{ processed: boolean; status: string; withdrawalId?: number; duplicate?: boolean }> {
  const db = await ensureDatabaseReady();
  const data = event.data;
  if (!data) return { processed: false, status: "ignored_missing_data" };

  const providerRef = data.reference || data.id || null;
  const metaWdId = data.metadata?.withdrawal_id ? Number(data.metadata.withdrawal_id) : null;
  const metaIdemKey = data.metadata?.idempotency_key || null;

  let wdRow = null;
  if (providerRef) {
    const [found] = await db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.providerReference, providerRef))
      .limit(1);
    wdRow = found ?? null;
  }
  if (!wdRow && metaWdId && Number.isFinite(metaWdId)) {
    const [found] = await db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, metaWdId))
      .limit(1);
    wdRow = found ?? null;
  }
  if (!wdRow && metaIdemKey) {
    const [found] = await db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.idempotencyKey, metaIdemKey))
      .limit(1);
    wdRow = found ?? null;
  }

  if (!wdRow) return { processed: false, status: "withdrawal_not_found" };

  const evType = (event.type || event.event || "").trim().toLowerCase();

  if (evType === "payout.completed") {
    if (wdRow.status === "completed") {
      return { processed: true, status: "already_completed", withdrawalId: wdRow.id, duplicate: true };
    }
    await db
      .update(withdrawals)
      .set({
        status: "completed",
        providerReference: providerRef || wdRow.providerReference,
        externalReference: data.external_reference || wdRow.externalReference,
        rawWebhook: event as unknown as Record<string, unknown>,
        completedAt: data.completed_at ? new Date(data.completed_at) : new Date(),
        updatedAt: new Date(),
      })
      .where(eq(withdrawals.id, wdRow.id));

    await db.insert(auditLogs).values({
      userId: wdRow.userId,
      action: "payment.withdrawal_completed",
      entityType: "withdrawal",
      entityId: String(wdRow.id),
      details: { providerReference: providerRef, externalReference: data.external_reference || null },
    });
    return { processed: true, status: "completed", withdrawalId: wdRow.id };
  }

  if (evType === "payout.failed" || evType === "payout.reversed") {
    const targetStatus = evType === "payout.reversed" ? "reversed" : "failed";
    const reason = data.failure_reason || evType;
    const res = await refundFailedWithdrawalAtomic(
      db,
      wdRow.id,
      reason,
      targetStatus,
      event as unknown as Record<string, unknown>
    );
    return {
      processed: true,
      status: res.status,
      withdrawalId: wdRow.id,
      duplicate: !res.refunded,
    };
  }

  return { processed: false, status: `unhandled_payout_event:${evType}`, withdrawalId: wdRow.id };
}

/**
 * Polls Snippe's authoritative payout status (`GET /v1/payouts/{reference}`) and reconciles idempotently.
 */
export async function verifyAndReconcileSnippeWithdrawal(withdrawalId: number, userId: number) {
  const status = assertSnippeLiveAllowed();
  const db = await ensureDatabaseReady();

  const [wd] = await db
    .select()
    .from(withdrawals)
    .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.userId, userId)))
    .limit(1);

  if (!wd) throw new Error("Withdrawal not found.");
  if (
    wd.status === "completed" ||
    wd.status === "failed" ||
    wd.status === "reversed" ||
    wd.status === "rejected" ||
    wd.status === "awaiting_approval"
  ) {
    return { status: wd.status, withdrawalId: wd.id, changed: false };
  }
  if (!wd.providerReference) {
    return { status: wd.status, withdrawalId: wd.id, changed: false };
  }

  const apiKey = process.env.SNIPPE_API_KEY!.trim();
  const base = status.baseUrl.replace(/\/$/, "");
  const res = await fetch(`${base}/v1/payouts/${encodeURIComponent(wd.providerReference)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  });

  if (!res.ok) {
    return { status: wd.status, withdrawalId: wd.id, changed: false };
  }

  const body = (await res.json().catch(() => ({}))) as {
    data?: {
      id?: string;
      reference?: string;
      external_reference?: string;
      status?: string;
      failure_reason?: string;
      completed_at?: string;
    };
  };

  const remoteStatus = (body.data?.status || "").toLowerCase();
  if (["completed", "paid", "succeeded", "success"].includes(remoteStatus)) {
    await reconcileSnippePayoutWebhookEvent({
      type: "payout.completed",
      data: {
        id: body.data?.id,
        reference: body.data?.reference || wd.providerReference,
        external_reference: body.data?.external_reference,
        completed_at: body.data?.completed_at,
        metadata: { withdrawal_id: String(wd.id) },
      },
    });
    return { status: "completed", withdrawalId: wd.id, changed: true };
  }

  if (["failed", "reversed", "cancelled", "voided"].includes(remoteStatus)) {
    const evType = remoteStatus === "reversed" ? "payout.reversed" : "payout.failed";
    await reconcileSnippePayoutWebhookEvent({
      type: evType,
      data: {
        reference: wd.providerReference,
        failure_reason: body.data?.failure_reason || remoteStatus,
        metadata: { withdrawal_id: String(wd.id) },
      },
    });
    return { status: remoteStatus === "reversed" ? "reversed" : "failed", withdrawalId: wd.id, changed: true };
  }

  return { status: remoteStatus || wd.status, withdrawalId: wd.id, changed: false };
}

export async function getUserWithdrawals(userId: number, limit = 15) {
  const db = await ensureDatabaseReady();
  return await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.userId, userId))
    .orderBy(desc(withdrawals.createdAt))
    .limit(limit);
}
