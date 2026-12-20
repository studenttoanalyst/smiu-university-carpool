import { randomUUID } from "node:crypto";
import {
  PlaceSuggestionBodySchema,
  type Place,
  type PlaceSearchQuery,
  type PlaceSuggestion,
  type PlaceSuggestionBody,
} from "@smiu/contract";
import { systemClock, type Clock } from "@smiu/platform";
import { defaultPlaceCatalog, PlaceCatalog, type NearestPlacesOptions } from "./catalog";

export interface PlaceSuggestionRecord {
  id: string;
  name: string;
  nearbyArea: string | null;
  suggestedByUserId: string | null;
  status: "pending" | "approved" | "rejected";
  decisionReason: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

export interface PlaceSuggestionRepository {
  insertSuggestion(input: {
    name: string;
    nearbyArea?: string | null;
    suggestedByUserId?: string | null;
    createdAt: Date;
  }): Promise<PlaceSuggestionRecord>;
  findSuggestionById(id: string): Promise<PlaceSuggestionRecord | null>;
  listSuggestions(status?: PlaceSuggestionRecord["status"]): Promise<PlaceSuggestionRecord[]>;
}

export function createInMemoryPlaceSuggestionRepository(): PlaceSuggestionRepository {
  const suggestions = new Map<string, PlaceSuggestionRecord>();
  return {
    async insertSuggestion(input) {
      const record: PlaceSuggestionRecord = {
        id: randomUUID(),
        name: input.name,
        nearbyArea: input.nearbyArea ?? null,
        suggestedByUserId: input.suggestedByUserId ?? null,
        status: "pending",
        decisionReason: null,
        decidedAt: null,
        createdAt: input.createdAt,
      };
      suggestions.set(record.id, record);
      return { ...record };
    },
    async findSuggestionById(id) {
      const row = suggestions.get(id);
      return row ? { ...row } : null;
    },
    async listSuggestions(status) {
      const all = [...suggestions.values()];
      return (status ? all.filter((row) => row.status === status) : all).map(
        (row) => ({ ...row }),
      );
    },
  };
}

export interface PlacesServiceDeps {
  catalog?: PlaceCatalog;
  suggestionRepository?: PlaceSuggestionRepository;
  clock?: Clock;
}

export class PlacesService {
  private readonly catalog: PlaceCatalog;
  private readonly suggestions: PlaceSuggestionRepository;
  private readonly clock: Clock;

  constructor(deps: PlacesServiceDeps = {}) {
    this.catalog = deps.catalog ?? defaultPlaceCatalog;
    this.suggestions =
      deps.suggestionRepository ?? createInMemoryPlaceSuggestionRepository();
    this.clock = deps.clock ?? systemClock;
  }

  get catalogSize(): number {
    return this.catalog.size;
  }

  refreshPlaces(places: ReadonlyArray<Place>): void {
    this.catalog.refresh(places);
  }

  findPlaces(query?: string | PlaceSearchQuery, limit = 50): Place[] {
    const q = typeof query === "string" ? query : query?.q;
    return this.catalog.findPlaces(q, limit);
  }

  placeById(id: string): Place | null {
    return this.catalog.placeById(id);
  }

  nearestPlaces(
    lat: number,
    lng: number,
    options?: NearestPlacesOptions,
  ): Array<{ place: Place; distanceKm: number }> {
    return this.catalog.nearestPlaces(lat, lng, options);
  }

  async suggestPlace(
    input: PlaceSuggestionBody,
    suggestedByUserId?: string,
  ): Promise<PlaceSuggestion> {
    const parsed = PlaceSuggestionBodySchema.parse(input);
    const record = await this.suggestions.insertSuggestion({
      name: parsed.name,
      nearbyArea: parsed.nearbyArea ?? null,
      suggestedByUserId: suggestedByUserId ?? null,
      createdAt: this.clock.now(),
    });
    return {
      id: record.id,
      name: record.name,
      ...(record.nearbyArea !== null ? { nearbyArea: record.nearbyArea } : {}),
      status: record.status,
      createdAt: record.createdAt.toISOString(),
    };
  }
}

// Convenience functions backed by the default in-memory catalog.
const defaultPlacesService = new PlacesService();

export function findPlaces(query?: string | PlaceSearchQuery, limit?: number): Place[] {
  return defaultPlacesService.findPlaces(query, limit);
}

export function placeById(id: string): Place | null {
  return defaultPlacesService.placeById(id);
}

export function nearestPlaces(
  lat: number,
  lng: number,
  options?: NearestPlacesOptions,
): Array<{ place: Place; distanceKm: number }> {
  return defaultPlacesService.nearestPlaces(lat, lng, options);
}

export function suggestPlace(
  input: PlaceSuggestionBody,
  suggestedByUserId?: string,
): Promise<PlaceSuggestion> {
  return defaultPlacesService.suggestPlace(input, suggestedByUserId);
}
