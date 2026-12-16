import { ActivityType, RouteRecord } from '../../types/database';

const SESSION_CACHE_KEY = 'pulsera_gmp_discovered_routes_v1';

// In-memory transient cache (note: global Map is safe here since @vis.gl/react-google-maps is not imported)
const memoryRouteCache = new Map<string, RouteRecord>();
const failedDiscoveryKeys = new Set<string>();
const inFlightRequests = new Map<string, Promise<RouteRecord[]>>();

function readSessionCache(): Record<string, RouteRecord> {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RouteRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSessionCache(routes: RouteRecord[]) {
  try {
    const existing = readSessionCache();
    for (const r of routes) {
      existing[r.id] = r;
    }
    // Keep at most 40 recent transient route previews in sessionStorage
    const keys = Object.keys(existing);
    if (keys.length > 40) {
      for (const oldKey of keys.slice(0, keys.length - 40)) {
        delete existing[oldKey];
      }
    }
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage limits
  }
}

export function getCachedDiscoveredRoute(routeId: string): RouteRecord | null {
  const fromMem = memoryRouteCache.get(routeId);
  if (fromMem) return fromMem;
  const fromSession = readSessionCache()[routeId];
  if (fromSession) {
    memoryRouteCache.set(routeId, fromSession);
    return fromSession;
  }
  return null;
}

export async function discoverNearbyMapRoutes(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  activityType?: ActivityType | 'all';
  lang?: string;
}): Promise<RouteRecord[]> {
  const requestKey = `${params.lat.toFixed(3)}:${params.lng.toFixed(3)}:${Math.round(
    params.radiusMeters
  )}:${params.activityType ?? 'all'}:${params.lang || 'en'}`;

  if (failedDiscoveryKeys.has(requestKey)) {
    return [];
  }

  const existingPromise = inFlightRequests.get(requestKey);
  if (existingPromise) {
    return existingPromise;
  }

  const query = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    radiusMeters: String(params.radiusMeters),
    activityType: params.activityType ?? 'all',
    lang: params.lang || 'en',
  });

  const promise = (async () => {
    try {
      const res = await fetch(`/api/routes/discover?${query.toString()}`);
      const payload = (await res.json()) as {
        ok: boolean;
        code?: string;
        error?: string;
        routes?: RouteRecord[];
      };

      if (res.status === 429 || payload.code === 'RESOURCE_EXHAUSTED') {
        failedDiscoveryKeys.add(requestKey);
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return [];
      }

      if (!res.ok || !payload.ok) {
        if (res.status === 400 || res.status === 403 || res.status === 503) {
          failedDiscoveryKeys.add(requestKey);
        }
        return [];
      }

      const routes = Array.isArray(payload.routes) ? payload.routes : [];
      for (const route of routes) {
        memoryRouteCache.set(route.id, route);
      }
      if (routes.length > 0) {
        writeSessionCache(routes);
      }
      return routes;
    } catch {
      return [];
    } finally {
      inFlightRequests.delete(requestKey);
    }
  })();

  inFlightRequests.set(requestKey, promise);
  return promise;
}
