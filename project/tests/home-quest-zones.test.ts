import { describe, expect, it } from 'vitest';
import { MAX_ZONES, hasSite, zonesFromLocalities } from '@/lib/home-quest/zones';
import { ZONE_RADIUS, onLandmark, riverClearance, BOARD_HALF } from '@/components/three/city/shared';
import { cityLayout } from '@/components/three/city/layout';

const API = [
  { slug: 'bodakdev', name: 'Bodakdev', listing_count: 3 },
  { slug: 'prahlad-nagar', name: 'Prahlad Nagar', listing_count: 2 },
  { slug: 'satellite', name: 'Satellite', listing_count: 2 },
  { slug: 'vastrapur', name: 'Vastrapur', listing_count: 0 },
  { slug: 'shela', name: 'Shela', listing_count: 2 },
  { slug: 'gota', name: 'Gota', listing_count: 2 },
  { slug: 'navrangpura', name: 'Navrangpura' },
];

describe('zones from localities', () => {
  it('makes a zone for every locality with listings, and none for the rest', () => {
    const zones = zonesFromLocalities(API);
    expect(zones.map((z) => z.id)).toEqual(['bodakdev', 'gota', 'prahlad-nagar', 'satellite', 'shela']);
    expect(zones.find((z) => z.id === 'bodakdev')).toMatchObject({ name: 'Bodakdev', localitySlug: 'bodakdev', listingCount: 3 });
  });

  it('is empty without data and deterministic with it', () => {
    expect(zonesFromLocalities(null)).toEqual([]);
    expect(zonesFromLocalities([])).toEqual([]);
    expect(zonesFromLocalities(API)).toEqual(zonesFromLocalities([...API].reverse()));
  });

  it('gives an unknown locality a zone with a neutral description', () => {
    const [zone] = zonesFromLocalities([{ slug: 'new-area', name: 'New Area', properties_count: 1 }]);
    expect(hasSite('new-area')).toBe(false);
    expect(zone.id).toBe('new-area');
    expect(zone.summary).toMatch(/listed with AAPNU HOMES/);
  });

  it('keeps zones apart, on the board, off the river and off the landmarks', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ slug: `area-${i}`, name: `Area ${i}`, listing_count: 30 - i }));
    for (const zones of [zonesFromLocalities(API), zonesFromLocalities(many)]) {
      expect(zones.length).toBeLessThanOrEqual(MAX_ZONES);
      zones.forEach((a, i) => {
        const [x, z] = a.position;
        expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(BOARD_HALF - ZONE_RADIUS);
        expect(riverClearance(x, z)).toBeGreaterThan(ZONE_RADIUS - 0.2);
        expect(onLandmark(x, z, ZONE_RADIUS * 0.5)).toBe(false);
        zones.slice(i + 1).forEach((b) => expect(Math.hypot(x - b.position[0], z - b.position[1])).toBeGreaterThan(ZONE_RADIUS * 2));
      });
    }
  });

  it('lays out buildings and listing plots only in the zones it is given', () => {
    const zones = zonesFromLocalities(API);
    const layout = cityLayout(zones);
    expect(new Set(layout.slots.map((s) => s.zone))).toEqual(new Set(zones.map((z) => z.id)));
    expect(new Set(layout.buildings.filter((b) => b.zone).map((b) => b.zone))).toEqual(new Set(zones.map((z) => z.id)));
    expect(cityLayout([]).slots).toHaveLength(0);
  });
});
