import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Safety & Admin tables (ADR-02). Owns: report, report_evidence,
 * moderation_action.
 */
export const report = pgTable(
  "report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id").notNull(),
    targetUserId: uuid("target_user_id").notNull(),
    tripId: uuid("trip_id"),
    conversationId: uuid("conversation_id"),
    reason: varchar("reason", { length: 200 }).notNull(),
    details: text("details"),
    status: varchar("status", { length: 20 })
      .$type<"open" | "reviewing" | "closed">()
      .notNull()
      .default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    index("report_status_created_idx").on(table.status, table.createdAt),
    index("report_target_user_idx").on(table.targetUserId),
  ],
);

export const reportEvidence = pgTable(
  "report_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => report.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 40 }).notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>(),
    filePath: text("file_path"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("report_evidence_report_id_idx").on(table.reportId)],
);

export const moderationAction = pgTable(
  "moderation_action",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").notNull(),
    targetUserId: uuid("target_user_id").notNull(),
    reportId: uuid("report_id"),
    action: varchar("action", { length: 40 }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("moderation_action_target_user_idx").on(table.targetUserId),
    index("moderation_action_created_at_idx").on(table.createdAt),
  ],
);
