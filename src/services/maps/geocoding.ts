import { LocationMetadata } from '../../types/database';

export interface GeocodedPlaceResult extends LocationMetadata {
  placeId: string | null;
  lat: number | null;
  lng: number | null;
}

interface ServerGeocodePayload {
  placeId: string | null;
  formattedAddress: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  locality: string;
  lat: number | null;
  lng: number | null;
}

export function buildDisplayLabel(meta: {
  locality?: string;
  city?: string;
  region?: string;
  country?: string;
  formattedAddress?: string;
}): string {
  const parts = [meta.city || meta.locality, meta.region, meta.country].filter(
    (part, index, arr) => Boolean(part) && arr.indexOf(part) === index
  );
  if (parts.length > 0) return parts.join(', ');
  return meta.formattedAddress || 'Detected Location';
}

function toMetadata(raw: ServerGeocodePayload): GeocodedPlaceResult {
  return {
    ...raw,
    displayLabel: buildDisplayLabel(raw),
  };
}

function maybeDispatchQuotaExceeded(status: number, bodyTextOrCode: string) {
  const upper = bodyTextOrCode.toUpperCase();
  if (
    status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT')
  ) {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', { detail: { source: 'geocoding-proxy' } })
    );
  }
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  lang = 'en'
): Promise<GeocodedPlaceResult> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    lang,
  });

  const res = await fetch(`/api/geocode/reverse?${params.toString()}`);
  const data = (await res.json()) as {
    ok: boolean;
    code?: string;
    error?: string;
    result?: ServerGeocodePayload;
  };

  if (!res.ok || !data.ok || !data.result) {
    maybeDispatchQuotaExceeded(res.status, `${data.code ?? ''} ${data.error ?? ''}`);
    throw new Error(data.error || 'Unable to resolve address for coordinates.');
  }

  return toMetadata(data.result);
}

export async function forwardGeocodeQuery(
  query: string,
  bias?: { lat: number; lng: number } | null,
  lang = 'en'
): Promise<GeocodedPlaceResult[]> {
  const params = new URLSearchParams({ q: query, lang });
  if (bias) {
    params.set('lat', String(bias.lat));
    params.set('lng', String(bias.lng));
  }

  const res = await fetch(`/api/geocode/forward?${params.toString()}`);
  const data = (await res.json()) as {
    ok: boolean;
    code?: string;
    error?: string;
    results?: ServerGeocodePayload[];
  };

  if (!res.ok || !data.ok) {
    maybeDispatchQuotaExceeded(res.status, `${data.code ?? ''} ${data.error ?? ''}`);
    throw new Error(data.error || 'Location search failed.');
  }

  return (data.results ?? []).map(toMetadata);
}
