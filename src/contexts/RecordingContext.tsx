import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityType,
  RecordingStatus,
  RoutePoint,
} from '../types/database';
import { useApp } from './AppContext';
import { useLocation } from './LocationContext';
import { isValidCoordinate, shouldAcceptGpsPoint } from '../utils/geo';

const RECORDER_STORAGE_KEY = 'pulsera_active_recording_v2';

interface PersistedRecording {
  status: RecordingStatus;
  activityType: ActivityType;
  points: RoutePoint[];
  distanceMeters: number;
  movingSeconds: number;
  elapsedSeconds: number;
  accumulatedMovingMs?: number;
  startedAtMs?: number | null;
  startTimeIso: string | null;
  guidedRouteId?: string | null;
}

export interface LivePositionState {
  lat: number;
  lng: number;
  accuracy?: number | null;
}

interface RecordingContextValue {
  status: RecordingStatus;
  activityType: ActivityType;
  setActivityType: (type: ActivityType) => void;
  points: RoutePoint[];
  distanceMeters: number;
  elapsedSeconds: number;
  movingSeconds: number;
  totalDurationSeconds: number;
  currentSpeedKmh: number;
  accuracyMeters: number | null;
  livePosition: LivePositionState | null;
  startTimeIso: string | null;
  endTimeIso: string | null;
  gpsError: string;
  guidedRouteId: string | null;
  setGuidedRouteId: (id: string | null) => void;
  isActiveWorkout: boolean;
  startRecording: () => void;
  pauseRecording: () => void;
  resumeRecording: () => void;
  finishRecording: () => void;
  discardRecording: () => void;
}

const RecordingContext = createContext<RecordingContextValue | undefined>(undefined);

export const RecordingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { userSettings, showToast } = useApp();
  const { currentCoords, permissionStatus, detectCurrentLocation } = useLocation();

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [activityType, setActivityTypeState] = useState<ActivityType>(
    userSettings.preferred_activity || 'running'
  );
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [movingSeconds, setMovingSeconds] = useState<number>(0);
  const [totalDurationSeconds, setTotalDurationSeconds] = useState<number>(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number>(0);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [livePosition, setLivePosition] = useState<LivePositionState | null>(null);
  const [startTimeIso, setStartTimeIso] = useState<string | null>(null);
  const [endTimeIso, setEndTimeIso] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string>('');
  const [guidedRouteId, setGuidedRouteId] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const pointsRef = useRef<RoutePoint[]>([]);
  const statusRef = useRef<RecordingStatus>(status);
  const activityTypeRef = useRef<ActivityType>(activityType);

  // Wall-clock timing refs so background route navigation & tab throttling never freeze the clock
  const startedAtMsRef = useRef<number | null>(null);
  const accumulatedMovingMsRef = useRef<number>(0);
  const segmentStartMsRef = useRef<number | null>(null);
  const didRestoreRef = useRef<boolean>(false);

  pointsRef.current = points;
  statusRef.current = status;
  activityTypeRef.current = activityType;

  // Sync preferred sport when idle and no guided route is loaded
  useEffect(() => {
    if (status === 'idle' && !guidedRouteId && userSettings.preferred_activity) {
      setActivityTypeState(userSettings.preferred_activity);
    }
  }, [guidedRouteId, status, userSettings.preferred_activity]);

  // One-time restore from localStorage on full page reload
  useEffect(() => {
    if (didRestoreRef.current) return;
    didRestoreRef.current = true;

    try {
      const raw = localStorage.getItem(RECORDER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as PersistedRecording;
        if (saved.status === 'recording' || saved.status === 'paused') {
          const restoredMovingMs =
            typeof saved.accumulatedMovingMs === 'number'
              ? saved.accumulatedMovingMs
              : (saved.movingSeconds || 0) * 1000;
          const restoredSecs = Math.floor(restoredMovingMs / 1000);

          setActivityTypeState(saved.activityType || 'running');
          setPoints(Array.isArray(saved.points) ? saved.points : []);
          pointsRef.current = Array.isArray(saved.points) ? saved.points : [];
          setDistanceMeters(saved.distanceMeters || 0);
          accumulatedMovingMsRef.current = restoredMovingMs;
          startedAtMsRef.current = saved.startedAtMs ?? Date.now() - restoredMovingMs;
          segmentStartMsRef.current = null;
          setMovingSeconds(restoredSecs);
          setElapsedSeconds(restoredSecs);
          setStartTimeIso(saved.startTimeIso ?? null);
          setGuidedRouteId(saved.guidedRouteId ?? null);

          if (Array.isArray(saved.points) && saved.points.length > 0) {
            const last = saved.points[saved.points.length - 1];
            setLivePosition({ lat: last.lat, lng: last.lng, accuracy: last.accuracy });
          }

          statusRef.current = 'paused';
          setStatus('paused');
          showToast('info', 'Restored your active workout session (paused).');
        }
      }
    } catch {
      localStorage.removeItem(RECORDER_STORAGE_KEY);
    }
  }, [showToast]);

  // Keep livePosition synced with currentCoords when idle
  useEffect(() => {
    if (status === 'idle' && currentCoords) {
      setLivePosition((prev) => prev ?? { lat: currentCoords.lat, lng: currentCoords.lng });
    }
  }, [currentCoords, status]);

  // Persist active/paused workout locally
  useEffect(() => {
    if (status === 'recording' || status === 'paused') {
      const payload: PersistedRecording = {
        status,
        activityType,
        points,
        distanceMeters,
        movingSeconds,
        elapsedSeconds,
        accumulatedMovingMs:
          accumulatedMovingMsRef.current +
          (status === 'recording' && segmentStartMsRef.current
            ? Date.now() - segmentStartMsRef.current
            : 0),
        startedAtMs: startedAtMsRef.current,
        startTimeIso,
        guidedRouteId,
      };
      try {
        localStorage.setItem(RECORDER_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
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
    guidedRouteId,
  ]);

  // Accurate wall-clock ticker while recording (persists across all routes)
  useEffect(() => {
    if (status !== 'recording') return;
    if (!segmentStartMsRef.current) {
      segmentStartMsRef.current = Date.now();
    }

    const updateTimer = () => {
      const activeMs =
        accumulatedMovingMsRef.current +
        (segmentStartMsRef.current ? Date.now() - segmentStartMsRef.current : 0);
      const secs = Math.max(0, Math.floor(activeMs / 1000));
      setElapsedSeconds(secs);
      setMovingSeconds(secs);
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 250);
    return () => window.clearInterval(interval);
  }, [status]);

  // Warn before closing or refreshing the browser tab during an active workout
  useEffect(() => {
    const isActive =
      status === 'recording' || status === 'paused' || status === 'requesting_permission';
    if (!isActive) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [status]);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopGpsWatch();
  }, [stopGpsWatch]);

  const processPosition = useCallback((position: GeolocationPosition) => {
    const { latitude, longitude, altitude, accuracy, speed } = position.coords;
    if (!isValidCoordinate(latitude, longitude)) return;

    const tsMs = position.timestamp || Date.now();
    const tsIso = new Date(tsMs).toISOString();

    setAccuracyMeters(accuracy ? Math.round(accuracy) : null);
    setLivePosition({ lat: latitude, lng: longitude, accuracy });
    setGpsError('');

    if (statusRef.current === 'requesting_permission') {
      const now = Date.now();
      if (!startedAtMsRef.current) startedAtMsRef.current = now;
      if (!segmentStartMsRef.current) segmentStartMsRef.current = now;
      statusRef.current = 'recording';
      setStatus('recording');
      setStartTimeIso((prev) => prev ?? tsIso);
    }

    if (statusRef.current !== 'recording') {
      return;
    }

    const prevPts = pointsRef.current;
    const lastPt = prevPts.length > 0 ? prevPts[prevPts.length - 1] : null;

    // For the initial point, accept broader accuracy (<=150m) so desktop/indoor starts anchor immediately
    // with 0 distance delta; subsequent points enforce strict <=65m drift filtering.
    const check =
      !lastPt && (accuracy === null || accuracy <= 150)
        ? { accept: true, distanceDelta: 0 }
        : shouldAcceptGpsPoint(
            lastPt,
            latitude,
            longitude,
            accuracy,
            tsMs,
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
      const updated = [...prevPts, nextPt];
      pointsRef.current = updated;
      setPoints(updated);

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
  }, []);

  const handleGpsError = useCallback(
    (err: GeolocationPositionError) => {
      // Never kill an already-running workout on a temporary GPS timeout or tunnel drop
      if (statusRef.current === 'recording' || statusRef.current === 'paused') {
        if (err.code === err.PERMISSION_DENIED) {
          stopGpsWatch();
          setGpsError(
            'Location permission was revoked. Re-enable location access in browser settings to keep tracking route points.'
          );
          showToast('error', 'Location permission denied — route points paused.');
        } else if (err.code === err.TIMEOUT) {
          setGpsError('Weak GPS signal — timer continues while reacquiring satellites.');
        }
        return;
      }

      stopGpsWatch();
      statusRef.current = 'error';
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
    [showToast, stopGpsWatch]
  );

  const startGpsWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      statusRef.current = 'error';
      setStatus('error');
      setGpsError(
        'Geolocation is not supported by this browser. Try on a mobile browser with GPS enabled.'
      );
      return;
    }

    stopGpsWatch();
    setGpsError('');

    // Trigger immediate one-shot fix inside user gesture so Safari/Android resolve promptly
    navigator.geolocation.getCurrentPosition(
      processPosition,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          handleGpsError(err);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 10000,
      }
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      processPosition,
      handleGpsError,
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    );
  }, [handleGpsError, processPosition, stopGpsWatch]);

  const setActivityType = useCallback((type: ActivityType) => {
    activityTypeRef.current = type;
    setActivityTypeState(type);
  }, []);

  const startRecording = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      statusRef.current = 'error';
      setStatus('error');
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }

    const now = Date.now();
    pointsRef.current = [];
    setPoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setMovingSeconds(0);
    setTotalDurationSeconds(0);
    setCurrentSpeedKmh(0);
    setGpsError('');
    setEndTimeIso(null);
    accumulatedMovingMsRef.current = 0;

    // If GPS permission is already granted and we have a real coordinate fix,
    // begin recording immediately so the user never stalls on "Cancel GPS Request".
    if (permissionStatus === 'granted' && currentCoords && isValidCoordinate(currentCoords.lat, currentCoords.lng)) {
      const iso = new Date(now).toISOString();
      const seedPt: RoutePoint = {
        lat: currentCoords.lat,
        lng: currentCoords.lng,
        alt: null,
        accuracy: accuracyMeters,
        timestamp: iso,
      };
      pointsRef.current = [seedPt];
      setPoints([seedPt]);
      setLivePosition({ lat: currentCoords.lat, lng: currentCoords.lng, accuracy: accuracyMeters });
      startedAtMsRef.current = now;
      segmentStartMsRef.current = now;
      setStartTimeIso(iso);
      statusRef.current = 'recording';
      setStatus('recording');
      startGpsWatch();
      return;
    }

    startedAtMsRef.current = null;
    segmentStartMsRef.current = null;
    setStartTimeIso(null);
    statusRef.current = 'requesting_permission';
    setStatus('requesting_permission');
    startGpsWatch();
  }, [accuracyMeters, currentCoords, permissionStatus, startGpsWatch]);

  const pauseRecording = useCallback(() => {
    if (statusRef.current !== 'recording') return;
    if (segmentStartMsRef.current) {
      accumulatedMovingMsRef.current += Date.now() - segmentStartMsRef.current;
      segmentStartMsRef.current = null;
    }
    const secs = Math.max(0, Math.floor(accumulatedMovingMsRef.current / 1000));
    setElapsedSeconds(secs);
    setMovingSeconds(secs);
    setCurrentSpeedKmh(0);
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);

  const resumeRecording = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    segmentStartMsRef.current = Date.now();
    if (!startedAtMsRef.current) {
      startedAtMsRef.current = Date.now() - accumulatedMovingMsRef.current;
    }
    statusRef.current = 'recording';
    setStatus('recording');
    if (watchIdRef.current === null) {
      startGpsWatch();
    }
  }, [startGpsWatch]);

  const finishRecording = useCallback(() => {
    stopGpsWatch();
    const now = Date.now();
    if (statusRef.current === 'recording' && segmentStartMsRef.current) {
      accumulatedMovingMsRef.current += now - segmentStartMsRef.current;
    }
    segmentStartMsRef.current = null;

    const finalMoving = Math.max(0, Math.floor(accumulatedMovingMsRef.current / 1000));
    const finalTotal = startedAtMsRef.current
      ? Math.max(finalMoving, Math.floor((now - startedAtMsRef.current) / 1000))
      : finalMoving;

    setMovingSeconds(finalMoving);
    setElapsedSeconds(finalMoving);
    setTotalDurationSeconds(finalTotal);
    setCurrentSpeedKmh(0);
    setEndTimeIso(new Date(now).toISOString());
    statusRef.current = 'completed';
    setStatus('completed');
    localStorage.removeItem(RECORDER_STORAGE_KEY);
  }, [stopGpsWatch]);

  const discardRecording = useCallback(() => {
    stopGpsWatch();
    localStorage.removeItem(RECORDER_STORAGE_KEY);
    pointsRef.current = [];
    startedAtMsRef.current = null;
    accumulatedMovingMsRef.current = 0;
    segmentStartMsRef.current = null;
    statusRef.current = 'idle';
    setStatus('idle');
    setPoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setMovingSeconds(0);
    setTotalDurationSeconds(0);
    setCurrentSpeedKmh(0);
    setAccuracyMeters(null);
    setStartTimeIso(null);
    setEndTimeIso(null);
    setGpsError('');
    if (currentCoords) {
      setLivePosition({ lat: currentCoords.lat, lng: currentCoords.lng });
    }
  }, [currentCoords, stopGpsWatch]);

  // Ensure initial location detection is triggered if needed when mounted
  useEffect(() => {
    if (status === 'idle' && !currentCoords && permissionStatus === 'granted') {
      void detectCurrentLocation({ silent: true, preserveManualOverride: true });
    }
  }, [currentCoords, detectCurrentLocation, permissionStatus, status]);

  const isActiveWorkout =
    status === 'recording' || status === 'paused' || status === 'requesting_permission';

  const value = useMemo<RecordingContextValue>(
    () => ({
      status,
      activityType,
      setActivityType,
      points,
      distanceMeters,
      elapsedSeconds,
      movingSeconds,
      totalDurationSeconds,
      currentSpeedKmh,
      accuracyMeters,
      livePosition,
      startTimeIso,
      endTimeIso,
      gpsError,
      guidedRouteId,
      setGuidedRouteId,
      isActiveWorkout,
      startRecording,
      pauseRecording,
      resumeRecording,
      finishRecording,
      discardRecording,
    }),
    [
      status,
      activityType,
      setActivityType,
      points,
      distanceMeters,
      elapsedSeconds,
      movingSeconds,
      totalDurationSeconds,
      currentSpeedKmh,
      accuracyMeters,
      livePosition,
      startTimeIso,
      endTimeIso,
      gpsError,
      guidedRouteId,
      isActiveWorkout,
      startRecording,
      pauseRecording,
      resumeRecording,
      finishRecording,
      discardRecording,
    ]
  );

  return (
    <RecordingContext.Provider value={value}>{children}</RecordingContext.Provider>
  );
};

export function useRecording() {
  const ctx = useContext(RecordingContext);
  if (!ctx) throw new Error('useRecording must be used inside RecordingProvider');
  return ctx;
}
