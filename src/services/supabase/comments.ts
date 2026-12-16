import {requireSupabase} from './client';
import {CommentWithAuthor} from '../../types/database';

export async function fetchCommentsForActivity(activityId: string): Promise<CommentWithAuthor[]> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
    .from('comments')
    .select(
      `
      *,
      author:user_id (id, username, full_name, avatar_url)
    `
    )
    .eq('activity_id', activityId)
    .order('created_at', {ascending: true});

  if (error) throw error;
  return (data ?? []) as unknown as CommentWithAuthor[];
}

export async function addComment(
  activityId: string,
  userId: string,
  content: string
): Promise<CommentWithAuthor> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
    .from('comments')
    .insert({
      activity_id: activityId,
      user_id: userId,
      content: content.trim(),
    })
    .select(
      `
      *,
      author:user_id (id, username, full_name, avatar_url)
    `
    )
    .single();

  if (error) throw error;
  return data as unknown as CommentWithAuthor;
}

export async function deleteComment(commentId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase.from('comments').delete().eq('id', commentId);
  if (error) throw error;
}
