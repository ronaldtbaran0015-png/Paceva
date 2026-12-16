import React, {useEffect, useRef} from 'react';
import L from 'leaflet';
import {PopularRoute, RoutePoint} from '../types/database';

const TILE_URL =
  (import.meta.env.VITE_MAP_TILE_URL as string | undefined)?.trim() ||
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR =
  (import.meta.env.VITE_MAP_ATTRIBUTION as string | undefined)?.trim() ||
  '&copy; OpenStreetMap contributors';

interface RouteMapProps {
  points?: RoutePoint[];
  livePosition?: {lat: number; lng: number; accuracy?: number | null} | null;
  exploreRoutes?: PopularRoute[];
  selectedRouteId?: string | null;
  onSelectExploreRoute?: (routeId: string) => void;
  mode?: 'thumbnail' | 'detail' | 'live' | 'explore';
  className?: string;
}

export const RouteMap: React.FC<RouteMapProps> = ({
  points = [],
  livePosition = null,
  exploreRoutes = [],
  selectedRouteId = null,
  onSelectExploreRoute,
  mode = 'detail',
  className = 'h-64 w-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const isThumb = mode === 'thumbnail';
    const map = L.map(containerRef.current, {
      center: [37.8044, -122.4482],
      zoom: 13,
      zoomControl: !isThumb,
      attributionControl: !isThumb,
      dragging: !isThumb,
      touchZoom: !isThumb,
      scrollWheelZoom: mode === 'detail' || mode === 'explore' || mode === 'live',
      doubleClickZoom: !isThumb,
      boxZoom: !isThumb,
    });

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTR,
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    // Ensure proper tile sizing after mount
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [mode]);

  // Render polylines, markers, and fit bounds when data changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mode === 'explore' && exploreRoutes.length > 0) {
      const allBounds: L.LatLngExpression[] = [];

      exploreRoutes.forEach((route) => {
        const latLngs: L.LatLngExpression[] = route.route_geometry.map((p) => [
          p.lat,
          p.lng,
        ]);
        if (latLngs.length === 0) return;

        const isSelected = route.id === selectedRouteId;
        const poly = L.polyline(latLngs, {
          color: isSelected ? '#FC4C02' : '#3F3F46',
          weight: isSelected ? 5 : 3,
          opacity: isSelected ? 0.95 : 0.65,
        });

        poly.on('click', () => {
          onSelectExploreRoute?.(route.id);
        });
        poly.addTo(group);

        const startPt = latLngs[0];
        const marker = L.circleMarker(startPt, {
          radius: isSelected ? 8 : 6,
          fillColor: isSelected ? '#FC4C02' : '#18181B',
          color: '#FFFFFF',
          weight: 2,
          fillOpacity: 1,
        });
        marker.bindTooltip(route.title, {direction: 'top'});
        marker.on('click', () => {
          onSelectExploreRoute?.(route.id);
        });
        marker.addTo(group);

        if (isSelected || !selectedRouteId) {
          allBounds.push(...latLngs);
        }
      });

      if (allBounds.length > 0) {
        map.fitBounds(L.latLngBounds(allBounds), {padding: [36, 36], maxZoom: 14});
      }
      return;
    }

    const latLngs: L.LatLngExpression[] = points.map((p) => [p.lat, p.lng]);

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#FC4C02',
        weight: mode === 'thumbnail' ? 3.5 : 4.5,
        opacity: 0.95,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(group);

      // Start marker
      L.circleMarker(latLngs[0], {
        radius: mode === 'thumbnail' ? 4.5 : 6,
        fillColor: '#16A34A',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      }).addTo(group);

      // End / current marker
      L.circleMarker(latLngs[latLngs.length - 1], {
        radius: mode === 'thumbnail' ? 4.5 : 6,
        fillColor: '#18181B',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      }).addTo(group);

      if (mode !== 'live') {
        map.fitBounds(L.latLngBounds(latLngs), {
          padding: mode === 'thumbnail' ? [18, 18] : [36, 36],
          maxZoom: 16,
        });
      }
    } else if (latLngs.length === 1 && mode !== 'live') {
      L.circleMarker(latLngs[0], {
        radius: 6,
        fillColor: '#FC4C02',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      }).addTo(group);
      map.setView(latLngs[0], 15);
    }

    if (mode === 'live' && livePosition) {
      if (livePosition.accuracy && livePosition.accuracy < 150) {
        L.circle([livePosition.lat, livePosition.lng], {
          radius: livePosition.accuracy,
          color: '#FC4C02',
          fillColor: '#FC4C02',
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(group);
      }

      L.circleMarker([livePosition.lat, livePosition.lng], {
        radius: 8,
        fillColor: '#FC4C02',
        color: '#FFFFFF',
        weight: 3,
        fillOpacity: 1,
      }).addTo(group);

      map.setView([livePosition.lat, livePosition.lng], Math.max(map.getZoom(), 16), {
        animate: true,
      });
    }
  }, [points, livePosition, exploreRoutes, selectedRouteId, mode, onSelectExploreRoute]);

  return (
    <div
      ref={containerRef}
      className={`relative bg-zinc-100 overflow-hidden ${className}`}
      aria-label="Route map"
    />
  );
};
