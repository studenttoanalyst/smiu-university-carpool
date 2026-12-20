const EARTH_RADIUS_KM = 6371.0088;
const KM_PER_DEGREE_LAT = 111.32;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface RoutePoint extends LatLng {
  placeId?: string;
}

export interface RouteMatchRequest {
  from: LatLng;
  to: LatLng;
  fromPlaceId?: string;
  toPlaceId?: string;
}

export interface RouteMatchOptions {
  radiusKm?: number;
  requireForward?: boolean;
}

export interface RouteMatchResult {
  pickupDistanceKm: number;
  dropoffDistanceKm: number;
  pickupProgressKm: number;
  dropoffProgressKm: number;
  routeLengthKm: number;
}

export function normalizePlaceText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function kmPerDegreeLng(lat: number): number {
  return KM_PER_DEGREE_LAT * Math.max(0.01, Math.cos(toRadians(lat)));
}

/**
 * Bounding box around a route leg, padded by the search radius (ADR-12).
 */
export function boundingBoxForSegment(
  from: LatLng,
  to: LatLng,
  paddingKm: number,
): BoundingBox {
  const minLat = Math.min(from.lat, to.lat);
  const maxLat = Math.max(from.lat, to.lat);
  const minLng = Math.min(from.lng, to.lng);
  const maxLng = Math.max(from.lng, to.lng);
  const meanLat = (from.lat + to.lat) / 2;
  const latPad = paddingKm / KM_PER_DEGREE_LAT;
  const lngPad = paddingKm / kmPerDegreeLng(meanLat);
  return {
    minLat: minLat - latPad,
    maxLat: maxLat + latPad,
    minLng: minLng - lngPad,
    maxLng: maxLng + lngPad,
  };
}

export function expandBoundingBox(box: BoundingBox, paddingKm: number): BoundingBox {
  if (paddingKm <= 0) return box;
  const meanLat = (box.minLat + box.maxLat) / 2;
  const latPad = paddingKm / KM_PER_DEGREE_LAT;
  const lngPad = paddingKm / kmPerDegreeLng(meanLat);
  return {
    minLat: box.minLat - latPad,
    maxLat: box.maxLat + latPad,
    minLng: box.minLng - lngPad,
    maxLng: box.maxLng + lngPad,
  };
}

export function pointInBoundingBox(point: LatLng, box: BoundingBox): boolean {
  return (
    point.lat >= box.minLat &&
    point.lat <= box.maxLat &&
    point.lng >= box.minLng &&
    point.lng <= box.maxLng
  );
}

interface SegmentProjection {
  distanceKm: number;
  progressKm: number;
  t: number;
}

function projectPointOnSegment(
  point: LatLng,
  from: LatLng,
  to: LatLng,
): SegmentProjection {
  // Local equirectangular projection is accurate enough for <= 3 km checks.
  const meanLat = (from.lat + to.lat) / 2;
  const xScale = kmPerDegreeLng(meanLat);
  const ax = 0;
  const ay = 0;
  const bx = (to.lng - from.lng) * xScale;
  const by = (to.lat - from.lat) * KM_PER_DEGREE_LAT;
  const px = (point.lng - from.lng) * xScale;
  const py = (point.lat - from.lat) * KM_PER_DEGREE_LAT;

  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const distanceKm = Math.hypot(px - projX, py - projY);
  return {
    distanceKm,
    t,
    progressKm: t * Math.sqrt(lengthSquared),
  };
}

interface NearestRoutePoint {
  distanceKm: number;
  progressKm: number;
}

function nearestPointOnRoute(
  point: LatLng,
  stops: ReadonlyArray<LatLng>,
): NearestRoutePoint | null {
  if (stops.length < 2) return null;
  let best: NearestRoutePoint | null = null;
  let cumulative = 0;

  for (let i = 0; i < stops.length - 1; i += 1) {
    const from = stops[i]!;
    const to = stops[i + 1]!;
    const segmentLength = haversineKm(from, to);
    const projection = projectPointOnSegment(point, from, to);
    const progressKm = cumulative + projection.t * segmentLength;
    if (!best || projection.distanceKm < best.distanceKm) {
      best = { distanceKm: projection.distanceKm, progressKm };
    }
    cumulative += segmentLength;
  }

  return best;
}

/**
 * Exact route check (ADR-12): both pickup and drop-off must lie within the
 * radius of the route and drop-off must be forward along it.
 */
export function matchRoute(
  stops: ReadonlyArray<RoutePoint>,
  request: RouteMatchRequest,
  options: RouteMatchOptions = {},
): RouteMatchResult | null {
  if (stops.length < 2) return null;
  const radiusKm = options.radiusKm ?? 3;
  const requireForward = options.requireForward ?? true;

  const pickup = nearestPointOnRoute(request.from, stops);
  const dropoff = nearestPointOnRoute(request.to, stops);
  if (!pickup || !dropoff) return null;
  if (pickup.distanceKm > radiusKm || dropoff.distanceKm > radiusKm) return null;

  if (requireForward && dropoff.progressKm <= pickup.progressKm + 0.001) {
    return null;
  }

  let routeLengthKm = 0;
  for (let i = 0; i < stops.length - 1; i += 1) {
    routeLengthKm += haversineKm(stops[i]!, stops[i + 1]!);
  }

  return {
    pickupDistanceKm: pickup.distanceKm,
    dropoffDistanceKm: dropoff.distanceKm,
    pickupProgressKm: pickup.progressKm,
    dropoffProgressKm: dropoff.progressKm,
    routeLengthKm,
  };
}
