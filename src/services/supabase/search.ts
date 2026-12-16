import { requireSupabase } from './client';
import {
  ActivityWithDetails,
  Challenge,
  GlobalSearchResults,
  Profile,
  RouteRecord,
} from '../../types/database';

export async function globalSearch(
  query: string,
  currentUserId?: string
): Promise<GlobalSearchResults> {
  const supabase = requireSupabase();
  const trimmed = query.trim();
  if (!trimmed) {
    return { athletes: [], activities: [], routes: [], challenges: [] };
  }

  const pattern = `%${trimmed}%`;

  const [athletesRes, activitiesRes, routesRes, challengesRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .eq('is_deactivated', false)
      .or(`username.ilike.${pattern},full_name.ilike.${pattern},location.ilike.${pattern}`)
      .limit(8),
    supabase
      .from('activities')
      .select(
        `
        *,
        profiles:user_id (id, username, full_name, avatar_url, location, home_privacy_radius_meters),
        kudos (user_id),
        comments (id)
      `
      )
      .eq('visibility', 'public')
      .eq('is_hidden', false)
      .or(`title.ilike.${pattern},description.ilike.${pattern},location_name.ilike.${pattern}`)
      .order('start_time', { ascending: false })
      .limit(6),
    supabase
      .from('routes')
      .select('*, profiles:creator_id (id, username, full_name, avatar_url)')
      .eq('is_public', true)
      .or(`title.ilike.${pattern},location_label.ilike.${pattern},description.ilike.${pattern}`)
      .order('popularity_score', { ascending: false })
      .limit(6),
    supabase
      .from('challenges')
      .select('*')
      .or(`title.ilike.${pattern},description.ilike.${pattern}`)
      .order('end_date', { ascending: true })
      .limit(6),
  ]);

  if (athletesRes.error) throw athletesRes.error;
  if (activitiesRes.error) throw activitiesRes.error;
  if (challengesRes.error) throw challengesRes.error;

  const rawActivities = (activitiesRes.data ?? []) as unknown as Array<
    ActivityWithDetails & {
      profiles: ActivityWithDetails['athlete'] | null;
      kudos: Array<{ user_id: string }> | null;
      comments: Array<{ id: string }> | null;
    }
  >;

  const activities: ActivityWithDetails[] = rawActivities.map((row) => ({
    ...row,
    route_geometry: Array.isArray(row.route_geometry) ? row.route_geometry : [],
    athlete: row.profiles ?? {
      id: row.user_id,
      username: 'athlete',
      full_name: 'PULSERA Athlete',
      avatar_url: null,
      location: '',
      home_privacy_radius_meters: 0,
    },
    kudos_count: (row.kudos ?? []).length,
    comments_count: (row.comments ?? []).length,
    has_kudoed: currentUserId
      ? (row.kudos ?? []).some((k) => k.user_id === currentUserId)
      : false,
  }));

  const routes: RouteRecord[] =
    routesRes.error && routesRes.error.code === '42P01'
      ? []
      : ((routesRes.data ?? []) as RouteRecord[]).map((r) => ({
          ...r,
          route_geometry: Array.isArray(r.route_geometry) ? r.route_geometry : [],
        }));

  return {
    athletes: (athletesRes.data ?? []) as Profile[],
    activities,
    routes,
    challenges: (challengesRes.data ?? []) as Challenge[],
  };
}
