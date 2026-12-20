import { sql } from "drizzle-orm";
import {
  boolean,
  check,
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
 * Chat tables (ADR-02). Owns: conversation, message.
 * Ordering: consecutive sequence_number per conversation.
 * Deduplication: unique (conversation_id, sender_id, client_message_id).
 */
export const conversation = pgTable(
  "conversation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id").notNull(),
    driverId: uuid("driver_id").notNull(),
    riderId: uuid("rider_id").notNull(),
    readOnly: boolean("read_only").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("conversation_trip_pair_unique").on(
      table.tripId,
      table.driverId,
      table.riderId,
    ),
    index("conversation_driver_id_idx").on(table.driverId),
    index("conversation_rider_id_idx").on(table.riderId),
  ],
);

export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id").notNull(),
    sequenceNumber: integer("sequence_number").notNull(),
    clientMessageId: uuid("client_message_id").notNull(),
    body: varchar("body", { length: 1000 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("message_conversation_sender_client_unique").on(
      table.conversationId,
      table.senderId,
      table.clientMessageId,
    ),
    uniqueIndex("message_conversation_sequence_unique").on(
      table.conversationId,
      table.sequenceNumber,
    ),
    index("message_conversation_sequence_idx").on(
      table.conversationId,
      table.sequenceNumber,
    ),
    check(
      "message_sequence_positive_check",
      sql`${table.sequenceNumber} >= 1`,
    ),
    check(
      "message_body_length_check",
      sql`char_length(${table.body}) >= 1 AND char_length(${table.body}) <= 1000`,
    ),
  ],
);
