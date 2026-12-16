import {requireSupabase} from './client';

export async function giveKudo(activityId: string, userId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase.from('kudos').insert({
    activity_id: activityId,
    user_id: userId,
  });
  if (error && error.code !== '23505') throw error;
}

export async function removeKudo(activityId: string, userId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase
    .from('kudos')
    .delete()
    .eq('activity_id', activityId)
    .eq('user_id', userId);
  if (error) throw error;
}
