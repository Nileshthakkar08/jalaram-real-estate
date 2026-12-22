/**
 * Listed properties in the 3D city: which zone each published listing belongs to and which
 * reserved plot it stands on. Pure data so it can be tested without three.js or the API.
 *
 * Only public listing fields from the public search API are used. Plot positions are
 * illustrative: a listing stands somewhere in its locality's zone, never at its real address.
 */

import type { PublicProperty } from '@/lib/types';
import type { ZoneId } from './zones';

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
};

/** Gives each listing in a zone the next free reserved plot; listings beyond the plots are not drawn. */
export function placeListings(byZone: ListingsByZone, slots: PlotSlot[]): PlacedListing[] {
  const placed: PlacedListing[] = [];
  for (const [zone, listings] of Object.entries(byZone) as [ZoneId, ZoneListings | undefined][]) {
    if (!listings) continue;
    const free = slots.filter((s) => s.zone === zone).sort((a, b) => a.index - b.index);
    listings.items.slice(0, free.length).forEach((property, i) => {
      const slot = free[i];
      placed.push({ property, zone, slot: slot.index, x: slot.x, z: slot.z });
    });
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
