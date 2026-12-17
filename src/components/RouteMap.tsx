import React, { useEffect, useMemo, useRef } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPinOff } from 'lucide-react';
import {
  LatLngPoint,
  MapTypePreference,
  RoutePoint,
  RouteRecord,
} from '../types/database';
import { useMapsStatus } from './MapsProvider';
import { isValidCoordinate } from '../utils/geo';

interface RouteMapProps {
  points?: RoutePoint[];
  followRoutePoints?: RoutePoint[];
  livePosition?: { lat: number; lng: number; accuracy?: number | null } | null;
  centerCoords?: LatLngPoint | null;
  radiusMeters?: number;
  exploreRoutes?: RouteRecord[];
  selectedRouteId?: string | null;
  onSelectExploreRoute?: (routeId: string) => void;
  mapType?: MapTypePreference;
  mode?: 'thumbnail' | 'detail' | 'live' | 'explore';
  className?: string;
}

const DEFAULT_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';

function zoomForRadius(meters?: number): number {
  if (!meters || meters <= 1500) return 14;
  if (meters <= 3500) return 13;
  if (meters <= 7000) return 12;
  if (meters <= 15000) return 11;
  return 10;
}

interface OverlayProps {
  points: RoutePoint[];
  followRoutePoints: RoutePoint[];
  livePosition: { lat: number; lng: number; accuracy?: number | null } | null;
  centerCoords: LatLngPoint | null;
  radiusMeters?: number;
  exploreRoutes: RouteRecord[];
  selectedRouteId: string | null;
  onSelectExploreRoute?: (routeId: string) => void;
  mode: 'thumbnail' | 'detail' | 'live' | 'explore';
}

const MapOverlays: React.FC<OverlayProps> = ({
  points,
  followRoutePoints,
  livePosition,
  centerCoords,
  radiusMeters,
  exploreRoutes,
  selectedRouteId,
  onSelectExploreRoute,
  mode,
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const listenersRef = useRef<google.maps.MapsEventListener[]>([]);

  useEffect(() => {
    if (!map || !mapsLib) return;

    // Cleanup previous polylines, circle, and listeners
    listenersRef.current.forEach((l) => l.remove());
    listenersRef.current = [];
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    if (circleRef.current) {
      circleRef.current.setMap(null);
      circleRef.current = null;
    }

    const bounds = coreLib ? new coreLib.LatLngBounds() : null;
    let hasBoundsPoints = false;

    if (mode === 'explore') {
      let routeBoundsCount = 0;

      if (centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng) && radiusMeters && radiusMeters > 0) {
        circleRef.current = new mapsLib.Circle({
          center: centerCoords,
          radius: radiusMeters,
          strokeColor: '#FC4C02',
          strokeOpacity: 0.4,
          strokeWeight: 1.5,
          fillColor: '#FC4C02',
          fillOpacity: 0.05,
          clickable: false,
          zIndex: 1,
          map,
        });
      }

      exploreRoutes.forEach((route) => {
        const path = (route.route_geometry ?? [])
          .filter((pt) => isValidCoordinate(pt.lat, pt.lng))
          .map((pt) => ({ lat: pt.lat, lng: pt.lng }));

        if (path.length >= 2) {
          const isSelected = route.id === selectedRouteId;
          const poly = new mapsLib.Polyline({
            path,
            strokeColor: isSelected ? '#FC4C02' : '#3F3F46',
            strokeOpacity: isSelected ? 0.96 : 0.65,
            strokeWeight: isSelected ? 5 : 3.5,
            zIndex: isSelected ? 20 : 10,
            map,
          });
          const clickListener = poly.addListener('click', () => {
            onSelectExploreRoute?.(route.id);
          });
          listenersRef.current.push(clickListener);
          polylinesRef.current.push(poly);

          if (bounds && (isSelected || !selectedRouteId)) {
            path.forEach((pt) => {
              bounds.extend(pt);
              routeBoundsCount++;
              hasBoundsPoints = true;
            });
          }
        } else if (
          bounds &&
          isValidCoordinate(route.start_latitude, route.start_longitude) &&
          (route.id === selectedRouteId || !selectedRouteId)
        ) {
          bounds.extend({ lat: route.start_latitude, lng: route.start_longitude });
          routeBoundsCount++;
          hasBoundsPoints = true;
        }
      });

      if (bounds && centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng)) {
        bounds.extend(centerCoords);
        hasBoundsPoints = true;
      }

      const canFitRouteBounds =
        bounds &&
        hasBoundsPoints &&
        routeBoundsCount > 0 &&
        !bounds.getNorthEast().equals(bounds.getSouthWest());

      if (canFitRouteBounds && bounds) {
        map.fitBounds(bounds, 44);
      } else if (centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng)) {
        map.setCenter(centerCoords);
        map.setZoom(zoomForRadius(radiusMeters));
      }
      return;
    }

    // Optional guided route overlay while recording
    if (followRoutePoints.length >= 2) {
      const guidePath = followRoutePoints
        .filter((pt) => isValidCoordinate(pt.lat, pt.lng))
        .map((pt) => ({ lat: pt.lat, lng: pt.lng }));

      if (guidePath.length >= 2) {
        const guidePoly = new mapsLib.Polyline({
          path: guidePath,
          strokeColor: '#2563EB',
          strokeOpacity: 0.55,
          strokeWeight: 4,
          zIndex: 5,
          map,
        });
        polylinesRef.current.push(guidePoly);
      }
    }

    // Main recorded / activity route polyline
    const mainPath = points
      .filter((pt) => isValidCoordinate(pt.lat, pt.lng))
      .map((pt) => ({ lat: pt.lat, lng: pt.lng }));

    if (mainPath.length >= 2) {
      const mainPoly = new mapsLib.Polyline({
        path: mainPath,
        strokeColor: '#FC4C02',
        strokeOpacity: 0.96,
        strokeWeight: mode === 'thumbnail' ? 3.5 : 4.5,
        zIndex: 15,
        map,
      });
      polylinesRef.current.push(mainPoly);

      if (mode !== 'live' && bounds) {
        mainPath.forEach((pt) => {
          bounds.extend(pt);
          hasBoundsPoints = true;
        });
        map.fitBounds(bounds, mode === 'thumbnail' ? 18 : 36);
      }
    } else if (mainPath.length === 1 && mode !== 'live') {
      map.setCenter(mainPath[0]);
      map.setZoom(15);
    }

    const activeLiveCoords =
      mode === 'live'
        ? livePosition && isValidCoordinate(livePosition.lat, livePosition.lng)
          ? livePosition
          : centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng)
          ? { lat: centerCoords.lat, lng: centerCoords.lng, accuracy: null }
          : null
        : null;

    if (activeLiveCoords) {
      if (activeLiveCoords.accuracy && activeLiveCoords.accuracy < 180) {
        circleRef.current = new mapsLib.Circle({
          center: { lat: activeLiveCoords.lat, lng: activeLiveCoords.lng },
          radius: activeLiveCoords.accuracy,
          strokeColor: '#FC4C02',
          strokeOpacity: 0.55,
          strokeWeight: 1,
          fillColor: '#FC4C02',
          fillOpacity: 0.12,
          map,
        });
      }
      map.panTo({ lat: activeLiveCoords.lat, lng: activeLiveCoords.lng });
      if ((map.getZoom() ?? 0) < 15) {
        map.setZoom(16);
      }
    }
  }, [
    map,
    mapsLib,
    coreLib,
    points,
    followRoutePoints,
    livePosition,
    centerCoords,
    radiusMeters,
    exploreRoutes,
    selectedRouteId,
    onSelectExploreRoute,
    mode,
  ]);

  useEffect(() => {
    return () => {
      listenersRef.current.forEach((l) => l.remove());
      listenersRef.current = [];
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  if (mode === 'explore') {
    return (
      <>
        {centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng) && (
          <AdvancedMarker position={centerCoords} title="Active location">
            <Pin background="#2563EB" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.9} />
          </AdvancedMarker>
        )}
        {exploreRoutes.map((route) => {
          if (!isValidCoordinate(route.start_latitude, route.start_longitude)) return null;
          const isSelected = route.id === selectedRouteId;
          return (
            <AdvancedMarker
              key={route.id}
              position={{ lat: route.start_latitude, lng: route.start_longitude }}
              title={route.title}
              zIndex={isSelected ? 30 : 10}
              onClick={() => onSelectExploreRoute?.(route.id)}
            >
              <Pin
                background={isSelected ? '#FC4C02' : '#18181B'}
                borderColor="#FFFFFF"
                glyphColor="#FFFFFF"
                scale={isSelected ? 1.05 : 0.8}
              />
            </AdvancedMarker>
          );
        })}
      </>
    );
  }

  const validPoints = points.filter((p) => isValidCoordinate(p.lat, p.lng));
  const startPoint = validPoints[0];
  const endPoint = validPoints.length > 1 ? validPoints[validPoints.length - 1] : null;

  const activeLiveMarker =
    mode === 'live'
      ? livePosition && isValidCoordinate(livePosition.lat, livePosition.lng)
        ? { lat: livePosition.lat, lng: livePosition.lng }
        : centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng)
        ? centerCoords
        : null
      : null;

  return (
    <>
      {startPoint && (
        <AdvancedMarker position={{ lat: startPoint.lat, lng: startPoint.lng }} title="Start">
          <Pin background="#16A34A" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.78} />
        </AdvancedMarker>
      )}
      {endPoint && mode !== 'live' && (
        <AdvancedMarker position={{ lat: endPoint.lat, lng: endPoint.lng }} title="Finish">
          <Pin background="#18181B" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.78} />
        </AdvancedMarker>
      )}
      {activeLiveMarker && (
        <AdvancedMarker
          position={activeLiveMarker}
          title="Current GPS position"
          zIndex={40}
        >
          <Pin background="#FC4C02" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.95} />
        </AdvancedMarker>
      )}
    </>
  );
};

export const RouteMap: React.FC<RouteMapProps> = ({
  points = [],
  followRoutePoints = [],
  livePosition = null,
  centerCoords = null,
  radiusMeters,
  exploreRoutes = [],
  selectedRouteId = null,
  onSelectExploreRoute,
  mapType = 'roadmap',
  mode = 'detail',
  className = 'h-64 w-full',
}) => {
  const { isMapsConfigured, quotaExceeded } = useMapsStatus();

  const resolvedCenter = useMemo<LatLngPoint | null>(() => {
    if (livePosition && isValidCoordinate(livePosition.lat, livePosition.lng)) {
      return { lat: livePosition.lat, lng: livePosition.lng };
    }
    if (centerCoords && isValidCoordinate(centerCoords.lat, centerCoords.lng)) {
      return centerCoords;
    }
    const validPt = points.find((p) => isValidCoordinate(p.lat, p.lng));
    if (validPt) return { lat: validPt.lat, lng: validPt.lng };

    const validGuide = followRoutePoints.find((p) => isValidCoordinate(p.lat, p.lng));
    if (validGuide) return { lat: validGuide.lat, lng: validGuide.lng };

    const validExplore = exploreRoutes.find((r) =>
      isValidCoordinate(r.start_latitude, r.start_longitude)
    );
    if (validExplore) {
      return { lat: validExplore.start_latitude, lng: validExplore.start_longitude };
    }
    return null;
  }, [livePosition, centerCoords, points, followRoutePoints, exploreRoutes]);

  if (!isMapsConfigured) {
    return (
      <div
        className={`relative bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <MapPinOff className="w-6 h-6 text-zinc-400 mb-2" />
        <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
          Google Maps key required
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
          Set VITE_GOOGLE_MAPS_API_KEY in environment secrets to enable interactive route maps.
        </p>
      </div>
    );
  }

  if (!resolvedCenter) {
    return (
      <div
        className={`relative bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <MapPinOff className="w-6 h-6 text-zinc-400 mb-2" />
        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          Location required to display map
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
          Allow location access or search for a city or trailhead above to center the map on real coordinates.
        </p>
      </div>
    );
  }

  const isThumb = mode === 'thumbnail';
  const hasExplicitPosition = /\b(absolute|fixed)\b/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  return (
    <div
      className={`${positionClass} bg-zinc-100 dark:bg-zinc-900 overflow-hidden ${className}`}
      aria-label="Google Route Map"
    >
      <GoogleMap
        mapId={DEFAULT_MAP_ID}
        defaultCenter={resolvedCenter}
        defaultZoom={mode === 'live' ? 16 : mode === 'explore' ? zoomForRadius(radiusMeters) : 13}
        mapTypeId={mapType}
        disableDefaultUI={isThumb}
        zoomControl={!isThumb}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={!isThumb}
        gestureHandling={isThumb ? 'none' : 'greedy'}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        className="w-full h-full"
      >
        <MapOverlays
          points={points}
          followRoutePoints={followRoutePoints}
          livePosition={livePosition}
          centerCoords={centerCoords}
          radiusMeters={radiusMeters}
          exploreRoutes={exploreRoutes}
          selectedRouteId={selectedRouteId}
          onSelectExploreRoute={onSelectExploreRoute}
          mode={mode}
        />
      </GoogleMap>

      {quotaExceeded && (
        <div className="absolute bottom-2 left-2 right-2 bg-amber-950/90 text-amber-100 text-[11px] px-3 py-1.5 rounded-lg pointer-events-none">
          Maps demo quota reached — map tiles may be limited.
        </div>
      )}
    </div>
  );
};
