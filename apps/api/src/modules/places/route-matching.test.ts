import { describe, expect, it } from "vitest";
import {
  boundingBoxForSegment,
  CURATED_PLACES,
  findPlaces,
  haversineKm,
  matchRoute,
  normalizePlaceText,
  PlaceCatalog,
  pointInBoundingBox,
  type RoutePoint,
} from "./index";

describe("place catalog search", () => {
  it("loads exactly 373 curated places", () => {
    expect(CURATED_PLACES).toHaveLength(373);
    const catalog = new PlaceCatalog();
    expect(catalog.size).toBe(373);
  });

  it("matches case, punctuation, hyphen and space insensitively with aliases", () => {
    expect(normalizePlaceText("Gulshan-e-Iqbal")).toBe("gulshaneiqbal");
    expect(normalizePlaceText("  S.M.I.U.  ")).toBe("smiu");

    const smiu = findPlaces("s.m.i.u");
    expect(smiu[0]?.name).toBe("SMIU Main Gate");

    const university = findPlaces("Sindh Madressatul Islam University");
    expect(university.some((place) => place.name === "SMIU Main Gate")).toBe(true);

    const gulshan = findPlaces("gulshan e iqbal");
    expect(gulshan.length).toBeGreaterThan(0);
    expect(gulshan.every((place) => place.nearbyArea === "Gulshan-e-Iqbal")).toBe(true);
  });
});

describe("route matching", () => {
  const stops: RoutePoint[] = [
    { placeId: "start", lat: 24.9, lng: 67.0 },
    { placeId: "mid", lat: 24.95, lng: 67.0 },
    { placeId: "end", lat: 25.0, lng: 67.0 },
  ];

  it("matches pickup and drop-off near the route in forward order", () => {
    const result = matchRoute(
      stops,
      {
        from: { lat: 24.91, lng: 67.004 },
        to: { lat: 24.99, lng: 67.003 },
      },
      { radiusKm: 3 },
    );
    expect(result).not.toBeNull();
    expect(result!.pickupDistanceKm).toBeLessThan(1);
    expect(result!.dropoffDistanceKm).toBeLessThan(1);
    expect(result!.dropoffProgressKm).toBeGreaterThan(result!.pickupProgressKm);
  });

  it("rejects reversed direction even when both points are on the route", () => {
    const result = matchRoute(
      stops,
      {
        from: { lat: 24.98, lng: 67.0 },
        to: { lat: 24.91, lng: 67.0 },
      },
      { radiusKm: 3 },
    );
    expect(result).toBeNull();
  });

  it("rejects pickup or drop-off outside the radius", () => {
    const far = matchRoute(
      stops,
      {
        from: { lat: 24.91, lng: 67.1 }, // ~10 km east of the route
        to: { lat: 24.99, lng: 67.0 },
      },
      { radiusKm: 3 },
    );
    expect(far).toBeNull();

    // Widening the radius accepts the same points.
    const wide = matchRoute(
      stops,
      {
        from: { lat: 24.91, lng: 67.1 },
        to: { lat: 24.99, lng: 67.0 },
      },
      { radiusKm: 12 },
    );
    expect(wide).not.toBeNull();
  });

  it("builds a padded bounding box that contains the segment and nearby points", () => {
    const from = { lat: 24.9, lng: 67.0 };
    const to = { lat: 24.95, lng: 67.05 };
    const box = boundingBoxForSegment(from, to, 3);
    expect(pointInBoundingBox(from, box)).toBe(true);
    expect(pointInBoundingBox(to, box)).toBe(true);
    expect(pointInBoundingBox({ lat: 24.925, lng: 67.025 }, box)).toBe(true);
    // ~4.5 km north of the segment should be outside a 3 km padded box.
    expect(pointInBoundingBox({ lat: 24.99, lng: 67.0 }, box)).toBe(false);
    expect(haversineKm(from, to)).toBeGreaterThan(5);
  });
});
