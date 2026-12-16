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
  LatLngPoint,
  LocationMetadata,
  LocationPermissionStatus,
} from '../types/database';
import {
  buildDisplayLabel,
  reverseGeocodeCoords,
} from '../services/maps/geocoding';
import { isValidCoordinate } from '../utils/geo';

interface LocationContextValue {
  permissionStatus: LocationPermissionStatus;
  currentCoords: LatLngPoint | null;
  activeCoords: LatLngPoint | null;
  locationMeta: LocationMetadata | null;
  isManualOverride: boolean;
  isDetecting: boolean;
  errorMessage: string | null;
  detectCurrentLocation: (options?: {
    silent?: boolean;
    preserveManualOverride?: boolean;
  }) => Promise<LatLngPoint | null>;
  setManualLocation: (coords: LatLngPoint, meta?: Partial<LocationMetadata>) => Promise<void>;
  resetToCurrentLocation: () => Promise<void>;
  hydratePreferredLocation: (
    lat: number | null | undefined,
    lng: number | null | undefined,
    label: string | null | undefined
  ) => void;
  clearError: () => void;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [permissionStatus, setPermissionStatus] =
    useState<LocationPermissionStatus>('idle');
  const [currentCoords, setCurrentCoords] = useState<LatLngPoint | null>(null);
  const [manualCoords, setManualCoords] = useState<LatLngPoint | null>(null);
  const [locationMeta, setLocationMeta] = useState<LocationMetadata | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const preferredHydratedRef = useRef(false);

  const resolveMetadata = useCallback(async (coords: LatLngPoint, fallbackLabel?: string) => {
    try {
      const lang =
        typeof navigator !== 'undefined' ? navigator.language.split('-')[0] || 'en' : 'en';
      const meta = await reverseGeocodeCoords(coords.lat, coords.lng, lang);
      setLocationMeta(meta);
    } catch {
      const displayLabel =
        fallbackLabel || `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
      setLocationMeta((prev) => ({
        formattedAddress: displayLabel,
        country: prev?.country || '',
        countryCode: prev?.countryCode || '',
        region: prev?.region || '',
        city: prev?.city || '',
        locality: prev?.locality || '',
        displayLabel,
      }));
    }
  }, []);

  const detectCurrentLocation = useCallback(
    async (options?: {
      silent?: boolean;
      preserveManualOverride?: boolean;
    }): Promise<LatLngPoint | null> => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setPermissionStatus('unavailable');
        setErrorMessage('Geolocation is not supported by your browser.');
        return null;
      }

      setIsDetecting(true);
      setPermissionStatus('requesting');
      if (!options?.silent) {
        setErrorMessage(null);
      }

      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            if (!isValidCoordinate(lat, lng)) {
              setIsDetecting(false);
              setPermissionStatus('unavailable');
              setErrorMessage('GPS returned invalid coordinates.');
              resolve(null);
              return;
            }

            const coords: LatLngPoint = { lat, lng };
            setCurrentCoords(coords);
            setPermissionStatus('granted');
            setErrorMessage(null);

            if (!options?.preserveManualOverride) {
              setManualCoords(null);
              await resolveMetadata(coords);
            }
            setIsDetecting(false);
            resolve(coords);
          },
          (geoErr) => {
            setIsDetecting(false);
            if (geoErr.code === geoErr.PERMISSION_DENIED) {
              setPermissionStatus('denied');
              setErrorMessage(
                'Location access was denied. Enable location permissions in your browser or search for a city manually.'
              );
            } else if (geoErr.code === geoErr.TIMEOUT) {
              setPermissionStatus('unavailable');
              setErrorMessage(
                'GPS location timed out. Move to an area with clearer signal or search for a location manually.'
              );
            } else {
              setPermissionStatus('unavailable');
              setErrorMessage(
                'Unable to determine your current location. Search for your city or trailhead manually.'
              );
            }
            resolve(null);
          },
          {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 30000,
          }
        );
      });
    },
    [resolveMetadata]
  );

  // Automatically detect location without prompting if permission was already granted
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    if (!('geolocation' in navigator)) {
      setPermissionStatus('unavailable');
      return;
    }

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((result) => {
          if (result.state === 'granted') {
            void detectCurrentLocation({ silent: true, preserveManualOverride: true });
          } else if (result.state === 'denied') {
            setPermissionStatus('denied');
          }
        })
        .catch(() => {
          // Ignore browsers that restrict permissions.query
        });
    }
  }, [detectCurrentLocation]);

  const setManualLocation = useCallback(
    async (coords: LatLngPoint, meta?: Partial<LocationMetadata>) => {
      if (!isValidCoordinate(coords.lat, coords.lng)) return;
      setManualCoords(coords);
      setErrorMessage(null);

      if (meta && (meta.formattedAddress || meta.displayLabel || meta.city)) {
        const displayLabel =
          meta.displayLabel ||
          buildDisplayLabel({
            locality: meta.locality,
            city: meta.city,
            region: meta.region,
            country: meta.country,
            formattedAddress: meta.formattedAddress,
          });
        setLocationMeta({
          formattedAddress: meta.formattedAddress || displayLabel,
          country: meta.country || '',
          countryCode: meta.countryCode || '',
          region: meta.region || '',
          city: meta.city || '',
          locality: meta.locality || '',
          displayLabel,
        });
      } else {
        await resolveMetadata(coords);
      }
    },
    [resolveMetadata]
  );

  const resetToCurrentLocation = useCallback(async () => {
    setManualCoords(null);
    if (currentCoords) {
      await resolveMetadata(currentCoords);
    } else {
      await detectCurrentLocation();
    }
  }, [currentCoords, detectCurrentLocation, resolveMetadata]);

  const hydratePreferredLocation = useCallback(
    (
      lat: number | null | undefined,
      lng: number | null | undefined,
      label: string | null | undefined
    ) => {
      if (preferredHydratedRef.current) return;
      if (lat == null || lng == null || !isValidCoordinate(lat, lng)) return;
      preferredHydratedRef.current = true;
      setManualCoords((prev) => prev ?? { lat, lng });
      if (label) {
        setLocationMeta((prev) =>
          prev ?? {
            formattedAddress: label,
            country: '',
            countryCode: '',
            region: '',
            city: label.split(',')[0]?.trim() || '',
            locality: '',
            displayLabel: label,
          }
        );
      } else {
        void resolveMetadata({ lat, lng });
      }
    },
    [resolveMetadata]
  );

  const clearError = useCallback(() => setErrorMessage(null), []);

  const activeCoords = manualCoords ?? currentCoords;
  const isManualOverride = Boolean(manualCoords);

  const value = useMemo<LocationContextValue>(
    () => ({
      permissionStatus,
      currentCoords,
      activeCoords,
      locationMeta,
      isManualOverride,
      isDetecting,
      errorMessage,
      detectCurrentLocation,
      setManualLocation,
      resetToCurrentLocation,
      hydratePreferredLocation,
      clearError,
    }),
    [
      permissionStatus,
      currentCoords,
      activeCoords,
      locationMeta,
      isManualOverride,
      isDetecting,
      errorMessage,
      detectCurrentLocation,
      setManualLocation,
      resetToCurrentLocation,
      hydratePreferredLocation,
      clearError,
    ]
  );

  return (
    <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
  );
};

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation must be used inside LocationProvider');
  return ctx;
}
