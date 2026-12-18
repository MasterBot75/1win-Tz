import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

export const casinoProviders = pgTable(
  "casino_providers",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    aggregatorName: text("aggregator_name"),
    integrationStatus: text("integration_status").notNull().default("pending_agreement"), // authorized_demo | sandbox | pending_agreement | disabled
    supportsTanzania: boolean("supports_tanzania").notNull().default(true),
    supportsTzs: boolean("supports_tzs").notNull().default(true),
    supportsDemoMode: boolean("supports_demo_mode").notNull().default(true),
    licenseNotes: text("license_notes"),
    configMeta: jsonb("config_meta"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("casino_providers_code_uidx").on(t.code)]
);

export const casinoCategories = pgTable(
  "casino_categories",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    iconName: text("icon_name").notNull().default("sparkles"),
    displayOrder: integer("display_order").notNull().default(10),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [uniqueIndex("casino_categories_slug_uidx").on(t.slug)]
);

export const casinoGames = pgTable(
  "casino_games",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    providerId: bigint("provider_id", { mode: "number" })
      .notNull()
      .references(() => casinoProviders.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    externalGameId: text("external_game_id"),
    thumbnailGradient: text("thumbnail_gradient").notNull(),
    accentColor: text("accent_color").notNull().default("#00E676"),
    badgeText: text("badge_text"),
    rtp: text("rtp"),
    volatility: text("volatility"),
    isDemoAvailable: boolean("is_demo_available").notNull().default(false),
    demoLaunchUrl: text("demo_launch_url"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isNew: boolean("is_new").notNull().default(false),
    isLiveDealer: boolean("is_live_dealer").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    playCount: integer("play_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("casino_games_slug_uidx").on(t.slug),
    index("casino_games_provider_id_idx").on(t.providerId),
    index("casino_games_featured_idx").on(t.isFeatured, t.playCount),
  ]
);

export const casinoGameCategories = pgTable(
  "casino_game_categories",
  {
    gameId: bigint("game_id", { mode: "number" })
      .notNull()
      .references(() => casinoGames.id, { onDelete: "cascade" }),
    categoryId: bigint("category_id", { mode: "number" })
      .notNull()
      .references(() => casinoCategories.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.gameId, t.categoryId] }),
    index("casino_game_categories_category_id_idx").on(t.categoryId),
  ]
);

export const userFavoriteGames = pgTable(
  "user_favorite_games",
  {
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: bigint("game_id", { mode: "number" })
      .notNull()
      .references(() => casinoGames.id, { onDelete: "cascade" }),
    lastPlayedAt: timestamp("last_played_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.gameId] }),
    index("user_favorite_games_game_id_idx").on(t.gameId),
  ]
);
