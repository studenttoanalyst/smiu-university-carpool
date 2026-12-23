import {
  SeatRequestBodySchema,
  type SeatRequest,
  type SeatRequestBody,
  type SeatRequestStatus,
} from "@smiu/contract";
import {
  conflict,
  notFound,
  runUnitOfWork,
  systemClock,
  type Clock,
  type DomainEvent,
  type EventBus,
  type TransactionManager,
  type UnitOfWork,
} from "@smiu/platform";
import type {
  VisibilityScope,
  VisibilityTarget,
} from "../identity-access";
import type { SeatRequestTripView } from "../trips";
import type { SeatRequestRecord, SeatRequestRepository } from "./repository";
import {
  MAX_PENDING_SEAT_REQUESTS_PER_USER,
  SEAT_REQUEST_EXPIRY_MS,
} from "./repository";

export interface SeatRequestsTripsPort<Tx> {
  getTripForSeatRequestInTx(
    tx: Tx,
    tripId: string,
  ): Promise<SeatRequestTripView | null>;
  reserveSeatInTx(tx: Tx, tripId: string): Promise<boolean>;
  releaseSeatInTx(tx: Tx, tripId: string): Promise<boolean>;
  listAllTripsInTx?(tx: Tx): Promise<Array<{ id: string; status: string; seatsTaken: number }>>;
}

export interface SeatRequestsIdentityPort<Tx> {
  visibilityScope(tx: Tx, viewerId: string): Promise<VisibilityScope>;
  canRequest(scope: VisibilityScope, target: VisibilityTarget): boolean;
}

export interface SeatRequestsServiceDeps<Tx> {
  repo: SeatRequestRepository<Tx>;
  trips: SeatRequestsTripsPort<Tx>;
  identity: SeatRequestsIdentityPort<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export type EndRequestStatus = "withdrawn" | "removed" | "cancelled" | "expired";

export function toContractSeatRequest(record: SeatRequestRecord): SeatRequest {
  return {
    id: record.id,
    tripId: record.tripId,
    riderId: record.riderId,
    status: record.status,
    ...(record.note !== null ? { note: record.note } : {}),
    createdAt: record.createdAt.toISOString(),
  };
}

export class SeatRequestsService<Tx = unknown> {
  private readonly deps: SeatRequestsServiceDeps<Tx>;
  private readonly repo: SeatRequestRepository<Tx>;
  private readonly trips: SeatRequestsTripsPort<Tx>;
  private readonly identity: SeatRequestsIdentityPort<Tx>;
  private readonly clock: Clock;

  constructor(deps: SeatRequestsServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.trips = deps.trips;
    this.identity = deps.identity;
    this.clock = deps.clock ?? systemClock;
  }

  async request(riderId: string, input: SeatRequestBody): Promise<SeatRequest> {
    const parsed = SeatRequestBodySchema.parse(input);
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trip = await this.trips.getTripForSeatRequestInTx(tx, parsed.tripId);
      if (!trip) throw notFound("Trip not found.");
      const scope = await this.identity.visibilityScope(tx, riderId);
      const visible = this.identity.canRequest(scope, {
        ownerId: trip.driverId,
        ownerAccountStatus: trip.driverAccountStatus,
        status: trip.status,
        womenOnly: trip.womenOnly,
      });
      // Hidden/ineligible trips must look exactly like a missing trip (ADR-03).
      if (!visible) throw notFound("Trip not found.");

      const open = await this.repo.findOpenByRiderAndTrip(
        tx,
        riderId,
        parsed.tripId,
      );
      if (open) {
        if (open.status === "pending") return open;
        throw conflict("A seat request for this trip is already accepted.");
      }

      const pendingCount = await this.repo.countPendingByRider(tx, riderId);
      if (pendingCount >= MAX_PENDING_SEAT_REQUESTS_PER_USER) {
        throw conflict(
          `You can have at most ${MAX_PENDING_SEAT_REQUESTS_PER_USER} pending seat requests.`,
        );
      }

      const now = this.clock.now();
      return this.repo.insertSeatRequest(tx, {
        tripId: parsed.tripId,
        riderId,
        note: parsed.note ?? null,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
    });
    return toContractSeatRequest(record);
  }

  async listBookings(riderId: string): Promise<SeatRequest[]> {
    const records = await runUnitOfWork(this.deps, (uow) =>
      this.repo.listByRider(uow.tx, riderId),
    );
    return records.map(toContractSeatRequest);
  }

  /**
   * Atomic two-step accept (ADR-04):
   * lock SeatRequest -> conditional pending->accepted -> reserveSeat in the
   * same transaction. Any 0-row update rolls back the whole transaction.
   */
  async accept(actorId: string, requestId: string): Promise<SeatRequest> {
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      // Lock order step 1: SeatRequest row first.
      const request = await this.repo.findByIdForUpdate(tx, requestId);
      if (!request) throw notFound("Seat request not found.");

      const trip = await this.trips.getTripForSeatRequestInTx(tx, request.tripId);
      if (!trip || trip.driverId !== actorId) {
        throw notFound("Seat request not found.");
      }

      // Repeat-safe: accepting an already accepted request changes nothing.
      if (request.status === "accepted") return request;
      if (request.status !== "pending") {
        throw conflict("Seat request is no longer pending.");
      }

      const now = this.clock.now();
      const transitioned = await this.repo.updateStatusIfCurrent(
        tx,
        requestId,
        "pending",
        "accepted",
        { decidedAt: now, updatedAt: now },
      );
      if (!transitioned) {
        throw conflict("Seat request is no longer pending.");
      }

      // Lock order step 2: Trip row via atomic conditional reserve.
      const reserved = await this.trips.reserveSeatInTx(tx, request.tripId);
      if (!reserved) {
        throw conflict("Trip has no free seats or is not active.");
      }

      uow.publish({
        type: "SeatAccepted",
        payload: {
          requestId: request.id,
          tripId: request.tripId,
          riderId: request.riderId,
          driverId: actorId,
        },
      });

      return {
        ...request,
        status: "accepted" as const,
        decidedAt: now,
        updatedAt: now,
      };
    });
    return toContractSeatRequest(record);
  }

  async reject(actorId: string, requestId: string): Promise<SeatRequest> {
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const request = await this.repo.findByIdForUpdate(tx, requestId);
      if (!request) throw notFound("Seat request not found.");
      const trip = await this.trips.getTripForSeatRequestInTx(tx, request.tripId);
      if (!trip || trip.driverId !== actorId) {
        throw notFound("Seat request not found.");
      }
      if (request.status === "rejected") return request;
      if (request.status !== "pending") {
        throw conflict("Seat request is no longer pending.");
      }
      const now = this.clock.now();
      const transitioned = await this.repo.updateStatusIfCurrent(
        tx,
        requestId,
        "pending",
        "rejected",
        { decidedAt: now, updatedAt: now },
      );
      if (!transitioned) throw conflict("Seat request is no longer pending.");
      return {
        ...request,
        status: "rejected" as const,
        decidedAt: now,
        updatedAt: now,
      };
    });
    return toContractSeatRequest(record);
  }

  async withdraw(riderId: string, requestId: string): Promise<SeatRequest> {
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const request = await this.repo.findByIdForUpdate(tx, requestId);
      if (!request || request.riderId !== riderId) {
        throw notFound("Seat request not found.");
      }
      return this.endRequest(uow, request, "withdrawn");
    });
    return toContractSeatRequest(record);
  }

  async remove(actorId: string, requestId: string): Promise<SeatRequest> {
    const record = await runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const request = await this.repo.findByIdForUpdate(tx, requestId);
      if (!request) throw notFound("Seat request not found.");
      const trip = await this.trips.getTripForSeatRequestInTx(tx, request.tripId);
      if (!trip || trip.driverId !== actorId) {
        throw notFound("Seat request not found.");
      }
      return this.endRequest(uow, request, "removed");
    });
    return toContractSeatRequest(record);
  }

  /**
   * Single release funnel (ADR-04). Every seat release goes through here:
   * update the request conditionally, then release the seat in the same
   * transaction, keeping SeatRequest -> Trip lock order.
   */
  async endRequest(
    uow: UnitOfWork<Tx>,
    request: SeatRequestRecord,
    nextStatus: EndRequestStatus,
  ): Promise<SeatRequestRecord> {
    const tx = uow.tx;
    if (request.status === nextStatus) return request;
    if (request.status !== "pending" && request.status !== "accepted") {
      throw conflict("Seat request cannot be ended in its current state.");
    }
    const previousStatus = request.status;
    const now = this.clock.now();
    const transitioned = await this.repo.updateStatusIfCurrent(
      tx,
      request.id,
      previousStatus,
      nextStatus,
      { decidedAt: now, updatedAt: now },
    );
    if (!transitioned) {
      throw conflict("Seat request changed concurrently.");
    }

    if (previousStatus === "accepted") {
      const released = await this.trips.releaseSeatInTx(tx, request.tripId);
      if (!released) {
        throw conflict("Seat could not be released.");
      }
      uow.publish({
        type: "SeatEnded",
        payload: {
          requestId: request.id,
          tripId: request.tripId,
          riderId: request.riderId,
        },
      });
    }

    return {
      ...request,
      status: nextStatus,
      decidedAt: now,
      updatedAt: now,
    };
  }

  /** Scheduled cleanup: expire pending requests older than 72 hours. */
  async expirePendingRequests(now: Date = this.clock.now()): Promise<number> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const cutoff = new Date(now.getTime() - SEAT_REQUEST_EXPIRY_MS);
      const pending = await this.repo.listPendingCreatedBefore(tx, cutoff);
      let expired = 0;
      for (const request of pending) {
        const changed = await this.repo.updateStatusIfCurrent(
          tx,
          request.id,
          "pending",
          "expired",
          { decidedAt: now, updatedAt: now },
        );
        if (changed) expired += 1;
      }
      return expired;
    });
  }

  /**
   * In-transaction reaction to account moderation: end the user's open seat
   * requests and release accepted seats through the release funnel.
   */
  async handleAccountModerationInTx(
    tx: Tx,
    userId: string,
    publish?: (event: DomainEvent) => void,
  ): Promise<void> {
    const requests = await this.repo.listByRider(tx, userId);
    const now = this.clock.now();
    for (const request of requests) {
      if (request.status === "pending") {
        await this.repo.updateStatusIfCurrent(
          tx,
          request.id,
          "pending",
          "cancelled",
          { updatedAt: now },
        );
      } else if (request.status === "accepted") {
        const transitioned = await this.repo.updateStatusIfCurrent(
          tx,
          request.id,
          "accepted",
          "removed",
          { decidedAt: now, updatedAt: now },
        );
        if (!transitioned) continue;
        const released = await this.trips.releaseSeatInTx(tx, request.tripId);
        if (!released) {
          throw conflict("Seat could not be released.");
        }
        publish?.({
          type: "SeatEnded",
          payload: {
            requestId: request.id,
            tripId: request.tripId,
            riderId: request.riderId,
          },
        });
      }
    }
  }

  /** In-transaction reaction to TripRemoved (touches only seat_request). */
  async handleTripRemovedInTx(tx: Tx, tripId: string): Promise<void> {
    const now = this.clock.now();
    await this.repo.updateStatusesByTripIfCurrent(
      tx,
      tripId,
      "pending",
      "cancelled",
      { updatedAt: now },
    );
    await this.repo.updateStatusesByTripIfCurrent(
      tx,
      tripId,
      "accepted",
      "removed",
      { decidedAt: now, updatedAt: now },
    );
  }

  /**
   * Scheduled integrity check (ADR-14): detect mismatches between
   * trip.seatsTaken and accepted seat_request count without silently mutating.
   */
  async checkSeatDrift(): Promise<
    Array<{ tripId: string; seatsTaken: number; acceptedCount: number }>
  > {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const trips = (await this.trips.listAllTripsInTx?.(tx)) ?? [];
      const acceptedByTrip = await this.repo.countAcceptedByTrip(tx);
      const mismatches: Array<{
        tripId: string;
        seatsTaken: number;
        acceptedCount: number;
      }> = [];
      for (const t of trips) {
        if (t.status === "removed") continue;
        const acceptedCount = acceptedByTrip.get(t.id) ?? 0;
        if (t.seatsTaken !== acceptedCount) {
          mismatches.push({
            tripId: t.id,
            seatsTaken: t.seatsTaken,
            acceptedCount,
          });
        }
      }
      if (mismatches.length > 0) {
        console.warn("[seat-drift] mismatches detected:", mismatches);
      }
      return mismatches;
    });
  }

  async countStatsInTx(
    tx: Tx,
    since: Date,
  ): Promise<{ pendingSeatRequests: number; acceptedSeatRequestsSince: number }> {
    const [pendingList, acceptedSince] = await Promise.all([
      this.repo.listByStatus(tx, "pending"),
      this.repo.countCreatedSince(tx, since, "accepted"),
    ]);
    return {
      pendingSeatRequests: pendingList.length,
      acceptedSeatRequestsSince: acceptedSince,
    };
  }
}

export function registerSeatRequestEventListeners<Tx>(
  eventBus: EventBus,
  service: SeatRequestsService<Tx>,
): () => void {
  return eventBus.subscribe("TripRemoved", async (event, context) => {
    const tripId = event.payload.tripId;
    if (!tripId) return;
    await service.handleTripRemovedInTx(context.tx as Tx, tripId);
  });
}

export function registerSeatRequestModerationListeners<Tx>(
  eventBus: EventBus,
  service: SeatRequestsService<Tx>,
): () => void {
  const unsubscribers: Array<() => void> = [];
  for (const type of [
    "AccountSuspended",
    "AccountBanned",
    "AccountDeleted",
  ] as const) {
    unsubscribers.push(
      eventBus.subscribe(type, async (event, context) => {
        const userId = event.payload.userId;
        if (!userId) return;
        await service.handleAccountModerationInTx(
          context.tx as Tx,
          userId,
          (next) => context.publish(next),
        );
      }),
    );
  }
  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}

export type { SeatRequestStatus };
