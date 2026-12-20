import { index, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/**
 * Seat Requests table (ADR-02). Owns: seat_request.
 * No cross-module foreign keys: trip_id and rider_id are plain UUIDs.
 */
export const seatRequest = pgTable(
  "seat_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id").notNull(),
    riderId: uuid("rider_id").notNull(),
    status: varchar("status", { length: 20 })
      .$type<
        | "pending"
        | "accepted"
        | "rejected"
        | "withdrawn"
        | "removed"
        | "expired"
        | "cancelled"
      >()
      .notNull()
      .default("pending"),
    note: text("note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("seat_request_trip_id_idx").on(table.tripId),
    index("seat_request_rider_id_idx").on(table.riderId),
    index("seat_request_status_idx").on(table.status),
    index("seat_request_created_at_idx").on(table.createdAt),
  ],
);
