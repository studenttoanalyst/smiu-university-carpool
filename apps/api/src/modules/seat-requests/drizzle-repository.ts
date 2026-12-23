import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SeatRequestStatus } from "@smiu/contract";
import { seatRequest } from "./schema";
import type { SeatRequestRecord, SeatRequestRepository } from "./repository";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleSeatRequestRepository<Tx = unknown>(
  db: DrizzleRunner,
): SeatRequestRepository<Tx> {
  return {
    async insertSeatRequest(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(seatRequest)
        .values({
          tripId: input.tripId,
          riderId: input.riderId,
          note: input.note ?? null,
          status: input.status ?? "pending",
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
        })
        .returning();
      return { ...rows[0]! } as SeatRequestRecord;
    },

    async findById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(eq(seatRequest.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as SeatRequestRecord) : null;
    },

    async findByIdForUpdate(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(eq(seatRequest.id, id))
        .for("update")
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as SeatRequestRecord) : null;
    },

    async listByRider(tx, riderId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(eq(seatRequest.riderId, riderId))
        .orderBy(desc(seatRequest.createdAt));
      return rows.map((row) => ({ ...row }) as SeatRequestRecord);
    },

    async listByTrip(tx, tripId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(eq(seatRequest.tripId, tripId));
      return rows.map((row) => ({ ...row }) as SeatRequestRecord);
    },

    async findOpenByRiderAndTrip(tx, riderId, tripId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(
          and(
            eq(seatRequest.riderId, riderId),
            eq(seatRequest.tripId, tripId),
            or(
              eq(seatRequest.status, "pending"),
              eq(seatRequest.status, "accepted"),
            ),
          ),
        )
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as SeatRequestRecord) : null;
    },

    async updateStatusIfCurrent(tx, id, expectedStatus, nextStatus, patch) {
      const rows = await asRunner(db, tx)
        .update(seatRequest)
        .set({
          status: nextStatus,
          ...(patch?.decidedAt !== undefined
            ? { decidedAt: patch.decidedAt }
            : {}),
          ...(patch?.updatedAt !== undefined
            ? { updatedAt: patch.updatedAt }
            : {}),
        })
        .where(
          and(
            eq(seatRequest.id, id),
            eq(seatRequest.status, expectedStatus),
          ),
        )
        .returning({ id: seatRequest.id });
      return rows.length > 0;
    },

    async updateStatusesByTripIfCurrent(
      tx,
      tripId,
      expectedStatus,
      nextStatus,
      patch,
    ) {
      const rows = await asRunner(db, tx)
        .update(seatRequest)
        .set({
          status: nextStatus,
          ...(patch?.decidedAt !== undefined
            ? { decidedAt: patch.decidedAt }
            : {}),
          ...(patch?.updatedAt !== undefined
            ? { updatedAt: patch.updatedAt }
            : {}),
        })
        .where(
          and(
            eq(seatRequest.tripId, tripId),
            eq(seatRequest.status, expectedStatus),
          ),
        )
        .returning({ id: seatRequest.id });
      return rows.length;
    },

    async listPendingCreatedBefore(tx, cutoff) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(
          and(
            eq(seatRequest.status, "pending"),
            lte(seatRequest.createdAt, cutoff),
          ),
        );
      return rows.map((row) => ({ ...row }) as SeatRequestRecord);
    },

    async listByStatus(tx, status: SeatRequestStatus) {
      const rows = await asRunner(db, tx)
        .select()
        .from(seatRequest)
        .where(eq(seatRequest.status, status));
      return rows.map((row) => ({ ...row }) as SeatRequestRecord);
    },

    async countPendingByRider(tx, riderId) {
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(seatRequest)
        .where(
          and(
            eq(seatRequest.riderId, riderId),
            eq(seatRequest.status, "pending"),
          ),
        );
      return rows[0]?.count ?? 0;
    },

    async countAcceptedByTrip(tx) {
      const rows = await asRunner(db, tx)
        .select({
          tripId: seatRequest.tripId,
          count: sql<number>`count(*)::int`,
        })
        .from(seatRequest)
        .where(eq(seatRequest.status, "accepted"))
        .groupBy(seatRequest.tripId);
      const map = new Map<string, number>();
      for (const row of rows) {
        map.set(row.tripId, row.count);
      }
      return map;
    },

    async countCreatedSince(tx, since, status) {
      const conditions = [gte(seatRequest.createdAt, since)];
      if (status !== undefined) {
        conditions.push(eq(seatRequest.status, status));
      }
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(seatRequest)
        .where(and(...conditions));
      return rows[0]?.count ?? 0;
    },
  };
}
