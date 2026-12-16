import { requireSupabase } from './client';
import {
  ActivityType,
  RouteDifficulty,
  RoutePoint,
  RouteReportReason,
  RouteRecord,
} from '../../types/database';
import { haversineDistance } from '../../utils/geo';

interface RawRouteRow extends RouteRecord {
  profiles?: {
    id: string;
    username: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export async function fetchSavedRouteIds(userId: string): Promise<string[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('saved_routes')
    .select('route_id')
    .eq('user_id', userId);

  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }
  return (data ?? []).map((r) => r.route_id);
}

export async function toggleSaveRoute(
  userId: string,
  routeId: string,
  currentlySaved: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_routes')
      .delete()
      .eq('user_id', userId)
      .eq('route_id', routeId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('saved_routes').insert({
      user_id: userId,
      route_id: routeId,
    });
    if (error) throw error;
    return true;
  }
}

export async function fetchNearbyRoutes(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  activityType?: ActivityType | 'all';
  savedRouteIds?: string[];
  limit?: number;
}): Promise<RouteRecord[]> {
  const supabase = requireSupabase();
  const savedSet = new Set(params.savedRouteIds ?? []);

  const { data, error } = await supabase.rpc('find_nearby_routes', {
    p_lat: params.lat,
    p_lng: params.lng,
    p_radius_meters: params.radiusMeters,
    p_activity_type: params.activityType ?? 'all',
    p_limit: params.limit ?? 30,
  });

  if (!error) {
    return ((data ?? []) as RouteRecord[]).map((route) => ({
      ...route,
      route_geometry: Array.isArray(route.route_geometry) ? route.route_geometry : [],
      is_saved: savedSet.has(route.id),
    }));
  }

  // Fallback if find_nearby_routes RPC is not yet deployed: query public routes and filter by Haversine
  if (error.code === '42883') {
    let query = supabase
      .from('routes')
      .select('*, profiles:creator_id (id, username, full_name, avatar_url)')
      .eq('is_public', true)
      .order('popularity_score', { ascending: false })
      .limit(100);

    if (params.activityType && params.activityType !== 'all') {
      query = query.eq('activity_type', params.activityType);
    }

    const { data: fallbackRows, error: fbError } = await query;
    if (fbError) {
      if (fbError.code === '42P01') return [];
      throw fbError;
    }

    return ((fallbackRows ?? []) as RawRouteRow[])
      .map((row) => {
        const dist = haversineDistance(
          params.lat,
          params.lng,
          row.start_latitude,
          row.start_longitude
        );
        return {
          ...row,
          route_geometry: Array.isArray(row.route_geometry) ? row.route_geometry : [],
          creator: row.profiles ?? null,
          distance_from_user_meters: dist,
          is_saved: savedSet.has(row.id),
        };
      })
      .filter((r) => (r.distance_from_user_meters ?? Infinity) <= params.radiusMeters)
      .sort(
        (a, b) =>
          (a.distance_from_user_meters ?? Infinity) - (b.distance_from_user_meters ?? Infinity)
      )
      .slice(0, params.limit ?? 30);
  }

  throw error;
}

export async function fetchRouteById(
  routeId: string,
  savedRouteIds?: string[]
): Promise<RouteRecord | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('routes')
    .select('*, profiles:creator_id (id, username, full_name, avatar_url)')
    .eq('id', routeId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const row = data as unknown as RawRouteRow;
  return {
    ...row,
    route_geometry: Array.isArray(row.route_geometry) ? row.route_geometry : [],
    creator: row.profiles ?? null,
    is_saved: savedRouteIds ? savedRouteIds.includes(row.id) : false,
  };
}

export async function createRoute(payload: {
  creatorId: string;
  activityId?: string | null;
  title: string;
  description?: string;
  activityType: ActivityType;
  distanceMeters: number;
  estimatedDurationSeconds: number;
  elevationGain: number;
  difficulty: RouteDifficulty;
  startLatitude: number;
  startLongitude: number;
  locationLabel: string;
  routeGeometry: RoutePoint[];
  isPublic?: boolean;
}): Promise<RouteRecord> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('routes')
    .insert({
      creator_id: payload.creatorId,
      activity_id: payload.activityId ?? null,
      title: payload.title.trim(),
      description: payload.description?.trim() ?? '',
      activity_type: payload.activityType,
      distance_meters: payload.distanceMeters,
      estimated_duration_seconds: payload.estimatedDurationSeconds,
      elevation_gain: payload.elevationGain,
      difficulty: payload.difficulty,
      start_latitude: payload.startLatitude,
      start_longitude: payload.startLongitude,
      location_label: payload.locationLabel,
      route_geometry: payload.routeGeometry,
      is_public: payload.isPublic ?? true,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as RouteRecord;
}

export async function reportRoute(params: {
  routeId: string;
  reporterId: string;
  reason: RouteReportReason;
  details: string;
}): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('route_reports').insert({
    route_id: params.routeId,
    reporter_id: params.reporterId,
    reason: params.reason,
    details: params.details.trim(),
  });
  if (error) throw error;
}
