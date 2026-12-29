-- Manager Approval Gate for Player Withdrawals (non-destructive extension)

ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS approved_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS rejected_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS manager_notes TEXT;

CREATE INDEX IF NOT EXISTS withdrawals_approval_queue_idx ON withdrawals (status, created_at DESC);
