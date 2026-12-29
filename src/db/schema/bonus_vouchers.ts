import {
  bigint,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { affiliates } from "./affiliates";
import { users } from "./auth";
import { wallets } from "./betting";

export const bonusVouchers = pgTable("bonus_vouchers", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  code: text("code").notNull(),
  affiliateId: bigint("affiliate_id", { mode: "number" }).references(() => affiliates.id, {
    onDelete: "set null",
  }),
  label: text("label"),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("TZS"),
  maxClaims: integer("max_claims").notNull(),
  claimsCount: integer("claims_count").notNull().default(0),
  status: text("status").notNull().default("active"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdByUserId: bigint("created_by_user_id", { mode: "number" }).references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bonusVoucherClaims = pgTable("bonus_voucher_claims", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  voucherId: bigint("voucher_id", { mode: "number" })
    .notNull()
    .references(() => bonusVouchers.id, { onDelete: "cascade" }),
  userId: bigint("user_id", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  walletId: bigint("wallet_id", { mode: "number" })
    .notNull()
    .references(() => wallets.id, { onDelete: "restrict" }),
  amountCredited: numeric("amount_credited", { precision: 18, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
});
