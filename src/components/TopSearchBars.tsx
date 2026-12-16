import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  Search,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useLocation } from '../contexts/LocationContext';
import { globalSearch } from '../services/supabase/search';
import { GlobalSearchResults } from '../types/database';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';
import { formatDistanceKm, sanitizeImageUrl } from '../utils/format';

export const TopSearchBars: React.FC = () => {
  const navigate = useNavigate();
  const { authUser, userSettings, showToast } = useApp();
  const {
    activeCoords,
    isManualOverride,
    locationMeta,
    setManualLocation,
    resetToCurrentLocation,
  } = useLocation();

  const [globalQuery, setGlobalQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<GlobalSearchResults | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = globalQuery.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setSearchError(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await globalSearch(trimmed, authUser?.id);
        if (!cancelled) {
          setResults(res);
          setSearching(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSearching(false);
          setSearchError(
            err instanceof Error ? err.message : 'Unable to complete search.'
          );
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [globalQuery, authUser?.id]);

  const totalResults = results
    ? results.athletes.length +
      results.activities.length +
      results.routes.length +
      results.challenges.length
    : 0;

  return (
    <div className="bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 lg:px-8 py-2.5">
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-2.5 items-center">
        {/* Search Bar 1: Global Search */}
        <div ref={searchBoxRef} className="relative">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search athletes, workouts, routes, challenges..."
              aria-label="Global search"
              className="w-full pl-9 pr-9 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FC4C02]/30 focus:border-[#FC4C02]"
            />
            <div className="absolute right-2.5 flex items-center gap-1">
              {searching && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
              {globalQuery && !searching && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    setResults(null);
                  }}
                  aria-label="Clear search"
                  className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {dropdownOpen && globalQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-xl max-h-96 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
              {searching && !results && (
                <div className="p-4 text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FC4C02]" />
                  Searching PULSERA...
                </div>
              )}

              {searchError && (
                <div className="p-4 text-xs text-red-600 dark:text-red-400">
                  {searchError}
                </div>
              )}

              {results && totalResults === 0 && !searching && (
                <div className="p-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No matching athletes, activities, routes, or challenges found for "{globalQuery}".
                </div>
              )}

              {results && results.athletes.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Athletes
                  </p>
                  {results.athletes.map((athlete) => {
                    const avatar = sanitizeImageUrl(athlete.avatar_url);
                    return (
                      <Link
                        key={athlete.id}
                        to={`/profile/${athlete.id}`}
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden flex items-center justify-center shrink-0">
                          {avatar ? (
                            <img src={avatar} alt={athlete.full_name} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {athlete.full_name}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            @{athlete.username}
                            {athlete.location ? ` · ${athlete.location}` : ''}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              {results && results.routes.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Routes
                  </p>
                  {results.routes.map((route) => (
                    <Link
                      key={route.id}
                      to={`/route/${route.id}`}
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <MapIcon className="w-4 h-4 text-[#FC4C02] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {route.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {formatDistanceKm(
                            route.distance_meters,
                            1,
                            userSettings.distance_unit
                          )}{' '}
                          · {route.location_label || route.activity_type}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {results && results.activities.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Activities
                  </p>
                  {results.activities.map((act) => (
                    <Link
                      key={act.id}
                      to={`/activity/${act.id}`}
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Activity className="w-4 h-4 text-[#FC4C02] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {act.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {act.athlete.full_name} ·{' '}
                          {formatDistanceKm(act.distance_meters, 2, userSettings.distance_unit)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {results && results.challenges.length > 0 && (
                <div className="p-2">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Challenges
                  </p>
                  {results.challenges.map((ch) => (
                    <Link
                      key={ch.id}
                      to="/challenges"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Award className="w-4 h-4 text-[#FC4C02] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {ch.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {ch.description}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search Bar 2: Location & Route Search */}
        <div className="flex items-center gap-2">
          <PlaceAutocompleteInput
            compact
            className="flex-1"
            biasCoords={activeCoords}
            placeholder={
              locationMeta?.displayLabel
                ? `Location: ${locationMeta.displayLabel} (search place...)`
                : 'Search city, barangay, park, or trailhead...'
            }
            onPlaceSelected={async ({ coords, meta }) => {
              await setManualLocation(coords, meta);
              showToast(
                'info',
                `Explore centered on ${meta.displayLabel || meta.city || 'selected place'}.`
              );
              navigate('/explore');
            }}
          />

          {isManualOverride && (
            <button
              type="button"
              onClick={() => void resetToCurrentLocation()}
              title="Return to my current location"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-semibold border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-[#FC4C02] hover:text-[#FC4C02] shrink-0 transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#FC4C02]" />
              <span className="hidden lg:inline">My Location</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
