import { describe, expect, it } from "vitest";
import { EventBus, type TransactionManager } from "@smiu/platform";
import {
  canRequest,
  type VisibilityScope,
  type VisibilityTarget,
} from "../identity-access";
import type { SeatRequestTripView } from "../trips";
import {
  createInMemorySeatRequestRepository,
  SeatRequestsService,
  type SeatRequestRecord,
  type SeatRequestsIdentityPort,
  type SeatRequestsTripsPort,
} from "./index";

interface TripState {
  id: string;
  driverId: string;
  status: "active" | "paused" | "removed";
  womenOnly: boolean;
  seatsOffered: number;
  seatsTaken: number;
  driverAccountStatus: "active" | "suspended" | "banned";
}

function createHarness(options: { seatsOffered: number; pendingRequests: number }) {
  const repo = createInMemorySeatRequestRepository();
  const trips = new Map<string, TripState>();
  const tripId = "trip-1";
  const driverId = "driver-1";
  trips.set(tripId, {
    id: tripId,
    driverId,
    status: "active",
    womenOnly: false,
    seatsOffered: options.seatsOffered,
    seatsTaken: 0,
    driverAccountStatus: "active",
  });

  // Simple serialized transactional harness with snapshot rollback to mimic
  // PostgreSQL row locking for the concurrency test.
  let queue: Promise<void> = Promise.resolve();
  const transactionManager: TransactionManager<unknown> = {
    async transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T> {
      let release!: () => void;
      const previous = queue;
      queue = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      const seatSnapshot = new Map(
        [...repo.state.entries()].map(([k, v]) => [k, { ...v }]),
      );
      const tripSnapshot = new Map(
        [...trips.entries()].map(([k, v]) => [k, { ...v }]),
      );
      try {
        return await work("tx");
      } catch (error) {
        repo.state.clear();
        for (const [k, v] of seatSnapshot) repo.state.set(k, v);
        trips.clear();
        for (const [k, v] of tripSnapshot) trips.set(k, v);
        throw error;
      } finally {
        release();
      }
    },
  };

  const identity: SeatRequestsIdentityPort<unknown> = {
    async visibilityScope(_tx, viewerId): Promise<VisibilityScope> {
      return {
        viewerId,
        viewerAccountStatus: "active",
        blockedUserIds: [],
        womenOnlyAllowed: true,
      };
    },
    canRequest(scope: VisibilityScope, target: VisibilityTarget): boolean {
      return canRequest(scope, target);
    },
  };

  const tripsPort: SeatRequestsTripsPort<unknown> = {
    async getTripForSeatRequestInTx(_tx, id): Promise<SeatRequestTripView | null> {
      const trip = trips.get(id);
      return trip ? { ...trip } : null;
    },
    async reserveSeatInTx(_tx, id): Promise<boolean> {
      const trip = trips.get(id);
      if (!trip) return false;
      if (trip.status !== "active" || trip.seatsTaken >= trip.seatsOffered) {
        return false;
      }
      trip.seatsTaken += 1;
      return true;
    },
    async releaseSeatInTx(_tx, id): Promise<boolean> {
      const trip = trips.get(id);
      if (!trip || trip.seatsTaken <= 0) return false;
      trip.seatsTaken -= 1;
      return true;
    },
  };

  const eventBus = new EventBus();
  const events: string[] = [];
  eventBus.subscribe("SeatAccepted", (event) => {
    events.push(event.type);
  });
  eventBus.subscribe("SeatEnded", (event) => {
    events.push(event.type);
  });

  const service = new SeatRequestsService({
    repo,
    trips: tripsPort,
    identity,
    transactionManager,
    eventBus,
    clock: { now: () => new Date("2026-01-01T10:00:00.000Z") },
  });

  async function seedPendingRequests(count: number): Promise<SeatRequestRecord[]> {
    const records: SeatRequestRecord[] = [];
    for (let i = 0; i < count; i += 1) {
      const record = await repo.insertSeatRequest(null, {
        tripId,
        riderId: `rider-${i}`,
        status: "pending",
        createdAt: new Date("2026-01-01T10:00:00.000Z"),
        updatedAt: new Date("2026-01-01T10:00:00.000Z"),
      });
      records.push(record);
    }
    return records;
  }

  return { repo, trips, tripId, driverId, service, events, seedPendingRequests };
}

describe("atomic seat acceptance", () => {
  it("never exceeds seats under parallel accepts (2 free seats, 10 accepts)", async () => {
    const harness = createHarness({ seatsOffered: 2, pendingRequests: 0 });
    const requests = await harness.seedPendingRequests(10);

    const results = await Promise.allSettled(
      requests.map((request) =>
        harness.service.accept(harness.driverId, request.id),
      ),
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(2);
    expect(rejected).toHaveLength(8);
    for (const rejection of rejected) {
      expect((rejection as PromiseRejectedResult).reason).toMatchObject({
        code: "CONFLICT",
        statusCode: 409,
      });
    }

    const trip = harness.trips.get(harness.tripId)!;
    expect(trip.seatsTaken).toBe(2);

    const rows = [...harness.repo.state.values()];
    const accepted = rows.filter((row) => row.status === "accepted");
    const pending = rows.filter((row) => row.status === "pending");
    expect(accepted).toHaveLength(2);
    expect(pending).toHaveLength(8);
    // Drift check: seatsTaken matches accepted requests.
    expect(trip.seatsTaken).toBe(accepted.length);
    expect(harness.events.filter((e) => e === "SeatAccepted")).toHaveLength(2);
  });

  it("rolls back the status transition when the trip is full and stays repeat-safe", async () => {
    const harness = createHarness({ seatsOffered: 1, pendingRequests: 0 });
    const [first, second] = await harness.seedPendingRequests(2);

    const accepted = await harness.service.accept(harness.driverId, first!.id);
    expect(accepted.status).toBe("accepted");
    expect(harness.trips.get(harness.tripId)!.seatsTaken).toBe(1);

    // Accepting the same request again changes nothing.
    const repeated = await harness.service.accept(harness.driverId, first!.id);
    expect(repeated.status).toBe("accepted");
    expect(harness.trips.get(harness.tripId)!.seatsTaken).toBe(1);

    // Second request fails and its status rolls back to pending.
    await expect(
      harness.service.accept(harness.driverId, second!.id),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(harness.repo.state.get(second!.id)!.status).toBe("pending");
    expect(harness.trips.get(harness.tripId)!.seatsTaken).toBe(1);
  });

  it("releases a seat through the withdraw/endRequest funnel", async () => {
    const harness = createHarness({ seatsOffered: 1, pendingRequests: 0 });
    const [request] = await harness.seedPendingRequests(1);
    const accepted = await harness.service.accept(harness.driverId, request!.id);
    expect(accepted.status).toBe("accepted");

    const withdrawn = await harness.service.withdraw(request!.riderId, request!.id);
    expect(withdrawn.status).toBe("withdrawn");
    expect(harness.trips.get(harness.tripId)!.seatsTaken).toBe(0);
    expect(harness.events).toContain("SeatEnded");

    // Repeating withdraw is idempotent and does not release twice.
    const repeated = await harness.service.withdraw(request!.riderId, request!.id);
    expect(repeated.status).toBe("withdrawn");
    expect(harness.trips.get(harness.tripId)!.seatsTaken).toBe(0);
  });

  it("rejects non-pending requests and hides requests from other drivers", async () => {
    const harness = createHarness({ seatsOffered: 2, pendingRequests: 0 });
    const [request] = await harness.seedPendingRequests(1);

    await expect(
      harness.service.accept("other-driver", request!.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });

    await harness.service.reject(harness.driverId, request!.id);
    await expect(
      harness.service.accept(harness.driverId, request!.id),
    ).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
  });
});
