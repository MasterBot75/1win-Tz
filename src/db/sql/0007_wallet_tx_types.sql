-- 0007_wallet_tx_types.sql
-- Expand wallet_transactions.tx_type CHECK constraint to support live Mobile Money / Snippe deposits,
-- withdrawals, refunds, and bonus credits alongside demo and betting ledger entries.

ALTER TABLE wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_tx_type_check;

ALTER TABLE wallet_transactions
  ADD CONSTRAINT wallet_transactions_tx_type_check
  CHECK (tx_type IN (
    'demo_credit_grant',
    'demo_deposit',
    'snippe_deposit',
    'deposit',
    'withdrawal',
    'withdrawal_refund',
    'bonus_credit',
    'bet_stake',
    'bet_payout',
    'bet_void_refund',
    'bet_cashout',
    'manager_demo_recharge',
    'affiliate_payout'
  ));
