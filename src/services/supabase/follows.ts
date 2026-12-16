import {requireSupabase} from './client';

export async function getFollowCounts(userId: string): Promise<{
  followersCount: number;
  followingCount: number;
}> {
  const supabase = requireSupabase();
  const [followersRes, followingRes] = await Promise.all([
    supabase
      .from('follows')
      .select('id', {count: 'exact', head: true})
      .eq('following_id', userId),
    supabase
      .from('follows')
      .select('id', {count: 'exact', head: true})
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
  const {data, error} = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', followerId);
  if (error) throw error;
  return (data ?? []).map((row) => row.following_id);
}

export async function followAthlete(followerId: string, followingId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase.from('follows').insert({
    follower_id: followerId,
    following_id: followingId,
  });
  if (error) throw error;
}

export async function unfollowAthlete(followerId: string, followingId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);
  if (error) throw error;
}
