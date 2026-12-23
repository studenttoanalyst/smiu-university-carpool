import {
  TripCreateBodySchema,
  TripSearchQuerySchema,
  TripUpdateBodySchema,
  type Place,
  type TripCreateBody,
  type TripSearchQuery,
  type TripSearchResponse,
  type TripSummary,
  type TripUpdateBody,
} from "@smiu/contract";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  runUnitOfWork,
  systemClock,
  type Clock,
  type DomainEvent,
  type EventBus,
  type TransactionManager,
} from "@smiu/platform";
import {
  canSee,
  type UserProfileView,
  type VisibilityScope,
} from "../identity-access";
import {
  boundingBoxForSegment,
  expandBoundingBox,
  haversineKm,
  matchRoute,
  pointInBoundingBox,
  type RoutePoint,
} from "../places";
import {
  MAX_ACTIVE_TRIPS_PER_USER,
  STALE_TRIP_INACTIVITY_MS,
  TRIP_SEARCH_FALLBACK_RADIUS_KM,
  TRIP_SEARCH_PAGE_SIZE,
  TRIP_SEARCH_RADIUS_KM,
  TRIP_SEGMENT_BOX_PADDING_KM,
  type SeatRequestTripView,
  type TripRecord,
  type TripSegmentRecord,
  type TripStopRecord,
  type TripsRepository,
} from "./types";

export interface TripsIdentityPort<Tx> {
  visibilityScope(tx: Tx, viewerId: string): Promise<VisibilityScope>;
  getUserProfileInTx(tx: Tx, userId: string): Promise<UserProfileView | null>;
}

export interface TripsPlacesPort {
  placeById(id: string): Place | null;
}

export interface TripsServiceDeps<Tx> {
  repo: TripsRepository<Tx>;
  places: TripsPlacesPort;
  identity: TripsIdentityPort<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

interface TripDetail {
  trip: TripRecord;
  profile: UserProfileView | null;
  stops: TripStopRecord[];
  segments: TripSegmentRecord[];
  days: number[];
  stopPlaces: Place[];
}

function validateStopPlaces(
  places: TripsPlacesPort,
  stopPlaceIds: string[],
): Place[] {
  if (stopPlaceIds.length < 2 || stopPlaceIds.length > 5) {
    throw badRequest("A trip needs between 2 and 5 stops.");
  }
  const resolved: Place[] = [];
  for (const placeId of stopPlaceIds) {
    const place = places.placeById(placeId);
    if (!place) throw badRequest("Unknown stop place.");
    resolved.push(place);
  }
  return resolved;
}

function buildSegments(
  stops: Place[],
): Array<Omit<TripSegmentRecord, "tripId">> {
  const segments: Array<Omit<TripSegmentRecord, "tripId">> = [];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const from = stops[i]!;
    const to = stops[i + 1]!;
    const box = boundingBoxForSegment(from, to, TRIP_SEGMENT_BOX_PADDING_KM);
    segments.push({
      legIndex: i,
      fromPlaceId: from.id,
      toPlaceId: to.id,
      minLat: box.minLat,
      maxLat: box.maxLat,
      minLng: box.minLng,
      maxLng: box.maxLng,
    });
  }
  return segments;
}

export class TripsService<Tx = unknown> {
  private readonly deps: TripsServiceDeps<Tx>;
  private readonly repo: TripsRepository<Tx>;
  private readonly places: TripsPlacesPort;
  private readonly identity: TripsIdentityPort<Tx>;
  private readonly clock: Clock;

  constructor(deps: TripsServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.places = deps.places;
    this.identity = deps.identity;
    this.clock = deps.clock ?? systemClock;
  }

  private async loadDetail(tx: Tx, trip: TripRecord): Promise<TripDetail> {
    const [profile, stops, segments, days] = await Promise.all([
      this.identity.getUserProfileInTx(tx, trip.driverId),
      this.repo.getTripStops(tx, trip.id),
      this.repo.getTripSegments(tx, trip.id),
      this.repo.getTripDays(tx, trip.id),
    ]);
    const stopPlaces: Place[] = [];
    for (const stop of stops) {
      const place = this.places.placeById(stop.placeId);
      if (place) stopPlaces.push(place);
    }
    return { trip, profile, stops, segments, days, stopPlaces };
  }

  private toSummary(
    detail: TripDetail,
    pickupDistanceKm?: number,
  ): TripSummary {
    const { trip, profile } = detail;
    const summary: TripSummary = {
      id: trip.id,
      driverId: trip.driverId,
      driverName: profile?.fullName ?? "",
      driverVerified: profile?.verificationStatus === "verified",
      status: trip.status,
      stops: detail.stopPlaces,
      daysOfWeek: detail.days,
      departureTime: trip.departureTime,
      seatsOffered: trip.seatsOffered,
      seatsTaken: trip.seatsTaken,
      contributionPkr: trip.contributionPkr,
      vehicleType: trip.vehicleType,
      womenOnly: trip.womenOnly,
    };
    if (pickupDistanceKm !== undefined) {
      summary.pickupDistanceKm = Number(pickupDistanceKm.toFixed(3));
    }
    return summary;
  }

  async post(driverId: string, input: TripCreateBody): Promise<TripSummary> {
    const parsed = TripCreateBodySchema.parse(input);
    const stopPlaces = validateStopPlaces(this.places, parsed.stopPlaceIds);
    const segments = buildSegments(stopPlaces);

    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const driver = await this.identity.getUserProfileInTx(tx, driverId);
      if (!driver || driver.accountStatus !== "active") {
        throw notFound("User not found.");
      }
      if (parsed.womenOnly === true && driver.verificationStatus !== "verified") {
        throw forbidden("Only verified students can post women-only trips.");
      }
      const activeCount = await this.repo.countActiveTripsByDriver(tx, driverId);
      if (activeCount >= MAX_ACTIVE_TRIPS_PER_USER) {
        throw conflict(
          `You can have at most ${MAX_ACTIVE_TRIPS_PER_USER} active trips.`,
        );
      }
      const now = this.clock.now();
      const trip = await this.repo.insertTrip(tx, {
        driverId,
        status: "active",
        departureTime: parsed.departureTime,
        seatsOffered: parsed.seatsOffered,
        seatsTaken: 0,
        contributionPkr: parsed.contributionPkr,
        vehicleType: parsed.vehicleType,
        womenOnly: parsed.womenOnly,
        notes: parsed.notes ?? null,
        createdAt: now,
        updatedAt: now,
      });
      await this.repo.replaceTripStops(
        tx,
        trip.id,
        stopPlaces.map((place, position) => ({ placeId: place.id, position })),
      );
      await this.repo.replaceTripSegments(tx, trip.id, segments);
      await this.repo.replaceTripDays(tx, trip.id, parsed.daysOfWeek);
      const detail = await this.loadDetail(tx, trip);
      return this.toSummary(detail);
    });
  }

  async listMine(driverId: string): Promise<TripSummary[]> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trips = (await this.repo.listTripsByDriver(tx, driverId))
        .filter((trip) => trip.status !== "removed")
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const summaries: TripSummary[] = [];
      for (const trip of trips) {
        summaries.push(this.toSummary(await this.loadDetail(tx, trip)));
      }
      return summaries;
    });
  }

  async getDetail(viewerId: string, tripId: string): Promise<TripSummary> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trip = await this.repo.findTripById(tx, tripId);
      if (!trip || trip.status === "removed") throw notFound("Trip not found.");
      const profile = await this.identity.getUserProfileInTx(tx, trip.driverId);
      if (!profile) throw notFound("Trip not found.");

      const isOwner = trip.driverId === viewerId;
      if (!isOwner) {
        const scope = await this.identity.visibilityScope(tx, viewerId);
        const visible = canSee(scope, {
          ownerId: trip.driverId,
          ownerAccountStatus: profile.accountStatus,
          status: trip.status,
          womenOnly: trip.womenOnly,
        });
        if (!visible) throw notFound("Trip not found.");
      } else if (trip.status !== "active" && trip.status !== "paused") {
        throw notFound("Trip not found.");
      }

      return this.toSummary(await this.loadDetail(tx, trip));
    });
  }

  async search(viewerId: string, query: TripSearchQuery): Promise<TripSearchResponse> {
    const parsed = TripSearchQuerySchema.parse(query);
    const fromPlace = parsed.fromPlaceId
      ? this.requirePlace(parsed.fromPlaceId)
      : null;
    const toPlace = parsed.toPlaceId ? this.requirePlace(parsed.toPlaceId) : null;

    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const scope = await this.identity.visibilityScope(tx, viewerId);
      const activeTrips = await this.repo.listActiveTrips(tx);
      const candidates: Array<{
        detail: TripDetail;
        routeResult: { pickupDistanceKm: number } | null;
      }> = [];

      for (const trip of activeTrips) {
        if (parsed.vehicleType && trip.vehicleType !== parsed.vehicleType) continue;
        if (
          parsed.womenOnly !== undefined &&
          trip.womenOnly !== parsed.womenOnly
        ) {
          continue;
        }
        const days = await this.repo.getTripDays(tx, trip.id);
        if (parsed.dayOfWeek !== undefined && !days.includes(parsed.dayOfWeek)) {
          continue;
        }

        const profile = await this.identity.getUserProfileInTx(tx, trip.driverId);
        if (!profile) continue;
        if (
          parsed.verifiedOnly === true &&
          profile.verificationStatus !== "verified"
        ) {
          continue;
        }
        const visible = canSee(scope, {
          ownerId: trip.driverId,
          ownerAccountStatus: profile.accountStatus,
          status: trip.status,
          womenOnly: trip.womenOnly,
        });
        if (!visible) continue;

        const note: TripDetail = await this.loadDetail(tx, trip);
        if (note.stopPlaces.length < 2) continue;
        candidates.push({ detail: note, routeResult: null });
      }

      const radiusList =
        fromPlace || toPlace
          ? [TRIP_SEARCH_RADIUS_KM, TRIP_SEARCH_FALLBACK_RADIUS_KM]
          : [TRIP_SEARCH_RADIUS_KM];

      for (const radiusKm of radiusList) {
        const matched: Array<{
          detail: TripDetail;
          pickupDistanceKm?: number;
        }> = [];

        for (const candidate of candidates) {
          const route = this.evaluateRoute(
            candidate.detail,
            fromPlace,
            toPlace,
            radiusKm,
          );
          if (!route.matched) continue;
          matched.push({
            detail: candidate.detail,
            ...(route.pickupDistanceKm !== undefined
              ? { pickupDistanceKm: route.pickupDistanceKm }
              : {}),
          });
        }

        if (matched.length > 0 || radiusKm === radiusList[radiusList.length - 1]) {
          matched.sort((a, b) => {
            if (
              a.pickupDistanceKm !== undefined &&
              b.pickupDistanceKm !== undefined &&
              a.pickupDistanceKm !== b.pickupDistanceKm
            ) {
              return a.pickupDistanceKm - b.pickupDistanceKm;
            }
            return a.detail.trip.departureTime.localeCompare(
              b.detail.trip.departureTime,
            );
          });
          const total = matched.length;
          const start = (parsed.page - 1) * TRIP_SEARCH_PAGE_SIZE;
          const pageItems = matched.slice(start, start + TRIP_SEARCH_PAGE_SIZE);
          return {
            items: pageItems.map((item) =>
              this.toSummary(item.detail, item.pickupDistanceKm),
            ),
            total,
            radiusKm,
          };
        }
      }

      return { items: [], total: 0, radiusKm: TRIP_SEARCH_RADIUS_KM };
    });
  }

  private requirePlace(placeId: string): Place {
    const place = this.places.placeById(placeId);
    if (!place) throw badRequest("Unknown place.");
    return place;
  }

  private evaluateRoute(
    detail: TripDetail,
    fromPlace: Place | null,
    toPlace: Place | null,
    radiusKm: number,
  ): { matched: boolean; pickupDistanceKm?: number } {
    if (!fromPlace && !toPlace) return { matched: true };

    const routePoints: RoutePoint[] = detail.stopPlaces.map((place) => ({
      placeId: place.id,
      lat: place.lat,
      lng: place.lng,
    }));

    if (fromPlace && toPlace) {
      // Bounding-box pre-filter using padded segment boxes (ADR-12).
      const extraPad = Math.max(0, radiusKm - TRIP_SEGMENT_BOX_PADDING_KM);
      const fromInBox = detail.segments.some((segment) =>
        pointInBoundingBox(
          fromPlace,
          expandBoundingBox(
            {
              minLat: segment.minLat,
              maxLat: segment.maxLat,
              minLng: segment.minLng,
              maxLng: segment.maxLng,
            },
            extraPad,
          ),
        ),
      );
      const toInBox = detail.segments.some((segment) =>
        pointInBoundingBox(
          toPlace,
          expandBoundingBox(
            {
              minLat: segment.minLat,
              maxLat: segment.maxLat,
              minLng: segment.minLng,
              maxLng: segment.maxLng,
            },
            extraPad,
          ),
        ),
      );
      if (!fromInBox || !toInBox) return { matched: false };

      const result = matchRoute(
        routePoints,
        {
          from: { lat: fromPlace.lat, lng: fromPlace.lng },
          to: { lat: toPlace.lat, lng: toPlace.lng },
          fromPlaceId: fromPlace.id,
          toPlaceId: toPlace.id,
        },
        { radiusKm },
      );
      if (!result) return { matched: false };
      return { matched: true, pickupDistanceKm: result.pickupDistanceKm };
    }

    const target = fromPlace ?? toPlace!;
    let best: number | null = null;
    for (const stop of detail.stopPlaces) {
      const distance = haversineKm(target, stop);
      if (distance <= radiusKm && (best === null || distance < best)) {
        best = distance;
      }
    }
    return best === null
      ? { matched: false }
      : { matched: true, pickupDistanceKm: best };
  }

  async edit(
    driverId: string,
    tripId: string,
    input: TripUpdateBody,
  ): Promise<TripSummary> {
    const parsed = TripUpdateBodySchema.parse(input);
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trip = await this.repo.findTripById(tx, tripId);
      if (!trip || trip.status === "removed" || trip.driverId !== driverId) {
        throw notFound("Trip not found.");
      }

      if (
        parsed.seatsOffered !== undefined &&
        parsed.seatsOffered < trip.seatsTaken
      ) {
        throw conflict("Seats offered cannot be less than seats taken.");
      }
      if (parsed.status === "active" && trip.status !== "active") {
        const activeCount = await this.repo.countActiveTripsByDriver(tx, driverId);
        if (activeCount >= MAX_ACTIVE_TRIPS_PER_USER) {
          throw conflict(
            `You can have at most ${MAX_ACTIVE_TRIPS_PER_USER} active trips.`,
          );
        }
      }

      let stopPlaces: Place[] | null = null;
      if (parsed.stopPlaceIds !== undefined) {
        stopPlaces = validateStopPlaces(this.places, parsed.stopPlaceIds);
      }

      const now = this.clock.now();
      if (parsed.womenOnly === true) {
        const driver = await this.identity.getUserProfileInTx(tx, driverId);
        if (!driver || driver.verificationStatus !== "verified") {
          throw forbidden("Only verified students can post women-only trips.");
        }
      }
      const nextStatus = parsed.status ?? trip.status;
      const updated = await this.repo.updateTrip(tx, trip.id, {
        ...(parsed.departureTime !== undefined
          ? { departureTime: parsed.departureTime }
          : {}),
        ...(parsed.seatsOffered !== undefined
          ? { seatsOffered: parsed.seatsOffered }
          : {}),
        ...(parsed.contributionPkr !== undefined
          ? { contributionPkr: parsed.contributionPkr }
          : {}),
        ...(parsed.vehicleType !== undefined
          ? { vehicleType: parsed.vehicleType }
          : {}),
        ...(parsed.womenOnly !== undefined
          ? { womenOnly: parsed.womenOnly }
          : {}),
        ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        updatedAt: now,
      });
      if (!updated) throw notFound("Trip not found.");

      if (stopPlaces) {
        await this.repo.replaceTripStops(
          tx,
          trip.id,
          stopPlaces.map((place, position) => ({ placeId: place.id, position })),
        );
        await this.repo.replaceTripSegments(tx, trip.id, buildSegments(stopPlaces));
      }
      if (parsed.daysOfWeek !== undefined) {
        await this.repo.replaceTripDays(tx, trip.id, parsed.daysOfWeek);
      }

      if (updated.status === "paused") {
        uow.publish({ type: "TripPaused", payload: { tripId: trip.id } });
      } else {
        uow.publish({ type: "TripChanged", payload: { tripId: trip.id } });
      }

      return this.toSummary(await this.loadDetail(tx, updated));
    });
  }

  async pause(driverId: string, tripId: string): Promise<TripSummary> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trip = await this.repo.findTripById(tx, tripId);
      if (!trip || trip.status === "removed" || trip.driverId !== driverId) {
        throw notFound("Trip not found.");
      }
      if (trip.status === "paused") {
        return this.toSummary(await this.loadDetail(tx, trip));
      }
      const updated = await this.repo.updateTrip(tx, trip.id, {
        status: "paused",
        updatedAt: this.clock.now(),
      });
      if (!updated) throw notFound("Trip not found.");
      uow.publish({ type: "TripPaused", payload: { tripId: trip.id } });
      return this.toSummary(await this.loadDetail(tx, updated));
    });
  }

  async remove(driverId: string, tripId: string): Promise<void> {
    await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trip = await this.repo.findTripById(tx, tripId);
      if (!trip || trip.driverId !== driverId) {
        throw notFound("Trip not found.");
      }
      if (trip.status === "removed") return;
      await this.repo.updateTrip(tx, trip.id, {
        status: "removed",
        updatedAt: this.clock.now(),
      });
      uow.publish({ type: "TripRemoved", payload: { tripId: trip.id } });
    });
  }

  async reserveSeatInTx(tx: Tx, tripId: string): Promise<boolean> {
    return this.repo.reserveSeat(tx, tripId);
  }

  async releaseSeatInTx(tx: Tx, tripId: string): Promise<boolean> {
    return this.repo.releaseSeat(tx, tripId);
  }

  async reserveSeat(tripId: string): Promise<boolean> {
    return runUnitOfWork(this.deps, (uow) =>
      this.reserveSeatInTx(uow.tx, tripId),
    );
  }

  async releaseSeat(tripId: string): Promise<boolean> {
    return runUnitOfWork(this.deps, (uow) =>
      this.releaseSeatInTx(uow.tx, tripId),
    );
  }

  /**
   * In-transaction reaction to account moderation: pause active trips on
   * suspend or remove them on ban. Returns the IDs that changed.
   */
  async setTripsStatusByDriverInTx(
    tx: Tx,
    driverId: string,
    mode: "pause" | "remove",
  ): Promise<string[]> {
    const trips = await this.repo.listTripsByDriver(tx, driverId);
    const changed: string[] = [];
    const now = this.clock.now();
    for (const trip of trips) {
      if (mode === "remove") {
        if (trip.status === "removed") continue;
        const updated = await this.repo.updateTrip(tx, trip.id, {
          status: "removed",
          updatedAt: now,
        });
        if (updated) changed.push(trip.id);
      } else {
        if (trip.status !== "active") continue;
        const updated = await this.repo.updateTrip(tx, trip.id, {
          status: "paused",
          updatedAt: now,
        });
        if (updated) changed.push(trip.id);
      }
    }
    return changed;
  }

  /** Minimal trip info needed by seat-requests inside its transaction. */
  async getTripForSeatRequestInTx(
    tx: Tx,
    tripId: string,
  ): Promise<SeatRequestTripView | null> {
    const trip = await this.repo.findTripById(tx, tripId);
    if (!trip) return null;
    const profile = await this.identity.getUserProfileInTx(tx, trip.driverId);
    return {
      id: trip.id,
      driverId: trip.driverId,
      status: trip.status,
      womenOnly: trip.womenOnly,
      seatsOffered: trip.seatsOffered,
      seatsTaken: trip.seatsTaken,
      driverAccountStatus: profile?.accountStatus ?? "active",
    };
  }

  /** Admin takedown: remove any trip and notify SeatRequests in one transaction. */
  async takedownTripInTx(tx: Tx, tripId: string): Promise<TripRecord> {
    const trip = await this.repo.findTripById(tx, tripId);
    if (!trip || trip.status === "removed") {
      throw notFound("Trip not found.");
    }
    const updated = await this.repo.updateTrip(tx, trip.id, {
      status: "removed",
      updatedAt: this.clock.now(),
    });
    if (!updated) throw notFound("Trip not found.");
    return updated;
  }

  /** Scheduled cleanup: auto-pause trips untouched for 30 days (ADR-14). */
  async autoPauseStaleTrips(now: Date = this.clock.now()): Promise<number> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const cutoff = new Date(now.getTime() - STALE_TRIP_INACTIVITY_MS);
      const stale = await this.repo.listStaleActiveTrips(tx, cutoff);
      let paused = 0;
      for (const item of stale) {
        const updated = await this.repo.updateTrip(tx, item.id, {
          status: "paused",
          updatedAt: now,
        });
        if (updated) {
          paused += 1;
          uow.publish({ type: "TripPaused", payload: { tripId: item.id } });
        }
      }
      return paused;
    });
  }

  async listAllTripsInTx(tx: Tx): Promise<TripRecord[]> {
    return this.repo.listAllTrips(tx);
  }

  async countStatsInTx(
    tx: Tx,
    since: Date,
  ): Promise<{ activeTrips: number; tripsCreatedSince: number }> {
    const [active, created] = await Promise.all([
      this.repo.listActiveTrips(tx),
      this.repo.countTripsCreatedSince(tx, since),
    ]);
    return { activeTrips: active.length, tripsCreatedSince: created };
  }
}

export function registerTripsModerationListeners<Tx>(
  eventBus: EventBus,
  service: TripsService<Tx>,
): () => void {
  const unsubscribers: Array<() => void> = [];

  unsubscribers.push(
    eventBus.subscribe("AccountSuspended", async (event, context) => {
      const userId = event.payload.userId;
      if (!userId) return;
      const tripIds = await service.setTripsStatusByDriverInTx(
        context.tx as Tx,
        userId,
        "pause",
      );
      for (const tripId of tripIds) {
        context.publish({ type: "TripPaused", payload: { tripId } });
      }
    }),
  );

  for (const type of ["AccountBanned", "AccountDeleted"] as const) {
    unsubscribers.push(
      eventBus.subscribe(type, async (event, context) => {
        const userId = event.payload.userId;
        if (!userId) return;
        const tripIds = await service.setTripsStatusByDriverInTx(
          context.tx as Tx,
          userId,
          "remove",
        );
        for (const tripId of tripIds) {
          context.publish({ type: "TripRemoved", payload: { tripId } });
        }
      }),
    );
  }

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}
