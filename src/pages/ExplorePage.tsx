import React, {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {MapPin, Search, UserCheck, UserPlus, Route as RouteIcon} from 'lucide-react';
import {useApp} from '../contexts/AppContext';
import {RouteMap} from '../components/RouteMap';
import {Avatar} from '../components/Avatar';
import {ActivityType, PopularRoute} from '../types/database';
import {DEMO_POPULAR_ROUTES} from '../data/demoData';
import {
  activityTypeLabel,
  formatDistanceKm,
  formatDurationHuman,
  formatElevation,
} from '../utils/format';

const FILTERS: Array<{value: ActivityType | 'all'; label: string}> = [
  {value: 'all', label: 'All Sports'},
  {value: 'running', label: 'Running'},
  {value: 'walking', label: 'Walking'},
  {value: 'cycling', label: 'Cycling'},
  {value: 'hiking', label: 'Hiking'},
];

export const ExplorePage: React.FC = () => {
  const {activities, suggestedAthletes, followingIds, toggleFollow} = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sportFilter, setSportFilter] = useState<ActivityType | 'all'>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  // Merge curated routes with any real GPS routes recorded in Supabase/session
  const allRoutes: PopularRoute[] = useMemo(() => {
    const communityRoutes: PopularRoute[] = activities
      .filter((a) => a.route_geometry.length >= 2 && a.visibility === 'public')
      .map((a) => ({
        id: `act-${a.id}`,
        title: a.title,
        location: a.athlete.location || 'Community Route',
        activity_type: a.activity_type,
        distance_meters: a.distance_meters,
        elevation_gain: a.elevation_gain,
        estimated_minutes: Math.max(Math.round(a.moving_time_seconds / 60), 1),
        popularity_count: Math.max(a.kudos_count * 12 + 40, 15),
        segment_name: `Mapped by ${a.athlete.full_name || a.athlete.username}`,
        route_geometry: a.route_geometry,
      }));

    // Deduplicate by title if demo data overlaps
    const seenTitles = new Set(communityRoutes.map((r) => r.title));
    const uniqueCurated = DEMO_POPULAR_ROUTES.filter((r) => !seenTitles.has(r.title));
    return [...communityRoutes, ...uniqueCurated];
  }, [activities]);

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    return allRoutes.filter((r) => {
      if (sportFilter !== 'all' && r.activity_type !== sportFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.segment_name.toLowerCase().includes(q) &&
        !r.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (loc && !r.location.toLowerCase().includes(loc)) {
        return false;
      }
      return true;
    });
  }, [allRoutes, locationFilter, searchQuery, sportFilter]);

  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    return suggestedAthletes.filter((a) => {
      if (sportFilter !== 'all' && !a.preferred_activities.includes(sportFilter)) {
        return false;
      }
      if (
        q &&
        !a.full_name.toLowerCase().includes(q) &&
        !a.username.toLowerCase().includes(q) &&
        !a.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (loc && !a.location.toLowerCase().includes(loc)) {
        return false;
      }
      return true;
    });
  }, [locationFilter, searchQuery, sportFilter, suggestedAthletes]);

  const activeRouteId =
    selectedRouteId && filteredRoutes.some((r) => r.id === selectedRouteId)
      ? selectedRouteId
      : filteredRoutes[0]?.id ?? null;

  return (
    <div className="flex flex-col">
      {/* Search & Filter Toolbar */}
      <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-4 space-y-3">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950">
              Explore Routes &amp; Athletes
            </h1>
            <p className="text-xs text-zinc-500">
              Discover popular segments, mapped courses, and local training partners
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search routes, segments, or athletes..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#FC4C02] focus:bg-white"
              />
            </div>

            <div className="relative sm:w-48">
              <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="City or area..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm focus:outline-none focus:border-[#FC4C02] focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Sport Filter Bar */}
        <div className="max-w-7xl mx-auto flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setSportFilter(f.value)}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sportFilter === f.value
                  ? 'bg-zinc-950 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Map + Routes Split */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl overflow-hidden border border-zinc-200 bg-white">
            <RouteMap
              mode="explore"
              exploreRoutes={filteredRoutes}
              selectedRouteId={activeRouteId}
              onSelectExploreRoute={setSelectedRouteId}
              className="h-72 sm:h-96 lg:h-[460px] w-full"
            />
          </div>

          {/* Recommended Athletes */}
          <section className="bg-white rounded-2xl border border-zinc-200 p-5">
            <h2 className="text-sm font-bold text-zinc-950 mb-4">
              Recommended Athletes
            </h2>
            {filteredAthletes.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No athletes match your current search or sport filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredAthletes.map((athlete) => {
                  const isFollowing = followingIds.includes(athlete.id);
                  return (
                    <div
                      key={athlete.id}
                      className="p-3.5 rounded-xl border border-zinc-200 flex items-center justify-between gap-3"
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
                          <p className="text-xs font-semibold text-zinc-950 truncate group-hover:text-[#FC4C02]">
                            {athlete.full_name || athlete.username}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {athlete.location || `@${athlete.username}`}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleFollow(athlete.id)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                          isFollowing
                            ? 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                            : 'bg-[#FC4C02] text-white hover:bg-[#E04402]'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Popular Routes List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-950">
              Popular Nearby Routes
            </h2>
            <span className="font-mono-num text-xs text-zinc-500">
              {filteredRoutes.length} routes
            </span>
          </div>

          {filteredRoutes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-6 text-center text-xs text-zinc-500">
              No routes found matching your filters. Try clearing your search.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRoutes.map((route) => {
                const selected = route.id === activeRouteId;
                const activityId = route.id.startsWith('act-')
                  ? route.id.slice(4)
                  : null;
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
                    className={`bg-white rounded-2xl border p-4 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#FC4C02] ring-1 ring-[#FC4C02]/30'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-zinc-500">
                          {activityTypeLabel(route.activity_type)} · {route.location}
                        </p>
                        <h3 className="font-display text-xl font-bold text-zinc-950 mt-0.5">
                          {route.title}
                        </h3>
                      </div>
                      <RouteIcon
                        className={`w-4 h-4 shrink-0 mt-1 ${
                          selected ? 'text-[#FC4C02]' : 'text-zinc-400'
                        }`}
                      />
                    </div>

                    <p className="text-xs text-zinc-600 mt-1">
                      Segment: {route.segment_name}
                    </p>

                    <div className="mt-3 pt-3 border-t border-zinc-100 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Distance</span>
                        <span className="font-mono-num font-semibold text-zinc-950">
                          {formatDistanceKm(route.distance_meters, 1)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Elevation</span>
                        <span className="font-mono-num font-semibold text-zinc-950">
                          {formatElevation(route.elevation_gain)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Est. Time</span>
                        <span className="font-mono-num font-semibold text-zinc-950">
                          {formatDurationHuman(route.estimated_minutes * 60)}
                        </span>
                      </div>
                    </div>

                    {activityId && (
                      <div className="mt-3">
                        <Link
                          to={`/activity/${activityId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-semibold text-[#FC4C02] hover:underline"
                        >
                          View mapped activity →
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
