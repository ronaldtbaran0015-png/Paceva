import {requireSupabase} from './client';
import {NotificationWithSender} from '../../types/database';

export async function fetchNotifications(userId: string): Promise<NotificationWithSender[]> {
  const supabase = requireSupabase();
  const {data, error} = await supabase
    .from('notifications')
    .select(
      `
      *,
      sender:sender_id (id, username, full_name, avatar_url)
    `
    )
    .eq('recipient_id', userId)
    .order('created_at', {ascending: false})
    .limit(40);

  if (error) throw error;
  return (data ?? []) as unknown as NotificationWithSender[];
}

export async function markNotificationRead(notificationId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase
    .from('notifications')
    .update({is_read: true})
    .eq('id', notificationId);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string) {
  const supabase = requireSupabase();
  const {error} = await supabase
    .from('notifications')
    .update({is_read: true})
    .eq('recipient_id', userId)
    .eq('is_read', false);
  if (error) throw error;
}
