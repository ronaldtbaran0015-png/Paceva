import { requireSupabase } from './client';
import {
  ActivityType,
  Profile,
  ProfilePreview,
  ProfileVisibilityDetails,
} from '../../types/database';

export async function getProfileById(userId: string): Promise<Profile | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data as Profile | null;
}

export async function getProfilePreview(targetId: string): Promise<ProfilePreview | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('get_profile_preview', {
    p_target_id: targetId,
  });

  if (error) {
    // Graceful fallback if RPC isn't migrated yet
    if (error.code === '42883') return null;
    throw error;
  }

  const rows = (data ?? []) as ProfilePreview[];
  return rows[0] ?? null;
}

export async function isUsernameAvailable(
  username: string,
  excludeUserId?: string
): Promise<boolean> {
  const supabase = requireSupabase();
  const normalized = username.trim().toLowerCase();
  if (!normalized) return false;

  let query = supabase
    .from('profiles')
    .select('id')
    .eq('username', normalized)
    .limit(1);

  if (excludeUserId) {
    query = query.neq('id', excludeUserId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).length === 0;
}

export async function upsertProfile(
  userId: string,
  payload: Partial<
    Pick<
      Profile,
      | 'username'
      | 'full_name'
      | 'avatar_url'
      | 'cover_url'
      | 'bio'
      | 'location'
      | 'date_of_birth'
      | 'preferred_activities'
      | 'is_private'
      | 'phone'
      | 'preferred_latitude'
      | 'preferred_longitude'
      | 'preferred_location_label'
      | 'profile_visibility_details'
      | 'home_privacy_radius_meters'
    >
  >
): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        ...payload,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function updateProfile(
  userId: string,
  updates: Partial<{
    username: string;
    full_name: string;
    avatar_url: string | null;
    cover_url: string | null;
    bio: string;
    location: string;
    date_of_birth: string | null;
    preferred_activities: ActivityType[];
    is_private: boolean;
    phone: string | null;
    is_deactivated: boolean;
    deactivated_at: string | null;
    preferred_latitude: number | null;
    preferred_longitude: number | null;
    preferred_location_label: string | null;
    profile_visibility_details: ProfileVisibilityDetails | null;
    home_privacy_radius_meters: 0 | 200 | 500 | 1000;
  }>
): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function searchAthletes(query: string, excludeUserId?: string): Promise<Profile[]> {
  const supabase = requireSupabase();
  let req = supabase
    .from('profiles')
    .select('*')
    .eq('is_deactivated', false)
    .order('created_at', { ascending: false })
    .limit(24);

  const trimmed = query.trim();
  if (trimmed) {
    req = req.or(
      `username.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%,location.ilike.%${trimmed}%`
    );
  }
  if (excludeUserId) {
    req = req.neq('id', excludeUserId);
  }

  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as Profile[];
}
