import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bike,
  Camera,
  Check,
  Footprints,
  Loader2,
  MapPin,
  Mountain,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route as RouteIcon,
  Save,
  Shield,
  Signal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { RouteMap } from '../components/RouteMap';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import { useApp } from '../contexts/AppContext';
import { useLocation } from '../contexts/LocationContext';
import {
  ActivityType,
  ActivityVisibility,
  RecordingStatus,
  RouteDifficulty,
  RoutePoint,
  RouteRecord,
} from '../types/database';
import * as routeService from '../services/supabase/routes';
import * as activityService from '../services/supabase/activities';
import { getCachedDiscoveredRoute } from '../services/maps/routeDiscovery';
import { reverseGeocodeCoords } from '../services/maps/geocoding';
import {
  applyHomePrivacyZone,
  calculateElevationGain,
  calculatePaceMinPerKm,
  calculateSpeedKmh,
  computeRouteDifficulty,
  estimateCalories,
  estimateDurationSeconds,
  shouldAcceptGpsPoint,
} from '../utils/geo';
import {
  extractErrorMessage,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
} from '../utils/format';

const RECORDER_STORAGE_KEY = 'pulsera_active_recording_v2';

interface PersistedRecording {
  status: RecordingStatus;
  activityType: ActivityType;
  points: RoutePoint[];
  distanceMeters: number;
  movingSeconds: number;
  elapsedSeconds: number;
  startTimeIso: string | null;
  routeId?: string | null;
}

const SPORTS: Array<{
  type: ActivityType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'running', label: 'Run', icon: Footprints },
  { type: 'walking', label: 'Walk', icon: Footprints },
  { type: 'cycling', label: 'Cycle', icon: Bike },
  { type: 'hiking', label: 'Hike', icon: Mountain },
];

export const RecordPage: React.FC = () => {
  const { profile, userSettings, saveRecordedActivity, showToast } = useApp();
  const {
    currentCoords,
    activeCoords,
    locationMeta,
    permissionStatus,
    isDetecting,
    errorMessage: locationError,
    detectCurrentLocation,
    setManualLocation,
  } = useLocation();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedRouteId = searchParams.get('routeId');

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [activityType, setActivityType] = useState<ActivityType>(
    userSettings.preferred_activity || 'running'
  );
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [movingSeconds, setMovingSeconds] = useState<number>(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number>(0);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [livePosition, setLivePosition] = useState<{
    lat: number;
    lng: number;
    accuracy?: number | null;
  } | null>(null);
  const [startTimeIso, setStartTimeIso] = useState<string | null>(null);
  const [endTimeIso, setEndTimeIso] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string>('');
  const [guidedRoute, setGuidedRoute] = useState<RouteRecord | null>(null);

  // Post-recording summary form state
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [visibility, setVisibility] = useState<ActivityVisibility>(
    userSettings.default_activity_visibility || 'public'
  );
  const [publishAsRoute, setPublishAsRoute] = useState<boolean>(false);
  const [routeDifficulty, setRouteDifficulty] = useState<RouteDifficulty>('moderate');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);

  const watchIdRef = useRef<number | null>(null);
  const pointsRef = useRef<RoutePoint[]>([]);
  const statusRef = useRef<RecordingStatus>(status);
  const activityTypeRef = useRef<ActivityType>(activityType);

  pointsRef.current = points;
  statusRef.current = status;
  activityTypeRef.current = activityType;

  // Sync default sport & visibility when idle and user settings finish loading
  useEffect(() => {
    if (status === 'idle' && !requestedRouteId) {
      setActivityType(userSettings.preferred_activity);
      setVisibility(userSettings.default_activity_visibility);
    }
  }, [
    requestedRouteId,
    status,
    userSettings.default_activity_visibility,
    userSettings.preferred_activity,
  ]);

  // Load selected route overlay if ?routeId= is provided
  useEffect(() => {
    if (!requestedRouteId) {
      setGuidedRoute(null);
      return;
    }

    let cancelled = false;
    const loadGuidedRoute = async () => {
      try {
        if (requestedRouteId.startsWith('act-')) {
          const actId = requestedRouteId.slice(4);
          const { activity, points: actPts } = await activityService.fetchActivityById(
            actId,
            profile?.id
          );
          if (cancelled || !activity) return;
          const rawPts =
            actPts.length > 0
              ? actPts.map((p) => ({
                  lat: p.latitude,
                  lng: p.longitude,
                  alt: p.altitude,
                  accuracy: p.accuracy,
                  timestamp: p.recorded_at,
                }))
              : activity.route_geometry;
          const safePts = applyHomePrivacyZone(
            rawPts,
            activity.athlete.home_privacy_radius_meters,
            profile?.id === activity.user_id
          );
          if (safePts.length === 0) return;
          setGuidedRoute({
            id: requestedRouteId,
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
            location_label: activity.location_name || '',
            route_geometry: safePts,
            is_public: true,
            popularity_score: 0,
            created_at: activity.created_at,
          });
          setActivityType(activity.activity_type);
        } else if (requestedRouteId.startsWith('gmp-')) {
          const cached = getCachedDiscoveredRoute(requestedRouteId);
          if (!cancelled && cached) {
            setGuidedRoute(cached);
            setActivityType(cached.activity_type);
          }
        } else {
          const route = await routeService.fetchRouteById(requestedRouteId);
          if (!cancelled && route) {
            setGuidedRoute(route);
            setActivityType(route.activity_type);
          }
        }
      } catch {
        // Ignore if unavailable
      }
    };

    void loadGuidedRoute();
    return () => {
      cancelled = true;
    };
  }, [profile?.id, requestedRouteId]);

  // Restore active/paused session from localStorage or request initial GPS fix
  useEffect(() => {
    let restored = false;
    try {
      const raw = localStorage.getItem(RECORDER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as PersistedRecording;
        if (saved.status === 'recording' || saved.status === 'paused') {
          restored = true;
          setActivityType(saved.activityType);
          setPoints(saved.points);
          setDistanceMeters(saved.distanceMeters);
          setMovingSeconds(saved.movingSeconds);
          setElapsedSeconds(saved.elapsedSeconds);
          setStartTimeIso(saved.startTimeIso);
          if (saved.points.length > 0) {
            const last = saved.points[saved.points.length - 1];
            setLivePosition({ lat: last.lat, lng: last.lng, accuracy: last.accuracy });
          }
          setStatus('paused');
          showToast('info', 'Restored your active session (paused).');
        }
      }
    } catch {
      localStorage.removeItem(RECORDER_STORAGE_KEY);
    }

    if (!restored && !currentCoords) {
      void detectCurrentLocation();
    }
  }, [currentCoords, detectCurrentLocation, showToast]);

  // Keep livePosition synced with currentCoords when idle
  useEffect(() => {
    if (status === 'idle' && currentCoords) {
      setLivePosition((prev) => prev ?? { lat: currentCoords.lat, lng: currentCoords.lng });
    }
  }, [currentCoords, status]);

  // Persist active/paused state locally
  useEffect(() => {
    if (status === 'recording' || status === 'paused') {
      const payload: PersistedRecording = {
        status,
        activityType,
        points,
        distanceMeters,
        movingSeconds,
        elapsedSeconds,
        startTimeIso,
        routeId: guidedRoute?.id ?? null,
      };
      localStorage.setItem(RECORDER_STORAGE_KEY, JSON.stringify(payload));
    } else if (status === 'idle') {
      localStorage.removeItem(RECORDER_STORAGE_KEY);
    }
  }, [
    status,
    activityType,
    points,
    distanceMeters,
    movingSeconds,
    elapsedSeconds,
    startTimeIso,
    guidedRoute?.id,
  ]);

  // Elapsed & Moving timer while recording
  useEffect(() => {
    if (status !== 'recording') return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setMovingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [status]);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopGpsWatch();
  }, [stopGpsWatch]);

  const startGpsWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setGpsError(
        'Geolocation is not supported by this browser. Try on a mobile browser with GPS enabled.'
      );
      return;
    }

    stopGpsWatch();
    setGpsError('');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, altitude, accuracy, speed } = position.coords;
        const tsIso = new Date(position.timestamp || Date.now()).toISOString();

        setAccuracyMeters(accuracy ? Math.round(accuracy) : null);
        setLivePosition({ lat: latitude, lng: longitude, accuracy });

        if (statusRef.current === 'requesting_permission') {
          setStatus('recording');
          setStartTimeIso((prev) => prev ?? tsIso);
        }

        if (statusRef.current !== 'recording' && statusRef.current !== 'requesting_permission') {
          return;
        }

        const prevPts = pointsRef.current;
        const lastPt = prevPts.length > 0 ? prevPts[prevPts.length - 1] : null;
        const check = shouldAcceptGpsPoint(
          lastPt,
          latitude,
          longitude,
          accuracy,
          position.timestamp || Date.now(),
          activityTypeRef.current
        );

        if (check.accept) {
          const nextPt: RoutePoint = {
            lat: latitude,
            lng: longitude,
            alt: altitude,
            accuracy,
            timestamp: tsIso,
          };
          setPoints((prev) => [...prev, nextPt]);
          if (check.distanceDelta > 0) {
            setDistanceMeters((prev) => prev + check.distanceDelta);
            if (speed !== null && Number.isFinite(speed) && speed >= 0) {
              setCurrentSpeedKmh(speed * 3.6);
            } else if (lastPt) {
              const dt = Math.max(
                (new Date(tsIso).getTime() - new Date(lastPt.timestamp).getTime()) / 1000,
                1
              );
              setCurrentSpeedKmh((check.distanceDelta / dt) * 3.6);
            }
          }
        }
      },
      (err) => {
        stopGpsWatch();
        setStatus('error');
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. Enable location access in your browser settings to record real GPS routes.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('GPS position is currently unavailable on this device.');
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            'Timed out waiting for a GPS fix. Move outdoors or near a window and retry.'
          );
        } else {
          setGpsError(err.message || 'Unable to access GPS location.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    );
  }, [stopGpsWatch]);

  const handleStart = () => {
    setPoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setMovingSeconds(0);
    setCurrentSpeedKmh(0);
    setStartTimeIso(new Date().toISOString());
    setEndTimeIso(null);
    setStatus('requesting_permission');
    startGpsWatch();
  };

  const handlePause = () => {
    setStatus('paused');
    setCurrentSpeedKmh(0);
  };

  const handleResume = () => {
    setStatus('recording');
    if (watchIdRef.current === null) {
      startGpsWatch();
    }
  };

  const defaultWorkoutTitle = (sport: ActivityType) => {
    const hour = new Date().getHours();
    const tod = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
    const noun =
      sport === 'running'
        ? 'Run'
        : sport === 'cycling'
        ? 'Ride'
        : sport === 'hiking'
        ? 'Hike'
        : 'Walk';
    return guidedRoute ? `${tod} ${noun} · ${guidedRoute.title}` : `${tod} ${noun}`;
  };

  const elevationGain = calculateElevationGain(points);
  const avgPace = calculatePaceMinPerKm(distanceMeters, movingSeconds);
  const avgSpeed = calculateSpeedKmh(distanceMeters, movingSeconds);
  const calories = estimateCalories(activityType, movingSeconds, distanceMeters);
  const currentPace = currentSpeedKmh > 0.5 ? 60 / currentSpeedKmh : 0;

  const handleFinish = () => {
    stopGpsWatch();
    setEndTimeIso(new Date().toISOString());
    setTitle(defaultWorkoutTitle(activityType));
    setRouteDifficulty(computeRouteDifficulty(distanceMeters, elevationGain, activityType));
    setStatus('completed');
    localStorage.removeItem(RECORDER_STORAGE_KEY);
  };

  const handleDiscard = () => {
    stopGpsWatch();
    localStorage.removeItem(RECORDER_STORAGE_KEY);
    setStatus('idle');
    setPoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setMovingSeconds(0);
    setCurrentSpeedKmh(0);
    setAccuracyMeters(null);
    setGpsError('');
    setConfirmDiscardOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('error', 'Please enter a title for your workout.');
      return;
    }
    setSaving(true);
    try {
      let locationName = locationMeta?.displayLabel || profile?.location || null;
      if (points.length > 0) {
        try {
          const meta = await reverseGeocodeCoords(
            points[0].lat,
            points[0].lng,
            userSettings.language
          );
          if (meta.displayLabel) locationName = meta.displayLabel;
        } catch {
          // Keep existing locationName fallback
        }
      }

      const saved = await saveRecordedActivity({
        title: title.trim(),
        description: description.trim(),
        activityType,
        distanceMeters: Math.round(distanceMeters),
        durationSeconds: elapsedSeconds,
        movingTimeSeconds: movingSeconds,
        averagePace: Number(avgPace.toFixed(2)),
        averageSpeed: Number(avgSpeed.toFixed(2)),
        elevationGain,
        calories,
        startTime: startTimeIso ?? new Date().toISOString(),
        endTime: endTimeIso ?? new Date().toISOString(),
        routeGeometry: points,
        visibility,
        photoFile,
        routeId:
          guidedRoute &&
          !guidedRoute.id.startsWith('act-') &&
          !guidedRoute.id.startsWith('gmp-')
            ? guidedRoute.id
            : null,
        locationName,
        publishAsRoute: publishAsRoute && visibility === 'public' && points.length >= 2,
        routeDifficulty,
      });

      localStorage.removeItem(RECORDER_STORAGE_KEY);
      navigate(`/activity/${saved.id}`);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to save workout.'));
    } finally {
      setSaving(false);
    }
  };

  const accuracyStatus =
    accuracyMeters === null
      ? currentCoords
        ? { label: 'GPS ready', tone: 'text-emerald-600 dark:text-emerald-400' }
        : { label: 'GPS standby', tone: 'text-zinc-500 dark:text-zinc-400' }
      : accuracyMeters <= 15
      ? { label: `±${accuracyMeters}m · Strong`, tone: 'text-emerald-600 dark:text-emerald-400' }
      : accuracyMeters <= 45
      ? { label: `±${accuracyMeters}m · Fair`, tone: 'text-amber-600 dark:text-amber-400' }
      : { label: `±${accuracyMeters}m · Weak`, tone: 'text-red-600 dark:text-red-400' };

  const mapCenter = livePosition
    ? { lat: livePosition.lat, lng: livePosition.lng }
    : currentCoords ??
      activeCoords ??
      (guidedRoute
        ? { lat: guidedRoute.start_latitude, lng: guidedRoute.start_longitude }
        : null);

  // Post-workout Summary & Save Screen
  if (status === 'completed') {
    const canPublishRoute = visibility === 'public' && points.length >= 2;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#FC4C02]">Workout Complete</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-0.5">
            Save Your Activity
          </h1>
          {points.length < 2 && (
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
              Less than 2 GPS points were recorded, so this workout will save without a map track.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          {points.length >= 2 && (
            <RouteMap
              points={points}
              followRoutePoints={guidedRoute?.route_geometry}
              mapType={userSettings.map_type}
              mode="detail"
              className="h-64 w-full"
            />
          )}

          <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-zinc-100 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Distance</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatDistanceKm(distanceMeters, 2, userSettings.distance_unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Moving Time</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatDuration(movingSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {activityType === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
              </p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {activityType === 'cycling'
                  ? formatSpeed(avgSpeed, userSettings.distance_unit)
                  : formatPace(avgPace, userSettings.pace_unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Elevation Gain</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatElevation(elevationGain, userSettings.distance_unit)}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="p-5 space-y-4">
            <div>
              <label
                htmlFor="activity-title"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Activity Title
              </label>
              <input
                id="activity-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Morning Run"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <label
                htmlFor="activity-desc"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Workout Notes (Optional)
              </label>
              <textarea
                id="activity-desc"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="How did it feel? Trail conditions, splits, weather..."
                className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="activity-visibility"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Visibility
                </label>
                <select
                  id="activity-visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as ActivityVisibility)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-[#FC4C02]"
                >
                  <option value="public">Everyone (Public)</option>
                  <option value="followers">Followers Only</option>
                  <option value="private">Only Me (Private)</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Workout Photo (Optional)
                </span>
                <label className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-zinc-500 shrink-0" />
                  <span className="truncate">
                    {photoFile ? photoFile.name : 'Attach photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setPhotoFile(f);
                        setPhotoPreview(URL.createObjectURL(f));
                      }
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {canPublishRoute && (
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishAsRoute}
                    onChange={(e) => setPublishAsRoute(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#FC4C02]"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-100 block">
                      Publish course for nearby route discovery
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Allows nearby athletes on Explore to discover and follow this route.
                    </span>
                  </div>
                </label>

                {publishAsRoute && (
                  <div className="pl-6 flex items-center gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">Difficulty:</span>
                    <select
                      value={routeDifficulty}
                      onChange={(e) => setRouteDifficulty(e.target.value as RouteDifficulty)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-semibold"
                    >
                      <option value="easy">Easy</option>
                      <option value="moderate">Moderate</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {(profile?.home_privacy_radius_meters ?? 0) > 0 && points.length >= 2 && (
              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <Shield className="w-4 h-4 text-[#FC4C02] shrink-0" />
                <span>
                  Home privacy zone active: start/finish coordinates within{' '}
                  {profile?.home_privacy_radius_meters}m will be hidden from other athletes.
                </span>
              </div>
            )}

            {photoPreview && (
              <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 max-h-48">
                <img
                  src={photoPreview}
                  alt="Workout attachment"
                  className="w-full h-48 object-cover"
                />
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(true)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Discard</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[48px] px-6 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Activity...' : 'Save Activity'}</span>
              </button>
            </div>
          </form>
        </div>

        <ConfirmDialog
          open={confirmDiscardOpen}
          title="Discard this workout?"
          description="Your recorded GPS breadcrumbs and stats for this session will be permanently removed."
          confirmLabel="Discard Workout"
          destructive
          onConfirm={handleDiscard}
          onCancel={() => setConfirmDiscardOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-7.5rem)] lg:min-h-screen bg-white dark:bg-zinc-950">
      {/* Top Status & Sport Bar */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Signal className={`w-4 h-4 ${accuracyStatus.tone}`} />
            <span className={`text-xs font-semibold font-mono-num ${accuracyStatus.tone}`}>
              {status === 'requesting_permission' || isDetecting
                ? 'Acquiring GPS position...'
                : accuracyStatus.label}
            </span>
          </div>
          {locationMeta?.displayLabel && (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              <MapPin className="w-3.5 h-3.5 text-[#FC4C02]" />
              {locationMeta.displayLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
          {SPORTS.map((s) => {
            const Icon = s.icon;
            const active = activityType === s.type;
            const disabled = status === 'recording' || status === 'paused';
            return (
              <button
                key={s.type}
                type="button"
                disabled={disabled}
                onClick={() => setActivityType(s.type)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-[#FC4C02]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white disabled:opacity-40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {guidedRoute && (
        <div className="bg-orange-50 dark:bg-orange-950/30 border-b border-orange-200 dark:border-orange-900/50 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-orange-950 dark:text-orange-100">
            <RouteIcon className="w-4 h-4 text-[#FC4C02] shrink-0" />
            <span className="truncate">
              Following route: <strong>{guidedRoute.title}</strong> (
              {formatDistanceKm(guidedRoute.distance_meters, 1, userSettings.distance_unit)})
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setGuidedRoute(null);
              searchParams.delete('routeId');
              setSearchParams(searchParams, { replace: true });
            }}
            className="text-orange-700 dark:text-orange-300 hover:text-orange-950 p-1"
            aria-label="Clear guided route"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Map Viewport */}
      <div className="relative flex-1 min-h-[280px] sm:min-h-[380px] bg-zinc-100 dark:bg-zinc-900">
        {mapCenter ? (
          <RouteMap
            points={points}
            followRoutePoints={guidedRoute?.route_geometry}
            livePosition={livePosition}
            centerCoords={mapCenter}
            mapType={userSettings.map_type}
            mode="live"
            className="absolute inset-0 w-full h-full"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 text-center space-y-4 shadow-sm">
              <div className="w-11 h-11 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#FC4C02] flex items-center justify-center mx-auto">
                {isDetecting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Navigation className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  {isDetecting ? 'Detecting Your Location...' : 'Location Access Required'}
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {gpsError ||
                    locationError ||
                    (permissionStatus === 'denied'
                      ? 'Location permission is currently denied. Enable location access in your browser to center the live map on your real GPS coordinates.'
                      : 'Allow browser location access so PULSERA can center the map on your current coordinates before starting.')}
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isDetecting}
                  onClick={() => void detectCurrentLocation()}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Navigation className="w-4 h-4" />
                  <span>{isDetecting ? 'Locating...' : 'Enable Location Access'}</span>
                </button>
                <PlaceAutocompleteInput
                  compact
                  placeholder="Or search your starting city/trail..."
                  onPlaceSelected={({ coords, meta }) => void setManualLocation(coords, meta)}
                />
              </div>
            </div>
          </div>
        )}

        {status === 'error' && gpsError && mapCenter && (
          <div className="absolute inset-x-4 top-4 z-10 max-w-xl mx-auto bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl border border-red-200 dark:border-red-900 shadow-lg p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                <p className="font-bold text-zinc-950 dark:text-zinc-50">GPS Unavailable</p>
                <p className="mt-1 leading-relaxed">{gpsError}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="min-h-[38px] px-3.5 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/explore')}
                    className="min-h-[38px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold"
                  >
                    Explore Nearby Routes
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Telemetry Readout & Controls Panel */}
      <div className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 sm:px-6 py-5 space-y-5">
        <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:text-left">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Elapsed Time</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
              {formatDuration(elapsedSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Distance</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
              {formatDistanceKm(distanceMeters, 2, userSettings.distance_unit)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {activityType === 'cycling' ? 'Current Speed' : 'Current Pace'}
            </p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
              {activityType === 'cycling'
                ? formatSpeed(currentSpeedKmh, userSettings.distance_unit)
                : formatPace(currentPace, userSettings.pace_unit)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {activityType === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
            </p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
              {activityType === 'cycling'
                ? formatSpeed(avgSpeed, userSettings.distance_unit)
                : formatPace(avgPace, userSettings.pace_unit)}
            </p>
          </div>
        </div>

        {/* Control Buttons */}
        <div className="max-w-xl mx-auto flex items-center justify-center gap-3">
          {(status === 'idle' || status === 'error') && (
            <button
              type="button"
              onClick={handleStart}
              className="w-full sm:w-auto min-w-[200px] min-h-[52px] px-8 rounded-2xl bg-[#FC4C02] text-white text-base font-bold hover:bg-[#E04402] transition-transform active:scale-[0.98] inline-flex items-center justify-center gap-2.5 shadow-sm"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>Start {SPORTS.find((s) => s.type === activityType)?.label}</span>
            </button>
          )}

          {status === 'requesting_permission' && (
            <button
              type="button"
              onClick={handleDiscard}
              className="min-h-[52px] px-6 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm font-semibold"
            >
              Cancel GPS Request
            </button>
          )}

          {status === 'recording' && (
            <>
              <button
                type="button"
                onClick={handlePause}
                className="flex-1 min-h-[52px] px-6 rounded-2xl bg-zinc-950 dark:bg-zinc-800 text-white text-sm font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-2"
              >
                <Pause className="w-5 h-5" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={handleFinish}
                className="min-h-[52px] px-6 rounded-2xl bg-[#FC4C02] text-white text-sm font-bold hover:bg-[#E04402] inline-flex items-center justify-center gap-2"
              >
                <Square className="w-4 h-4 fill-white" />
                <span>Finish</span>
              </button>
            </>
          )}

          {status === 'paused' && (
            <>
              <button
                type="button"
                onClick={handleResume}
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-[#FC4C02] text-white text-sm font-bold hover:bg-[#E04402] inline-flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleFinish}
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-zinc-950 dark:bg-zinc-800 text-white text-sm font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                <span>Finish</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(true)}
                className="min-h-[52px] min-w-[52px] rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                aria-label="Discard workout"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard active recording?"
        description="Your GPS track and workout duration will be lost."
        confirmLabel="Discard"
        destructive
        onConfirm={handleDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </div>
  );
};
