import { requireSupabase } from './client';
import {
  Activity,
  ActivityPoint,
  ActivityType,
  ActivityVisibility,
  ActivityWithDetails,
  RoutePoint,
} from '../../types/database';

interface RawActivityRow extends Activity {
  profiles: {
    id: string;
    username: string;
    full_name: string;
    avatar_url: string | null;
    location: string;
    home_privacy_radius_meters?: 0 | 200 | 500 | 1000;
  } | null;
  kudos: Array<{ user_id: string }> | null;
  comments: Array<{
    id: string;
    activity_id: string;
    user_id: string;
    content: string;
    created_at: string;
    updated_at: string;
    author: {
      id: string;
      username: string;
      full_name: string;
      avatar_url: string | null;
    } | null;
  }> | null;
}

function mapActivityRow(row: RawActivityRow, currentUserId?: string): ActivityWithDetails {
  const kudosArr = row.kudos ?? [];
  const rawComments = row.comments ?? [];
  const mappedComments = rawComments.map((c) => ({
    id: c.id,
    activity_id: c.activity_id,
    user_id: c.user_id,
    content: c.content,
    created_at: c.created_at,
    updated_at: c.updated_at,
    author: c.author ?? {
      id: c.user_id,
      username: 'athlete',
      full_name: 'PULSERA Athlete',
      avatar_url: null,
    },
  }));

  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description ?? '',
    activity_type: row.activity_type,
    distance_meters: row.distance_meters,
    duration_seconds: row.duration_seconds,
    moving_time_seconds: row.moving_time_seconds,
    average_pace: row.average_pace,
    average_speed: row.average_speed,
    elevation_gain: row.elevation_gain,
    calories: row.calories,
    photo_url: row.photo_url,
    start_time: row.start_time,
    end_time: row.end_time,
    route_geometry: Array.isArray(row.route_geometry) ? row.route_geometry : [],
    visibility: row.visibility,
    is_hidden: row.is_hidden ?? false,
    route_id: row.route_id ?? null,
    start_latitude: row.start_latitude ?? null,
    start_longitude: row.start_longitude ?? null,
    location_name: row.location_name ?? null,
    created_at: row.created_at,
    athlete: row.profiles ?? {
      id: row.user_id,
      username: 'athlete',
      full_name: 'PULSERA Athlete',
      avatar_url: null,
      location: '',
      home_privacy_radius_meters: 0,
    },
    kudos_count: kudosArr.length,
    comments_count: mappedComments.length,
    has_kudoed: currentUserId ? kudosArr.some((k) => k.user_id === currentUserId) : false,
    comments: mappedComments,
  };
}

const ACTIVITY_SELECT = `
  *,
  profiles:user_id (id, username, full_name, avatar_url, location, home_privacy_radius_meters),
  kudos (user_id),
  comments (
    id,
    activity_id,
    user_id,
    content,
    created_at,
    updated_at,
    author:user_id (id, username, full_name, avatar_url)
  )
`;

export async function fetchFeedActivities(params: {
  currentUserId: string;
  filter: 'following' | 'explore';
  activityType?: ActivityType | 'all';
  limit?: number;
  offset?: number;
}): Promise<ActivityWithDetails[]> {
  const supabase = requireSupabase();
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  let followingIds: string[] = [];
  if (params.filter === 'following') {
    const { data: followRows, error: followError } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', params.currentUserId);
    if (followError) throw followError;
    followingIds = [params.currentUserId, ...(followRows ?? []).map((f) => f.following_id)];
  }

  let query = supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .eq('is_hidden', false)
    .order('start_time', { ascending: false })
    .range(offset, offset + limit - 1);

  if (params.filter === 'following') {
    query = query.in('user_id', followingIds);
  } else {
    query = query.eq('visibility', 'public');
  }

  if (params.activityType && params.activityType !== 'all') {
    query = query.eq('activity_type', params.activityType);
  }

  const { data, error } = await query;
  if (error) throw error;

  return ((data ?? []) as unknown as RawActivityRow[]).map((row) =>
    mapActivityRow(row, params.currentUserId)
  );
}

export async function fetchUserActivities(
  targetUserId: string,
  currentUserId?: string
): Promise<ActivityWithDetails[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .eq('user_id', targetUserId)
    .order('start_time', { ascending: false })
    .limit(50);

  if (error) throw error;
  return ((data ?? []) as unknown as RawActivityRow[]).map((row) =>
    mapActivityRow(row, currentUserId)
  );
}

export async function fetchActivityById(
  activityId: string,
  currentUserId?: string
): Promise<{ activity: ActivityWithDetails | null; points: ActivityPoint[] }> {
  const supabase = requireSupabase();

  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .eq('id', activityId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return { activity: null, points: [] };

  const { data: pointsData, error: pointsError } = await supabase
    .from('activity_points')
    .select('*')
    .eq('activity_id', activityId)
    .order('sequence_number', { ascending: true });

  if (pointsError) throw pointsError;

  return {
    activity: mapActivityRow(data as unknown as RawActivityRow, currentUserId),
    points: (pointsData ?? []) as ActivityPoint[],
  };
}

export async function createActivityWithPoints(payload: {
  userId: string;
  title: string;
  description?: string;
  activityType: ActivityType;
  distanceMeters: number;
  durationSeconds: number;
  movingTimeSeconds: number;
  averagePace: number;
  averageSpeed: number;
  elevationGain: number;
  calories: number;
  photoUrl?: string | null;
  startTime: string;
  endTime: string;
  routeGeometry: RoutePoint[];
  visibility: ActivityVisibility;
  routeId?: string | null;
  locationName?: string | null;
}): Promise<ActivityWithDetails> {
  const supabase = requireSupabase();
  const firstPt = payload.routeGeometry[0];

  const { data: inserted, error } = await supabase
    .from('activities')
    .insert({
      user_id: payload.userId,
      title: payload.title.trim(),
      description: payload.description?.trim() ?? '',
      activity_type: payload.activityType,
      distance_meters: payload.distanceMeters,
      duration_seconds: payload.durationSeconds,
      moving_time_seconds: payload.movingTimeSeconds,
      average_pace: payload.averagePace,
      average_speed: payload.averageSpeed,
      elevation_gain: payload.elevationGain,
      calories: payload.calories,
      photo_url: payload.photoUrl ?? null,
      start_time: payload.startTime,
      end_time: payload.endTime,
      route_geometry: payload.routeGeometry,
      visibility: payload.visibility,
      route_id: payload.routeId ?? null,
      start_latitude: firstPt?.lat ?? null,
      start_longitude: firstPt?.lng ?? null,
      location_name: payload.locationName ?? null,
    })
    .select(ACTIVITY_SELECT)
    .single();

  if (error) throw error;

  if (payload.routeGeometry.length > 0) {
    const pointRows = payload.routeGeometry.map((pt, idx) => ({
      activity_id: inserted.id,
      latitude: pt.lat,
      longitude: pt.lng,
      altitude: pt.alt ?? null,
      accuracy: pt.accuracy ?? null,
      recorded_at: pt.timestamp,
      sequence_number: idx,
    }));

    const { error: ptsErr } = await supabase.from('activity_points').insert(pointRows);
    if (ptsErr) throw ptsErr;
  }

  return mapActivityRow(inserted as unknown as RawActivityRow, payload.userId);
}

export async function updateActivityDetails(
  activityId: string,
  updates: {
    title?: string;
    description?: string;
    visibility?: ActivityVisibility;
    is_hidden?: boolean;
  }
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('activities')
    .update(updates)
    .eq('id', activityId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Activity;
}

export async function deleteActivity(activityId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('activities').delete().eq('id', activityId);
  if (error) throw error;
}

export async function fetchSavedActivityIds(userId: string): Promise<string[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('saved_activities')
    .select('activity_id')
    .eq('user_id', userId);

  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }
  return (data ?? []).map((row) => row.activity_id);
}

export async function toggleSaveActivity(
  userId: string,
  activityId: string,
  currentlySaved: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_activities')
      .delete()
      .eq('user_id', userId)
      .eq('activity_id', activityId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('saved_activities').insert({
      user_id: userId,
      activity_id: activityId,
    });
    if (error) throw error;
    return true;
  }
}

export async function fetchSavedActivities(
  userId: string
): Promise<ActivityWithDetails[]> {
  const supabase = requireSupabase();
  const ids = await fetchSavedActivityIds(userId);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .in('id', ids)
    .order('start_time', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as unknown as RawActivityRow[]).map((row) =>
    mapActivityRow(row, userId)
  );
}
