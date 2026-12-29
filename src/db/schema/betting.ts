import {
  bigint,
  boolean,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { markets, matches, selections } from "./sports";

export const wallets = pgTable(
  "wallets",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    walletType: text("wallet_type").notNull().default("demo"), // demo only until licensed
    currency: text("currency").notNull().default("TZS"),
    balance: numeric("balance", { precision: 18, scale: 2 }).notNull().default("500000.00"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wallets_user_type_currency_uidx").on(t.userId, t.walletType, t.currency)]
);

export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    walletId: bigint("wallet_id", { mode: "number" })
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    txType: text("tx_type").notNull(), // demo_credit_grant | demo_deposit | bet_stake | bet_payout | bet_void_refund
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    balanceBefore: numeric("balance_before", { precision: 18, scale: 2 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 18, scale: 2 }).notNull(),
    referenceType: text("reference_type"),
    referenceId: text("reference_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    description: text("description").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_transactions_idempotency_uidx").on(t.idempotencyKey),
    index("wallet_transactions_wallet_created_idx").on(t.walletId, t.createdAt),
    index("wallet_transactions_user_id_idx").on(t.userId),
  ]
);

export const bets = pgTable(
  "bets",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    betCode: text("bet_code").notNull(),
    idempotencyKey: text("idempotency_key"),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    walletId: bigint("wallet_id", { mode: "number" })
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    betType: text("bet_type").notNull(), // single | accumulator
    stake: numeric("stake", { precision: 18, scale: 2 }).notNull(),
    totalOdds: numeric("total_odds", { precision: 10, scale: 4 }).notNull(),
    potentialReturn: numeric("potential_return", { precision: 18, scale: 2 }).notNull(),
    payout: numeric("payout", { precision: 18, scale: 2 }).notNull().default("0.00"),
    currency: text("currency").notNull().default("TZS"),
    status: text("status").notNull().default("open"), // open | won | lost | void | cancelled
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("bets_bet_code_uidx").on(t.betCode),
    index("bets_user_placed_idx").on(t.userId, t.placedAt),
    index("bets_wallet_id_idx").on(t.walletId),
    index("bets_status_idx").on(t.status),
  ]
);

export const betSelections = pgTable(
  "bet_selections",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    betId: bigint("bet_id", { mode: "number" })
      .notNull()
      .references(() => bets.id, { onDelete: "cascade" }),
    matchId: bigint("match_id", { mode: "number" })
      .notNull()
      .references(() => matches.id, { onDelete: "restrict" }),
    marketId: bigint("market_id", { mode: "number" })
      .notNull()
      .references(() => markets.id, { onDelete: "restrict" }),
    selectionId: bigint("selection_id", { mode: "number" })
      .notNull()
      .references(() => selections.id, { onDelete: "restrict" }),
    matchTitle: text("match_title").notNull(),
    marketName: text("market_name").notNull(),
    selectionLabel: text("selection_label").notNull(),
    oddsAtPlacement: numeric("odds_at_placement", { precision: 10, scale: 4 }).notNull(),
    status: text("status").notNull().default("open"), // open | won | lost | void
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    index("bet_selections_bet_id_idx").on(t.betId),
    index("bet_selections_match_id_idx").on(t.matchId),
    index("bet_selections_market_id_idx").on(t.marketId),
    index("bet_selections_selection_id_idx").on(t.selectionId),
    uniqueIndex("bet_selections_bet_selection_uidx").on(t.betId, t.selectionId),
  ]
);

export const settlements = pgTable(
  "settlements",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    settlementKey: text("settlement_key").notNull(),
    betId: bigint("bet_id", { mode: "number" })
      .notNull()
      .references(() => bets.id, { onDelete: "restrict" }),
    outcome: text("outcome").notNull(), // won | lost | void
    payoutAmount: numeric("payout_amount", { precision: 18, scale: 2 }).notNull().default("0.00"),
    resultSource: text("result_source").notNull(),
    settledByUserId: bigint("settled_by_user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    payload: jsonb("payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("settlements_key_uidx").on(t.settlementKey),
    uniqueIndex("settlements_bet_id_uidx").on(t.betId),
    index("settlements_settled_by_idx").on(t.settledByUserId),
  ]
);

export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    walletId: bigint("wallet_id", { mode: "number" })
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    provider: text("provider").notNull().default("snippe"),
    channel: text("channel").notNull(), // mpesa | airtel_money | mixx_by_yas | halopesa
    phoneNumber: text("phone_number").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("TZS"),
    idempotencyKey: text("idempotency_key").notNull(),
    providerReference: text("provider_reference"),
    externalReference: text("external_reference"),
    status: text("status").notNull().default("pending"), // pending | completed | failed | voided | expired
    isDemo: boolean("is_demo").notNull().default(false),
    failureReason: text("failure_reason"),
    metadata: jsonb("metadata"),
    rawWebhook: jsonb("raw_webhook"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payment_intents_idempotency_uidx").on(t.idempotencyKey),
    index("payment_intents_user_created_idx").on(t.userId, t.createdAt),
    index("payment_intents_status_idx").on(t.status),
  ]
);

export const withdrawals = pgTable(
  "withdrawals",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    walletId: bigint("wallet_id", { mode: "number" })
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    provider: text("provider").notNull().default("snippe"),
    countryCode: text("country_code").notNull().default("TZ"),
    channel: text("channel").notNull(),
    recipientName: text("recipient_name").notNull(),
    phoneNumber: text("phone_number").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("TZS"),
    amountTzs: numeric("amount_tzs", { precision: 18, scale: 2 }).notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    providerReference: text("provider_reference"),
    externalReference: text("external_reference"),
    status: text("status").notNull().default("pending"), // awaiting_approval | pending | processing | completed | rejected | failed | reversed
    failureReason: text("failure_reason"),
    approvedByUserId: bigint("approved_by_user_id", { mode: "number" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectedByUserId: bigint("rejected_by_user_id", { mode: "number" }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    managerNotes: text("manager_notes"),
    metadata: jsonb("metadata"),
    rawWebhook: jsonb("raw_webhook"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("withdrawals_idempotency_uidx").on(t.idempotencyKey),
    index("withdrawals_user_created_idx").on(t.userId, t.createdAt),
    index("withdrawals_status_idx").on(t.status),
  ]
);
