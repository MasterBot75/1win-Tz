import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { affiliates } from "./affiliates";
import { users } from "./auth";

export const managerNotes = pgTable(
  "manager_notes",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    authorUserId: bigint("author_user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    category: text("category").notNull().default("general"),
    noteText: text("note_text").notNull(),
    previousStatus: text("previous_status"),
    newStatus: text("new_status"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("manager_notes_affiliate_idx").on(t.affiliateId, t.createdAt)]
);

export const managerNotifications = pgTable(
  "manager_notifications",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    notificationType: text("notification_type").notNull(),
    severity: text("severity").notNull().default("info"), // info | success | warning | critical
    title: text("title").notNull(),
    message: text("message").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    isRead: boolean("is_read").notNull().default(false),
    readByUserId: bigint("read_by_user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("manager_notifications_read_idx").on(t.isRead, t.createdAt)]
);

export const managerSettings = pgTable("manager_settings", {
  key: text("key").primaryKey(),
  valueJson: jsonb("value_json").notNull(),
  updatedByUserId: bigint("updated_by_user_id", { mode: "number" }).references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const affiliateHierarchyAudit = pgTable(
  "affiliate_hierarchy_audit",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    affiliateId: bigint("affiliate_id", { mode: "number" })
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    previousParentId: bigint("previous_parent_id", { mode: "number" }).references(
      () => affiliates.id,
      { onDelete: "set null" }
    ),
    newParentId: bigint("new_parent_id", { mode: "number" }).references(() => affiliates.id, {
      onDelete: "set null",
    }),
    changedByUserId: bigint("changed_by_user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("affiliate_hierarchy_audit_aff_idx").on(t.affiliateId, t.createdAt)]
);

export const integrationEvents = pgTable(
  "integration_events",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    eventId: text("event_id").notNull(),
    source: text("source").notNull().default("betting_platform"),
    eventType: text("event_type").notNull(),
    payloadJson: jsonb("payload_json").notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    status: text("status").notNull().default("pending"), // pending | processed | failed | duplicate
    errorMessage: text("error_message"),
    attempts: integer("attempts").notNull().default(1),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("integration_events_event_id_uidx").on(t.eventId),
    index("integration_events_type_status_idx").on(t.eventType, t.status, t.createdAt),
  ]
);
