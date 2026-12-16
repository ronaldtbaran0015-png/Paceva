import { requireSupabase } from './client';
import { FollowRequest, Profile } from '../../types/database';

export type FollowAthleteSummary = Pick<
  Profile,
  'id' | 'username' | 'full_name' | 'avatar_url' | 'location' | 'is_private'
>;

export async function getFollowCounts(userId: string): Promise<{
  followersCount: number;
  followingCount: number;
}> {
  const supabase = requireSupabase();
  const [followersRes, followingRes] = await Promise.all([
    supabase
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', userId),
    supabase
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('follower_id', userId),
  ]);

  if (followersRes.error) throw followersRes.error;
  if (followingRes.error) throw followingRes.error;

  return {
    followersCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
  };
}

export async function getFollowingIds(followerId: string): Promise<string[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', followerId);
  if (error) throw error;
  return (data ?? []).map((row) => row.following_id);
}

export async function followAthlete(followerId: string, followingId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from('follows').insert({
    follower_id: followerId,
    following_id: followingId,
  });
  if (error) throw error;
}

export async function sendFollowOrRequest(
  targetId: string
): Promise<'following' | 'requested'> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('send_follow_or_request', {
    p_target_id: targetId,
  });

  if (error) {
    if (error.code === '42883') {
      // Legacy fallback if 006 migration has not been applied
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) throw new Error('Authentication required');
      await followAthlete(userRes.user.id, targetId);
      return 'following';
    }
    throw error;
  }

  return data === 'requested' ? 'requested' : 'following';
}

export async function unfollowAthlete(followerId: string, followingId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);
  if (error) throw error;
}

export async function cancelFollowRequest(requesterId: string, targetId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('follow_requests')
    .delete()
    .eq('requester_id', requesterId)
    .eq('target_id', targetId);
  if (error) throw error;
}

export async function fetchOutgoingFollowRequestTargetIds(
  requesterId: string
): Promise<string[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('follow_requests')
    .select('target_id')
    .eq('requester_id', requesterId)
    .eq('status', 'pending');

  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }
  return (data ?? []).map((row) => row.target_id);
}

export async function fetchIncomingFollowRequests(
  targetId: string
): Promise<FollowRequest[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('follow_requests')
    .select(
      `
      *,
      requester:requester_id (id, username, full_name, avatar_url, location)
    `
    )
    .eq('target_id', targetId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }

  return (data ?? []) as unknown as FollowRequest[];
}

export async function respondToFollowRequest(
  requestId: string,
  action: 'accept' | 'decline'
): Promise<'accepted' | 'declined'> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('respond_to_follow_request', {
    p_request_id: requestId,
    p_action: action,
  });
  if (error) throw error;
  return data === 'accepted' ? 'accepted' : 'declined';
}

export async function removeFollower(followerId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('remove_follower', {
    p_follower_id: followerId,
  });
  if (error) throw error;
}

export async function fetchFollowersList(userId: string): Promise<FollowAthleteSummary[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('follows')
    .select(
      `
      follower:follower_id (id, username, full_name, avatar_url, location, is_private)
    `
    )
    .eq('following_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as unknown as Array<{ follower: FollowAthleteSummary | null }>)
    .map((r) => r.follower)
    .filter((f): f is FollowAthleteSummary => Boolean(f));
}

export async function fetchFollowingList(userId: string): Promise<FollowAthleteSummary[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('follows')
    .select(
      `
      following:following_id (id, username, full_name, avatar_url, location, is_private)
    `
    )
    .eq('follower_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as unknown as Array<{ following: FollowAthleteSummary | null }>)
    .map((r) => r.following)
    .filter((f): f is FollowAthleteSummary => Boolean(f));
}
