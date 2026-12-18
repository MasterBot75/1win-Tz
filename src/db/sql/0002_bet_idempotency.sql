-- 1WIN TZ Migration 0002: Bet placement idempotency & additional integrity safeguards
ALTER TABLE bets ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS bets_idempotency_key_uidx ON bets (idempotency_key) WHERE idempotency_key IS NOT NULL;
