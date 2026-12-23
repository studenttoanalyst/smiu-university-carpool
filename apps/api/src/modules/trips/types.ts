import type { VehicleType } from "@smiu/contract";
import type { AccountStatus } from "@smiu/contract";

export type TripStatus = "active" | "paused" | "removed";

export const TRIP_MAX_STOPS = 5 as const;
export const TRIP_MIN_STOPS = 2 as const;
export const TRIP_SEARCH_RADIUS_KM = 1.5 as const;
export const TRIP_SEARCH_FALLBACK_RADIUS_KM = 3 as const;
export const TRIP_SEGMENT_BOX_PADDING_KM = 3 as const;
export const TRIP_SEARCH_PAGE_SIZE = 20 as const;
export const MAX_ACTIVE_TRIPS_PER_USER = 5 as const;
export const STALE_TRIP_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000;

export interface TripRecord {
  id: string;
  driverId: string;
  status: TripStatus;
  departureTime: string;
  seatsOffered: number;
  seatsTaken: number;
  contributionPkr: number;
  vehicleType: VehicleType;
  womenOnly: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TripStopRecord {
  tripId: string;
  placeId: string;
  position: number;
}

export interface TripSegmentRecord {
  tripId: string;
  legIndex: number;
  fromPlaceId: string;
  toPlaceId: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface SeatRequestTripView {
  id: string;
  driverId: string;
  status: TripStatus;
  womenOnly: boolean;
  seatsOffered: number;
  seatsTaken: number;
  driverAccountStatus: AccountStatus;
}

/**
 * Storage port for Trips. Methods take the active transaction so seat
 * reservations share the caller's unit of work (ADR-04, ADR-09).
 */
export interface TripsRepository<Tx = unknown> {
  insertTrip(
    tx: Tx,
    input: {
      driverId: string;
      status?: TripStatus;
      departureTime: string;
      seatsOffered: number;
      seatsTaken?: number;
      contributionPkr: number;
      vehicleType: VehicleType;
      womenOnly?: boolean;
      notes?: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
  ): Promise<TripRecord>;
  findTripById(tx: Tx, id: string): Promise<TripRecord | null>;
  listTripsByDriver(tx: Tx, driverId: string): Promise<TripRecord[]>;
  countActiveTripsByDriver(tx: Tx, driverId: string): Promise<number>;
  listActiveTrips(tx: Tx): Promise<TripRecord[]>;
  listAllTrips(tx: Tx): Promise<TripRecord[]>;
  listStaleActiveTrips(tx: Tx, inactiveBefore: Date): Promise<TripRecord[]>;
  countTripsCreatedSince(tx: Tx, since: Date): Promise<number>;
  updateTrip(
    tx: Tx,
    id: string,
    patch: Partial<
      Pick<
        TripRecord,
        | "status"
        | "departureTime"
        | "seatsOffered"
        | "seatsTaken"
        | "contributionPkr"
        | "vehicleType"
        | "womenOnly"
        | "notes"
        | "updatedAt"
      >
    >,
  ): Promise<TripRecord | null>;

  replaceTripStops(
    tx: Tx,
    tripId: string,
    stops: ReadonlyArray<{ placeId: string; position: number }>,
  ): Promise<void>;
  replaceTripSegments(
    tx: Tx,
    tripId: string,
    segments: ReadonlyArray<Omit<TripSegmentRecord, "tripId">>,
  ): Promise<void>;
  replaceTripDays(tx: Tx, tripId: string, daysOfWeek: ReadonlyArray<number>): Promise<void>;
  getTripStops(tx: Tx, tripId: string): Promise<TripStopRecord[]>;
  getTripSegments(tx: Tx, tripId: string): Promise<TripSegmentRecord[]>;
  getTripDays(tx: Tx, tripId: string): Promise<number[]>;

  /** Atomic conditional increment: only active trips with a free seat. */
  reserveSeat(tx: Tx, tripId: string): Promise<boolean>;
  /** Atomic decrement: never goes below zero. */
  releaseSeat(tx: Tx, tripId: string): Promise<boolean>;
}
