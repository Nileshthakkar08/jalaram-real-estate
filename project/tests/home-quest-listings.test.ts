import { describe, expect, it } from 'vitest';
import { listingShape, placeListings, takenSlotKeys, type PlotSlot } from '@/lib/home-quest/listings';
import type { PublicProperty } from '@/lib/types';

const property = (id: number, type: PublicProperty['property_type'] = 'apartment') =>
  ({ id, slug: `p-${id}`, title: `Listing ${id}`, property_type: type }) as PublicProperty;

const slots: PlotSlot[] = [
  { zone: 'vastral', index: 1, x: 1, z: 0 },
  { zone: 'vastral', index: 0, x: 0, z: 0 },
  { zone: 'bopal', index: 0, x: 5, z: 5 },
];

describe('placeListings', () => {
  it('puts each listing on its own plot in its zone, nearest plot first', () => {
    const placed = placeListings({ vastral: { items: [property(1), property(2)], total: 2 } }, slots);
    expect(placed.map((p) => [p.property.id, p.zone, p.slot])).toEqual([
      [1, 'vastral', 0],
      [2, 'vastral', 1],
    ]);
    expect(Array.from(takenSlotKeys(placed))).toEqual(['vastral:0', 'vastral:1']);
  });

  it('draws no more listings than the zone has plots, and nothing for empty zones', () => {
    const placed = placeListings(
      { bopal: { items: [property(1), property(2), property(3)], total: 3 }, gota: { items: [], total: 0 } },
      slots
    );
    expect(placed).toHaveLength(1);
    expect(placed[0].zone).toBe('bopal');
  });
});

describe('listingShape', () => {
  it('maps property types to building shapes', () => {
    expect(listingShape('apartment')).toBe('tower');
    expect(listingShape('villa')).toBe('house');
    expect(listingShape('independent_house')).toBe('house');
    expect(listingShape('commercial')).toBe('commercial');
    expect(listingShape('plot')).toBe('plot');
  });
});
