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

export const countries = pgTable(
  "countries",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    flagEmoji: text("flag_emoji").notNull().default("🏳️"),
  },
  (t) => [uniqueIndex("countries_code_uidx").on(t.code)]
);

export const competitions = pgTable(
  "competitions",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    countryId: bigint("country_id", { mode: "number" })
      .notNull()
      .references(() => countries.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    sportSlug: text("sport_slug").notNull().default("football"),
    priority: integer("priority").notNull().default(100),
    isPopular: boolean("is_popular").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    logoUrl: text("logo_url"),
    flagUrl: text("flag_url"),
    externalProvider: text("external_provider"),
    externalId: text("external_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("competitions_slug_uidx").on(t.slug),
    index("competitions_country_id_idx").on(t.countryId),
    index("competitions_sport_priority_idx").on(t.sportSlug, t.priority),
  ]
);

export const seasons = pgTable(
  "seasons",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    competitionId: bigint("competition_id", { mode: "number" })
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    isCurrent: boolean("is_current").notNull().default(true),
  },
  (t) => [index("seasons_competition_id_idx").on(t.competitionId)]
);

export const teams = pgTable(
  "teams",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    countryId: bigint("country_id", { mode: "number" })
      .notNull()
      .references(() => countries.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    shortName: text("short_name").notNull(),
    code: text("code").notNull(),
    primaryColor: text("primary_color").notNull().default("#00E676"),
    logoUrl: text("logo_url"),
    externalProvider: text("external_provider"),
    externalId: text("external_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("teams_slug_uidx").on(t.slug),
    index("teams_country_id_idx").on(t.countryId),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    competitionId: bigint("competition_id", { mode: "number" })
      .notNull()
      .references(() => competitions.id, { onDelete: "restrict" }),
    seasonId: bigint("season_id", { mode: "number" }).references(() => seasons.id, {
      onDelete: "set null",
    }),
    homeTeamId: bigint("home_team_id", { mode: "number" })
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    awayTeamId: bigint("away_team_id", { mode: "number" })
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    kickoffAt: timestamp("kickoff_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("scheduled"), // scheduled | live | halftime | finished | postponed | cancelled | abandoned
    clockMinute: integer("clock_minute"),
    homeScore: integer("home_score").notNull().default(0),
    awayScore: integer("away_score").notNull().default(0),
    htHomeScore: integer("ht_home_score"),
    htAwayScore: integer("ht_away_score"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isDemoData: boolean("is_demo_data").notNull().default(true),
    externalProvider: text("external_provider").notNull().default("sample"),
    externalId: text("external_id"),
    statsJson: jsonb("stats_json"),
    resultVerifiedAt: timestamp("result_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("matches_competition_id_idx").on(t.competitionId),
    index("matches_season_id_idx").on(t.seasonId),
    index("matches_home_team_id_idx").on(t.homeTeamId),
    index("matches_away_team_id_idx").on(t.awayTeamId),
    index("matches_status_kickoff_idx").on(t.status, t.kickoffAt),
  ]
);

export const matchEvents = pgTable(
  "match_events",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    matchId: bigint("match_id", { mode: "number" })
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    minute: integer("minute").notNull(),
    eventType: text("event_type").notNull(), // goal | yellow_card | red_card | substitution | var | penalty
    teamSide: text("team_side").notNull(), // home | away
    playerName: text("player_name").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("match_events_match_id_idx").on(t.matchId)]
);

export const markets = pgTable(
  "markets",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    matchId: bigint("match_id", { mode: "number" })
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    marketKey: text("market_key").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull().default("main"),
    status: text("status").notNull().default("open"), // open | suspended | settled | void
    displayOrder: integer("display_order").notNull().default(10),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("markets_match_id_idx").on(t.matchId),
    uniqueIndex("markets_match_market_key_uidx").on(t.matchId, t.marketKey),
  ]
);

export const selections = pgTable(
  "selections",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    marketId: bigint("market_id", { mode: "number" })
      .notNull()
      .references(() => markets.id, { onDelete: "cascade" }),
    outcomeKey: text("outcome_key").notNull(),
    label: text("label").notNull(),
    line: text("line"),
    odds: numeric("odds", { precision: 10, scale: 4 }).notNull(),
    previousOdds: numeric("previous_odds", { precision: 10, scale: 4 }),
    status: text("status").notNull().default("open"), // open | suspended | won | lost | void
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("selections_market_id_idx").on(t.marketId),
    uniqueIndex("selections_market_outcome_uidx").on(t.marketId, t.outcomeKey),
  ]
);

export const oddsHistory = pgTable(
  "odds_history",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    selectionId: bigint("selection_id", { mode: "number" })
      .notNull()
      .references(() => selections.id, { onDelete: "cascade" }),
    oldOdds: numeric("old_odds", { precision: 10, scale: 4 }).notNull(),
    newOdds: numeric("new_odds", { precision: 10, scale: 4 }).notNull(),
    source: text("source").notNull().default("system"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("odds_history_selection_id_idx").on(t.selectionId, t.recordedAt)]
);
