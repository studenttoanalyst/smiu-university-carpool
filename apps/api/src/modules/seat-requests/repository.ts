import { randomUUID } from "node:crypto";
import type { SeatRequestStatus } from "@smiu/contract";

export const SEAT_REQUEST_EXPIRY_MS = 72 * 60 * 60 * 1000;
export const MAX_PENDING_SEAT_REQUESTS_PER_USER = 5 as const;

export interface SeatRequestRecord {
  id: string;
  tripId: string;
  riderId: string;
  status: SeatRequestStatus;
  note: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SeatRequestRepository<Tx = unknown> {
  insertSeatRequest(
    tx: Tx,
    input: {
      tripId: string;
      riderId: string;
      note?: string | null;
      status?: SeatRequestStatus;
      createdAt: Date;
      updatedAt: Date;
    },
  ): Promise<SeatRequestRecord>;
  findById(tx: Tx, id: string): Promise<SeatRequestRecord | null>;
  /** SELECT ... FOR UPDATE on the SeatRequest row (lock order step 1). */
  findByIdForUpdate(tx: Tx, id: string): Promise<SeatRequestRecord | null>;
  listByRider(tx: Tx, riderId: string): Promise<SeatRequestRecord[]>;
  listByTrip(tx: Tx, tripId: string): Promise<SeatRequestRecord[]>;
  findOpenByRiderAndTrip(
    tx: Tx,
    riderId: string,
    tripId: string,
  ): Promise<SeatRequestRecord | null>;
  /** Atomic conditional transition: only if current status matches. */
  updateStatusIfCurrent(
    tx: Tx,
    id: string,
    expectedStatus: SeatRequestStatus,
    nextStatus: SeatRequestStatus,
    patch?: { decidedAt?: Date; updatedAt?: Date },
  ): Promise<boolean>;
  updateStatusesByTripIfCurrent(
    tx: Tx,
    tripId: string,
    expectedStatus: SeatRequestStatus,
    nextStatus: SeatRequestStatus,
    patch?: { decidedAt?: Date; updatedAt?: Date },
  ): Promise<number>;
  listPendingCreatedBefore(tx: Tx, cutoff: Date): Promise<SeatRequestRecord[]>;
  listByStatus(tx: Tx, status: SeatRequestStatus): Promise<SeatRequestRecord[]>;
  countPendingByRider(tx: Tx, riderId: string): Promise<number>;
  countAcceptedByTrip(tx: Tx): Promise<Map<string, number>>;
  countCreatedSince(
    tx: Tx,
    since: Date,
    status?: SeatRequestStatus,
  ): Promise<number>;
}

export function createInMemorySeatRequestRepository(): SeatRequestRepository<unknown> & {
  state: Map<string, SeatRequestRecord>;
} {
  const state = new Map<string, SeatRequestRecord>();
  const clone = (row: SeatRequestRecord): SeatRequestRecord => ({ ...row });

  return {
    state,

    async insertSeatRequest(_tx, input) {
      const record: SeatRequestRecord = {
        id: randomUUID(),
        tripId: input.tripId,
        riderId: input.riderId,
        status: input.status ?? "pending",
        note: input.note ?? null,
        decidedAt: null,
        createdAt: input.createdAt,
        updatedAt: input.updatedAt,
      };
      state.set(record.id, record);
      return clone(record);
    },
    async findById(_tx, id) {
      const row = state.get(id);
      return row ? clone(row) : null;
    },
    async findByIdForUpdate(_tx, id) {
      const row = state.get(id);
      return row ? clone(row) : null;
    },
    async listByRider(_tx, riderId) {
      return [...state.values()]
        .filter((row) => row.riderId === riderId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(clone);
    },
    async listByTrip(_tx, tripId) {
      return [...state.values()]
        .filter((row) => row.tripId === tripId)
        .map(clone);
    },
    async findOpenByRiderAndTrip(_tx, riderId, tripId) {
      for (const row of state.values()) {
        if (
          row.riderId === riderId &&
          row.tripId === tripId &&
          (row.status === "pending" || row.status === "accepted")
        ) {
          return clone(row);
        }
      }
      return null;
    },
    async updateStatusIfCurrent(_tx, id, expectedStatus, nextStatus, patch) {
      const row = state.get(id);
      if (!row || row.status !== expectedStatus) return false;
      const updated: SeatRequestRecord = {
        ...row,
        status: nextStatus,
        ...(patch?.decidedAt !== undefined ? { decidedAt: patch.decidedAt } : {}),
        ...(patch?.updatedAt !== undefined ? { updatedAt: patch.updatedAt } : {}),
      };
      state.set(id, updated);
      return true;
    },
    async updateStatusesByTripIfCurrent(
      _tx,
      tripId,
      expectedStatus,
      nextStatus,
      patch,
    ) {
      let changed = 0;
      for (const [id, row] of state.entries()) {
        if (row.tripId !== tripId || row.status !== expectedStatus) continue;
        state.set(id, {
          ...row,
          status: nextStatus,
          ...(patch?.decidedAt !== undefined ? { decidedAt: patch.decidedAt } : {}),
          ...(patch?.updatedAt !== undefined ? { updatedAt: patch.updatedAt } : {}),
        });
        changed += 1;
      }
      return changed;
    },
    async listPendingCreatedBefore(_tx, cutoff) {
      return [...state.values()]
        .filter(
          (row) =>
            row.status === "pending" &&
            row.createdAt.getTime() <= cutoff.getTime(),
        )
        .map(clone);
    },
    async listByStatus(_tx, status) {
      return [...state.values()]
        .filter((row) => row.status === status)
        .map(clone);
    },
    async countPendingByRider(_tx, riderId) {
      let count = 0;
      for (const row of state.values()) {
        if (row.riderId === riderId && row.status === "pending") count += 1;
      }
      return count;
    },
    async countAcceptedByTrip(_tx) {
      const counts = new Map<string, number>();
      for (const row of state.values()) {
        if (row.status === "accepted") {
          counts.set(row.tripId, (counts.get(row.tripId) ?? 0) + 1);
        }
      }
      return counts;
    },
    async countCreatedSince(_tx, since, status) {
      let count = 0;
      for (const row of state.values()) {
        if (
          row.createdAt.getTime() >= since.getTime() &&
          (status === undefined || row.status === status)
        ) {
          count += 1;
        }
      }
      return count;
    },
  };
}
