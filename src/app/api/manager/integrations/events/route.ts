import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { integrationEvents, users } from "@/db/schema";
import {
  attributeReferralOnRegistration,
  recordAffiliateDepositAndCpa,
  recordAffiliateRevShareForBet,
} from "@/lib/affiliates/service";
import {
  createManagerNotification,
  requireManager,
  verifyIntegrationSignature,
} from "@/lib/manager/guard";

const eventSchema = z.object({
  eventId: z.string().trim().min(4).max(120),
  source: z.string().trim().max(60).default("betting_platform"),
  eventType: z.enum([
    "player.registered",
    "deposit.completed",
    "withdrawal.completed",
    "bet.settled",
    "bet.voided",
    "player.status_changed",
  ]),
  payload: z.record(z.unknown()),
});

export async function GET() {
  const guard = await requireManager("manager.audit.read");
  if (guard.errorResponse) return guard.errorResponse;

  const db = await ensureDatabaseReady();
  const events = await db
    .select()
    .from(integrationEvents)
    .orderBy(desc(integrationEvents.createdAt))
    .limit(50);

  return NextResponse.json({ events });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature =
    req.headers.get("x-1win-signature") ||
    req.headers.get("x-webhook-signature");
  const sigValid = verifyIntegrationSignature(rawBody, signature);

  if (!sigValid) {
    return NextResponse.json(
      { error: "Invalid webhook signature. Sign raw JSON body with HMAC-SHA256." },
      { status: 401 }
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid integration event payload." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();

  // Strictly idempotent per eventId
  const [existing] = await db
    .select()
    .from(integrationEvents)
    .where(eq(integrationEvents.eventId, parsed.data.eventId))
    .limit(1);

  if (existing) {
    await db
      .update(integrationEvents)
      .set({ attempts: existing.attempts + 1 })
      .where(eq(integrationEvents.id, existing.id));
    return NextResponse.json({
      ok: true,
      duplicate: true,
      status: existing.status,
      eventId: existing.eventId,
    });
  }

  const [record] = await db
    .insert(integrationEvents)
    .values({
      eventId: parsed.data.eventId,
      source: parsed.data.source,
      eventType: parsed.data.eventType,
      payloadJson: parsed.data.payload,
      signatureValid: true,
      status: "pending",
      attempts: 1,
    })
    .returning();

  try {
    const p = parsed.data.payload;

    if (parsed.data.eventType === "player.registered") {
      const userId = Number(p.userId || 0);
      if (userId > 0) {
        await attributeReferralOnRegistration({
          referredUserId: userId,
          countryCode: String(p.countryCode || "TZ"),
          promoCode: p.promoCode ? String(p.promoCode) : null,
          refSlug: p.refSlug ? String(p.refSlug) : null,
        });
      }
    } else if (parsed.data.eventType === "deposit.completed") {
      const userId = Number(p.userId || 0);
      const amountTzs = Number(p.amountTzs || 0);
      if (userId > 0 && amountTzs > 0) {
        await recordAffiliateDepositAndCpa({
          userId,
          amountTzs,
          depositRef: parsed.data.eventId,
        });
      }
    } else if (parsed.data.eventType === "bet.settled") {
      const userId = Number(p.userId || 0);
      const betId = Number(p.betId || 0);
      const stake = Number(p.stake || 0);
      const payout = Number(p.payout || 0);
      if (userId > 0 && betId > 0 && stake > 0) {
        await recordAffiliateRevShareForBet({
          userId,
          betId,
          stake,
          payout,
          outcome: String(p.outcome || "lost") as "won" | "lost" | "void",
        });
      }
    } else if (parsed.data.eventType === "player.status_changed") {
      const userId = Number(p.userId || 0);
      const status = String(p.status || "");
      if (userId > 0 && ["active", "suspended", "self_excluded"].includes(status)) {
        await db.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, userId));
      }
    }

    await db
      .update(integrationEvents)
      .set({ status: "processed", processedAt: new Date() })
      .where(eq(integrationEvents.id, record.id));

    return NextResponse.json({
      ok: true,
      duplicate: false,
      status: "processed",
      eventId: parsed.data.eventId,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Event processing error";
    await db
      .update(integrationEvents)
      .set({ status: "failed", errorMessage: msg })
      .where(eq(integrationEvents.id, record.id));

    await createManagerNotification({
      notificationType: "integration_failed",
      severity: "critical",
      title: `Integration event failed: ${parsed.data.eventType}`,
      message: `Event ${parsed.data.eventId} failed: ${msg}`,
      entityType: "integration_event",
      entityId: String(record.id),
    });

    return NextResponse.json({ error: msg, eventId: parsed.data.eventId }, { status: 500 });
  }
}
