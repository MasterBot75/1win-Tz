-- Saved & email-verified withdrawal credentials per user/channel
CREATE TABLE IF NOT EXISTS saved_withdrawal_details (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL DEFAULT 'TZ',
  channel TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT saved_wd_user_channel_phone_uidx UNIQUE (user_id, channel, phone_number)
);

CREATE INDEX IF NOT EXISTS saved_wd_user_channel_idx
  ON saved_withdrawal_details (user_id, channel, last_used_at DESC);

-- One-time 6-digit email verification codes for new/changed withdrawal details
CREATE TABLE IF NOT EXISTS withdrawal_email_otps (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS wd_email_otps_lookup_idx
  ON withdrawal_email_otps (user_id, channel, phone_number, created_at DESC);
