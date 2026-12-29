-- 0009_cashout_support.sql
-- Enable atomic server-side Cash Out for open football bets (single & accumulator).

ALTER TABLE bets
  DROP CONSTRAINT IF EXISTS bets_status_check;

ALTER TABLE bets
  ADD CONSTRAINT bets_status_check
  CHECK (status IN ('open', 'won', 'lost', 'void', 'cancelled', 'cashed_out'));

ALTER TABLE settlements
  DROP CONSTRAINT IF EXISTS settlements_outcome_check;

ALTER TABLE settlements
  ADD CONSTRAINT settlements_outcome_check
  CHECK (outcome IN ('won', 'lost', 'void', 'cashed_out'));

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
