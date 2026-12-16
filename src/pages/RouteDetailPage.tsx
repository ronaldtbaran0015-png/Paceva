import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Flag,
  MapPin,
  Play,
  Share2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { RouteMap } from '../components/RouteMap';
import { Avatar } from '../components/Avatar';
import { ElevationProfileChart } from '../components/WeeklyVolumeChart';
import { RouteRecord, RouteReportReason } from '../types/database';
import * as routeService from '../services/supabase/routes';
import * as activityService from '../services/supabase/activities';
import { getCachedDiscoveredRoute } from '../services/maps/routeDiscovery';
import {
  applyHomePrivacyZone,
  computeRouteDifficulty,
  estimateDurationSeconds,
} from '../utils/geo';
import {
  activityTypeLabel,
  extractErrorMessage,
  formatDistanceKm,
  formatDurationHuman,
  formatElevation,
} from '../utils/format';

const REPORT_REASONS: Array<{ value: RouteReportReason; label: string }> = [
  { value: 'unsafe', label: 'Unsafe road or trail condition' },
  { value: 'closed_trail', label: 'Trail closed or blocked' },
  { value: 'private_property', label: 'Crosses private property' },
  { value: 'inaccurate_distance', label: 'Inaccurate GPS / distance' },
  { value: 'other', label: 'Other issue' },
];

export const RouteDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    profile,
    userSettings,
    savedRouteIds,
    savedActivityIds,
    toggleSaveRouteAction,
    toggleSaveActivityAction,
    showToast,
  } = useApp();

  const [route, setRoute] = useState<RouteRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedExternalIds, setSavedExternalIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('pulsera_saved_external_routes');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<RouteReportReason>('unsafe');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);

    const load = async () => {
      try {
        if (id.startsWith('act-')) {
          const actId = id.slice(4);
          const { activity, points } = await activityService.fetchActivityById(actId, profile?.id);
          if (cancelled) return;
          if (!activity) {
            setRoute(null);
            return;
          }
          const rawPoints =
            points.length > 0
              ? points.map((p) => ({
                  lat: p.latitude,
                  lng: p.longitude,
                  alt: p.altitude,
                  accuracy: p.accuracy,
                  timestamp: p.recorded_at,
                }))
              : activity.route_geometry;
          const isOwner = profile?.id === activity.user_id;
          const safePts = applyHomePrivacyZone(
            rawPoints,
            activity.athlete.home_privacy_radius_meters,
            isOwner
          );
          if (safePts.length === 0) {
            setRoute(null);
            return;
          }
          setRoute({
            id,
            creator_id: activity.user_id,
            activity_id: activity.id,
            title: activity.title,
            description: activity.description || '',
            activity_type: activity.activity_type,
            distance_meters: activity.distance_meters,
            estimated_duration_seconds:
              activity.moving_time_seconds > 0
                ? activity.moving_time_seconds
                : estimateDurationSeconds(activity.distance_meters, activity.activity_type),
            elevation_gain: activity.elevation_gain,
            difficulty: computeRouteDifficulty(
              activity.distance_meters,
              activity.elevation_gain,
              activity.activity_type
            ),
            start_latitude: safePts[0].lat,
            start_longitude: safePts[0].lng,
            location_label: activity.location_name || activity.athlete.location || '',
            route_geometry: safePts,
            is_public: activity.visibility === 'public',
            popularity_score: activity.kudos_count * 10 + 10,
            created_at: activity.created_at,
            is_saved: savedActivityIds.includes(activity.id),
            creator: {
              id: activity.athlete.id,
              username: activity.athlete.username,
              full_name: activity.athlete.full_name,
              avatar_url: activity.athlete.avatar_url,
            },
          });
        } else if (id.startsWith('gmp-')) {
          const cached = getCachedDiscoveredRoute(id);
          if (!cancelled) setRoute(cached);
        } else {
          const fetched = await routeService.fetchRouteById(id, savedRouteIds);
          if (!cancelled) setRoute(fetched);
        }
      } catch (err) {
        if (!cancelled) {
          showToast('error', extractErrorMessage(err, 'Unable to load route details.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [id, profile?.id, savedActivityIds, savedRouteIds, showToast]);

  const isSaved = route
    ? route.id.startsWith('act-')
      ? savedActivityIds.includes(route.id.slice(4))
      : route.id.startsWith('gmp-')
      ? savedExternalIds.includes(route.id)
      : savedRouteIds.includes(route.id)
    : false;

  const handleToggleSave = async () => {
    if (!route) return;
    if (route.id.startsWith('act-')) {
      await toggleSaveActivityAction(route.id.slice(4));
    } else if (route.id.startsWith('gmp-')) {
      setSavedExternalIds((prev) => {
        const exists = prev.includes(route.id);
        const next = exists ? prev.filter((x) => x !== route.id) : [...prev, route.id];
        try {
          localStorage.setItem('pulsera_saved_external_routes', JSON.stringify(next));
        } catch {
          // ignore
        }
        showToast('success', exists ? 'Route removed from saved.' : 'Route saved.');
        return next;
      });
    } else {
      await toggleSaveRouteAction(route.id);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('success', 'Route link copied to clipboard.');
    } catch {
      showToast('info', 'Copy the URL from your browser address bar.');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!route || !profile || route.id.startsWith('act-')) return;
    setSubmittingReport(true);
    try {
      await routeService.reportRoute({
        routeId: route.id,
        reporterId: profile.id,
        reason: reportReason,
        details: reportDetails,
      });
      showToast('success', 'Route report submitted.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not submit route report.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-40 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
        <div className="h-80 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
      </div>
    );
  }

  if (!route) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
          Route not found
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          This route may be private or no longer available.
        </p>
        <Link
          to="/explore"
          className="mt-5 min-h-[44px] px-5 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-sm font-semibold inline-flex items-center"
        >
          Back to Explore
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/explore"
          className="min-h-[40px] inline-flex items-center gap-2 text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Explore</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleSave()}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              isSaved
                ? 'border-[#FC4C02]/40 bg-orange-50 dark:bg-orange-950/40 text-[#FC4C02]'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#FC4C02]' : ''}`} />
            <span>{isSaved ? 'Saved' : 'Save Route'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>

          {!route.id.startsWith('act-') && !route.id.startsWith('gmp-') && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-600 inline-flex items-center gap-1.5"
            >
              <Flag className="w-4 h-4" />
              <span>Report</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(`/record?routeId=${encodeURIComponent(route.id)}`)}
            className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Start Recording Route</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold text-[#FC4C02]">
              {activityTypeLabel(route.activity_type)} Route
            </span>
            <span>·</span>
            <span className="capitalize font-medium">{route.difficulty}</span>
            {route.location_label && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {route.location_label}
                </span>
              </>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-2">
            {route.title}
          </h1>

          {route.description && (
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
              {route.description}
            </p>
          )}

          {route.creator && (
            <Link
              to={`/athlete/${route.creator.id}`}
              className="mt-4 inline-flex items-center gap-2.5 group"
            >
              <Avatar
                src={route.creator.avatar_url}
                name={route.creator.full_name || route.creator.username}
                size="sm"
              />
              <span className="text-xs text-zinc-600 dark:text-zinc-400 group-hover:text-[#FC4C02]">
                Created by{' '}
                <strong className="text-zinc-950 dark:text-zinc-100">
                  {route.creator.full_name || route.creator.username}
                </strong>
              </span>
            </Link>
          )}

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Distance</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatDistanceKm(route.distance_meters, 2, userSettings.distance_unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Elevation Gain</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatElevation(route.elevation_gain, userSettings.distance_unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Est. Duration</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatDurationHuman(route.estimated_duration_seconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Difficulty</p>
              <p className="text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 capitalize">
                {route.difficulty}
              </p>
            </div>
          </div>
        </div>

        <RouteMap
          points={route.route_geometry}
          centerCoords={{ lat: route.start_latitude, lng: route.start_longitude }}
          mapType={userSettings.map_type}
          mode="detail"
          className="h-80 sm:h-96 w-full"
        />
      </div>

      <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
        <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mb-3">
          Elevation Profile
        </h2>
        <ElevationProfileChart points={route.route_geometry} />
      </section>

      {route.id.startsWith('gmp-') && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400 px-1">
          Walking and cycling routes from Google Maps Routes API are in beta and may lack dedicated sidewalks or bike paths. Exercise caution on local roads.
        </p>
      )}

      {reportOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                Report Route Issue
              </h2>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReportSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as RouteReportReason)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Details
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Share helpful details..."
                  className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submittingReport ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
