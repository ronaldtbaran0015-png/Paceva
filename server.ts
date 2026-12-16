import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createClient } from '@supabase/supabase-js';

const PORT = Number(process.env.PORT || 3000);
const MAPS_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

interface GeocodeComponent {
  longText?: string;
  shortText?: string;
  long_name?: string;
  short_name?: string;
  types?: string[];
}

interface ParsedGeocodeResult {
  placeId: string | null;
  formattedAddress: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  locality: string;
  lat: number | null;
  lng: number | null;
}

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

function extractComponent(
  components: GeocodeComponent[] | undefined,
  targetTypes: string[],
  useShort = false
): string {
  if (!Array.isArray(components)) return '';
  for (const type of targetTypes) {
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    if (found) {
      if (useShort) {
        return found.shortText || found.short_name || found.longText || found.long_name || '';
      }
      return found.longText || found.long_name || found.shortText || found.short_name || '';
    }
  }
  return '';
}

function parseV4Result(item: Record<string, unknown>): ParsedGeocodeResult {
  const components = (item.addressComponents as GeocodeComponent[] | undefined) || [];
  const loc = (item.location as { latitude?: number; longitude?: number } | undefined) || {};
  const postal = (item.postalAddress as {
    locality?: string;
    administrativeArea?: string;
    regionCode?: string;
  } | undefined) || {};

  const city =
    extractComponent(components, ['locality', 'postal_town', 'administrative_area_level_2']) ||
    postal.locality ||
    extractComponent(components, ['sublocality_level_1', 'sublocality', 'neighborhood']);
  const region =
    extractComponent(components, ['administrative_area_level_1']) ||
    postal.administrativeArea ||
    '';
  const country = extractComponent(components, ['country']) || postal.regionCode || '';
  const countryCode = extractComponent(components, ['country'], true) || postal.regionCode || '';
  const locality =
    extractComponent(components, ['sublocality_level_1', 'neighborhood', 'locality']) || city;

  return {
    placeId: typeof item.placeId === 'string' ? item.placeId : null,
    formattedAddress:
      typeof item.formattedAddress === 'string' ? item.formattedAddress : '',
    country,
    countryCode,
    region,
    city,
    locality,
    lat: typeof loc.latitude === 'number' ? loc.latitude : null,
    lng: typeof loc.longitude === 'number' ? loc.longitude : null,
  };
}

function isQuotaError(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  const upper = bodyText.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA')
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pulsera-server' });
  });

  // Reverse Geocoding Proxy using Geocoding API v4
  app.get('/api/geocode/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const lang = typeof req.query.lang === 'string' && req.query.lang ? req.query.lang : 'en';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ ok: false, error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'MAPS_KEY_MISSING',
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.set('location.latitude', String(lat));
      url.searchParams.set('location.longitude', String(lng));
      url.searchParams.set('languageCode', lang);

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.formattedAddress,results.addressComponents,results.location,results.postalAddress,results.types',
          'X-Goog-Maps-Solution-ID': MAPS_SOLUTION_ID,
        },
      });

      const rawText = await response.text();
      if (!response.ok) {
        if (isQuotaError(response.status, rawText)) {
          res.status(429).json({
            ok: false,
            code: 'RESOURCE_EXHAUSTED',
            error: 'Google Maps Geocoding quota exceeded.',
          });
          return;
        }
        res.status(response.status).json({
          ok: false,
          error: `Reverse geocoding failed (${response.status})`,
          details: rawText.slice(0, 300),
        });
        return;
      }

      const data = JSON.parse(rawText) as { results?: Record<string, unknown>[] };
      const results = Array.isArray(data.results) ? data.results : [];
      if (results.length === 0) {
        res.json({
          ok: true,
          result: {
            placeId: null,
            formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
            country: '',
            countryCode: '',
            region: '',
            city: '',
            locality: '',
            lat,
            lng,
          },
        });
        return;
      }

      // Merge details across ordered results to capture city, region, country reliably
      const parsedList = results.map(parseV4Result);
      const primary = parsedList[0];
      const merged: ParsedGeocodeResult = {
        placeId: primary.placeId,
        formattedAddress: primary.formattedAddress,
        country: parsedList.find((r) => r.country)?.country || '',
        countryCode: parsedList.find((r) => r.countryCode)?.countryCode || '',
        region: parsedList.find((r) => r.region)?.region || '',
        city: parsedList.find((r) => r.city)?.city || '',
        locality: parsedList.find((r) => r.locality)?.locality || '',
        lat: primary.lat ?? lat,
        lng: primary.lng ?? lng,
      };

      res.json({ ok: true, result: merged });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Reverse geocoding request failed.',
      });
    }
  });

  // Forward Geocoding Proxy using Geocoding API v4
  app.get('/api/geocode/forward', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const lang = typeof req.query.lang === 'string' && req.query.lang ? req.query.lang : 'en';
    const biasLat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const biasLng = req.query.lng !== undefined ? Number(req.query.lng) : NaN;

    if (!query || query.length < 2) {
      res.status(400).json({ ok: false, error: 'Search query must be at least 2 characters.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'MAPS_KEY_MISSING',
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    try {
      const encodedAddress = encodeURIComponent(query);
      const url = new URL(`https://geocode.googleapis.com/v4/geocode/address/${encodedAddress}`);
      url.searchParams.set('languageCode', lang);

      if (Number.isFinite(biasLat) && Number.isFinite(biasLng)) {
        const delta = 0.45;
        url.searchParams.set('locationBias.rectangle.low.latitude', String(Math.max(-90, biasLat - delta)));
        url.searchParams.set('locationBias.rectangle.low.longitude', String(Math.max(-180, biasLng - delta)));
        url.searchParams.set('locationBias.rectangle.high.latitude', String(Math.min(90, biasLat + delta)));
        url.searchParams.set('locationBias.rectangle.high.longitude', String(Math.min(180, biasLng + delta)));
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.formattedAddress,results.addressComponents,results.location,results.postalAddress,results.types',
          'X-Goog-Maps-Solution-ID': MAPS_SOLUTION_ID,
        },
      });

      const rawText = await response.text();
      if (!response.ok) {
        if (isQuotaError(response.status, rawText)) {
          res.status(429).json({
            ok: false,
            code: 'RESOURCE_EXHAUSTED',
            error: 'Google Maps Geocoding quota exceeded.',
          });
          return;
        }
        res.status(response.status).json({
          ok: false,
          error: `Forward geocoding failed (${response.status})`,
          details: rawText.slice(0, 300),
        });
        return;
      }

      const data = JSON.parse(rawText) as { results?: Record<string, unknown>[] };
      const results = (Array.isArray(data.results) ? data.results : [])
        .map(parseV4Result)
        .filter((r) => r.lat !== null && r.lng !== null);

      res.json({ ok: true, results });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Forward geocoding request failed.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Nearby Route Discovery via Google Places API (New) + Routes API (computeRoutes)
  // -------------------------------------------------------------------------
  interface DiscoverCacheEntry {
    expiresAt: number;
    routes: Record<string, unknown>[];
  }
  const discoverCache = new Map<string, DiscoverCacheEntry>();

  function decodeEncodedPolyline(encoded: string): Array<{ lat: number; lng: number }> {
    const points: Array<{ lat: number; lng: number }> = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
      let shift = 0;
      let result = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lat += dLat;

      shift = 0;
      result = 0;
      do {
        if (index >= encoded.length) break;
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lng += dLng;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  }

  function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function computeSportDurationSec(distanceMeters: number, activityType: string): number {
    const speedKmh: Record<string, number> = {
      running: 10.0,
      cycling: 22.0,
      hiking: 4.5,
      walking: 5.0,
    };
    const rate = speedKmh[activityType] ?? 8.0;
    return Math.max(Math.round((distanceMeters / 1000 / rate) * 3600), 60);
  }

  function computeRouteDiff(
    distanceMeters: number,
    activityType: string
  ): 'easy' | 'moderate' | 'hard' {
    const km = distanceMeters / 1000;
    if (activityType === 'cycling') {
      if (km >= 35) return 'hard';
      if (km >= 14) return 'moderate';
      return 'easy';
    }
    if (activityType === 'hiking') {
      if (km >= 14) return 'hard';
      if (km >= 6) return 'moderate';
      return 'easy';
    }
    if (km >= 15) return 'hard';
    if (km >= 6) return 'moderate';
    return 'easy';
  }

  app.get('/api/routes/discover', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radiusRaw = Number(req.query.radiusMeters || 5000);
    const radiusMeters = Math.min(Math.max(Number.isFinite(radiusRaw) ? radiusRaw : 5000, 500), 50000);
    const activityTypeParam =
      typeof req.query.activityType === 'string' ? req.query.activityType : 'all';
    const activityType = ['all', 'running', 'walking', 'cycling', 'hiking'].includes(
      activityTypeParam
    )
      ? activityTypeParam
      : 'all';
    const lang = typeof req.query.lang === 'string' && req.query.lang ? req.query.lang : 'en';

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ ok: false, error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'MAPS_KEY_MISSING',
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${Math.round(radiusMeters)}:${activityType}:${lang}`;
    const cached = discoverCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ok: true, routes: cached.routes });
      return;
    }

    interface NearbyPlace {
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      shortFormattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      primaryType?: string;
      primaryTypeDisplayName?: { text?: string };
      types?: string[];
    }

    const callNearby = async (body: Record<string, unknown>) => {
      const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.primaryType,places.primaryTypeDisplayName,places.types',
          'X-Goog-Maps-Solution-ID': MAPS_SOLUTION_ID,
        },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      if (!response.ok) {
        if (isQuotaError(response.status, text)) {
          return { quotaError: true as const, status: 429, places: [] as NearbyPlace[], raw: text };
        }
        return {
          quotaError: false as const,
          status: response.status,
          places: [] as NearbyPlace[],
          raw: text,
        };
      }
      const parsed = JSON.parse(text) as { places?: NearbyPlace[] };
      return {
        quotaError: false as const,
        status: 200,
        places: Array.isArray(parsed.places) ? parsed.places : [],
        raw: '',
      };
    };

    try {
      // 1) Search outdoor parks, beaches, attractions, complexes & landmarks first
      const primaryRes = await callNearby({
        includedTypes: [
          'park',
          'tourist_attraction',
          'beach',
          'campground',
          'marina',
          'playground',
          'stadium',
          'sports_complex',
        ],
        maxResultCount: 15,
        rankPreference: radiusMeters >= 8000 ? 'POPULARITY' : 'DISTANCE',
        languageCode: lang,
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters,
          },
        },
      });

      if (primaryRes.quotaError) {
        res.status(429).json({
          ok: false,
          code: 'RESOURCE_EXHAUSTED',
          error: 'Google Maps Places quota exceeded.',
        });
        return;
      }

      let candidatePlaces = [...primaryRes.places];

      // 2) For smaller towns / rural areas where outdoor POIs are sparse, run a general nearby search
      if (candidatePlaces.length < 5) {
        const fallbackRes = await callNearby({
          maxResultCount: 15,
          rankPreference: radiusMeters >= 8000 ? 'POPULARITY' : 'DISTANCE',
          languageCode: lang,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusMeters,
            },
          },
        });

        if (fallbackRes.quotaError) {
          res.status(429).json({
            ok: false,
            code: 'RESOURCE_EXHAUSTED',
            error: 'Google Maps Places quota exceeded.',
          });
          return;
        }

        const seenIds = new Set(candidatePlaces.map((p) => p.id).filter(Boolean));
        const uninterestingTypes = new Set([
          'atm',
          'gas_station',
          'car_repair',
          'funeral_home',
          'insurance_agency',
          'accounting',
          'lawyer',
        ]);
        for (const p of fallbackRes.places) {
          if (p.id && seenIds.has(p.id)) continue;
          if (p.primaryType && uninterestingTypes.has(p.primaryType)) continue;
          seenIds.add(p.id);
          candidatePlaces.push(p);
        }
      }

      const minDist = radiusMeters <= 1500 ? 120 : 250;
      const filteredPlaces = candidatePlaces
        .map((p) => {
          const pLat = p.location?.latitude;
          const pLng = p.location?.longitude;
          if (typeof pLat !== 'number' || typeof pLng !== 'number') return null;
          const straightMeters = haversineMeters(lat, lng, pLat, pLng);
          if (straightMeters < minDist || straightMeters > radiusMeters) return null;
          return { place: p, straightMeters, pLat, pLng };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // Spread picks across close / mid / outer bands when radius is large
      filteredPlaces.sort((a, b) => a.straightMeters - b.straightMeters);
      const selected: typeof filteredPlaces = [];
      if (filteredPlaces.length <= 5) {
        selected.push(...filteredPlaces);
      } else {
        const step = (filteredPlaces.length - 1) / 4;
        const usedIdx = new Set<number>();
        for (let i = 0; i < 5; i++) {
          const idx = Math.round(i * step);
          if (!usedIdx.has(idx)) {
            usedIdx.add(idx);
            selected.push(filteredPlaces[idx]);
          }
        }
      }

      const baseTravelMode = activityType === 'cycling' ? 'BICYCLE' : 'WALK';
      let hitQuota = false;

      const computeSingleRoute = async (
        target: (typeof selected)[number],
        mode: 'WALK' | 'BICYCLE' | 'DRIVE'
      ) => {
        const destination = target.place.id
          ? { placeId: target.place.id }
          : { location: { latLng: { latitude: target.pLat, longitude: target.pLng } } };

        const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
            'X-Goog-Maps-Solution-ID': MAPS_SOLUTION_ID,
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: { latitude: lat, longitude: lng },
              },
            },
            destination,
            travelMode: mode,
            languageCode: lang,
            units: 'METRIC',
          }),
        });

        const text = await response.text();
        if (!response.ok) {
          if (isQuotaError(response.status, text)) {
            hitQuota = true;
          }
          return null;
        }

        const parsed = JSON.parse(text) as {
          routes?: Array<{
            distanceMeters?: number;
            duration?: string;
            polyline?: { encodedPolyline?: string };
          }>;
        };
        const route = parsed.routes?.[0];
        if (!route?.polyline?.encodedPolyline) return null;
        return route;
      };

      const builtRoutes: Record<string, unknown>[] = [];
      const nowIso = new Date().toISOString();

      const results = await Promise.all(
        selected.map(async (target) => {
          if (hitQuota) return null;
          let routeData = await computeSingleRoute(target, baseTravelMode);
          // Some rural island roads only have DRIVE network topology in Routes API; fall back gracefully
          let usedRoadFallback = false;
          if (!routeData && !hitQuota) {
            routeData = await computeSingleRoute(target, 'DRIVE');
            usedRoadFallback = Boolean(routeData);
          }
          if (!routeData || !routeData.polyline?.encodedPolyline) return null;

          const decoded = decodeEncodedPolyline(routeData.polyline.encodedPolyline);
          if (decoded.length < 2) return null;

          const distanceMeters = Math.round(routeData.distanceMeters || target.straightMeters);
          if (distanceMeters < 150) return null;

          const placeName = target.place.displayName?.text?.trim() || 'Local Landmark';
          const types = target.place.types ?? [];
          let resolvedSport = activityType;
          if (resolvedSport === 'all') {
            if (types.includes('hiking_area') || types.includes('natural_feature') || types.includes('campground')) {
              resolvedSport = 'hiking';
            } else if (distanceMeters > 10000) {
              resolvedSport = 'cycling';
            } else if (types.includes('park') || types.includes('beach')) {
              resolvedSport = 'running';
            } else {
              resolvedSport = distanceMeters < 3500 ? 'walking' : 'running';
            }
          }

          const geom = decoded.map((pt, idx) => ({
            lat: pt.lat,
            lng: pt.lng,
            alt: null,
            accuracy: null,
            timestamp: new Date(Date.now() + idx * 1000).toISOString(),
          }));

          const placeTypeLabel = target.place.primaryTypeDisplayName?.text || '';
          const addressLabel =
            target.place.shortFormattedAddress || target.place.formattedAddress || placeName;

          const placeKey = (target.place.id || `${target.pLat.toFixed(4)}_${target.pLng.toFixed(4)}`)
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 28);

          return {
            id: `gmp-${placeKey}-${resolvedSport}`,
            creator_id: null,
            activity_id: null,
            title: `Route to ${placeName}`,
            description: `${usedRoadFallback ? 'Local road course' : baseTravelMode === 'BICYCLE' ? 'Cycling route' : 'Footpath & road route'} toward ${placeName}${placeTypeLabel ? ` (${placeTypeLabel})` : ''}.`,
            activity_type: resolvedSport,
            distance_meters: distanceMeters,
            estimated_duration_seconds: computeSportDurationSec(distanceMeters, resolvedSport),
            elevation_gain: 0,
            difficulty: computeRouteDiff(distanceMeters, resolvedSport),
            start_latitude: geom[0].lat,
            start_longitude: geom[0].lng,
            location_label: addressLabel,
            route_geometry: geom,
            encoded_polyline: routeData.polyline.encodedPolyline,
            is_public: true,
            popularity_score: 0,
            created_at: nowIso,
            distance_from_user_meters: 0,
            is_saved: false,
            creator: null,
            source: 'google_maps',
          };
        })
      );

      if (hitQuota) {
        res.status(429).json({
          ok: false,
          code: 'RESOURCE_EXHAUSTED',
          error: 'Google Maps Routes quota exceeded.',
        });
        return;
      }

      for (const r of results) {
        if (r) builtRoutes.push(r);
      }

      builtRoutes.sort(
        (a, b) => Number(a.distance_meters ?? 0) - Number(b.distance_meters ?? 0)
      );

      if (discoverCache.size >= 50) {
        const firstKey = discoverCache.keys().next().value;
        if (firstKey) discoverCache.delete(firstKey);
      }
      discoverCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        routes: builtRoutes,
      });

      res.json({ ok: true, routes: builtRoutes });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to discover nearby routes.',
      });
    }
  });

  // Verified Account Deletion Endpoint
  app.post('/api/account/delete', async (req, res) => {
    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (!supabaseUrl || !serviceRoleKey) {
      res.status(501).json({
        ok: false,
        code: 'SERVICE_KEY_MISSING',
        error: 'Server-side account deletion requires SUPABASE_SERVICE_ROLE_KEY or the delete-account Supabase Edge Function.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing Authorization Bearer token.' });
      return;
    }

    try {
      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const {
        data: { user },
        error: authError,
      } = await supabaseAdmin.auth.getUser(token);

      if (authError || !user) {
        res.status(401).json({ ok: false, error: 'Invalid or expired user session.' });
        return;
      }

      const buckets = ['avatars', 'covers', 'activity-photos'];
      for (const bucket of buckets) {
        const { data: files } = await supabaseAdmin.storage.from(bucket).list(user.id, { limit: 100 });
        if (files && files.length > 0) {
          const paths = files.map((f) => `${user.id}/${f.name}`);
          await supabaseAdmin.storage.from(bucket).remove(paths);
        }
      }

      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);
      if (deleteError) {
        res.status(500).json({ ok: false, error: deleteError.message });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Account deletion failed.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && fs.existsSync(path.resolve(process.cwd(), 'dist'))) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PULSERA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PULSERA server:', err);
  process.exit(1);
});
