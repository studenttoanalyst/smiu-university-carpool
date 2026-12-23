import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { Place } from "@smiu/contract";

function deterministicPlaceUuid(key: string): string {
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

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseAliases(raw: string | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    } catch {
      // fall through to delimiter split
    }
  }
  return trimmed
    .split(/[|;]/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parse curated Karachi places CSV (`places_fixed.csv`), normalizing `lon` -> `lng`
 * (ADR-15).
 */
export function parsePlacesCsv(csvText: string): Place[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 2) return [];

  const header = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const col = (names: string[]): number =>
    header.findIndex((h) => names.includes(h));

  const idIdx = col(["id", "place_id"]);
  const nameIdx = col(["name", "place_name"]);
  const typeIdx = col(["type", "category"]);
  const areaIdx = col(["nearby_area", "nearbyarea", "area"]);
  const aliasesIdx = col(["aliases", "alias"]);
  const latIdx = col(["lat", "latitude"]);
  const lngIdx = col(["lng", "lon", "longitude"]);

  if (nameIdx === -1 || latIdx === -1 || lngIdx === -1) {
    throw new Error("Invalid places CSV header: expected name, lat, and lon/lng.");
  }

  const places: Place[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const row = splitCsvLine(lines[i]!);
    const name = row[nameIdx] ?? "";
    const lat = Number(row[latIdx]);
    const lng = Number(row[lngIdx]);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const rawId = idIdx >= 0 ? (row[idIdx] ?? "") : "";
    const id =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        rawId,
      )
        ? rawId
        : deterministicPlaceUuid(`place:${name.toLowerCase()}`);

    const aliases = aliasesIdx >= 0 ? parseAliases(row[aliasesIdx]) : [];
    const nearbyArea = areaIdx >= 0 && row[areaIdx] ? row[areaIdx] : undefined;
    const type = (typeIdx >= 0 && row[typeIdx] ? row[typeIdx] : "stop")!;

    places.push({
      id,
      name,
      ...(aliases.length > 0 ? { aliases } : {}),
      type,
      ...(nearbyArea ? { nearbyArea } : {}),
      lat,
      lng,
    });
  }
  return places;
}

export function loadPlacesCsvIfPresent(csvPath: string): Place[] | null {
  if (!existsSync(csvPath)) return null;
  const content = readFileSync(csvPath, "utf8");
  const parsed = parsePlacesCsv(content);
  return parsed.length > 0 ? parsed : null;
}
