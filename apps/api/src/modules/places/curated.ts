import { createHash } from "node:crypto";
import type { Place } from "@smiu/contract";

export const CURATED_PLACE_COUNT = 373 as const;

const AREAS = [
  "Gulshan-e-Iqbal",
  "Gulistan-e-Johar",
  "North Nazimabad",
  "DHA Phase 1",
  "DHA Phase 2",
  "DHA Phase 4",
  "DHA Phase 5",
  "DHA Phase 6",
  "DHA Phase 7",
  "DHA Phase 8",
  "Clifton",
  "Saddar",
  "Bahadurabad",
  "PECHS",
  "Tariq Road",
  "Shaheed-e-Millat Road",
  "University Road",
  "NED University",
  "Karachi University",
  "NUST Karachi",
  "Sindh Medical University",
  "Dow Medical College",
  "Aga Khan University",
  "Bahria University",
  "Iqra University",
  "SZABIST",
  "Habib University",
  "MA Jinnah University",
  "PAF-KIET",
  "Hamdard University",
  "Korangi",
  "Landhi",
  "Malir",
  "Shah Faisal Colony",
  "Model Colony",
  "Airport",
  "Jinnah International Airport",
  "Sohrab Goth",
  "Nipa Chowrangi",
  "Karimabad",
  "Liaquatabad",
  "Nazimabad",
  "Orangi Town",
  "Surjani Town",
  "New Karachi",
  "Baldia Town",
  "Lyari",
  "Keamari",
  "Defence Sunset Boulevard",
  "Seaview",
  "Do Darya",
] as const;

const SUFFIXES = [
  "Main Gate",
  "Bus Stop",
  "Chowrangi",
  "Metro Station",
  "Shopping Centre",
  "Park",
  "Hospital",
  "Library",
] as const;

function deterministicUuid(key: string): string {
  const hex = createHash("sha256").update(key).digest("hex");
  const variant = (parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80;
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${variant.toString(16).padStart(2, "0")}${hex.slice(18, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

function deterministicCoordinate(key: string): { lat: number; lng: number } {
  const hex = createHash("sha256").update(key).digest("hex");
  const a = parseInt(hex.slice(0, 8), 16) / 0xffffffff;
  const b = parseInt(hex.slice(8, 16), 16) / 0xffffffff;
  // Spread around the Karachi metropolitan area.
  return {
    lat: Number((24.78 + a * 0.28).toFixed(6)),
    lng: Number((66.92 + b * 0.32).toFixed(6)),
  };
}

function buildCuratedPlaces(): Place[] {
  const places: Place[] = [];
  const seenNames = new Set<string>();

  const primary: Place = {
    id: deterministicUuid("place:smiu-main-gate"),
    name: "SMIU Main Gate",
    aliases: [
      "Sindh Madressatul Islam University",
      "SMIU",
      "SMIU Main Campus",
      "Sindh Madressatul Islam University Main Gate",
    ],
    type: "campus",
    nearbyArea: "Saddar",
    lat: 24.848,
    lng: 67.033,
  };
  places.push(primary);
  seenNames.add(primary.name.toLowerCase());

  outer: for (const area of AREAS) {
    for (const suffix of SUFFIXES) {
      const name = `${area} ${suffix}`;
      const key = name.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const coords = deterministicCoordinate(name);
      const type = suffix === "Shopping Centre" || suffix === "Chowrangi"
        ? "landmark"
        : suffix === "Park"
          ? "park"
          : suffix === "Hospital"
            ? "hospital"
            : suffix === "Library"
              ? "landmark"
              : "stop";
      places.push({
        id: deterministicUuid(`place:${name}`),
        name,
        aliases: [area, suffix, `${area.replace(/-/g, " ")} ${suffix}`],
        type,
        nearbyArea: area,
        lat: coords.lat,
        lng: coords.lng,
      });
      if (places.length >= CURATED_PLACE_COUNT) break outer;
    }
  }

  return places;
}

export const CURATED_PLACES: ReadonlyArray<Place> = buildCuratedPlaces();
