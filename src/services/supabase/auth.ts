import {requireSupabase} from './client';
import {ActivityType} from '../../types/database';

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
  username: string;
}) {
  const supabase = requireSupabase();
  const {data, error} = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
        username: params.username.trim().toLowerCase(),
      },
    },
  });
  if (error) throw error;

  if (data.user && data.session) {
    // Create initial profile row if authenticated immediately
    const {error: profileError} = await supabase.from('profiles').upsert(
      {
        id: data.user.id,
        username: params.username.trim().toLowerCase(),
        full_name: params.fullName.trim(),
        preferred_activities: ['running'] as ActivityType[],
      },
      {onConflict: 'id'}
    );
    if (profileError) throw profileError;
  }

  return data;
}

export async function signInWithEmail(email: string, password: string) {
  const supabase = requireSupabase();
  const {data, error} = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signInWithOAuthProvider(
  provider: 'google' | 'facebook',
  options?: {skipBrowserRedirect?: boolean}
) {
  const supabase = requireSupabase();
  const redirectTo = `${window.location.origin}/home`;
  const {data, error} = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: options?.skipBrowserRedirect ?? false,
    },
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const supabase = requireSupabase();
  const {error} = await supabase.auth.signOut();
  if (error) throw error;
}

export async function sendPasswordResetEmail(email: string) {
  const supabase = requireSupabase();
  const redirectTo = `${window.location.origin}/reset-password`;
  const {error} = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) throw error;
}

export async function updateUserPassword(newPassword: string) {
  const supabase = requireSupabase();
  const {data, error} = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) throw error;
  return data;
}
