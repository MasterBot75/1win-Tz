# 1WIN TZ — Testing & QA Documentation

## 1. Automated Test Suite (Vitest + Real PostgreSQL)

Execute all automated tests with:
```bash
npm run test
```

The test suite (`tests/betting-and-wallet.test.ts`) spins up a clean in-memory PostgreSQL instance via PGlite, executes `0001_initial_schema.sql` and `seed-data.ts`, and verifies:

1. **Password Security:** `scrypt` hashing + timing-safe verification rejects invalid passwords.
2. **Accumulator Math:** Server-side combined odds & potential payout rounding accuracy (`numeric` precision).
3. **Football Market Evaluation:** Settlement rules across 1X2, Double Chance, Draw No Bet (void on draw), BTTS, Over/Under Goals, Correct Score, Half-Time/Full-Time, and Postponed/Cancelled/Abandoned void rules.
4. **Demo Wallet Concurrency & Ledger Integrity:**
   - Idempotent demo deposits (`idempotency_key` deduplication).
   - Negative balance rejection (`WalletError` + DB `CHECK (balance >= 0)`).
   - Immutable append-only `wallet_transactions` rows matching `balance_before` and `balance_after`.
5. **Odds Change Protection:** Rejects bet placement (`409`) when live odds shifted and `acceptOddsChanges` is `false`.
6. **Idempotent Settlement Engine:**
   - Single bet wins and credits demo wallet atomically.
   - Re-settling the same match pays out **0** additional credits (double-payout impossible).
   - 2-leg accumulator with 1 winning leg and 1 postponed (void) leg recalculates effective odds using only won legs (`void = 1.00`) and pays out accurately.
7. **Casino & Regulatory Guardrails:**
   - Unapproved third-party provider games (`spribe-aviator`) return `authorized: false` (`unavailable_pending_agreement`).
   - All 8 built-in 1WIN TZ Demo Lab sandbox demos launch cleanly as non-monetary previews.
   - Real-money Tanzanian payment rails throw `RegulatoryPaymentLockError`.
8. **Duplicate Bet & Market Suspension Integrity:**
   - Client/server `idempotencyKey` prevents duplicate bets and double-debits on retries/double-clicks.
   - Suspended markets reject bet placement cleanly (`400`).
   - Same-match accumulators are blocked (`400`).
   - Mathematical ledger reconciliation verifies `SUM(wallet_transactions.amount) === wallets.balance`.

---

## 2. Type Safety & Production Build Verification

```bash
npm run typecheck
npm run build
```

---

## 3. Manual & Responsive QA Checklist

- **Desktop (`1440x900`):** 3-column layout renders cleanly (Left Sidebar `248px`, Center Feed fluid, Right Sticky Bet Slip `328px`).
- **Tablet (`768x1024`):** Secondary horizontal tab bar activates; left sidebar collapses cleanly into drawer; zero horizontal overflow.
- **Mobile (`390x844`):** Compact 1WIN TZ logo header, touch-friendly `40px+` odds pills, fixed 5-tab bottom navigation dock (`Home`, `Live`, `Casino`, `My Bets`, `Profile`), floating bet slip bar expands into smooth bottom sheet.
- **End-to-End Demo Flow:**
  1. Log in as Demo Player (`player@1wintz.demo` / `Player1WinTZ!2026`).
  2. Click odds on Tanzania NBC Premier League + EPL matches to add a 2-leg accumulator to the Bet Slip.
  3. Enter TZS 10,000 stake → Place Demo Bet → verify balance deduction in header & Profile ledger.
  4. Log in as Super Admin (`admin@1wintz.demo` / `Admin1WinTZ!2026`) → `/admin` → Sports & Settlement → settle match → verify payout credited once and logged in `admin_activity_logs`.
