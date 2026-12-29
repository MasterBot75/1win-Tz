import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";

const OTP_MAX_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;

export interface SavedWithdrawalDetailDTO {
  id: number;
  countryCode: string;
  channel: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  maskedPhone: string;
  last4: string;
  verifiedAt: string | null;
  lastUsedAt: string;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function maskPhoneNumber(digitsOnly: string): string {
  const clean = digitsOnly.replace(/[^0-9]/g, "");
  if (clean.length <= 4) return clean;
  const prefix = clean.slice(0, 3);
  const last4 = clean.slice(-4);
  return `${prefix}••••${last4}`;
}

export function normalizeNamePart(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function mapSavedRow(row: {
  id: number | string;
  country_code: string;
  channel: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  verified_at: string | Date | null;
  last_used_at: string | Date;
}): SavedWithdrawalDetailDTO {
  const digits = String(row.phone_number).replace(/[^0-9]/g, "");
  return {
    id: Number(row.id),
    countryCode: row.country_code,
    channel: row.channel,
    firstName: row.first_name,
    lastName: row.last_name,
    phoneNumber: digits,
    maskedPhone: maskPhoneNumber(digits),
    last4: digits.slice(-4),
    verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
    lastUsedAt: new Date(row.last_used_at).toISOString(),
  };
}

export async function listSavedWithdrawalDetails(
  userId: number,
  channel?: string
): Promise<SavedWithdrawalDetailDTO[]> {
  const db = await ensureDatabaseReady();
  const res = channel
    ? await db.execute(
        sql`SELECT id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at
            FROM saved_withdrawal_details
            WHERE user_id = ${userId} AND channel = ${channel} AND verified_at IS NOT NULL
            ORDER BY last_used_at DESC, id DESC`
      )
    : await db.execute(
        sql`SELECT id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at
            FROM saved_withdrawal_details
            WHERE user_id = ${userId} AND verified_at IS NOT NULL
            ORDER BY last_used_at DESC, id DESC`
      );
  return (res.rows as Array<Parameters<typeof mapSavedRow>[0]>).map(mapSavedRow);
}

export async function findVerifiedSavedDetail(params: {
  userId: number;
  channel: string;
  phoneNumber: string;
  firstName: string;
  lastName: string;
}): Promise<SavedWithdrawalDetailDTO | null> {
  const db = await ensureDatabaseReady();
  const cleanPhone = params.phoneNumber.replace(/[^0-9]/g, "");
  const fn = normalizeNamePart(params.firstName).toLowerCase();
  const ln = normalizeNamePart(params.lastName).toLowerCase();

  const res = await db.execute(
    sql`SELECT id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at
        FROM saved_withdrawal_details
        WHERE user_id = ${params.userId}
          AND channel = ${params.channel}
          AND phone_number = ${cleanPhone}
          AND LOWER(TRIM(first_name)) = ${fn}
          AND LOWER(TRIM(last_name)) = ${ln}
          AND verified_at IS NOT NULL
        LIMIT 1`
  );
  const row = (res.rows as Array<Parameters<typeof mapSavedRow>[0]>)[0];
  return row ? mapSavedRow(row) : null;
}

export async function getVerifiedSavedDetailById(
  userId: number,
  detailId: number
): Promise<SavedWithdrawalDetailDTO | null> {
  const db = await ensureDatabaseReady();
  const res = await db.execute(
    sql`SELECT id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at
        FROM saved_withdrawal_details
        WHERE id = ${detailId} AND user_id = ${userId} AND verified_at IS NOT NULL
        LIMIT 1`
  );
  const row = (res.rows as Array<Parameters<typeof mapSavedRow>[0]>)[0];
  return row ? mapSavedRow(row) : null;
}

export async function touchSavedWithdrawalDetail(userId: number, detailId: number): Promise<void> {
  const db = await ensureDatabaseReady();
  await db.execute(
    sql`UPDATE saved_withdrawal_details
        SET last_used_at = NOW()
        WHERE id = ${detailId} AND user_id = ${userId}`
  );
}

export async function upsertVerifiedSavedDetail(params: {
  userId: number;
  countryCode: string;
  channel: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
}): Promise<SavedWithdrawalDetailDTO> {
  const db = await ensureDatabaseReady();
  const cleanPhone = params.phoneNumber.replace(/[^0-9]/g, "");
  const fn = normalizeNamePart(params.firstName);
  const ln = normalizeNamePart(params.lastName);

  const res = await db.execute(
    sql`INSERT INTO saved_withdrawal_details
          (user_id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at)
        VALUES
          (${params.userId}, ${params.countryCode}, ${params.channel}, ${fn}, ${ln}, ${cleanPhone}, NOW(), NOW())
        ON CONFLICT (user_id, channel, phone_number)
        DO UPDATE SET
          country_code = EXCLUDED.country_code,
          first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name,
          verified_at = NOW(),
          last_used_at = NOW()
        RETURNING id, country_code, channel, first_name, last_name, phone_number, verified_at, last_used_at`
  );
  const row = (res.rows as Array<Parameters<typeof mapSavedRow>[0]>)[0];
  return mapSavedRow(row);
}

export async function deleteSavedWithdrawalDetail(
  userId: number,
  detailId: number
): Promise<{ deleted: boolean; error?: string; status?: number }> {
  const db = await ensureDatabaseReady();
  const targetRes = await db.execute(
    sql`SELECT id, channel FROM saved_withdrawal_details WHERE id = ${detailId} AND user_id = ${userId} LIMIT 1`
  );
  const target = (targetRes.rows as Array<{ id: number | string; channel: string }>)[0];
  if (!target) {
    return { deleted: false, error: "Saved payment detail not found.", status: 404 };
  }

  const countRes = await db.execute(
    sql`SELECT COUNT(*)::int AS cnt FROM saved_withdrawal_details WHERE user_id = ${userId} AND channel = ${target.channel} AND verified_at IS NOT NULL`
  );
  const cnt = Number((countRes.rows[0] as { cnt: number | string })?.cnt || 0);
  if (cnt <= 1) {
    return {
      deleted: false,
      error: "Unable to delete the only credential for this withdrawal method",
      status: 400,
    };
  }

  await db.execute(
    sql`DELETE FROM saved_withdrawal_details WHERE id = ${detailId} AND user_id = ${userId}`
  );
  return { deleted: true };
}

export async function createWithdrawalEmailOtp(params: {
  userId: number;
  channel: string;
  phoneNumber: string;
  firstName: string;
  lastName: string;
}): Promise<string> {
  const db = await ensureDatabaseReady();
  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = sha256Hex(code);
  const cleanPhone = params.phoneNumber.replace(/[^0-9]/g, "");
  const fn = normalizeNamePart(params.firstName);
  const ln = normalizeNamePart(params.lastName);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await db.execute(
    sql`INSERT INTO withdrawal_email_otps
          (user_id, channel, phone_number, first_name, last_name, code_hash, attempts, expires_at)
        VALUES
          (${params.userId}, ${params.channel}, ${cleanPhone}, ${fn}, ${ln}, ${codeHash}, 0, ${expiresAt.toISOString()})`
  );
  return code;
}

export async function consumeWithdrawalEmailOtp(params: {
  userId: number;
  channel: string;
  phoneNumber: string;
  firstName: string;
  lastName: string;
  code: string;
}): Promise<{ ok: boolean; error?: string; status?: number }> {
  const db = await ensureDatabaseReady();
  const cleanPhone = params.phoneNumber.replace(/[^0-9]/g, "");
  const fn = normalizeNamePart(params.firstName).toLowerCase();
  const ln = normalizeNamePart(params.lastName).toLowerCase();

  const res = await db.execute(
    sql`SELECT id, code_hash, attempts, expires_at
        FROM withdrawal_email_otps
        WHERE user_id = ${params.userId}
          AND channel = ${params.channel}
          AND phone_number = ${cleanPhone}
          AND LOWER(TRIM(first_name)) = ${fn}
          AND LOWER(TRIM(last_name)) = ${ln}
          AND used_at IS NULL
          AND expires_at > NOW()
        ORDER BY id DESC
        LIMIT 1`
  );
  const row = (
    res.rows as Array<{
      id: number | string;
      code_hash: string;
      attempts: number | string;
      expires_at: string;
    }>
  )[0];

  if (!row) {
    return {
      ok: false,
      error: "Verification code is invalid or expired. Please request a new code.",
      status: 400,
    };
  }

  const attempts = Number(row.attempts || 0);
  if (attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      error: "Too many incorrect attempts. Please request a new code.",
      status: 429,
    };
  }

  const submittedHash = sha256Hex(params.code.trim());
  if (!timingSafeHexEqual(row.code_hash, submittedHash)) {
    const nextAttempts = attempts + 1;
    await db.execute(
      sql`UPDATE withdrawal_email_otps
          SET attempts = ${nextAttempts}
          WHERE id = ${Number(row.id)}`
    );
    return {
      ok: false,
      error:
        nextAttempts >= OTP_MAX_ATTEMPTS
          ? "Too many incorrect attempts. Please request a new code."
          : "Invalid verification code. Please try again.",
      status: 400,
    };
  }

  await db.execute(
    sql`UPDATE withdrawal_email_otps SET used_at = NOW() WHERE id = ${Number(row.id)}`
  );
  return { ok: true };
}
