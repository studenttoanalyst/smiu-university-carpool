import {
  doublePrecision,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Places tables (ADR-02). Owns: place, place_suggestion.
 */
export const place = pgTable(
  "place",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 200 }).notNull(),
    aliases: jsonb("aliases").$type<string[]>().notNull().default([]),
    type: varchar("type", { length: 60 }).notNull(),
    nearbyArea: varchar("nearby_area", { length: 200 }),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("place_name_idx").on(table.name)],
);

export const placeSuggestion = pgTable(
  "place_suggestion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 200 }).notNull(),
    nearbyArea: varchar("nearby_area", { length: 200 }),
    suggestedByUserId: uuid("suggested_by_user_id"),
    status: varchar("status", { length: 20 })
      .$type<"pending" | "approved" | "rejected">()
      .notNull()
      .default("pending"),
    decisionReason: text("decision_reason"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("place_suggestion_status_idx").on(table.status)],
);
