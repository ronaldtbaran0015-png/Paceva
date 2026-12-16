import {ActivityType} from '../types/database';

export function formatDistanceKm(meters: number, decimals = 2): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0.00 km';
  return `${(meters / 1000).toFixed(decimals)} km`;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '00:00';
  const s = Math.floor(totalSeconds);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(secs)}`;
  }
  return `${pad(minutes)}:${pad(secs)}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0m';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${Math.max(minutes, 1)}m`;
}

export function formatPace(minPerKm: number): string {
  if (!Number.isFinite(minPerKm) || minPerKm <= 0 || minPerKm > 45) return '--:-- /km';
  const mins = Math.floor(minPerKm);
  const secs = Math.round((minPerKm - mins) * 60);
  if (secs === 60) {
    return `${mins + 1}:00 /km`;
  }
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export function formatSpeed(kmh: number): string {
  if (!Number.isFinite(kmh) || kmh <= 0) return '0.0 km/h';
  return `${kmh.toFixed(1)} km/h`;
}

export function formatPrimaryMetric(
  activityType: ActivityType,
  averagePace: number,
  averageSpeed: number
): string {
  if (activityType === 'cycling') {
    return formatSpeed(averageSpeed);
  }
  return formatPace(averagePace);
}

export function formatElevation(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  return `${Math.round(meters)} m`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
}

export function formatFullDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function activityTypeLabel(type: ActivityType): string {
  const labels: Record<ActivityType, string> = {
    running: 'Run',
    walking: 'Walk',
    cycling: 'Ride',
    hiking: 'Hike',
  };
  return labels[type];
}

export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/src/assets/')) return url;
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('blob:')) {
    return url;
  }
  return null;
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (!err) return fallback;
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'string') return err || fallback;

  if (typeof err === 'object') {
    const obj = err as {
      code?: string;
      message?: string;
      details?: string;
      hint?: string;
      error_description?: string;
    };

    if (obj.code === '42P01' || obj.message?.includes('schema cache')) {
      return 'Supabase tables are not created yet. Run the SQL files in supabase/migrations/ (001, 002, 003) and supabase/seed.sql in your Supabase SQL Editor.';
    }
    if (obj.code === '23505') {
      if (obj.message?.includes('username')) {
        return 'That username is already taken. Please choose a different username.';
      }
      return obj.message || 'This record already exists.';
    }
    if (obj.code === '42501') {
      return `Permission denied by database policy (${obj.message ?? 'RLS'}). Ensure 002_rls_and_storage.sql was applied and you are signed in.`;
    }

    const msg = obj.message || obj.error_description;
    if (msg) {
      return obj.hint ? `${msg} (${obj.hint})` : msg;
    }
  }

  return fallback;
}

