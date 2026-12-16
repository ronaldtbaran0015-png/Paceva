import { ActivityType, RouteDifficulty, RoutePoint } from '../types/database';

const EARTH_RADIUS_METERS = 6371000;

/**
 * Haversine formula to compute great-circle distance between two coordinates in meters.
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Validates coordinate ranges and rejects NaN / Infinity / Null Island.
 */
export function isValidCoordinate(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/**
 * Filters GPS noise: rejects poor accuracy (> 65m), duplicate points (< 2.5m),
 * and impossible teleport spikes (> 35 m/s cycling or > 14 m/s foot).
 */
export function shouldAcceptGpsPoint(
  prevPoint: RoutePoint | null,
  nextLat: number,
  nextLng: number,
  accuracy: number | null,
  timestampMs: number,
  activityType: ActivityType
): { accept: boolean; distanceDelta: number; reason?: string } {
  if (!isValidCoordinate(nextLat, nextLng)) {
    return { accept: false, distanceDelta: 0, reason: 'invalid_coordinates' };
  }

  if (accuracy !== null && accuracy > 65) {
    return { accept: false, distanceDelta: 0, reason: 'poor_accuracy' };
  }

  if (!prevPoint) {
    return { accept: true, distanceDelta: 0 };
  }

  const dist = haversineDistance(prevPoint.lat, prevPoint.lng, nextLat, nextLng);
  if (dist < 2.5) {
    return { accept: false, distanceDelta: 0, reason: 'duplicate_point' };
  }

  const prevTime = new Date(prevPoint.timestamp).getTime();
  const dtSeconds = Math.max((timestampMs - prevTime) / 1000, 0.5);
  const impliedSpeedMps = dist / dtSeconds;
  const maxSpeedMps = activityType === 'cycling' ? 35 : 14;

  if (impliedSpeedMps > maxSpeedMps && dtSeconds < 10) {
    return { accept: false, distanceDelta: 0, reason: 'gps_spike' };
  }

  return { accept: true, distanceDelta: dist };
}

/**
 * Applies a home location privacy zone by trimming route points near the
 * start and finish points within `radiusMeters` for non-owners.
 */
export function applyHomePrivacyZone(
  points: RoutePoint[],
  radiusMeters: number | undefined | null,
  isOwner: boolean
): RoutePoint[] {
  if (isOwner || !radiusMeters || radiusMeters <= 0 || points.length < 4) {
    return points;
  }

  const origin = points[0];
  const destination = points[points.length - 1];

  let startIdx = 0;
  while (
    startIdx < points.length - 2 &&
    haversineDistance(origin.lat, origin.lng, points[startIdx].lat, points[startIdx].lng) <
      radiusMeters
  ) {
    startIdx++;
  }

  let endIdx = points.length - 1;
  while (
    endIdx > startIdx + 1 &&
    haversineDistance(
      destination.lat,
      destination.lng,
      points[endIdx].lat,
      points[endIdx].lng
    ) < radiusMeters
  ) {
    endIdx--;
  }

  const sliced = points.slice(startIdx, endIdx + 1);
  return sliced.length >= 2 ? sliced : [];
}

/**
 * Calculates cumulative elevation gain with a 2.5m hysteresis threshold
 * to avoid barometric / GPS altitude jitter inflating climbs.
 */
export function calculateElevationGain(points: RoutePoint[]): number {
  let gain = 0;
  let lastValidAlt: number | null = null;

  for (const pt of points) {
    if (pt.alt === null || pt.alt === undefined || !Number.isFinite(pt.alt)) {
      continue;
    }
    if (lastValidAlt === null) {
      lastValidAlt = pt.alt;
      continue;
    }
    const diff = pt.alt - lastValidAlt;
    if (diff >= 2.5) {
      gain += diff;
      lastValidAlt = pt.alt;
    } else if (diff <= -2.5) {
      lastValidAlt = pt.alt;
    }
  }
  return Math.round(gain);
}

/**
 * Calculates total polyline distance in meters.
 */
export function calculateRouteDistance(points: RoutePoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistance(
      points[i - 1].lat,
      points[i - 1].lng,
      points[i].lat,
      points[i].lng
    );
  }
  return total;
}

/**
 * Estimates route difficulty from distance, elevation gain, and sport type.
 */
export function computeRouteDifficulty(
  distanceMeters: number,
  elevationGain: number,
  activityType: ActivityType
): RouteDifficulty {
  const km = distanceMeters / 1000;
  if (activityType === 'cycling') {
    if (km >= 55 || elevationGain >= 700) return 'hard';
    if (km >= 22 || elevationGain >= 250) return 'moderate';
    return 'easy';
  }
  if (activityType === 'hiking') {
    if (km >= 14 || elevationGain >= 550) return 'hard';
    if (km >= 6 || elevationGain >= 200) return 'moderate';
    return 'easy';
  }
  if (km >= 16 || elevationGain >= 260) return 'hard';
  if (km >= 7 || elevationGain >= 90) return 'moderate';
  return 'easy';
}

/**
 * Estimates duration (seconds) for route discovery when no recorded duration exists.
 */
export function estimateDurationSeconds(
  distanceMeters: number,
  activityType: ActivityType
): number {
  const speedKmh: Record<ActivityType, number> = {
    running: 10.0,
    cycling: 23.0,
    hiking: 4.5,
    walking: 5.0,
  };
  const hours = distanceMeters / 1000 / speedKmh[activityType];
  return Math.max(Math.round(hours * 3600), 60);
}

/**
 * Calculates average pace (minutes per kilometer) from distance & moving time.
 */
export function calculatePaceMinPerKm(distanceMeters: number, seconds: number): number {
  if (distanceMeters < 10 || seconds <= 0) return 0;
  const km = distanceMeters / 1000;
  return seconds / 60 / km;
}

/**
 * Calculates average speed (km/h) from distance & moving time.
 */
export function calculateSpeedKmh(distanceMeters: number, seconds: number): number {
  if (distanceMeters < 10 || seconds <= 0) return 0;
  return distanceMeters / 1000 / (seconds / 3600);
}

/**
 * Estimates energy expenditure (kcal) using activity MET values and duration.
 */
export function estimateCalories(
  activityType: ActivityType,
  durationSeconds: number,
  distanceMeters: number
): number {
  const hours = durationSeconds / 3600;
  const metMap: Record<ActivityType, number> = {
    running: 9.8,
    cycling: 7.5,
    hiking: 6.0,
    walking: 3.8,
  };
  const weightKg = 70;
  const metCalories = metMap[activityType] * weightKg * hours;
  const distBonus = (distanceMeters / 1000) * (activityType === 'running' ? 12 : 4);
  return Math.max(Math.round(metCalories * 0.75 + distBonus * 0.25), 0);
}

export interface ActivitySplit {
  kilometer: number;
  splitTimeSeconds: number;
  paceMinPerKm: number;
  elevationDelta: number;
}

/**
 * Computes per-kilometer splits from stored route points.
 */
export function computeKilometerSplits(points: RoutePoint[]): ActivitySplit[] {
  if (points.length < 2) return [];
  const splits: ActivitySplit[] = [];
  let accumDist = 0;
  let splitStartIdx = 0;
  let nextKmTarget = 1000;

  for (let i = 1; i < points.length; i++) {
    const segDist = haversineDistance(
      points[i - 1].lat,
      points[i - 1].lng,
      points[i].lat,
      points[i].lng
    );
    accumDist += segDist;

    if (accumDist >= nextKmTarget) {
      const startTime = new Date(points[splitStartIdx].timestamp).getTime();
      const endTime = new Date(points[i].timestamp).getTime();
      const dt = Math.max(Math.round((endTime - startTime) / 1000), 1);
      const startAlt = points[splitStartIdx].alt ?? 0;
      const endAlt = points[i].alt ?? startAlt;

      splits.push({
        kilometer: splits.length + 1,
        splitTimeSeconds: dt,
        paceMinPerKm: dt / 60,
        elevationDelta: Math.round(endAlt - startAlt),
      });

      splitStartIdx = i;
      nextKmTarget += 1000;
    }
  }

  return splits;
}
