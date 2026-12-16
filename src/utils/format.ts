import { ActivityType, PaceUnit, UnitSystem } from '../types/database';

const METERS_PER_MILE = 1609.344;
const KM_TO_MI = 0.621371;
const METERS_TO_FEET = 3.28084;

export function formatDistanceKm(
  meters: number,
  decimals = 2,
  unit: UnitSystem = 'km'
): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return unit === 'mi' ? `0.${'0'.repeat(decimals)} mi` : `0.${'0'.repeat(decimals)} km`;
  }
  if (unit === 'mi') {
    return `${(meters / METERS_PER_MILE).toFixed(decimals)} mi`;
  }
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

export function formatPace(minPerKm: number, paceUnit: PaceUnit = 'per_km'): string {
  const suffix = paceUnit === 'per_mi' ? '/mi' : '/km';
  if (!Number.isFinite(minPerKm) || minPerKm <= 0 || minPerKm > 45) {
    return `--:-- ${suffix}`;
  }
  const value = paceUnit === 'per_mi' ? minPerKm / KM_TO_MI : minPerKm;
  const mins = Math.floor(value);
  const secs = Math.round((value - mins) * 60);
  if (secs === 60) {
    return `${mins + 1}:00 ${suffix}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')} ${suffix}`;
}

export function formatSpeed(kmh: number, unit: UnitSystem = 'km'): string {
  if (!Number.isFinite(kmh) || kmh <= 0) {
    return unit === 'mi' ? '0.0 mph' : '0.0 km/h';
  }
  if (unit === 'mi') {
    return `${(kmh * KM_TO_MI).toFixed(1)} mph`;
  }
  return `${kmh.toFixed(1)} km/h`;
}

export function formatPrimaryMetric(
  activityType: ActivityType,
  averagePace: number,
  averageSpeed: number,
  distanceUnit: UnitSystem = 'km',
  paceUnit: PaceUnit = 'per_km'
): string {
  if (activityType === 'cycling') {
    return formatSpeed(averageSpeed, distanceUnit);
  }
  return formatPace(averagePace, paceUnit);
}

export function formatElevation(meters: number, unit: UnitSystem = 'km'): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return unit === 'mi' ? '0 ft' : '0 m';
  }
  if (unit === 'mi') {
    return `${Math.round(meters * METERS_TO_FEET)} ft`;
  }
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
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatFullDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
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

export function detectBrowserLanguage(): string {
  if (typeof navigator === 'undefined') return 'en';
  const raw = navigator.language || 'en';
  const short = raw.split('-')[0].toLowerCase();
  const supported = ['en', 'es', 'fr', 'de', 'pt', 'ja', 'fil', 'tl'];
  return supported.includes(short) ? short : 'en';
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
      return 'Supabase tables or migrations are missing. Run the SQL files in supabase/migrations/ (001 through 006) in your Supabase SQL Editor.';
    }
    if (obj.code === '23505') {
      if (obj.message?.includes('username')) {
        return 'That username is already taken. Please choose a different username.';
      }
      return obj.message || 'This record already exists.';
    }
    if (obj.code === '42501') {
      return `Permission denied by database policy (${obj.message ?? 'RLS'}). Ensure all migrations are applied and you are signed in.`;
    }

    const msg = obj.message || obj.error_description;
    if (msg) {
      return obj.hint ? `${msg} (${obj.hint})` : msg;
    }
  }

  return fallback;
}
