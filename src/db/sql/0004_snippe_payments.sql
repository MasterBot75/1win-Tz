CREATE TABLE IF NOT EXISTS payment_intents (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'snippe',
  channel TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  idempotency_key TEXT NOT NULL,
  provider_reference TEXT,
  external_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  failure_reason TEXT,
  metadata JSONB,
  raw_webhook JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_idempotency_uidx ON payment_intents (idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS payment_intents_provider_ref_uidx ON payment_intents (provider_reference) WHERE provider_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_intents_user_created_idx ON payment_intents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_intents_status_idx ON payment_intents (status);
