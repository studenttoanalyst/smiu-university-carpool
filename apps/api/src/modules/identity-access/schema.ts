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
 * Identity & Access tables (ADR-02).
 * This module owns: user, profile, session, otp_challenge, terms_acceptance,
 * verification_request, block, banned_email_hash.
 */
export const user = pgTable(
  "user",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 320 }).notNull(),
    accountStatus: varchar("account_status", { length: 20 })
      .$type<"active" | "suspended" | "banned">()
      .notNull()
      .default("active"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("user_email_unique").on(table.email),
    index("user_account_status_idx").on(table.accountStatus),
  ],
);

export const profile = pgTable(
  "profile",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fullName: varchar("full_name", { length: 200 }).notNull().default(""),
    gender: varchar("gender", { length: 20 })
      .$type<"female" | "male" | "not_specified">()
      .notNull()
      .default("not_specified"),
    department: varchar("department", { length: 120 }),
    semester: varchar("semester", { length: 40 }),
    adultConfirmed: boolean("adult_confirmed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("profile_user_id_unique").on(table.userId)],
);

export const session = pgTable(
  "session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    kind: varchar("kind", { length: 20 })
      .$type<"mobile" | "admin">()
      .notNull()
      .default("mobile"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("session_token_hash_unique").on(table.tokenHash),
    index("session_user_id_idx").on(table.userId),
  ],
);

export const otpChallenge = pgTable(
  "otp_challenge",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 320 }).notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("otp_challenge_email_created_idx").on(table.email, table.createdAt),
    index("otp_challenge_expires_at_idx").on(table.expiresAt),
    check("otp_challenge_attempts_check", sql`${table.attempts} >= 0`),
  ],
);

export const termsAcceptance = pgTable(
  "terms_acceptance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    termsVersion: varchar("terms_version", { length: 40 }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("terms_acceptance_user_version_unique").on(
      table.userId,
      table.termsVersion,
    ),
  ],
);

export const verificationRequest = pgTable(
  "verification_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    cardFilePath: text("card_file_path").notNull(),
    status: varchar("status", { length: 20 })
      .$type<"pending" | "approved" | "rejected" | "revoked">()
      .notNull()
      .default("pending"),
    reason: text("reason"),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("verification_request_user_status_idx").on(
      table.userId,
      table.status,
    ),
    index("verification_request_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
);

export const block = pgTable(
  "block",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("block_pair_unique").on(table.blockerId, table.blockedId),
    index("block_blocked_id_idx").on(table.blockedId),
    check("block_not_self_check", sql`${table.blockerId} <> ${table.blockedId}`),
  ],
);

export const bannedEmailHash = pgTable("banned_email_hash", {
  emailHash: varchar("email_hash", { length: 128 }).primaryKey(),
  reason: text("reason"),
  bannedAt: timestamp("banned_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
