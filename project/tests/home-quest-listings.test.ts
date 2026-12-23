import { describe, expect, it } from 'vitest';
import { boardPoint, listingShape, placeListings, takenSlotKeys, type PlotSlot } from '@/lib/home-quest/listings';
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

describe('approximate positions', () => {
  // Test values only, not real locality centres.
  const zone = { id: 'demo', position: [0, 0] as [number, number], centre: { lat: 23.0, lng: 72.5 } };
  const ring: PlotSlot[] = [
    { zone: 'demo', index: 0, x: 0, z: -1 }, // north
    { zone: 'demo', index: 1, x: 1, z: 0 }, // east
    { zone: 'demo', index: 2, x: 0, z: 1 }, // south
    { zone: 'demo', index: 3, x: -1, z: 0 }, // west
  ];
  const at = (id: number, lat: number, lng: number) => ({ ...property(id), approx_location: { lat, lng } }) as PublicProperty;

  it('maps north to -z and east to +x, and keeps far points inside the zone', () => {
    const north = boardPoint(zone, { lat: 23.01, lng: 72.5 })!;
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.z).toBeLessThan(0);
    const east = boardPoint(zone, { lat: 23.0, lng: 72.51 })!;
    expect(east.x).toBeGreaterThan(0);
    const far = boardPoint(zone, { lat: 23.2, lng: 72.5 })!;
    expect(Math.hypot(far.x, far.z)).toBeCloseTo(1.1, 5);
    expect(boardPoint({ position: [0, 0], centre: null }, { lat: 23, lng: 72.5 })).toBeNull();
  });

  it('puts a positioned home on the plot nearest its position and the others on what is left', () => {
    const placed = placeListings({ demo: { items: [property(1), at(2, 22.99, 72.5), at(3, 23.0, 72.49)], total: 3 } }, ring, [zone]);
    const byId = Object.fromEntries(placed.map((p) => [p.property.id, p]));
    expect(byId[2]).toMatchObject({ slot: 2, positioned: true }); // south
    expect(byId[3]).toMatchObject({ slot: 3, positioned: true }); // west
    expect(byId[1]).toMatchObject({ slot: 0, positioned: false });
  });

  it('ignores positions when the locality centre is unknown', () => {
    const placed = placeListings({ demo: { items: [at(2, 22.99, 72.5)], total: 1 } }, ring, [{ ...zone, centre: null }]);
    expect(placed[0]).toMatchObject({ slot: 0, positioned: false });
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
