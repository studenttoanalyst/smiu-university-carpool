import { and, asc, eq, gte, gt, lte, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { trip, tripDay, tripSegment, tripStop } from "./schema";
import type { TripRecord, TripsRepository } from "./types";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

function asRunner(db: DrizzleRunner, tx: unknown): DrizzleRunner {
  return (tx as DrizzleRunner | undefined) ?? db;
}

export function createDrizzleTripsRepository<Tx = unknown>(
  db: DrizzleRunner,
): TripsRepository<Tx> {
  return {
    async insertTrip(tx, input) {
      const rows = await asRunner(db, tx)
        .insert(trip)
        .values({
          driverId: input.driverId,
          status: input.status ?? "active",
          departureTime: input.departureTime,
          seatsOffered: input.seatsOffered,
          seatsTaken: input.seatsTaken ?? 0,
          contributionPkr: input.contributionPkr,
          vehicleType: input.vehicleType,
          womenOnly: input.womenOnly ?? false,
          notes: input.notes ?? null,
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
        })
        .returning();
      return { ...rows[0]! } as TripRecord;
    },

    async findTripById(tx, id) {
      const rows = await asRunner(db, tx)
        .select()
        .from(trip)
        .where(eq(trip.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as TripRecord) : null;
    },

    async listTripsByDriver(tx, driverId) {
      const rows = await asRunner(db, tx)
        .select()
        .from(trip)
        .where(eq(trip.driverId, driverId));
      return rows.map((row) => ({ ...row }) as TripRecord);
    },

    async countActiveTripsByDriver(tx, driverId) {
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(trip)
        .where(and(eq(trip.driverId, driverId), eq(trip.status, "active")));
      return rows[0]?.count ?? 0;
    },

    async listActiveTrips(tx) {
      const rows = await asRunner(db, tx)
        .select()
        .from(trip)
        .where(eq(trip.status, "active"));
      return rows.map((row) => ({ ...row }) as TripRecord);
    },

    async listAllTrips(tx) {
      const rows = await asRunner(db, tx).select().from(trip);
      return rows.map((row) => ({ ...row }) as TripRecord);
    },

    async listStaleActiveTrips(tx, inactiveBefore) {
      const rows = await asRunner(db, tx)
        .select()
        .from(trip)
        .where(
          and(eq(trip.status, "active"), lte(trip.updatedAt, inactiveBefore)),
        );
      return rows.map((row) => ({ ...row }) as TripRecord);
    },

    async countTripsCreatedSince(tx, since) {
      const rows = await asRunner(db, tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(trip)
        .where(gte(trip.createdAt, since));
      return rows[0]?.count ?? 0;
    },

    async updateTrip(tx, id, patch) {
      const rows = await asRunner(db, tx)
        .update(trip)
        .set(patch)
        .where(eq(trip.id, id))
        .returning();
      return rows[0] ? ({ ...rows[0] } as TripRecord) : null;
    },

    async replaceTripStops(tx, tripId, stops) {
      const runner = asRunner(db, tx);
      await runner.delete(tripStop).where(eq(tripStop.tripId, tripId));
      if (stops.length === 0) return;
      await runner.insert(tripStop).values(
        stops.map((stop) => ({
          tripId,
          placeId: stop.placeId,
          position: stop.position,
        })),
      );
    },

    async replaceTripSegments(tx, tripId, segments) {
      const runner = asRunner(db, tx);
      await runner.delete(tripSegment).where(eq(tripSegment.tripId, tripId));
      if (segments.length === 0) return;
      await runner.insert(tripSegment).values(
        segments.map((segment) => ({
          tripId,
          legIndex: segment.legIndex,
          fromPlaceId: segment.fromPlaceId,
          toPlaceId: segment.toPlaceId,
          minLat: segment.minLat,
          maxLat: segment.maxLat,
          minLng: segment.minLng,
          maxLng: segment.maxLng,
        })),
      );
    },

    async replaceTripDays(tx, tripId, daysOfWeek) {
      const runner = asRunner(db, tx);
      await runner.delete(tripDay).where(eq(tripDay.tripId, tripId));
      if (daysOfWeek.length === 0) return;
      await runner.insert(tripDay).values(
        daysOfWeek.map((dayOfWeek) => ({
          tripId,
          dayOfWeek,
        })),
      );
    },

    async getTripStops(tx, tripId) {
      const rows = await asRunner(db, tx)
        .select({
          tripId: tripStop.tripId,
          placeId: tripStop.placeId,
          position: tripStop.position,
        })
        .from(tripStop)
        .where(eq(tripStop.tripId, tripId))
        .orderBy(asc(tripStop.position));
      return rows;
    },

    async getTripSegments(tx, tripId) {
      const rows = await asRunner(db, tx)
        .select({
          tripId: tripSegment.tripId,
          legIndex: tripSegment.legIndex,
          fromPlaceId: tripSegment.fromPlaceId,
          toPlaceId: tripSegment.toPlaceId,
          minLat: tripSegment.minLat,
          maxLat: tripSegment.maxLat,
          minLng: tripSegment.minLng,
          maxLng: tripSegment.maxLng,
        })
        .from(tripSegment)
        .where(eq(tripSegment.tripId, tripId))
        .orderBy(asc(tripSegment.legIndex));
      return rows;
    },

    async getTripDays(tx, tripId) {
      const rows = await asRunner(db, tx)
        .select({ dayOfWeek: tripDay.dayOfWeek })
        .from(tripDay)
        .where(eq(tripDay.tripId, tripId))
        .orderBy(asc(tripDay.dayOfWeek));
      return rows.map((r) => r.dayOfWeek);
    },

    async reserveSeat(tx, tripId) {
      const rows = await asRunner(db, tx)
        .update(trip)
        .set({
          seatsTaken: sql`${trip.seatsTaken} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(trip.id, tripId),
            eq(trip.status, "active"),
            lt(trip.seatsTaken, trip.seatsOffered),
          ),
        )
        .returning({ id: trip.id });
      return rows.length > 0;
    },

    async releaseSeat(tx, tripId) {
      const rows = await asRunner(db, tx)
        .update(trip)
        .set({
          seatsTaken: sql`${trip.seatsTaken} - 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(trip.id, tripId), gt(trip.seatsTaken, 0)))
        .returning({ id: trip.id });
      return rows.length > 0;
    },
  };
}
