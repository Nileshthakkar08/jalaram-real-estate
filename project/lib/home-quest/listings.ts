/**
 * Listed properties in the 3D city: which zone each published listing belongs to and which
 * reserved plot it stands on. Pure data so it can be tested without three.js or the API.
 *
 * Only public listing fields from the public search API are used. A listing with a team-verified
 * approximate position stands on the plot nearest to that part of its locality; others stand on
 * any free plot in their locality's zone. Never at an exact address.
 */

import type { PublicProperty } from '@/lib/types';
import type { QuestZone, ZoneId } from './zones';

export type ZoneListings = {
  /** Listings shown in the zone (at most one page from the API). */
  items: PublicProperty[];
  /** All published listings in the locality, from the API's pagination meta. */
  total: number;
};

export type ListingsByZone = Partial<Record<ZoneId, ZoneListings>>;

export type PlotSlot = { zone: ZoneId; index: number; x: number; z: number };

export type PlacedListing = {
  property: PublicProperty;
  zone: ZoneId;
  slot: number;
  x: number;
  z: number;
  /** True when the plot was chosen from the listing's approximate position. */
  positioned: boolean;
};

/** Kilometres from a locality's centre that reach the edge of its zone on the board. */
export const LOCALITY_REACH_KM = 2.5;
/** Board units from the zone centre to its outermost plots (see ZONE_RADIUS in the city layout). */
const ZONE_REACH = 1.1;

/**
 * Where an approximate position falls on the board, inside its zone: the offset from the
 * locality's centre, scaled so LOCALITY_REACH_KM reaches the zone's edge, and clamped there.
 * x grows east and z grows south, like the board.
 */
export function boardPoint(zone: Pick<QuestZone, 'position' | 'centre'>, at: { lat: number; lng: number }): { x: number; z: number } | null {
  const c = zone.centre;
  if (!c) return null;
  const eastKm = (at.lng - c.lng) * 111.32 * Math.cos((c.lat * Math.PI) / 180);
  const southKm = -(at.lat - c.lat) * 110.57;
  const scale = ZONE_REACH / LOCALITY_REACH_KM;
  let dx = eastKm * scale;
  let dz = southKm * scale;
  const len = Math.hypot(dx, dz);
  if (len > ZONE_REACH) {
    dx *= ZONE_REACH / len;
    dz *= ZONE_REACH / len;
  }
  return { x: zone.position[0] + dx, z: zone.position[1] + dz };
}

/**
 * Gives listings their zone's reserved plots. Listings with an approximate position (and a zone
 * whose locality centre is known) take the free plot nearest to where that position falls; the
 * rest take the remaining plots in order. Listings beyond the plots are not drawn.
 */
export function placeListings(byZone: ListingsByZone, slots: PlotSlot[], zones: readonly Pick<QuestZone, 'id' | 'position' | 'centre'>[] = []): PlacedListing[] {
  const placed: PlacedListing[] = [];
  for (const [zone, listings] of Object.entries(byZone) as [ZoneId, ZoneListings | undefined][]) {
    if (!listings) continue;
    const free = slots.filter((s) => s.zone === zone).sort((a, b) => a.index - b.index);
    const info = zones.find((z) => z.id === zone);
    const drawn = listings.items.slice(0, free.length);
    const targets = new Map<number, { x: number; z: number }>();
    for (const property of drawn) {
      const point = info && property.approx_location ? boardPoint(info, property.approx_location) : null;
      if (point) targets.set(property.id, point);
    }
    const take = (slot: PlotSlot) => free.splice(free.indexOf(slot), 1)[0];
    for (const property of drawn) {
      const target = targets.get(property.id);
      if (!target) continue;
      const nearest = free.reduce((best, s) => (Math.hypot(s.x - target.x, s.z - target.z) < Math.hypot(best.x - target.x, best.z - target.z) ? s : best));
      const slot = take(nearest);
      placed.push({ property, zone, slot: slot.index, x: slot.x, z: slot.z, positioned: true });
    }
    for (const property of drawn) {
      if (targets.has(property.id)) continue;
      const slot = take(free[0]);
      placed.push({ property, zone, slot: slot.index, x: slot.x, z: slot.z, positioned: false });
    }
  }
  return placed;
}

/** `zone:index` keys of the plots that listed properties have taken. */
export function takenSlotKeys(placed: PlacedListing[]): Set<string> {
  return new Set(placed.map((p) => `${p.zone}:${p.slot}`));
}

export type ListingShape = 'tower' | 'house' | 'commercial' | 'plot';

/** The kind of 3D building a listing is drawn as. */
export function listingShape(type: PublicProperty['property_type'] | null | undefined): ListingShape {
  switch (type) {
    case 'independent_house':
    case 'villa':
      return 'house';
    case 'commercial':
      return 'commercial';
    case 'plot':
      return 'plot';
    default:
      return 'tower';
  }
}
