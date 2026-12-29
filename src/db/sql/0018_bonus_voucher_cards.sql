-- 0018_bonus_voucher_cards.sql
-- Partner-scoped Bonus Voucher Cards generated in Manager Dashboard (Visa-style cards)
-- Each card specifies a unique special code, credited amount per player, currency, and max number of players.

CREATE TABLE IF NOT EXISTS bonus_vouchers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL,
  affiliate_id BIGINT REFERENCES affiliates(id) ON DELETE SET NULL,
  label TEXT,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS' CHECK (currency IN ('TZS', 'KES', 'UGX')),
  max_claims INT NOT NULL CHECK (max_claims > 0),
  claims_count INT NOT NULL DEFAULT 0 CHECK (claims_count >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'disabled', 'expired')),
  expires_at TIMESTAMPTZ,
  created_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS bonus_vouchers_code_upper_uidx ON bonus_vouchers (UPPER(code));
CREATE INDEX IF NOT EXISTS bonus_vouchers_affiliate_idx ON bonus_vouchers (affiliate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bonus_vouchers_status_idx ON bonus_vouchers (status, created_at DESC);

CREATE TABLE IF NOT EXISTS bonus_voucher_claims (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  voucher_id BIGINT NOT NULL REFERENCES bonus_vouchers(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  amount_credited NUMERIC(18, 2) NOT NULL CHECK (amount_credited > 0),
  currency TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS bonus_voucher_claims_unique_user_idx ON bonus_voucher_claims (voucher_id, user_id);
CREATE INDEX IF NOT EXISTS bonus_voucher_claims_user_idx ON bonus_voucher_claims (user_id, claimed_at DESC);
