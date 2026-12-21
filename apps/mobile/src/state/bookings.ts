import type { SeatRequest, TripSummary } from "@smiu/contract";
import {
  errorMessage,
  type ApiClientContract,
} from "../api/client";
import { BaseStore } from "./store";

export type BookingsTab = "upcoming" | "pending" | "past";

export interface BookingItem {
  request: SeatRequest;
  trip: TripSummary | null;
}

export interface BookingsState {
  bookings: BookingItem[];
  incoming: BookingItem[];
  tab: BookingsTab;
  loading: boolean;
  error: string | null;
  notice: string | null;
  busyRequestId: string | null;
}

export type BookingsClient = Pick<
  ApiClientContract,
  | "listBookings"
  | "getTrip"
  | "acceptSeatRequest"
  | "rejectSeatRequest"
  | "withdrawSeatRequest"
>;

const INITIAL_STATE: BookingsState = {
  bookings: [],
  incoming: [],
  tab: "upcoming",
  loading: false,
  error: null,
  notice: null,
  busyRequestId: null,
};

export class BookingsStore extends BaseStore<BookingsState> {
  constructor(private readonly client: BookingsClient) {
    super(INITIAL_STATE);
  }

  async load(): Promise<void> {
    this.patchState({ loading: true, error: null, notice: null });
    try {
      const requests = await this.client.listBookings();
      const bookings = await this.enrich(requests);
      this.patchState({ bookings, loading: false });
    } catch (error) {
      this.patchState({
        loading: false,
        error: errorMessage(error),
      });
    }
  }

  /**
   * Driver incoming requests are not exposed by the current OpenAPI paths.
   * This accepts requests from a future list endpoint and enriches them for
   * the shared incoming-request cards (accept/reject are wired already).
   */
  async setIncomingRequests(requests: SeatRequest[]): Promise<void> {
    try {
      const incoming = await this.enrich(requests);
      this.patchState({ incoming });
    } catch (error) {
      this.patchState({ error: errorMessage(error) });
    }
  }

  setTab(tab: BookingsTab): void {
    this.patchState({ tab });
  }

  clearFeedback(): void {
    this.patchState({ error: null, notice: null });
  }

  visibleBookings(): BookingItem[] {
    const tab = this.state.tab;
    return this.state.bookings.filter((item) => {
      const status = item.request.status;
      if (tab === "upcoming") return status === "accepted";
      if (tab === "pending") return status === "pending";
      return status !== "accepted" && status !== "pending";
    });
  }

  async withdraw(requestId: string): Promise<SeatRequest | null> {
    this.patchState({
      busyRequestId: requestId,
      error: null,
      notice: null,
    });
    try {
      const updated = await this.client.withdrawSeatRequest(requestId);
      this.patchState({
        bookings: this.replaceRequest(this.state.bookings, updated),
        busyRequestId: null,
        notice: "Seat request withdrawn.",
      });
      return updated;
    } catch (error) {
      this.patchState({
        busyRequestId: null,
        error: errorMessage(error),
      });
      return null;
    }
  }

  async acceptIncoming(requestId: string): Promise<SeatRequest | null> {
    this.patchState({
      busyRequestId: requestId,
      error: null,
      notice: null,
    });
    try {
      const updated = await this.client.acceptSeatRequest(requestId);
      this.patchState({
        incoming: this.replaceRequest(this.state.incoming, updated),
        busyRequestId: null,
        notice: "Seat request accepted.",
      });
      return updated;
    } catch (error) {
      this.patchState({
        busyRequestId: null,
        error: errorMessage(error),
      });
      return null;
    }
  }

  async rejectIncoming(requestId: string): Promise<SeatRequest | null> {
    this.patchState({
      busyRequestId: requestId,
      error: null,
      notice: null,
    });
    try {
      const updated = await this.client.rejectSeatRequest(requestId);
      this.patchState({
        incoming: this.replaceRequest(this.state.incoming, updated),
        busyRequestId: null,
        notice: "Seat request rejected.",
      });
      return updated;
    } catch (error) {
      this.patchState({
        busyRequestId: null,
        error: errorMessage(error),
      });
      return null;
    }
  }

  private replaceRequest(
    items: BookingItem[],
    updated: SeatRequest,
  ): BookingItem[] {
    return items.map((item) =>
      item.request.id === updated.id ? { ...item, request: updated } : item,
    );
  }

  private async enrich(requests: SeatRequest[]): Promise<BookingItem[]> {
    return Promise.all(
      requests.map(async (request) => ({
        request,
        trip: await this.fetchTrip(request.tripId),
      })),
    );
  }

  private async fetchTrip(tripId: string): Promise<TripSummary | null> {
    try {
      return await this.client.getTrip(tripId);
    } catch {
      return null;
    }
  }
}
