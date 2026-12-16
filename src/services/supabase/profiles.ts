import {requireSupabase} from './client';
import {ActivityType, Profile} from '../../types/database';

export async function getProfileById(userId: string): Promise<Profile | null> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data as Profile | null;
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
    >
  >
): Promise<Profile> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        ...payload,
      },
      {onConflict: 'id'}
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
  }>
): Promise<Profile> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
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
    .order('created_at', {ascending: false})
    .limit(24);

  const trimmed = query.trim();
  if (trimmed) {
    req = req.or(`username.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%,location.ilike.%${trimmed}%`);
  }
  if (excludeUserId) {
    req = req.neq('id', excludeUserId);
  }

  const {data, error} = await req;
  if (error) throw error;
  return (data ?? []) as Profile[];
}
