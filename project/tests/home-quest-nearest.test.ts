import { describe, expect, it } from 'vitest';
import { canLocate, distanceKm, nearbyWithListings, nearestLocality } from '@/lib/home-quest/nearest-locality';

// Made-up points for the test only; not real locality centres.
const A = { slug: 'a', name: 'A', listing_count: 2, centre: { lat: 23.0, lng: 72.5 } };
const B = { slug: 'b', name: 'B', listing_count: 0, centre: { lat: 23.05, lng: 72.5 } };
const C = { slug: 'c', name: 'C', listing_count: 5, centre: { lat: 23.0, lng: 72.6 } };
const D = { slug: 'd', name: 'D', listing_count: 1, centre: null };

describe('nearest locality', () => {
  it('measures distance on the earth', () => {
    expect(distanceKm({ lat: 23, lng: 72.5 }, { lat: 23.05, lng: 72.5 })).toBeCloseTo(5.56, 1);
  });
  it('picks the closest centre and ignores localities without one', () => {
    expect(nearestLocality({ lat: 23.04, lng: 72.5 }, [A, B, C, D])?.locality.slug).toBe('b');
    expect(nearestLocality({ lat: 23.001, lng: 72.59 }, [A, B, C, D])?.locality.slug).toBe('c');
  });
  it('does not guess when the visitor is far from every centre', () => {
    expect(nearestLocality({ lat: 21.17, lng: 72.83 }, [A, B, C])).toBeNull();
    expect(nearestLocality({ lat: 23, lng: 72.5 }, [D])).toBeNull();
  });
  it('knows whether any centre is set', () => {
    expect(canLocate([D])).toBe(false);
    expect(canLocate([D, A])).toBe(true);
    expect(canLocate(null)).toBe(false);
  });
  it('suggests nearby areas that have homes, nearest first', () => {
    expect(nearbyWithListings(B, [A, B, C, D]).map((l) => l.slug)).toEqual(['a', 'c', 'd']);
  });
});
