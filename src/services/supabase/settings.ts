import { requireSupabase } from './client';
import { Profile, UserSettings } from '../../types/database';
import { detectBrowserLanguage } from '../../utils/format';

export function buildDefaultUserSettings(userId: string): UserSettings {
  return {
    user_id: userId,
    distance_unit: 'km',
    pace_unit: 'per_km',
    preferred_activity: 'running',
    map_type: 'roadmap',
    theme: 'light',
    language: detectBrowserLanguage(),
    default_activity_visibility: 'public',
    weekly_distance_goal_meters: 20000,
    weekly_duration_goal_seconds: 7200,
    notify_new_followers: true,
    notify_follow_requests: true,
    notify_kudos: true,
    notify_comments: true,
    notify_challenges: true,
    notify_achievements: true,
    notify_announcements: false,
  };
}

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (error.code === '42P01') return buildDefaultUserSettings(userId);
    throw error;
  }

  if (!data) {
    return buildDefaultUserSettings(userId);
  }
  return data as UserSettings;
}

export async function upsertUserSettings(
  userId: string,
  updates: Partial<Omit<UserSettings, 'user_id' | 'created_at' | 'updated_at'>>
): Promise<UserSettings> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('user_settings')
    .upsert(
      {
        user_id: userId,
        ...updates,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (error) throw error;
  return data as UserSettings;
}

export async function changePasswordWithReauth(params: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const supabase = requireSupabase();
  const { error: reauthErr } = await supabase.auth.signInWithPassword({
    email: params.email.trim(),
    password: params.currentPassword,
  });
  if (reauthErr) {
    throw new Error('Current password is incorrect.');
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: params.newPassword,
  });
  if (updateErr) throw updateErr;
}

export async function updateEmailWithVerification(newEmail: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.updateUser(
    { email: newEmail.trim() },
    { emailRedirectTo: `${window.location.origin}/settings` }
  );
  if (error) throw error;
}

export async function listMfaFactors() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data;
}

export async function enrollTotpMfa(friendlyName = 'PULSERA Authenticator') {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName,
  });
  if (error) throw error;
  return data;
}

export async function verifyTotpMfa(factorId: string, code: string) {
  const supabase = requireSupabase();
  const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (chErr) throw chErr;

  const { data, error: verifyErr } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code: code.trim(),
  });
  if (verifyErr) throw verifyErr;
  return data;
}

export async function unenrollMfaFactor(factorId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
  return data;
}

export async function signOutOtherSessions() {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) throw error;
}

export async function deactivateAccount(userId: string): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .update({
      is_deactivated: true,
      deactivated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function reactivateAccount(): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('reactivate_my_account');
  if (error) throw error;
  return data as Profile;
}

export async function deleteAccountVerified(params: {
  email?: string | null;
  password?: string;
  isPasswordAccount: boolean;
}): Promise<void> {
  const supabase = requireSupabase();

  if (params.isPasswordAccount) {
    if (!params.email || !params.password) {
      throw new Error('Please enter your password to confirm account deletion.');
    }
    const { error: reauthErr } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: params.password,
    });
    if (reauthErr) {
      throw new Error('Password verification failed. Account was not deleted.');
    }
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Your session expired. Sign in again to delete your account.');
  }

  // 1. Try server-side Express admin deletion route
  const apiRes = await fetch('/api/account/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  if (apiRes.ok) {
    await supabase.auth.signOut().catch(() => undefined);
    return;
  }

  const apiPayload = (await apiRes.json().catch(() => ({}))) as {
    code?: string;
    error?: string;
  };

  // 2. Fallback to deployed Supabase Edge Function `delete-account`
  if (apiRes.status === 501 || apiPayload.code === 'SERVICE_KEY_MISSING') {
    const { data, error: fnError } = await supabase.functions.invoke('delete-account', {
      body: { confirm: true },
    });
    if (!fnError && (data as { ok?: boolean } | null)?.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return;
    }
    throw new Error(
      fnError?.message ||
        apiPayload.error ||
        'Account deletion requires deploying the Supabase `delete-account` Edge Function or setting SUPABASE_SERVICE_ROLE_KEY on the server.'
    );
  }

  throw new Error(apiPayload.error || 'Account deletion failed.');
}
