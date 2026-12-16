import { requireSupabase } from './client';
import { BlockedUser, UserReportReason } from '../../types/database';

export async function getBlockedUsers(blockerId: string): Promise<BlockedUser[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('blocked_users')
    .select(
      `
      *,
      blocked_profile:blocked_id (id, username, full_name, avatar_url)
    `
    )
    .eq('blocker_id', blockerId)
    .order('created_at', { ascending: false });

  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }

  return (data ?? []) as unknown as BlockedUser[];
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('blocked_users').insert({
    blocker_id: blockerId,
    blocked_id: blockedId,
  });
  if (error && error.code !== '23505') {
    throw error;
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error) throw error;
}

export async function reportUser(params: {
  reporterId: string;
  reportedUserId: string;
  reason: UserReportReason;
  details: string;
}): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('user_reports').insert({
    reporter_id: params.reporterId,
    reported_user_id: params.reportedUserId,
    reason: params.reason,
    details: params.details.trim(),
  });
  if (error) throw error;
}
