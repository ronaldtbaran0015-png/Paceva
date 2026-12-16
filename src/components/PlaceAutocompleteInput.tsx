import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, RotateCcw, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { useMapsStatus } from './MapsProvider';
import { forwardGeocodeQuery } from '../services/maps/geocoding';
import { LatLngPoint, LocationMetadata } from '../types/database';

export interface SelectedPlacePayload {
  coords: LatLngPoint;
  meta: Partial<LocationMetadata>;
}

interface PlaceAutocompleteInputProps {
  placeholder?: string;
  biasCoords?: LatLngPoint | null;
  onPlaceSelected: (payload: SelectedPlacePayload) => void;
  className?: string;
  compact?: boolean;
  initialValue?: string;
}

function extractPlaceComponents(
  components?: google.maps.places.AddressComponent[]
): Partial<LocationMetadata> {
  if (!Array.isArray(components)) return {};
  const find = (types: string[], short = false) => {
    for (const type of types) {
      const hit = components.find((c) => c.types.includes(type));
      if (hit) return short ? hit.shortText || hit.longText || '' : hit.longText || hit.shortText || '';
    }
    return '';
  };

  return {
    city: find(['locality', 'postal_town', 'administrative_area_level_2']),
    locality: find(['sublocality_level_1', 'neighborhood', 'locality']),
    region: find(['administrative_area_level_1']),
    country: find(['country']),
    countryCode: find(['country'], true),
  };
}

const AutocompleteInner: React.FC<PlaceAutocompleteInputProps> = ({
  placeholder = 'Search city, barangay, park, trail, or street...',
  biasCoords,
  onPlaceSelected,
  className = '',
  compact = false,
  initialValue = '',
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const requestOpts = React.useMemo<Partial<google.maps.places.AutocompleteRequest>>(() => {
    if (!biasCoords) return {};
    return {
      locationBias: {
        center: biasCoords,
        radius: 35000,
      },
    };
  }, [biasCoords?.lat, biasCoords?.lng]);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(inputValue, requestOpts);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setSelecting(true);
      setFallbackError(null);
      const pred = suggestion.placePrediction;
      const place = pred.toPlace();

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });

        const loc = place.location;
        if (!loc) {
          throw new Error('Selected place does not include coordinates.');
        }

        const lat = loc.lat();
        const lng = loc.lng();
        const extracted = extractPlaceComponents(place.addressComponents);
        const formatted = place.formattedAddress || pred.text.text;

        onPlaceSelected({
          coords: { lat, lng },
          meta: {
            ...extracted,
            formattedAddress: formatted,
            displayLabel: place.displayName || formatted,
          },
        });

        setInputValue(pred.text.text);
        setIsOpen(false);
        resetSession();
      } catch (err) {
        setFallbackError(
          err instanceof Error ? err.message : 'Unable to load place details.'
        );
      } finally {
        setSelecting(false);
      }
    },
    [onPlaceSelected, placesLib, resetSession]
  );

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const q = inputValue.trim();
    if (q.length < 2) return;

    if (suggestions.length > 0) {
      await handleSelectSuggestion(suggestions[0]);
      return;
    }

    // Fallback to server-side Geocoding API v4
    setSelecting(true);
    setFallbackError(null);
    try {
      const results = await forwardGeocodeQuery(q, biasCoords);
      if (results.length > 0 && results[0].lat !== null && results[0].lng !== null) {
        onPlaceSelected({
          coords: { lat: results[0].lat, lng: results[0].lng },
          meta: results[0],
        });
        setInputValue(results[0].displayLabel || results[0].formattedAddress);
        setIsOpen(false);
      } else {
        setFallbackError('No matching places found for that query.');
      }
    } catch (err) {
      setFallbackError(err instanceof Error ? err.message : 'Location search failed.');
    } finally {
      setSelecting(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleManualSubmit} className="relative flex items-center">
        <MapPin className="w-4 h-4 text-[#FC4C02] absolute left-3 pointer-events-none shrink-0" />
        <input
          type="text"
          value={inputValue}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setInputValue(e.target.value);
            setIsOpen(true);
            setFallbackError(null);
          }}
          placeholder={placeholder}
          aria-label="Search locations and routes"
          className={`w-full pl-9 pr-14 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FC4C02]/30 focus:border-[#FC4C02] transition-all ${
            compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
          }`}
        />
        <div className="absolute right-2 flex items-center gap-1">
          {(isLoading || selecting) && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />
          )}
          {inputValue && !isLoading && !selecting && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                resetSession();
                setFallbackError(null);
              }}
              aria-label="Clear location search"
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search location"
            className="p-1 text-zinc-500 hover:text-[#FC4C02]"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>

      {isOpen && (inputValue.trim().length >= 2 || fallbackError || error) && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl overflow-hidden max-h-72 overflow-y-auto">
          {(error || fallbackError) && (
            <div className="px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2 bg-red-50/70 dark:bg-red-950/40">
              <span>{fallbackError || 'Unable to load suggestions.'}</span>
              {error && (
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  <RotateCcw className="w-3 h-3" /> Retry
                </button>
              )}
            </div>
          )}

          {suggestions.length > 0 ? (
            <ul role="listbox" className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {suggestions.map((suggestion) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-start gap-2.5 transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-[#FC4C02] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {pred.mainText?.text || pred.text.text}
                        </p>
                        {pred.secondaryText?.text && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {pred.secondaryText.text}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            !isLoading &&
            !error &&
            !fallbackError &&
            inputValue.trim().length >= 2 && (
              <div className="px-3.5 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                Press Enter to search via geocoder, or try a nearby city or park name.
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

const GeocodeFallbackInput: React.FC<PlaceAutocompleteInputProps> = ({
  placeholder = 'Search city, region, or trailhead...',
  biasCoords,
  onPlaceSelected,
  className = '',
  compact = false,
  initialValue = '',
}) => {
  const [inputValue, setInputValue] = useState(initialValue);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (inputValue.trim().length < 2) return;
    setSearching(true);
    setErr(null);
    try {
      const results = await forwardGeocodeQuery(inputValue.trim(), biasCoords);
      if (results.length > 0 && results[0].lat !== null && results[0].lng !== null) {
        onPlaceSelected({
          coords: { lat: results[0].lat, lng: results[0].lng },
          meta: results[0],
        });
        setInputValue(results[0].displayLabel || results[0].formattedAddress);
      } else {
        setErr('No matching location found.');
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Location search unavailable.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className={className}>
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <MapPin className="w-4 h-4 text-[#FC4C02] absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={placeholder}
          className={`w-full pl-9 pr-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FC4C02]/30 focus:border-[#FC4C02] ${
            compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
          }`}
        />
        <button
          type="submit"
          disabled={searching}
          className="absolute right-2.5 text-zinc-500 hover:text-[#FC4C02]"
          aria-label="Search location"
        >
          {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
        </button>
      </form>
      {err && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{err}</p>}
    </div>
  );
};

export const PlaceAutocompleteInput: React.FC<PlaceAutocompleteInputProps> = (props) => {
  const { isMapsConfigured } = useMapsStatus();
  return isMapsConfigured ? (
    <AutocompleteInner {...props} />
  ) : (
    <GeocodeFallbackInput {...props} />
  );
};
