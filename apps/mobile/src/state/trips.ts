import {
  TripCreateBodySchema,
  type TripCreateBody,
  type TripSearchResponse,
  type TripStatus,
  type TripSummary,
  type VehicleType,
} from "@smiu/contract";
import {
  errorMessage,
  isNotFoundError,
  type ApiClientContract,
} from "../api/client";
import { BaseStore } from "./store";
import { todayDayOfWeek } from "../utils/format";

export interface TripFormState {
  mode: "create" | "edit";
  tripId: string | null;
  status: TripStatus | null;
  stopPlaceIds: string[];
  daysOfWeek: number[];
  departureTime: string;
  seatsOffered: number;
  contributionPkr: number;
  vehicleType: VehicleType;
  womenOnly: boolean;
  notes: string;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  fieldErrors: string[];
  savedTrip: TripSummary | null;
}

function initialFormState(): TripFormState {
  return {
    mode: "create",
    tripId: null,
    status: null,
    stopPlaceIds: [],
    daysOfWeek: [todayDayOfWeek()],
    departureTime: "08:00",
    seatsOffered: 3,
    contributionPkr: 180,
    vehicleType: "car",
    womenOnly: false,
    notes: "",
    loading: false,
    submitting: false,
    error: null,
    fieldErrors: [],
    savedTrip: null,
  };
}

export type TripFormClient = Pick<
  ApiClientContract,
  | "createTrip"
  | "getTrip"
  | "updateTrip"
  | "pauseTrip"
  | "resumeTrip"
  | "removeTrip"
>;

export class TripFormStore extends BaseStore<TripFormState> {
  private readonly client: TripFormClient;

  constructor(client: TripFormClient) {
    super(initialFormState());
    this.client = client;
  }

  resetForCreate = (): void => {
    this.setState(initialFormState());
  };

  loadForEdit = async (tripId: string): Promise<TripSummary | null> => {
    this.patchState({ loading: true, error: null, fieldErrors: [] });
    try {
      const trip = await this.client.getTrip(tripId);
      this.setState({
        ...initialFormState(),
        mode: "edit",
        tripId: trip.id,
        status: trip.status,
        stopPlaceIds: (trip.stops ?? []).map((stop) => stop.id),
        daysOfWeek: trip.daysOfWeek ?? [todayDayOfWeek()],
        departureTime: trip.departureTime ?? "08:00",
        seatsOffered: trip.seatsOffered,
        contributionPkr: trip.contributionPkr,
        vehicleType: trip.vehicleType,
        womenOnly: trip.womenOnly,
        notes: "",
        savedTrip: trip,
        loading: false,
      });
      return trip;
    } catch (error) {
      this.patchState({
        loading: false,
        error: isNotFoundError(error)
          ? "Trip not found."
          : errorMessage(error),
      });
      return null;
    }
  };

  setStopPlaceIds = (ids: string[]): void => {
    const unique = Array.from(new Set(ids)).slice(0, 5);
    this.patchState({
      stopPlaceIds: unique,
      error: null,
      fieldErrors: [],
    });
  };

  setOriginPlace = (placeId: string): void => {
    const current = [...this.state.stopPlaceIds];
    if (current.length === 0) current.push(placeId);
    else current[0] = placeId;
    this.setStopPlaceIds(current);
  };

  setDestinationPlace = (placeId: string): void => {
    const current = [...this.state.stopPlaceIds];
    if (current.length === 0) current.push(placeId);
    else if (current.length === 1) current.push(placeId);
    else current[current.length - 1] = placeId;
    this.setStopPlaceIds(current);
  };

  setAlongPlace = (placeId: string | null): void => {
    const current = [...this.state.stopPlaceIds];
    if (placeId === null) {
      if (current.length >= 3) {
        this.setStopPlaceIds([current[0]!, current[current.length - 1]!]);
      }
      return;
    }
    if (current.length === 0) return;
    if (current.length === 1) {
      this.setStopPlaceIds([current[0]!, placeId]);
    } else if (current.length === 2) {
      this.setStopPlaceIds([current[0]!, placeId, current[1]!]);
    } else {
      this.setStopPlaceIds([
        current[0]!,
        placeId,
        current[current.length - 1]!,
      ]);
    }
  };

  setDaysOfWeek = (days: number[]): void => {
    const unique = Array.from(new Set(days))
      .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7)
      .sort((a, b) => a - b);
    this.patchState({ daysOfWeek: unique, error: null, fieldErrors: [] });
  };

  toggleDay = (day: number): void => {
    const days = this.state.daysOfWeek;
    if (days.includes(day)) {
      this.setDaysOfWeek(days.filter((item) => item !== day));
    } else {
      this.setDaysOfWeek([...days, day]);
    }
  };

  setDepartureTime = (departureTime: string): void => {
    this.patchState({ departureTime, error: null, fieldErrors: [] });
  };

  setSeatsOffered = (seatsOffered: number): void => {
    this.patchState({ seatsOffered, error: null, fieldErrors: [] });
  };

  setContributionPkr = (contributionPkr: number): void => {
    this.patchState({ contributionPkr, error: null, fieldErrors: [] });
  };

  setVehicleType = (vehicleType: VehicleType): void => {
    this.patchState({ vehicleType, error: null, fieldErrors: [] });
  };

  setWomenOnly = (womenOnly: boolean): void => {
    this.patchState({ womenOnly, error: null, fieldErrors: [] });
  };

  setNotes = (notes: string): void => {
    this.patchState({ notes, error: null, fieldErrors: [] });
  };

  buildBody = (): TripCreateBody | null => {
    const state = this.state;
    const raw = {
      stopPlaceIds: state.stopPlaceIds,
      daysOfWeek: state.daysOfWeek,
      departureTime: state.departureTime.trim(),
      seatsOffered: state.seatsOffered,
      contributionPkr: state.contributionPkr,
      vehicleType: state.vehicleType,
      womenOnly: state.womenOnly,
      ...(state.notes.trim().length > 0 ? { notes: state.notes.trim() } : {}),
    };
    const parsed = TripCreateBodySchema.safeParse(raw);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => {
        const path = issue.path.join(".");
        return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
      });
      this.patchState({ fieldErrors: messages, error: null });
      return null;
    }
    this.patchState({ fieldErrors: [], error: null });
    return parsed.data;
  };

  submit = async (): Promise<TripSummary | null> => {
    const body = this.buildBody();
    if (!body) return null;
    if (this.state.mode === "edit" && !this.state.tripId) {
      this.patchState({ error: "Trip not found." });
      return null;
    }
    this.patchState({ submitting: true, error: null });
    try {
      const saved =
        this.state.mode === "edit" && this.state.tripId
          ? await this.client.updateTrip(this.state.tripId, body)
          : await this.client.createTrip(body);
      this.patchState({
        mode: "edit",
        tripId: saved.id,
        status: saved.status,
        savedTrip: saved,
        submitting: false,
        error: null,
      });
      return saved;
    } catch (error) {
      this.patchState({
        submitting: false,
        error: errorMessage(error),
      });
      return null;
    }
  };

  pause = async (): Promise<TripSummary | null> => {
    const tripId = this.state.tripId;
    if (!tripId) return null;
    this.patchState({ submitting: true, error: null });
    try {
      const updated = await this.client.pauseTrip(tripId);
      this.patchState({
        savedTrip: updated,
        status: updated.status,
        submitting: false,
        error: null,
      });
      return updated;
    } catch (error) {
      this.patchState({
        submitting: false,
        error: errorMessage(error),
      });
      return null;
    }
  };

  resume = async (): Promise<TripSummary | null> => {
    const tripId = this.state.tripId;
    if (!tripId) return null;
    this.patchState({ submitting: true, error: null });
    try {
      const updated = await this.client.resumeTrip(tripId);
      this.patchState({
        savedTrip: updated,
        status: updated.status,
        submitting: false,
        error: null,
      });
      return updated;
    } catch (error) {
      this.patchState({
        submitting: false,
        error: errorMessage(error),
      });
      return null;
    }
  };

  remove = async (): Promise<boolean> => {
    const tripId = this.state.tripId;
    if (!tripId) return false;
    this.patchState({ submitting: true, error: null });
    try {
      await this.client.removeTrip(tripId);
      this.patchState({
        savedTrip: null,
        tripId: null,
        status: null,
        mode: "create",
        submitting: false,
        error: null,
      });
      return true;
    } catch (error) {
      this.patchState({
        submitting: false,
        error: errorMessage(error),
      });
      return false;
    }
  };
}

export interface TripSearchFilters {
  fromPlaceId?: string;
  toPlaceId?: string;
  dayOfWeek?: number;
  vehicleType?: VehicleType;
  womenOnly?: boolean;
  verifiedOnly?: boolean;
  page: number;
}

export interface TripSearchState {
  filters: TripSearchFilters;
  response: TripSearchResponse | null;
  loading: boolean;
  error: string | null;
  detailTrip: TripSummary | null;
  detailLoading: boolean;
  detailError: string | null;
}

export function defaultTripFilters(): TripSearchFilters {
  return { page: 1 };
}

export type TripSearchClient = Pick<
  ApiClientContract,
  "searchTrips" | "getTrip"
>;

export class TripSearchStore extends BaseStore<TripSearchState> {
  private readonly client: TripSearchClient;
  private searchSeq = 0;
  private detailSeq = 0;

  constructor(client: TripSearchClient) {
    super({
      filters: defaultTripFilters(),
      response: null,
      loading: false,
      error: null,
      detailTrip: null,
      detailLoading: false,
      detailError: null,
    });
    this.client = client;
  }

  setFilters = (patch: Partial<TripSearchFilters>): void => {
    const next: TripSearchFilters = {
      ...this.state.filters,
      ...patch,
    };
    if (patch.page === undefined) next.page = 1;
    this.patchState({ filters: next, error: null });
  };

  setFilter = (patch: Partial<TripSearchFilters>): void => {
    this.setFilters(patch);
  };

  resetFilters = (): void => {
    this.patchState({ filters: defaultTripFilters(), error: null });
  };

  search = async (
    overrides?: Partial<TripSearchFilters>,
  ): Promise<TripSearchResponse | null> => {
    const filters: TripSearchFilters = {
      ...this.state.filters,
      ...(overrides ?? {}),
    };
    if (overrides && overrides.page === undefined) filters.page = 1;
    const seq = ++this.searchSeq;
    this.patchState({ filters, loading: true, error: null });
    try {
      const response = await this.client.searchTrips(filters);
      if (seq === this.searchSeq) {
        this.patchState({ response, loading: false, error: null });
      }
      return response;
    } catch (error) {
      if (seq === this.searchSeq) {
        this.patchState({
          loading: false,
          error: errorMessage(error),
        });
      }
      return null;
    }
  };

  openTrip = async (tripId: string): Promise<TripSummary | null> => {
    const seq = ++this.detailSeq;
    this.patchState({
      detailLoading: true,
      detailError: null,
      detailTrip: null,
    });
    try {
      const trip = await this.client.getTrip(tripId);
      if (seq === this.detailSeq) {
        this.patchState({ detailTrip: trip, detailLoading: false });
      }
      return trip;
    } catch (error) {
      if (seq === this.detailSeq) {
        this.patchState({
          detailLoading: false,
          detailTrip: null,
          detailError: isNotFoundError(error)
            ? "Trip not found."
            : errorMessage(error),
        });
      }
      return null;
    }
  };

  clearDetail = (): void => {
    this.detailSeq += 1;
    this.patchState({
      detailTrip: null,
      detailLoading: false,
      detailError: null,
    });
  };
}

export type MyTripsTab = "active" | "paused" | "completed";

export interface MyTripsState {
  trips: TripSummary[];
  tab: MyTripsTab;
  loading: boolean;
  error: string | null;
  busyTripId: string | null;
}

export type MyTripsClient = Pick<
  ApiClientContract,
  "listMyTrips" | "pauseTrip" | "resumeTrip" | "removeTrip"
>;

export class MyTripsStore extends BaseStore<MyTripsState> {
  private readonly client: MyTripsClient;

  constructor(client: MyTripsClient) {
    super({
      trips: [],
      tab: "active",
      loading: false,
      error: null,
      busyTripId: null,
    });
    this.client = client;
  }

  load = async (): Promise<TripSummary[]> => {
    this.patchState({ loading: true, error: null });
    try {
      const trips = await this.client.listMyTrips();
      this.patchState({ trips, loading: false, error: null });
      return trips;
    } catch (error) {
      this.patchState({
        loading: false,
        error: errorMessage(error),
      });
      return [];
    }
  };

  setTab = (tab: MyTripsTab): void => {
    this.patchState({ tab });
  };

  visibleTrips = (): TripSummary[] => {
    const tab = this.state.tab;
    return this.state.trips.filter((trip) => {
      if (tab === "active") return trip.status === "active";
      if (tab === "paused") return trip.status === "paused";
      return trip.status === "removed";
    });
  };

  pause = async (tripId: string): Promise<TripSummary | null> => {
    this.patchState({ busyTripId: tripId, error: null });
    try {
      const updated = await this.client.pauseTrip(tripId);
      this.replaceTrip(updated);
      this.patchState({ busyTripId: null });
      return updated;
    } catch (error) {
      this.patchState({
        busyTripId: null,
        error: errorMessage(error),
      });
      return null;
    }
  };

  resume = async (tripId: string): Promise<TripSummary | null> => {
    this.patchState({ busyTripId: tripId, error: null });
    try {
      const updated = await this.client.resumeTrip(tripId);
      this.replaceTrip(updated);
      this.patchState({ busyTripId: null });
      return updated;
    } catch (error) {
      this.patchState({
        busyTripId: null,
        error: errorMessage(error),
      });
      return null;
    }
  };

  cancel = async (tripId: string): Promise<boolean> => {
    this.patchState({ busyTripId: tripId, error: null });
    try {
      await this.client.removeTrip(tripId);
      this.patchState({
        trips: this.state.trips.filter((trip) => trip.id !== tripId),
        busyTripId: null,
      });
      return true;
    } catch (error) {
      this.patchState({
        busyTripId: null,
        error: errorMessage(error),
      });
      return false;
    }
  };

  private replaceTrip(updated: TripSummary): void {
    this.patchState({
      trips: this.state.trips.map((trip) =>
        trip.id === updated.id ? updated : trip,
      ),
    });
  }
}
