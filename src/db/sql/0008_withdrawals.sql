-- 0008_withdrawals.sql
-- Real-money Mobile Money withdrawals via Snippe Disbursements API (POST /v1/payouts/send)

CREATE TABLE IF NOT EXISTS withdrawals (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'snippe',
  country_code TEXT NOT NULL DEFAULT 'TZ',
  channel TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  amount_tzs NUMERIC(18, 2) NOT NULL CHECK (amount_tzs > 0),
  idempotency_key TEXT NOT NULL,
  provider_reference TEXT,
  external_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'reversed')),
  failure_reason TEXT,
  metadata JSONB,
  raw_webhook JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_idempotency_uidx ON withdrawals (idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_provider_ref_uidx ON withdrawals (provider_reference) WHERE provider_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS withdrawals_user_created_idx ON withdrawals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx ON withdrawals (status);
