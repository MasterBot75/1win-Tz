CREATE TABLE IF NOT EXISTS affiliates (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  affiliate_code TEXT NOT NULL,
  company_name TEXT NOT NULL,
  website_url TEXT,
  country_code TEXT NOT NULL DEFAULT 'TZ',
  traffic_source TEXT NOT NULL DEFAULT 'social_media',
  commission_model TEXT NOT NULL DEFAULT 'revshare',
  revshare_rate NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
  cpa_amount_tzs NUMERIC(18, 2) NOT NULL DEFAULT 25000.00,
  cpa_min_deposit_tzs NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  status TEXT NOT NULL DEFAULT 'active',
  payout_method TEXT NOT NULL DEFAULT 'mpesa',
  payout_account TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS affiliates_user_id_uidx ON affiliates (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS affiliates_code_uidx ON affiliates (affiliate_code);

CREATE TABLE IF NOT EXISTS affiliate_links (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  campaign_name TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '/',
  promo_code TEXT,
  clicks_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_links_slug_uidx ON affiliate_links (slug);
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_links_promo_uidx ON affiliate_links (promo_code) WHERE promo_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS affiliate_links_affiliate_idx ON affiliate_links (affiliate_id);

CREATE TABLE IF NOT EXISTS affiliate_referrals (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  link_id BIGINT REFERENCES affiliate_links(id) ON DELETE SET NULL,
  referred_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL DEFAULT 'TZ',
  promo_code_used TEXT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_deposit_at TIMESTAMPTZ,
  first_deposit_amount NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  cpa_qualified BOOLEAN NOT NULL DEFAULT FALSE,
  cpa_paid BOOLEAN NOT NULL DEFAULT FALSE,
  total_deposits NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  total_stakes NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  total_payouts NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  ngr_tzs NUMERIC(18, 2) NOT NULL DEFAULT 0.00
);

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_referrals_user_uidx ON affiliate_referrals (referred_user_id);
CREATE INDEX IF NOT EXISTS affiliate_referrals_affiliate_idx ON affiliate_referrals (affiliate_id);

CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  referral_id BIGINT REFERENCES affiliate_referrals(id) ON DELETE SET NULL,
  commission_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  base_amount NUMERIC(18, 2) NOT NULL,
  rate_applied NUMERIC(10, 2) NOT NULL,
  commission_amount NUMERIC(18, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS affiliate_commissions_idem_uidx ON affiliate_commissions (idempotency_key);
CREATE INDEX IF NOT EXISTS affiliate_commissions_affiliate_idx ON affiliate_commissions (affiliate_id, created_at DESC);

CREATE TABLE IF NOT EXISTS affiliate_payouts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  payout_method TEXT NOT NULL,
  payout_account TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  admin_notes TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS affiliate_payouts_affiliate_idx ON affiliate_payouts (affiliate_id, requested_at DESC);
