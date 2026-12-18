-- 1WIN TZ Migration 0003: Competition real league logos & country flags
ALTER TABLE competitions ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE competitions ADD COLUMN IF NOT EXISTS flag_url TEXT;
