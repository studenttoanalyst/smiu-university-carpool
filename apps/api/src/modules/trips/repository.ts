import { randomUUID } from "node:crypto";
import type {
  TripRecord,
  TripSegmentRecord,
  TripStopRecord,
  TripsRepository,
} from "./types";

interface TripsMemoryState {
  trips: Map<string, TripRecord>;
  stops: Map<string, TripStopRecord[]>;
  segments: Map<string, TripSegmentRecord[]>;
  days: Map<string, number[]>;
}

export function createInMemoryTripsRepository(
  initialState?: Partial<TripsMemoryState>,
): TripsRepository<unknown> & { state: TripsMemoryState } {
  const state: TripsMemoryState = {
    trips: new Map(initialState?.trips ?? []),
    stops: new Map(
      [...(initialState?.stops ?? [])].map(([k, v]) => [k, v.map((s) => ({ ...s }))]),
    ),
    segments: new Map(
      [...(initialState?.segments ?? [])].map(([k, v]) => [k, v.map((s) => ({ ...s }))]),
    ),
    days: new Map(
      [...(initialState?.days ?? [])].map(([k, v]) => [k, [...v]]),
    ),
  };

  const cloneTrip = (trip: TripRecord): TripRecord => ({ ...trip });

  return {
    state,

    async insertTrip(_tx, input) {
      const record: TripRecord = {
        id: randomUUID(),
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
      };
      state.trips.set(record.id, record);
      state.stops.set(record.id, []);
      state.segments.set(record.id, []);
      state.days.set(record.id, []);
      return cloneTrip(record);
    },
    async findTripById(_tx, id) {
      const row = state.trips.get(id);
      return row ? cloneTrip(row) : null;
    },
    async listTripsByDriver(_tx, driverId) {
      return [...state.trips.values()]
        .filter((trip) => trip.driverId === driverId)
        .map(cloneTrip);
    },
    async countActiveTripsByDriver(_tx, driverId) {
      let count = 0;
      for (const trip of state.trips.values()) {
        if (trip.driverId === driverId && trip.status === "active") count += 1;
      }
      return count;
    },
    async listActiveTrips(_tx) {
      return [...state.trips.values()]
        .filter((trip) => trip.status === "active")
        .map(cloneTrip);
    },
    async listAllTrips(_tx) {
      return [...state.trips.values()].map(cloneTrip);
    },
    async listStaleActiveTrips(_tx, inactiveBefore) {
      return [...state.trips.values()]
        .filter(
          (trip) =>
            trip.status === "active" &&
            trip.updatedAt.getTime() <= inactiveBefore.getTime(),
        )
        .map(cloneTrip);
    },
    async countTripsCreatedSince(_tx, since) {
      let count = 0;
      for (const trip of state.trips.values()) {
        if (trip.createdAt.getTime() >= since.getTime()) count += 1;
      }
      return count;
    },
    async updateTrip(_tx, id, patch) {
      const row = state.trips.get(id);
      if (!row) return null;
      const updated: TripRecord = { ...row, ...patch };
      state.trips.set(id, updated);
      return cloneTrip(updated);
    },

    async replaceTripStops(_tx, tripId, stops) {
      state.stops.set(
        tripId,
        stops.map((stop) => ({
          tripId,
          placeId: stop.placeId,
          position: stop.position,
        })),
      );
    },
    async replaceTripSegments(_tx, tripId, segments) {
      state.segments.set(
        tripId,
        segments.map((segment) => ({ tripId, ...segment })),
      );
    },
    async replaceTripDays(_tx, tripId, daysOfWeek) {
      state.days.set(tripId, [...daysOfWeek]);
    },
    async getTripStops(_tx, tripId) {
      return (state.stops.get(tripId) ?? [])
        .map((stop) => ({ ...stop }))
        .sort((a, b) => a.position - b.position);
    },
    async getTripSegments(_tx, tripId) {
      return (state.segments.get(tripId) ?? [])
        .map((segment) => ({ ...segment }))
        .sort((a, b) => a.legIndex - b.legIndex);
    },
    async getTripDays(_tx, tripId) {
      return [...(state.days.get(tripId) ?? [])].sort((a, b) => a - b);
    },

    async reserveSeat(_tx, tripId) {
      const row = state.trips.get(tripId);
      if (!row) return false;
      // Single atomic conditional update equivalent (ADR-04).
      if (row.status !== "active" || row.seatsTaken >= row.seatsOffered) {
        return false;
      }
      state.trips.set(tripId, { ...row, seatsTaken: row.seatsTaken + 1 });
      return true;
    },
    async releaseSeat(_tx, tripId) {
      const row = state.trips.get(tripId);
      if (!row) return false;
      if (row.seatsTaken <= 0) return false;
      state.trips.set(tripId, { ...row, seatsTaken: row.seatsTaken - 1 });
      return true;
    },
  };
}
