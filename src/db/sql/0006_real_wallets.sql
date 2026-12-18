-- 0006_real_wallets.sql
-- Enables live real wallets ('real') alongside demo wallets ('demo') and deactivates NBC Premier League

ALTER TABLE wallets
  DROP CONSTRAINT IF EXISTS wallets_wallet_type_check;

ALTER TABLE wallets
  ADD CONSTRAINT wallets_wallet_type_check
  CHECK (wallet_type IN ('demo', 'real'));

-- Deactivate Tanzania NBC Premier League
UPDATE competitions
SET is_active = FALSE
WHERE slug = 'tanzania-nbc-premier-league'
   OR name ILIKE '%NBC Premier%'
   OR name ILIKE '%Ligi Kuu Bara%';
