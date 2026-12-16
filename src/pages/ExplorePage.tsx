import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Clock,
  Compass,
  Flag,
  Loader2,
  MapPin,
  Navigation,
  Play,
  RotateCcw,
  Route as RouteIcon,
  Search,
  Share2,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useLocation } from '../contexts/LocationContext';
import { useMapsStatus } from '../components/MapsProvider';
import { RouteMap } from '../components/RouteMap';
import { Avatar } from '../components/Avatar';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import {
  ActivityType,
  RouteDifficulty,
  RouteRecord,
  RouteReportReason,
} from '../types/database';
import * as routeService from '../services/supabase/routes';
import { discoverNearbyMapRoutes } from '../services/maps/routeDiscovery';
import {
  applyHomePrivacyZone,
  computeRouteDifficulty,
  estimateDurationSeconds,
  haversineDistance,
  isValidCoordinate,
} from '../utils/geo';
import {
  activityTypeLabel,
  extractErrorMessage,
  formatDistanceKm,
  formatDurationHuman,
  formatElevation,
} from '../utils/format';

const SPORT_FILTERS: Array<{ value: ActivityType | 'all'; label: string }> = [
  { value: 'all', label: 'All Sports' },
  { value: 'running', label: 'Running' },
  { value: 'walking', label: 'Walking' },
  { value: 'cycling', label: 'Cycling' },
  { value: 'hiking', label: 'Hiking' },
];

const RADIUS_OPTIONS_KM = [1, 3, 5, 10, 25];

const DIFFICULTY_FILTERS: Array<{ value: RouteDifficulty | 'all'; label: string }> = [
  { value: 'all', label: 'All Levels' },
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
];

const REPORT_REASONS: Array<{ value: RouteReportReason; label: string }> = [
  { value: 'unsafe', label: 'Unsafe road or trail condition' },
  { value: 'closed_trail', label: 'Trail closed or blocked' },
  { value: 'private_property', label: 'Crosses private property' },
  { value: 'inaccurate_distance', label: 'Inaccurate GPS / distance' },
  { value: 'other', label: 'Other issue' },
];

function difficultyBadgeClass(diff: RouteDifficulty) {
  if (diff === 'easy') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60';
  }
  if (diff === 'moderate') {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60';
}

export const ExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    profile,
    activities,
    suggestedAthletes,
    followingIds,
    outgoingFollowRequestIds,
    blockedUserIds,
    savedRouteIds,
    savedActivityIds,
    userSettings,
    followOrRequest,
    requestUnfollow,
    cancelFollowRequestAction,
    toggleSaveRouteAction,
    toggleSaveActivityAction,
    updateMyProfile,
    showToast,
  } = useApp();

  const {
    permissionStatus,
    activeCoords,
    locationMeta,
    isManualOverride,
    isDetecting,
    errorMessage,
    detectCurrentLocation,
    setManualLocation,
    resetToCurrentLocation,
  } = useLocation();

  const { isMapsConfigured } = useMapsStatus();

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [sportFilter, setSportFilter] = useState<ActivityType | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<RouteDifficulty | 'all'>('all');
  const [nearbyRoutes, setNearbyRoutes] = useState<RouteRecord[]>([]);
  const [discoveredRoutes, setDiscoveredRoutes] = useState<RouteRecord[]>([]);
  const [savedExternalIds, setSavedExternalIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('pulsera_saved_external_routes');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [savingPreferred, setSavingPreferred] = useState(false);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<RouteRecord | null>(null);
  const [reportReason, setReportReason] = useState<RouteReportReason>('unsafe');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadRoutes = useCallback(async () => {
    if (!activeCoords) {
      setNearbyRoutes([]);
      setDiscoveredRoutes([]);
      return;
    }
    setLoadingRoutes(true);
    try {
      const [dbRows, mapRows] = await Promise.all([
        routeService.fetchNearbyRoutes({
          lat: activeCoords.lat,
          lng: activeCoords.lng,
          radiusMeters: radiusKm * 1000,
          activityType: sportFilter,
          savedRouteIds,
          limit: 40,
        }),
        isMapsConfigured
          ? discoverNearbyMapRoutes({
              lat: activeCoords.lat,
              lng: activeCoords.lng,
              radiusMeters: radiusKm * 1000,
              activityType: sportFilter,
              lang: userSettings.language || 'en',
            })
          : Promise.resolve([]),
      ]);
      setNearbyRoutes(dbRows);
      setDiscoveredRoutes(mapRows);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to load nearby routes.'));
    } finally {
      setLoadingRoutes(false);
    }
  }, [activeCoords, isMapsConfigured, radiusKm, savedRouteIds, showToast, sportFilter, userSettings.language]);

  useEffect(() => {
    void loadRoutes();
  }, [loadRoutes]);

  // Merge nearby public GPS activities not yet published as dedicated route rows
  const allNearbyRoutes = useMemo<RouteRecord[]>(() => {
    if (!activeCoords) return [];
    const linkedActivityIds = new Set(
      nearbyRoutes.map((r) => r.activity_id).filter((v): v is string => Boolean(v))
    );

    const communityRoutes: RouteRecord[] = [];
    for (const act of activities) {
      if (act.visibility !== 'public' || act.is_hidden) continue;
      if (linkedActivityIds.has(act.id)) continue;
      if (blockedUserIds.includes(act.user_id)) continue;
      if (sportFilter !== 'all' && act.activity_type !== sportFilter) continue;

      const isOwner = profile?.id === act.user_id;
      const safeGeometry = applyHomePrivacyZone(
        act.route_geometry,
        act.athlete.home_privacy_radius_meters,
        isOwner
      );
      if (safeGeometry.length < 2) continue;

      const startPt = safeGeometry[0];
      if (!isValidCoordinate(startPt.lat, startPt.lng)) continue;

      const distFromCenter = haversineDistance(
        activeCoords.lat,
        activeCoords.lng,
        startPt.lat,
        startPt.lng
      );
      if (distFromCenter > radiusKm * 1000) continue;

      communityRoutes.push({
        id: `act-${act.id}`,
        creator_id: act.user_id,
        activity_id: act.id,
        title: act.title,
        description: act.description || `Mapped by ${act.athlete.full_name || act.athlete.username}`,
        activity_type: act.activity_type,
        distance_meters: act.distance_meters,
        estimated_duration_seconds:
          act.moving_time_seconds > 0
            ? act.moving_time_seconds
            : estimateDurationSeconds(act.distance_meters, act.activity_type),
        elevation_gain: act.elevation_gain,
        difficulty: computeRouteDifficulty(
          act.distance_meters,
          act.elevation_gain,
          act.activity_type
        ),
        start_latitude: startPt.lat,
        start_longitude: startPt.lng,
        location_label: act.location_name || act.athlete.location || '',
        route_geometry: safeGeometry,
        is_public: true,
        popularity_score: Math.max(act.kudos_count * 10 + 10, 10),
        created_at: act.created_at,
        distance_from_user_meters: distFromCenter,
        is_saved: savedActivityIds.includes(act.id),
        creator: {
          id: act.athlete.id,
          username: act.athlete.username,
          full_name: act.athlete.full_name,
          avatar_url: act.athlete.avatar_url,
        },
      });
    }

    const hydratedDb = nearbyRoutes.map((r) => ({
      ...r,
      is_saved: savedRouteIds.includes(r.id),
      source: 'pulsera' as const,
    }));

    const hydratedCommunity = communityRoutes.map((r) => ({
      ...r,
      source: 'community' as const,
    }));

    const pulseraRoutes = [...hydratedDb, ...hydratedCommunity].sort(
      (a, b) =>
        (a.distance_from_user_meters ?? Infinity) - (b.distance_from_user_meters ?? Infinity)
    );

    const externalRoutes = discoveredRoutes.map((r) => ({
      ...r,
      is_saved: savedExternalIds.includes(r.id),
      source: 'google_maps' as const,
    }));

    return [...pulseraRoutes, ...externalRoutes];
  }, [
    activeCoords,
    activities,
    blockedUserIds,
    discoveredRoutes,
    nearbyRoutes,
    profile?.id,
    radiusKm,
    savedActivityIds,
    savedExternalIds,
    savedRouteIds,
    sportFilter,
  ]);

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNearbyRoutes.filter((r) => {
      if (difficultyFilter !== 'all' && r.difficulty !== difficultyFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !(r.description || '').toLowerCase().includes(q) &&
        !(r.location_label || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allNearbyRoutes, difficultyFilter, searchQuery]);

  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suggestedAthletes.filter((a) => {
      if (blockedUserIds.includes(a.id)) return false;
      if (sportFilter !== 'all' && !a.preferred_activities.includes(sportFilter)) {
        return false;
      }
      if (
        q &&
        !a.full_name.toLowerCase().includes(q) &&
        !a.username.toLowerCase().includes(q) &&
        !(a.location || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [blockedUserIds, searchQuery, sportFilter, suggestedAthletes]);

  const activeRouteId =
    selectedRouteId && filteredRoutes.some((r) => r.id === selectedRouteId)
      ? selectedRouteId
      : filteredRoutes[0]?.id ?? null;

  const handleSavePreferredLocation = async () => {
    if (!activeCoords || !profile) return;
    setSavingPreferred(true);
    try {
      const label =
        locationMeta?.displayLabel ||
        locationMeta?.city ||
        `${activeCoords.lat.toFixed(4)}, ${activeCoords.lng.toFixed(4)}`;
      await updateMyProfile({
        preferred_latitude: activeCoords.lat,
        preferred_longitude: activeCoords.lng,
        preferred_location_label: label,
        location: label,
      });
    } finally {
      setSavingPreferred(false);
    }
  };

  const handleShareRoute = async (route: RouteRecord) => {
    const shareUrl = `${window.location.origin}/route/${route.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('success', 'Route link copied to clipboard.');
    } catch {
      showToast('info', `Share route link: ${shareUrl}`);
    }
  };

  const handleToggleSave = async (route: RouteRecord) => {
    if (route.id.startsWith('act-')) {
      await toggleSaveActivityAction(route.id.slice(4));
    } else if (route.id.startsWith('gmp-')) {
      setSavedExternalIds((prev) => {
        const exists = prev.includes(route.id);
        const next = exists ? prev.filter((x) => x !== route.id) : [...prev, route.id];
        try {
          localStorage.setItem('pulsera_saved_external_routes', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        showToast('success', exists ? 'Route removed from saved.' : 'Route saved.');
        return next;
      });
    } else {
      await toggleSaveRouteAction(route.id);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !profile) return;
    if (reportTarget.id.startsWith('act-')) {
      showToast('info', 'Community activity routes can be reported from the athlete profile.');
      setReportTarget(null);
      return;
    }
    setSubmittingReport(true);
    try {
      await routeService.reportRoute({
        routeId: reportTarget.id,
        reporterId: profile.id,
        reason: reportReason,
        details: reportDetails,
      });
      showToast('success', 'Route report submitted. Thank you for helping keep routes safe.');
      setReportTarget(null);
      setReportDetails('');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not submit route report.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Header & Location Control Bar */}
      <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 py-4 space-y-3">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50">
              Explore Nearby Routes &amp; Athletes
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {activeCoords ? (
                <>
                  <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-200">
                    <MapPin className="w-3.5 h-3.5 text-[#FC4C02]" />
                    {locationMeta?.displayLabel ||
                      `${activeCoords.lat.toFixed(4)}, ${activeCoords.lng.toFixed(4)}`}
                  </span>
                  {(() => {
                    const summary = [locationMeta?.city, locationMeta?.region, locationMeta?.country]
                      .filter(Boolean)
                      .join(', ');
                    if (!summary || summary === locationMeta?.displayLabel) return null;
                    return (
                      <span className="text-zinc-400 dark:text-zinc-500">({summary})</span>
                    );
                  })()}
                  {isManualOverride && (
                    <button
                      type="button"
                      onClick={() => void resetToCurrentLocation()}
                      className="text-[#FC4C02] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Use Current GPS</span>
                    </button>
                  )}
                  {profile && (
                    <button
                      type="button"
                      disabled={savingPreferred}
                      onClick={() => void handleSavePreferredLocation()}
                      className="text-zinc-600 dark:text-zinc-300 hover:text-[#FC4C02] font-medium underline underline-offset-2 disabled:opacity-50"
                    >
                      {savingPreferred ? 'Saving...' : 'Save as preferred location'}
                    </button>
                  )}
                </>
              ) : (
                <span>
                  Enable GPS or search a city/trailhead to discover routes near you.
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter routes or athletes..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <PlaceAutocompleteInput
              compact
              biasCoords={activeCoords}
              placeholder="Jump to city or trail..."
              onPlaceSelected={({ coords, meta }) => void setManualLocation(coords, meta)}
              className="sm:w-64"
            />

            <button
              type="button"
              disabled={isDetecting}
              onClick={() => void detectCurrentLocation()}
              className="min-h-[42px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-[#FC4C02] inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
            >
              {isDetecting ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#FC4C02]" />
              ) : (
                <Navigation className="w-4 h-4 text-[#FC4C02]" />
              )}
              <span>{isDetecting ? 'Locating...' : 'My GPS'}</span>
            </button>
          </div>
        </div>

        {/* Sport, Radius & Difficulty Filter Row */}
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {SPORT_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setSportFilter(f.value)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  sportFilter === f.value
                    ? 'bg-zinc-950 text-white dark:bg-[#FC4C02]'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
              <span>Radius:</span>
              <select
                aria-label="Search radius"
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={km}>
                    {userSettings.distance_unit === 'mi'
                      ? `${(km * 0.621371).toFixed(1)} mi (${km} km)`
                      : `${km} km`}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as RouteDifficulty | 'all')}
              className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {DIFFICULTY_FILTERS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Location Permission Prompt when no coordinates yet */}
      {!activeCoords && (
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/50 text-[#FC4C02] flex items-center justify-center mx-auto">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                Set your location to explore nearby routes
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
                {errorMessage ||
                  (permissionStatus === 'denied'
                    ? 'Location permission is blocked in your browser. Enable location access or search manually below to discover nearby routes.'
                    : 'PULSERA uses your real coordinates to surface nearby running, cycling, walking, and hiking routes within your chosen radius.')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-lg mx-auto pt-1">
              <button
                type="button"
                disabled={isDetecting}
                onClick={() => void detectCurrentLocation()}
                className="min-h-[44px] px-5 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isDetecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
                <span>{isDetecting ? 'Detecting GPS...' : 'Use My Current Location'}</span>
              </button>

              <PlaceAutocompleteInput
                placeholder="Or search city, neighborhood, park..."
                onPlaceSelected={({ coords, meta }) => void setManualLocation(coords, meta)}
                className="flex-1 text-left"
              />
            </div>
          </div>
        </div>
      )}

      {/* Map + Routes Split */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {activeCoords && (
            <div className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <RouteMap
                mode="explore"
                centerCoords={activeCoords}
                radiusMeters={radiusKm * 1000}
                exploreRoutes={filteredRoutes}
                selectedRouteId={activeRouteId}
                onSelectExploreRoute={setSelectedRouteId}
                mapType={userSettings.map_type}
                className="h-72 sm:h-96 lg:h-[460px] w-full"
              />
            </div>
          )}

          {/* Community Athletes */}
          <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mb-4">
              Community Athletes
            </h2>
            {filteredAthletes.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No athletes match your current search or sport filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredAthletes.map((athlete) => {
                  const isFollowing = followingIds.includes(athlete.id);
                  const isRequested = outgoingFollowRequestIds.includes(athlete.id);
                  return (
                    <div
                      key={athlete.id}
                      className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                    >
                      <Link
                        to={`/athlete/${athlete.id}`}
                        className="flex items-center gap-3 min-w-0 group"
                      >
                        <Avatar
                          src={athlete.avatar_url}
                          name={athlete.full_name || athlete.username}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate group-hover:text-[#FC4C02]">
                            {athlete.full_name || athlete.username}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {athlete.location || `@${athlete.username}`}
                          </p>
                        </div>
                      </Link>
                      {isFollowing ? (
                        <button
                          type="button"
                          onClick={() =>
                            requestUnfollow({
                              id: athlete.id,
                              username: athlete.username,
                              full_name: athlete.full_name,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Following</span>
                        </button>
                      ) : isRequested ? (
                        <button
                          type="button"
                          onClick={() => void cancelFollowRequestAction(athlete.id)}
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Requested</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void followOrRequest(athlete.id)}
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 bg-[#FC4C02] text-white hover:bg-[#E04402]"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{athlete.is_private ? 'Request' : 'Follow'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Nearby Routes List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
              Nearby Routes ({radiusKm} km radius)
            </h2>
            <span className="font-mono-num text-xs text-zinc-500 dark:text-zinc-400">
              {loadingRoutes ? 'Searching...' : `${filteredRoutes.length} found`}
            </span>
          </div>

          {loadingRoutes && filteredRoutes.length === 0 ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-36 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
              <div className="h-36 bg-zinc-100 dark:bg-zinc-800/70 rounded-2xl" />
            </div>
          ) : filteredRoutes.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 text-center space-y-3">
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                {activeCoords
                  ? `No mapped routes found within ${radiusKm} km for your current filters.`
                  : 'Set your location above to search nearby routes.'}
              </p>
              {activeCoords && radiusKm < 25 && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(radiusKm < 10 ? 10 : 25)}
                  className="min-h-[38px] px-4 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold hover:opacity-90"
                >
                  Expand Search to {radiusKm < 10 ? '10 km' : '25 km'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRoutes.map((route) => {
                const selected = route.id === activeRouteId;
                const isSaved = Boolean(route.is_saved);
                return (
                  <div
                    key={route.id}
                    onClick={() => setSelectedRouteId(route.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRouteId(route.id);
                      }
                    }}
                    className={`bg-white dark:bg-zinc-900 rounded-2xl border p-4 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#FC4C02] ring-1 ring-[#FC4C02]/30'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          <span>{activityTypeLabel(route.activity_type)}</span>
                          <span>·</span>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold capitalize ${difficultyBadgeClass(
                              route.difficulty
                            )}`}
                          >
                            {route.difficulty}
                          </span>
                          {route.source === 'google_maps' && (
                            <>
                              <span>·</span>
                              <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                                Google Maps
                              </span>
                            </>
                          )}
                          {route.distance_from_user_meters != null && route.distance_from_user_meters > 0 && (
                            <>
                              <span>·</span>
                              <span className="font-mono-num">
                                {formatDistanceKm(
                                  route.distance_from_user_meters,
                                  1,
                                  userSettings.distance_unit
                                )}{' '}
                                away
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 truncate">
                          {route.title}
                        </h3>
                      </div>
                      <RouteIcon
                        className={`w-4 h-4 shrink-0 mt-1 ${
                          selected ? 'text-[#FC4C02]' : 'text-zinc-400'
                        }`}
                      />
                    </div>

                    {(route.description || route.location_label) && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">
                        {route.description || route.location_label}
                      </p>
                    )}

                    <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                          Distance
                        </span>
                        <span className="font-mono-num font-semibold text-zinc-950 dark:text-zinc-100">
                          {formatDistanceKm(
                            route.distance_meters,
                            1,
                            userSettings.distance_unit
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                          Elevation
                        </span>
                        <span className="font-mono-num font-semibold text-zinc-950 dark:text-zinc-100">
                          {formatElevation(route.elevation_gain, userSettings.distance_unit)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                          Est. Time
                        </span>
                        <span className="font-mono-num font-semibold text-zinc-950 dark:text-zinc-100">
                          {formatDurationHuman(route.estimated_duration_seconds)}
                        </span>
                      </div>
                    </div>

                    <div
                      className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/route/${route.id}`}
                          className="min-h-[34px] px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 inline-flex items-center"
                        >
                          Details
                        </Link>
                        <button
                          type="button"
                          onClick={() => navigate(`/record?routeId=${encodeURIComponent(route.id)}`)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-white" />
                          <span>Start</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleSave(route)}
                          aria-label={isSaved ? 'Remove saved route' : 'Save route'}
                          className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center transition-colors ${
                            isSaved
                              ? 'bg-orange-50 dark:bg-orange-950/50 text-[#FC4C02]'
                              : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#FC4C02]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareRoute(route)}
                          aria-label="Share route"
                          className="min-h-[34px] min-w-[34px] rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        {!route.id.startsWith('act-') && !route.id.startsWith('gmp-') && (
                          <button
                            type="button"
                            onClick={() => setReportTarget(route)}
                            aria-label="Report route"
                            className="min-h-[34px] min-w-[34px] rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredRoutes.some((r) => r.source === 'google_maps') && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1 pt-1 leading-relaxed">
                  Walking and cycling routes from Google Maps Routes API are in beta and may lack dedicated sidewalks or bike paths. Always check local road conditions.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Report Route Modal */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Report route"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                Report Route Issue
              </h2>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Reporting <span className="font-semibold text-zinc-800 dark:text-zinc-200">{reportTarget.title}</span>
            </p>
            <form onSubmit={handleSubmitReport} className="space-y-3">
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
                  placeholder="Describe the hazard, closure, or GPS issue..."
                  className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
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
