import { NextResponse } from "next/server";
import {
  getSnippeRuntimeStatus,
  reconcileSnippePayoutWebhookEvent,
  reconcileSnippeWebhookEvent,
  verifySnippeWebhookSignature,
  type SnippeWebhookEvent,
} from "@/lib/payments/snippe";

/**
 * Health check endpoint so Snippe or operators can verify webhook reachability.
 */
export async function GET() {
  const status = getSnippeRuntimeStatus();
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/snippe",
    apiVersion: "2026-01-25",
    liveReady: status.liveReady,
    webhookSecretConfigured: status.webhookSecretConfigured,
    webhookUrl: status.webhookUrl,
  });
}

/**
 * Snippe Webhook Receiver (POST /api/webhooks/snippe — API version 2026-01-25)
 * Verifies X-Webhook-Timestamp + X-Webhook-Signature using HMAC-SHA256 over "{timestamp}.{rawBody}"
 * and idempotently reconciles payment.completed / payment.failed / payment.voided / payment.expired
 * and session.completed / session.expired.
 */
export async function POST(req: Request) {
  const status = getSnippeRuntimeStatus();
  if (!status.liveReady) {
    return NextResponse.json(
      { error: status.lockReason || "Snippe webhooks are disabled in Demo Mode." },
      { status: 403 }
    );
  }

  const rawBody = await req.text();
  const timestamp = req.headers.get("x-webhook-timestamp");
  const signature =
    req.headers.get("x-webhook-signature") || req.headers.get("x-snippe-signature");
  const secret = process.env.SNIPPE_WEBHOOK_SECRET || "";

  const verification = verifySnippeWebhookSignature({
    rawBody,
    timestamp,
    signature,
    secret,
  });

  if (!verification.valid) {
    return NextResponse.json(
      { error: verification.reason || "Invalid Snippe webhook signature." },
      { status: 401 }
    );
  }

  let parsed: SnippeWebhookEvent;
  try {
    parsed = JSON.parse(rawBody) as SnippeWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const headerEvent = req.headers.get("x-webhook-event");
  if (!parsed.type && !parsed.event && headerEvent) {
    parsed.type = headerEvent;
    parsed.event = headerEvent;
  }

  try {
    const evType = (parsed.type || parsed.event || "").trim().toLowerCase();
    const result = evType.startsWith("payout.")
      ? await reconcileSnippePayoutWebhookEvent(parsed)
      : await reconcileSnippeWebhookEvent(parsed);
    return NextResponse.json({ ok: true, received: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook reconciliation error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
