import React, {useCallback, useEffect, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  Check,
  Footprints,
  Bike,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Save,
  Signal,
  Square,
  Trash2,
} from 'lucide-react';
import {RouteMap} from '../components/RouteMap';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {useApp} from '../contexts/AppContext';
import {
  ActivityType,
  ActivityVisibility,
  RecordingStatus,
  RoutePoint,
} from '../types/database';
import {
  calculateElevationGain,
  calculatePaceMinPerKm,
  calculateSpeedKmh,
  estimateCalories,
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
import {SF_WATERFRONT_ROUTE} from '../data/demoData';

const RECORDER_STORAGE_KEY = 'pulsera_active_recording_v1';

interface PersistedRecording {
  status: RecordingStatus;
  activityType: ActivityType;
  points: RoutePoint[];
  distanceMeters: number;
  movingSeconds: number;
  elapsedSeconds: number;
  startTimeIso: string | null;
  lastTickMs: number | null;
}

const SPORTS: Array<{
  type: ActivityType;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {type: 'running', label: 'Run', icon: Footprints},
  {type: 'walking', label: 'Walk', icon: Footprints},
  {type: 'cycling', label: 'Cycle', icon: Bike},
  {type: 'hiking', label: 'Hike', icon: Mountain},
];

export const RecordPage: React.FC = () => {
  const {saveRecordedActivity, showToast} = useApp();
  const navigate = useNavigate();

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [activityType, setActivityType] = useState<ActivityType>('running');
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
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(false);

  // Post-recording summary form state
  const [title, setTitle] = useState<string>('');
  const [visibility, setVisibility] = useState<ActivityVisibility>('public');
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

  // Restore active/paused session from localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECORDER_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as PersistedRecording;
      if (saved.status === 'recording' || saved.status === 'paused') {
        setActivityType(saved.activityType);
        setPoints(saved.points);
        setDistanceMeters(saved.distanceMeters);
        setMovingSeconds(saved.movingSeconds);
        setElapsedSeconds(saved.elapsedSeconds);
        setStartTimeIso(saved.startTimeIso);
        if (saved.points.length > 0) {
          const last = saved.points[saved.points.length - 1];
          setLivePosition({lat: last.lat, lng: last.lng, accuracy: last.accuracy});
        }
        // Resume cleanly in paused state so user can review & tap Resume
        setStatus('paused');
        showToast('info', 'Restored your previous active session (paused).');
      }
    } catch {
      localStorage.removeItem(RECORDER_STORAGE_KEY);
    }
  }, [showToast]);

  // Persist active/paused state locally to prevent data loss on refresh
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
        lastTickMs: Date.now(),
      };
      localStorage.setItem(RECORDER_STORAGE_KEY, JSON.stringify(payload));
    } else if (status === 'idle') {
      localStorage.removeItem(RECORDER_STORAGE_KEY);
    }
  }, [status, activityType, points, distanceMeters, movingSeconds, elapsedSeconds, startTimeIso]);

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
    if (watchIdRef.current !== null && navigator.geolocation) {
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
        'Geolocation is not supported by this browser. Try on a mobile browser or preview a sample route below.'
      );
      return;
    }

    stopGpsWatch();
    setGpsError('');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const {latitude, longitude, altitude, accuracy, speed} = position.coords;
        const tsIso = new Date(position.timestamp || Date.now()).toISOString();

        setAccuracyMeters(accuracy ? Math.round(accuracy) : null);
        setLivePosition({lat: latitude, lng: longitude, accuracy});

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
          setGpsError(
            'GPS position is currently unavailable on this device or browser environment.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            'Timed out waiting for a GPS satellite fix. Move near an open window or outdoors and retry.'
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
    setIsSamplePreview(false);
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
    return `${tod} ${noun}`;
  };

  const handleFinish = () => {
    stopGpsWatch();
    setEndTimeIso(new Date().toISOString());
    setTitle(defaultWorkoutTitle(activityType));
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
    setIsSamplePreview(false);
    setConfirmDiscardOpen(false);
  };

  // Explicit sample route preview ONLY when GPS is unavailable/denied and user opts in
  const handlePreviewSampleRoute = () => {
    stopGpsWatch();
    setGpsError('');
    setIsSamplePreview(true);
    setPoints(SF_WATERFRONT_ROUTE);
    setDistanceMeters(12480);
    setElapsedSeconds(3290);
    setMovingSeconds(3210);
    setStartTimeIso(SF_WATERFRONT_ROUTE[0].timestamp);
    setEndTimeIso(SF_WATERFRONT_ROUTE[SF_WATERFRONT_ROUTE.length - 1].timestamp);
    setTitle('Sample Preview: Golden Gate Waterfront Run');
    setStatus('completed');
  };

  const elevationGain = calculateElevationGain(points);
  const avgPace = calculatePaceMinPerKm(distanceMeters, movingSeconds);
  const avgSpeed = calculateSpeedKmh(distanceMeters, movingSeconds);
  const calories = estimateCalories(activityType, movingSeconds, distanceMeters);
  const currentPace = currentSpeedKmh > 0.5 ? 60 / currentSpeedKmh : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('error', 'Please enter a title for your workout.');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveRecordedActivity({
        title: title.trim(),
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
      ? {label: 'GPS idle', tone: 'text-zinc-500'}
      : accuracyMeters <= 15
      ? {label: `±${accuracyMeters}m · Strong`, tone: 'text-emerald-600'}
      : accuracyMeters <= 45
      ? {label: `±${accuracyMeters}m · Fair`, tone: 'text-amber-600'}
      : {label: `±${accuracyMeters}m · Weak`, tone: 'text-red-600'};

  // Post-workout Summary & Save Screen
  if (status === 'completed') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#FC4C02]">
            {isSamplePreview ? 'Sample Route Preview' : 'Workout Complete'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 mt-0.5">
            Save Your Activity
          </h1>
          {isSamplePreview && (
            <p className="text-xs text-zinc-600 mt-1">
              Previewing a pre-recorded San Francisco route because live device GPS was unavailable.
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <RouteMap points={points} mode="detail" className="h-64 w-full" />

          <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-zinc-100">
            <div>
              <p className="text-xs text-zinc-500">Distance</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatDistanceKm(distanceMeters)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Moving Time</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatDuration(movingSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">
                {activityType === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
              </p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {activityType === 'cycling' ? formatSpeed(avgSpeed) : formatPace(avgPace)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Elevation Gain</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatElevation(elevationGain)}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="p-5 space-y-4">
            <div>
              <label htmlFor="activity-title" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Activity Title
              </label>
              <input
                id="activity-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Morning Waterfront Run"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="activity-visibility" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Visibility
                </label>
                <select
                  id="activity-visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as ActivityVisibility)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm bg-white focus:outline-none focus:border-[#FC4C02]"
                >
                  <option value="public">Everyone (Public)</option>
                  <option value="followers">Followers Only</option>
                  <option value="private">Only Me (Private)</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Workout Photo (Optional)
                </span>
                <label className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer">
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

            {photoPreview && (
              <div className="rounded-xl overflow-hidden border border-zinc-200 max-h-48">
                <img src={photoPreview} alt="Workout attachment" className="w-full h-48 object-cover" />
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(true)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-2 transition-colors"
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
    <div className="flex flex-col min-h-[calc(100vh-7.5rem)] lg:min-h-screen bg-white">
      {/* Top Status & Sport Bar */}
      <div className="border-b border-zinc-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-2">
          <Signal className={`w-4 h-4 ${accuracyStatus.tone}`} />
          <span className={`text-xs font-semibold font-mono-num ${accuracyStatus.tone}`}>
            {status === 'requesting_permission'
              ? 'Requesting GPS permission...'
              : accuracyStatus.label}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl">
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
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950 disabled:opacity-40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Map Viewport */}
      <div className="relative flex-1 min-h-[280px] sm:min-h-[380px]">
        <RouteMap
          points={points}
          livePosition={livePosition}
          mode="live"
          className="absolute inset-0 w-full h-full"
        />

        {status === 'error' && gpsError && (
          <div className="absolute inset-x-4 top-4 z-10 max-w-xl mx-auto bg-white/95 backdrop-blur-md rounded-2xl border border-red-200 shadow-lg p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs sm:text-sm text-zinc-700">
                <p className="font-bold text-zinc-950">GPS Unavailable</p>
                <p className="mt-1 leading-relaxed">{gpsError}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="min-h-[40px] px-3.5 rounded-xl bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePreviewSampleRoute}
                    className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 text-zinc-900 text-xs font-semibold hover:bg-zinc-200"
                  >
                    Open Sample Route Preview
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Telemetry Readout & Controls Panel */}
      <div className="border-t border-zinc-200 bg-white px-4 sm:px-6 py-5 space-y-5">
        <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:text-left">
          <div>
            <p className="text-xs font-medium text-zinc-500">Elapsed Time</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
              {formatDuration(elapsedSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Distance</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
              {formatDistanceKm(distanceMeters)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">
              {activityType === 'cycling' ? 'Current Speed' : 'Current Pace'}
            </p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
              {activityType === 'cycling'
                ? formatSpeed(currentSpeedKmh)
                : formatPace(currentPace)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">
              {activityType === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
            </p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
              {activityType === 'cycling' ? formatSpeed(avgSpeed) : formatPace(avgPace)}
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
              className="min-h-[52px] px-6 rounded-2xl bg-zinc-100 text-zinc-800 text-sm font-semibold"
            >
              Cancel GPS Request
            </button>
          )}

          {status === 'recording' && (
            <>
              <button
                type="button"
                onClick={handlePause}
                className="flex-1 min-h-[52px] px-6 rounded-2xl bg-zinc-950 text-white text-sm font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-2"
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
                className="flex-1 min-h-[52px] px-5 rounded-2xl bg-zinc-950 text-white text-sm font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                <span>Finish</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(true)}
                className="min-h-[52px] min-w-[52px] rounded-2xl bg-zinc-100 text-red-600 hover:bg-red-50 flex items-center justify-center"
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
