-- 0016_remove_mistaken_bet_and_constraints.sql
-- 1. Expand wallet_transactions.tx_type CHECK constraint for manager demo recharges & affiliate payouts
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

-- 2. Expand withdrawals.status CHECK constraint for manager approval workflow
ALTER TABLE withdrawals
  DROP CONSTRAINT IF EXISTS withdrawals_status_check;

ALTER TABLE withdrawals
  ADD CONSTRAINT withdrawals_status_check
  CHECK (status IN (
    'awaiting_approval',
    'pending',
    'processing',
    'completed',
    'rejected',
    'failed',
    'reversed'
  ));

-- 3. Refund & remove mistaken live accumulator bet 1WTZ-47D5ADC9 (strictly idempotent)
DO $$
DECLARE
  v_bet RECORD;
  v_wallet RECORD;
  v_after NUMERIC(18, 2);
  v_idem CONSTANT TEXT := 'void_refund_1WTZ-47D5ADC9';
BEGIN
  SELECT id, user_id, wallet_id, stake, status, bet_code
  INTO v_bet
  FROM bets
  WHERE bet_code = '1WTZ-47D5ADC9'
  LIMIT 1;

  IF FOUND THEN
    IF NOT EXISTS (
      SELECT 1 FROM wallet_transactions WHERE idempotency_key = v_idem
    ) THEN
      SELECT id, balance
      INTO v_wallet
      FROM wallets
      WHERE id = v_bet.wallet_id
      FOR UPDATE;

      IF FOUND THEN
        v_after := ROUND(v_wallet.balance + v_bet.stake, 2);

        UPDATE wallets
        SET balance = v_after, updated_at = NOW()
        WHERE id = v_wallet.id;

        INSERT INTO wallet_transactions (
          wallet_id,
          user_id,
          tx_type,
          amount,
          balance_before,
          balance_after,
          reference_type,
          reference_id,
          idempotency_key,
          description,
          metadata
        )
        VALUES (
          v_wallet.id,
          v_bet.user_id,
          'bet_void_refund',
          v_bet.stake,
          v_wallet.balance,
          v_after,
          'bet',
          v_bet.bet_code,
          v_idem,
          'Mistaken stale-live bet removed & refunded (1WTZ-47D5ADC9)',
          jsonb_build_object('betCode', v_bet.bet_code, 'reason', 'stale_live_match_fix')
        );
      END IF;
    END IF;

    -- Remove bet record (cascades cleanly to bet_selections)
    DELETE FROM bets WHERE id = v_bet.id;
  END IF;
END $$;
