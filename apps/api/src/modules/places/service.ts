import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import {
  AdminPlaceCreateBodySchema,
  AdminPlaceSuggestionDecisionBodySchema,
  AdminPlaceUpdateBodySchema,
  PlaceSuggestionBodySchema,
  type AdminPlaceCreateBody,
  type AdminPlaceSuggestionDecisionBody,
  type AdminPlaceUpdateBody,
  type Place,
  type PlaceSearchQuery,
  type PlaceSuggestion,
  type PlaceSuggestionBody,
} from "@smiu/contract";
import { conflict, notFound, systemClock, type Clock } from "@smiu/platform";
import { defaultPlaceCatalog, PlaceCatalog, type NearestPlacesOptions } from "./catalog";
import { loadPlacesCsvIfPresent } from "./csv-loader";
import { CURATED_PLACES } from "./curated";
import type { PlaceRepository } from "./drizzle-repository";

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
  decideSuggestion(
    id: string,
    decision: "approved" | "rejected",
    reason: string | null,
    decidedAt: Date,
  ): Promise<PlaceSuggestionRecord | null>;
}

export function createInMemoryPlaceRepository(
  initialPlaces: ReadonlyArray<Place> = CURATED_PLACES,
): PlaceRepository {
  const map = new Map<string, Place>(
    initialPlaces.map((p) => [
      p.id,
      { ...p, ...(p.aliases ? { aliases: [...p.aliases] } : {}) },
    ]),
  );

  return {
    async listPlaces() {
      return [...map.values()].map((p) => ({
        ...p,
        ...(p.aliases ? { aliases: [...p.aliases] } : {}),
      }));
    },
    async seedIfEmpty(places) {
      if (map.size > 0 || places.length === 0) return 0;
      for (const p of places) {
        map.set(p.id, {
          ...p,
          ...(p.aliases ? { aliases: [...p.aliases] } : {}),
        });
      }
      return places.length;
    },
    async insertPlace(input) {
      const id = input.id ?? randomUUID();
      const created: Place = {
        id,
        name: input.name,
        aliases: input.aliases ? [...input.aliases] : [],
        type: input.type,
        ...(input.nearbyArea !== undefined ? { nearbyArea: input.nearbyArea } : {}),
        lat: input.lat,
        lng: input.lng,
      };
      map.set(id, created);
      return { ...created };
    },
    async updatePlace(id, patch) {
      const existing = map.get(id);
      if (!existing) return null;
      const updated: Place = {
        ...existing,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.aliases !== undefined ? { aliases: [...patch.aliases] } : {}),
        ...(patch.type !== undefined ? { type: patch.type } : {}),
        ...(patch.nearbyArea !== undefined ? { nearbyArea: patch.nearbyArea } : {}),
        ...(patch.lat !== undefined ? { lat: patch.lat } : {}),
        ...(patch.lng !== undefined ? { lng: patch.lng } : {}),
      };
      map.set(id, updated);
      return { ...updated };
    },
    async deletePlace(id) {
      return map.delete(id);
    },
  };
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
    async decideSuggestion(id, decision, reason, decidedAt) {
      const existing = suggestions.get(id);
      if (!existing) return null;
      const updated: PlaceSuggestionRecord = {
        ...existing,
        status: decision,
        decisionReason: reason,
        decidedAt,
      };
      suggestions.set(id, updated);
      return { ...updated };
    },
  };
}

export interface PlacesServiceDeps {
  catalog?: PlaceCatalog;
  placeRepository?: PlaceRepository;
  suggestionRepository?: PlaceSuggestionRepository;
  clock?: Clock;
  csvPath?: string;
}

export function toContractSuggestion(record: PlaceSuggestionRecord): PlaceSuggestion {
  return {
    id: record.id,
    name: record.name,
    ...(record.nearbyArea !== null ? { nearbyArea: record.nearbyArea } : {}),
    status: record.status,
    createdAt: record.createdAt.toISOString(),
  };
}

export class PlacesService {
  private readonly catalog: PlaceCatalog;
  private readonly placesRepo: PlaceRepository | undefined;
  private readonly suggestions: PlaceSuggestionRepository;
  private readonly clock: Clock;
  private readonly csvPath: string | undefined;

  constructor(deps: PlacesServiceDeps = {}) {
    this.catalog = deps.catalog ?? defaultPlaceCatalog;
    this.placesRepo = deps.placeRepository;
    this.suggestions =
      deps.suggestionRepository ?? createInMemoryPlaceSuggestionRepository();
    this.clock = deps.clock ?? systemClock;
    this.csvPath = deps.csvPath;
  }

  /**
   * Seed the database from `places_fixed.csv` (ADR-15) when available (falling
   * back to CURATED_PLACES) and refresh the in-memory catalog.
   */
  async initialize(): Promise<void> {
    const candidates = [
      this.csvPath,
      process.env.PLACES_CSV_PATH,
      resolve(process.cwd(), "places_fixed.csv"),
      resolve(process.cwd(), "apps/api/data/places_fixed.csv"),
      resolve(process.cwd(), "data/places_fixed.csv"),
    ].filter((p): p is string => Boolean(p && p.length > 0));

    let seedPlaces: ReadonlyArray<Place> = CURATED_PLACES;
    for (const candidate of candidates) {
      const loaded = loadPlacesCsvIfPresent(candidate);
      if (loaded && loaded.length > 0) {
        seedPlaces = loaded;
        break;
      }
    }

    if (this.placesRepo) {
      await this.placesRepo.seedIfEmpty(seedPlaces);
      const dbPlaces = await this.placesRepo.listPlaces();
      if (dbPlaces.length > 0) {
        this.catalog.refresh(dbPlaces);
        return;
      }
    }
    this.catalog.refresh(seedPlaces);
  }

  get catalogSize(): number {
    return this.catalog.size;
  }

  refreshPlaces(places: ReadonlyArray<Place>): void {
    this.catalog.refresh(places);
  }

  listAllPlaces(): Place[] {
    return this.catalog.list();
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
    return toContractSuggestion(record);
  }

  async listSuggestions(
    status?: PlaceSuggestionRecord["status"],
  ): Promise<PlaceSuggestion[]> {
    const rows = await this.suggestions.listSuggestions(status);
    return rows.map(toContractSuggestion);
  }

  async createPlace(input: AdminPlaceCreateBody): Promise<Place> {
    const parsed = AdminPlaceCreateBodySchema.parse(input);
    const repo = this.placesRepo ?? createInMemoryPlaceRepository(this.catalog.list());
    const created = await repo.insertPlace({
      name: parsed.name,
      aliases: parsed.aliases,
      type: parsed.type,
      ...(parsed.nearbyArea !== undefined ? { nearbyArea: parsed.nearbyArea } : {}),
      lat: parsed.lat,
      lng: parsed.lng,
    });
    const all = await repo.listPlaces();
    this.catalog.refresh(all);
    return created;
  }

  async updatePlace(id: string, input: AdminPlaceUpdateBody): Promise<Place> {
    const parsed = AdminPlaceUpdateBodySchema.parse(input);
    const repo = this.placesRepo ?? createInMemoryPlaceRepository(this.catalog.list());
    const patch: Partial<Omit<Place, "id">> = {
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.aliases !== undefined ? { aliases: parsed.aliases } : {}),
      ...(parsed.type !== undefined ? { type: parsed.type } : {}),
      ...(parsed.nearbyArea !== undefined ? { nearbyArea: parsed.nearbyArea } : {}),
      ...(parsed.lat !== undefined ? { lat: parsed.lat } : {}),
      ...(parsed.lng !== undefined ? { lng: parsed.lng } : {}),
    };
    const updated = await repo.updatePlace(id, patch);
    if (!updated) throw notFound("Place not found.");
    const all = await repo.listPlaces();
    this.catalog.refresh(all);
    return updated;
  }

  async deletePlace(id: string): Promise<void> {
    const repo = this.placesRepo ?? createInMemoryPlaceRepository(this.catalog.list());
    const deleted = await repo.deletePlace(id);
    if (!deleted) throw notFound("Place not found.");
    const all = await repo.listPlaces();
    this.catalog.refresh(all);
  }

  async decideSuggestion(
    id: string,
    input: AdminPlaceSuggestionDecisionBody,
  ): Promise<{ suggestion: PlaceSuggestion; place?: Place }> {
    const parsed = AdminPlaceSuggestionDecisionBodySchema.parse(input);
    const existing = await this.suggestions.findSuggestionById(id);
    if (!existing) throw notFound("Place suggestion not found.");
    if (existing.status !== "pending") {
      throw conflict("Place suggestion has already been decided.");
    }
    const decided = await this.suggestions.decideSuggestion(
      id,
      parsed.decision,
      parsed.reason ?? null,
      this.clock.now(),
    );
    if (!decided) throw notFound("Place suggestion not found.");

    let createdPlace: Place | undefined;
    if (parsed.decision === "approved" && parsed.lat !== undefined && parsed.lng !== undefined) {
      createdPlace = await this.createPlace({
        name: existing.name,
        aliases: parsed.aliases ?? (existing.nearbyArea ? [existing.nearbyArea] : []),
        type: parsed.type ?? "stop",
        ...(parsed.nearbyArea !== undefined
          ? { nearbyArea: parsed.nearbyArea }
          : existing.nearbyArea !== null
            ? { nearbyArea: existing.nearbyArea }
            : {}),
        lat: parsed.lat,
        lng: parsed.lng,
      });
    }
    return {
      suggestion: toContractSuggestion(decided),
      ...(createdPlace ? { place: createdPlace } : {}),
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
