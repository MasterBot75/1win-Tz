CREATE TABLE IF NOT EXISTS shared_bet_codes (
  code VARCHAR(24) PRIMARY KEY,
  bet_type VARCHAR(16) NOT NULL DEFAULT 'single',
  selection_ids JSONB NOT NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shared_bet_codes_created
  ON shared_bet_codes (created_at DESC);
