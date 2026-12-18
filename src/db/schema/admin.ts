import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

export const promotions = pgTable(
  "promotions",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    description: text("description").notNull(),
    promoType: text("promo_type").notNull(), // welcome | sports | casino | free_bet | tournament | special_event
    badgeLabel: text("badge_label").notNull().default("DEMO PREVIEW"),
    accentGradient: text("accent_gradient").notNull().default("from-emerald-600 to-teal-900"),
    ctaLabel: text("cta_label").notNull().default("View Details"),
    ctaHref: text("cta_href").notNull().default("/football"),
    termsSummary: text("terms_summary").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    isDemoOnly: boolean("is_demo_only").notNull().default(true),
    requiresRegulatoryReview: boolean("requires_regulatory_review").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdByUserId: bigint("created_by_user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("promotions_slug_uidx").on(t.slug),
    index("promotions_active_type_idx").on(t.isActive, t.promoType),
    index("promotions_created_by_idx").on(t.createdByUserId),
  ]
);

export const responsibleGamblingLimits = pgTable(
  "responsible_gambling_limits",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dailyStakeLimit: numeric("daily_stake_limit", { precision: 18, scale: 2 }),
    weeklyStakeLimit: numeric("weekly_stake_limit", { precision: 18, scale: 2 }),
    dailyLossLimit: numeric("daily_loss_limit", { precision: 18, scale: 2 }),
    sessionTimeLimitMinutes: integer("session_time_limit_minutes"),
    selfExcludedUntil: timestamp("self_excluded_until", { withTimezone: true }),
    realityCheckMinutes: integer("reality_check_minutes").notNull().default(60),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rg_limits_user_id_uidx").on(t.userId)]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    userId: bigint("user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_user_id_idx").on(t.userId),
    index("audit_logs_action_created_idx").on(t.action, t.createdAt),
  ]
);

export const adminActivityLogs = pgTable(
  "admin_activity_logs",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    adminUserId: bigint("admin_user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    summary: text("summary").notNull(),
    beforeState: jsonb("before_state"),
    afterState: jsonb("after_state"),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("admin_activity_logs_admin_id_idx").on(t.adminUserId),
    index("admin_activity_logs_created_idx").on(t.createdAt),
  ]
);
