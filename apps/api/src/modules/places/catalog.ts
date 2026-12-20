import type { Place } from "@smiu/contract";
import { CURATED_PLACES } from "./curated";
import { haversineKm, normalizePlaceText } from "./geometry";

interface IndexedPlace {
  place: Place;
  normalizedName: string;
  normalizedAliases: string[];
}

export interface NearestPlacesOptions {
  limit?: number;
  maxDistanceKm?: number;
}

/**
 * In-memory cache of the curated place list (ADR-15). Admin edits call
 * refresh() to rebuild the index.
 */
export class PlaceCatalog {
  private places: Place[] = [];
  private index: IndexedPlace[] = [];

  constructor(places: ReadonlyArray<Place> = CURATED_PLACES) {
    this.refresh(places);
  }

  refresh(places: ReadonlyArray<Place>): void {
    this.places = places.map((place) => ({
      ...place,
      aliases: place.aliases ? [...place.aliases] : undefined,
    }));
    this.index = this.places.map((place) => ({
      place,
      normalizedName: normalizePlaceText(place.name),
      normalizedAliases: (place.aliases ?? [])
        .map(normalizePlaceText)
        .filter((alias) => alias.length > 0),
    }));
  }

  get size(): number {
    return this.places.length;
  }

  list(): Place[] {
    return this.places.map((place) => ({ ...place }));
  }

  placeById(id: string): Place | null {
    const found = this.places.find((place) => place.id === id);
    return found ? { ...found, aliases: found.aliases ? [...found.aliases] : undefined } : null;
  }

  findPlaces(query?: string, limit = 50): Place[] {
    const normalizedQuery = normalizePlaceText(query ?? "");
    if (normalizedQuery.length === 0) {
      return this.places.slice(0, limit).map((place) => ({ ...place }));
    }

    const scored: Array<{ place: Place; score: number }> = [];
    for (const entry of this.index) {
      let score = 0;
      if (entry.normalizedName === normalizedQuery) score = 100;
      else if (entry.normalizedName.startsWith(normalizedQuery)) score = 80;
      else if (entry.normalizedName.includes(normalizedQuery)) score = 60;

      for (const alias of entry.normalizedAliases) {
        if (alias === normalizedQuery) score = Math.max(score, 95);
        else if (alias.startsWith(normalizedQuery)) score = Math.max(score, 75);
        else if (alias.includes(normalizedQuery)) score = Math.max(score, 55);
      }

      if (score > 0) scored.push({ place: entry.place, score });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.place.name.localeCompare(b.place.name);
    });

    return scored.slice(0, limit).map((item) => ({
      ...item.place,
      aliases: item.place.aliases ? [...item.place.aliases] : undefined,
    }));
  }

  nearestPlaces(
    lat: number,
    lng: number,
    options: NearestPlacesOptions = {},
  ): Array<{ place: Place; distanceKm: number }> {
    const limit = options.limit ?? 10;
    const maxDistanceKm = options.maxDistanceKm ?? Number.POSITIVE_INFINITY;
    const origin = { lat, lng };

    return this.places
      .map((place) => ({
        place: { ...place, aliases: place.aliases ? [...place.aliases] : undefined },
        distanceKm: haversineKm(origin, place),
      }))
      .filter((item) => item.distanceKm <= maxDistanceKm)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, limit);
  }
}

export const defaultPlaceCatalog = new PlaceCatalog();
