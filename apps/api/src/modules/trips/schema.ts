import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Trips tables (ADR-02). Owns: trip, trip_stop, trip_segment, trip_day.
 * seats_taken/seats_offered are owned here (ADR-04).
 */
export const trip = pgTable(
  "trip",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    driverId: uuid("driver_id").notNull(),
    status: varchar("status", { length: 20 })
      .$type<"active" | "paused" | "removed">()
      .notNull()
      .default("active"),
    departureTime: varchar("departure_time", { length: 5 }).notNull(),
    seatsOffered: integer("seats_offered").notNull(),
    seatsTaken: integer("seats_taken").notNull().default(0),
    contributionPkr: integer("contribution_pkr").notNull(),
    vehicleType: varchar("vehicle_type", { length: 10 })
      .$type<"car" | "bike">()
      .notNull(),
    womenOnly: boolean("women_only").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("trip_driver_id_idx").on(table.driverId),
    index("trip_status_idx").on(table.status),
    check(
      "trip_seats_check",
      sql`${table.seatsOffered} >= 1 AND ${table.seatsTaken} >= 0 AND ${table.seatsTaken} <= ${table.seatsOffered}`,
    ),
    check("trip_contribution_check", sql`${table.contributionPkr} >= 0`),
  ],
);

export const tripDay = pgTable(
  "trip_day",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(),
  },
  (table) => [
    uniqueIndex("trip_day_trip_day_unique").on(table.tripId, table.dayOfWeek),
    check(
      "trip_day_dow_check",
      sql`${table.dayOfWeek} >= 1 AND ${table.dayOfWeek} <= 7`,
    ),
  ],
);

export const tripStop = pgTable(
  "trip_stop",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    placeId: uuid("place_id").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    uniqueIndex("trip_stop_trip_position_unique").on(
      table.tripId,
      table.position,
    ),
    index("trip_stop_place_id_idx").on(table.placeId),
    check(
      "trip_stop_position_check",
      sql`${table.position} >= 0 AND ${table.position} <= 4`,
    ),
  ],
);

export const tripSegment = pgTable(
  "trip_segment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    legIndex: integer("leg_index").notNull(),
    fromPlaceId: uuid("from_place_id").notNull(),
    toPlaceId: uuid("to_place_id").notNull(),
    minLat: doublePrecision("min_lat").notNull(),
    maxLat: doublePrecision("max_lat").notNull(),
    minLng: doublePrecision("min_lng").notNull(),
    maxLng: doublePrecision("max_lng").notNull(),
  },
  (table) => [
    uniqueIndex("trip_segment_trip_leg_unique").on(
      table.tripId,
      table.legIndex,
    ),
    index("trip_segment_box_idx").on(
      table.minLat,
      table.maxLat,
      table.minLng,
      table.maxLng,
    ),
    index("trip_segment_from_place_idx").on(table.fromPlaceId),
    index("trip_segment_to_place_idx").on(table.toPlaceId),
  ],
);
