import {
  bigint,
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

export const affiliates = pgTable(
  "affiliates",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentAffiliateId: bigint("parent_affiliate_id", { mode: "number" }),
    partnerTier: text("partner_tier").notNull().default("master"), // master | sub_partner
    applicationId: text("application_id"),
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    platformInfo: text("platform_info"),
    affiliateCode: text("affiliate_code").notNull(),
    companyName: text("company_name").notNull(),
    websiteUrl: text("website_url"),
    countryCode: text("country_code").notNull().default("TZ"), // TZ | KE | UG
    trafficSource: text("traffic_source").notNull().default("social_media"),
    commissionModel: text("commission_model").notNull().default("revshare"), // revshare | cpa | hybrid
    revshareRate: numeric("revshare_rate", { precision: 5, scale: 2 }).notNull().default("50.00"),
    cpaAmountTzs: numeric("cpa_amount_tzs", { precision: 18, scale: 2 }).notNull().default("25000.00"),
    cpaMinDepositTzs: numeric("cpa_min_deposit_tzs", { precision: 18, scale: 2 })
      .notNull()
      .default("10000.00"),
    status: text("status").notNull().default("pending"), // pending | under_review | approved | active | rejected | suspended
    reviewNotes: text("review_notes"),
    rejectionReason: text("rejection_reason"),
    reviewedByUserId: bigint("reviewed_by_user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    payoutMethod: text("payout_method").notNull().default("mpesa"),
    payoutAccount: text("payout_account"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("affiliates_user_id_uidx").on(t.userId),
    uniqueIndex("affiliates_code_uidx").on(t.affiliateCode),
  ]
);

export const affiliateLinks = pgTable(
  "affiliate_links",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    campaignName: text("campaign_name").notNull(),
    targetPath: text("target_path").notNull().default("/"),
    promoCode: text("promo_code"),
    campaignCode: text("campaign_code"),
    status: text("status").notNull().default("active"), // active | disabled
    disabledReason: text("disabled_reason"),
    clicksCount: integer("clicks_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("affiliate_links_slug_uidx").on(t.slug),
    index("affiliate_links_affiliate_idx").on(t.affiliateId),
  ]
);

export const affiliateReferrals = pgTable(
  "affiliate_referrals",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    linkId: bigint("link_id", { mode: "number" }).references(() => affiliateLinks.id, {
      onDelete: "set null",
    }),
    referredUserId: bigint("referred_user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    countryCode: text("country_code").notNull().default("TZ"),
    promoCodeUsed: text("promo_code_used"),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
    firstDepositAt: timestamp("first_deposit_at", { withTimezone: true }),
    firstDepositAmount: numeric("first_deposit_amount", { precision: 18, scale: 2 })
      .notNull()
      .default("0.00"),
    cpaQualified: boolean("cpa_qualified").notNull().default(false),
    cpaPaid: boolean("cpa_paid").notNull().default(false),
    totalDeposits: numeric("total_deposits", { precision: 18, scale: 2 }).notNull().default("0.00"),
    totalStakes: numeric("total_stakes", { precision: 18, scale: 2 }).notNull().default("0.00"),
    totalPayouts: numeric("total_payouts", { precision: 18, scale: 2 }).notNull().default("0.00"),
    ngrTzs: numeric("ngr_tzs", { precision: 18, scale: 2 }).notNull().default("0.00"),
  },
  (t) => [
    uniqueIndex("affiliate_referrals_user_uidx").on(t.referredUserId),
    index("affiliate_referrals_affiliate_idx").on(t.affiliateId),
  ]
);

export const affiliateCommissions = pgTable(
  "affiliate_commissions",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    referralId: bigint("referral_id", { mode: "number" }).references(() => affiliateReferrals.id, {
      onDelete: "set null",
    }),
    commissionType: text("commission_type").notNull(), // revshare | cpa
    sourceType: text("source_type").notNull(), // settlement | deposit
    sourceId: text("source_id").notNull(),
    baseAmount: numeric("base_amount", { precision: 18, scale: 2 }).notNull(),
    rateApplied: numeric("rate_applied", { precision: 10, scale: 2 }).notNull(),
    commissionAmount: numeric("commission_amount", { precision: 18, scale: 2 }).notNull(),
    status: text("status").notNull().default("approved"), // pending | approved | paid | reversed
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("affiliate_commissions_idem_uidx").on(t.idempotencyKey),
    index("affiliate_commissions_affiliate_idx").on(t.affiliateId, t.createdAt),
  ]
);

export const affiliatePayouts = pgTable(
  "affiliate_payouts",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("TZS"),
    payoutMethod: text("payout_method").notNull(),
    payoutAccount: text("payout_account").notNull(),
    status: text("status").notNull().default("requested"), // requested | approved | paid | rejected
    adminNotes: text("admin_notes"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("affiliate_payouts_affiliate_idx").on(t.affiliateId, t.requestedAt)]
);
