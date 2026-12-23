/**
 * Suggests the visitor's locality from their position. Runs only in the browser after they press
 * "Use my location"; the position is compared with the team-verified locality centres and is
 * never sent, stored or shown.
 */

import type { LocalityLike } from './zones';

export type LatLng = { lat: number; lng: number };

/** Farther than this from every known centre: we do not guess a locality. */
export const MAX_LOCALITY_KM = 6;

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const hasCentre = (l: LocalityLike): l is LocalityLike & { centre: LatLng } =>
  Boolean(l.centre && Number.isFinite(l.centre.lat) && Number.isFinite(l.centre.lng));

/** True once the team has set at least one centre, so "Use my location" can work. */
export function canLocate(localities: readonly LocalityLike[] | null | undefined): boolean {
  return Boolean(localities?.some(hasCentre));
}

/** The locality whose centre is nearest, or null when none is within MAX_LOCALITY_KM. */
export function nearestLocality<T extends LocalityLike>(position: LatLng, localities: readonly T[], maxKm = MAX_LOCALITY_KM): { locality: T; km: number } | null {
  let best: { locality: T; km: number } | null = null;
  for (const l of localities) {
    if (!hasCentre(l)) continue;
    const km = distanceKm(position, l.centre);
    if (!best || km < best.km) best = { locality: l, km };
  }
  return best && best.km <= maxKm ? best : null;
}

/** Localities with listings, nearest first (by centre), for "homes in nearby areas". */
export function nearbyWithListings<T extends LocalityLike>(from: T, localities: readonly T[], limit = 3): T[] {
  const count = (l: T) => Number(l.listing_count ?? 0) || 0;
  const others = localities.filter((l) => l.slug !== from.slug && count(l) > 0);
  if (!hasCentre(from)) return others.sort((a, b) => count(b) - count(a)).slice(0, limit);
  return others
    .map((l) => ({ l, km: hasCentre(l) ? distanceKm(from.centre!, l.centre) : Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit)
    .map((x) => x.l);
}
