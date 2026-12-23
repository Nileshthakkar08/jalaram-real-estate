import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTERS,
  QUICK_FILTERS,
  describeFilters,
  filtersToParams,
  isFiltering,
  listingLabel,
  matchReasons,
  matchesFilters,
  parseDiscoveryQuery,
} from '@/lib/home-quest/discovery';
import type { PublicProperty } from '@/lib/types';

const home = (over: Partial<PublicProperty>): PublicProperty =>
  ({
    id: 1, reference_code: 'R', slug: 's', title: 'T', listing_purpose: 'sale', property_type: 'apartment', price: '4400000.00',
    price_negotiable: false, area_sqft: 900, bedrooms: 2, bathrooms: 2, furnishing: 'semi_furnished', public_address: '',
    is_featured: false, locality: { name: 'Bopal', slug: 'bopal' }, cover_image: null, published_at: null, updated_at: null, ...over,
  }) as PublicProperty;

const LOCALITIES = [
  { slug: 'bopal', name: 'Bopal' },
  { slug: 'south-bopal', name: 'South Bopal' },
  { slug: 'prahlad-nagar', name: 'Prahlad Nagar' },
];

describe('discovery filters', () => {
  it('matches every set filter and nothing else', () => {
    const f = { ...EMPTY_FILTERS, purpose: 'sale' as const, bhk: 2, maxPrice: 50_00_000, locality: 'bopal' };
    expect(matchesFilters(home({}), f)).toBe(true);
    expect(matchesFilters(home({ price: '5500000' }), f)).toBe(false);
    expect(matchesFilters(home({ bedrooms: 3 }), f)).toBe(false);
    expect(matchesFilters(home({ listing_purpose: 'rent' }), f)).toBe(false);
    expect(matchesFilters(home({ locality: { name: 'Gota', slug: 'gota' } }), f)).toBe(false);
    expect(matchesFilters(home({ bedrooms: 6 }), { ...EMPTY_FILTERS, bhk: 5 })).toBe(true);
    expect(isFiltering(EMPTY_FILTERS)).toBe(false);
  });

  it('never counts "price on request" as within a budget', () => {
    expect(matchesFilters(home({ price: null as never }), { ...EMPTY_FILTERS, maxPrice: 1_00_00_000 })).toBe(false);
    expect(matchesFilters(home({ price: null as never }), EMPTY_FILTERS)).toBe(true);
  });

  it('explains matches from public fields', () => {
    const reasons = matchReasons(home({}), { ...EMPTY_FILTERS, bhk: 2, maxPrice: 50_00_000, locality: 'bopal' });
    expect(reasons).toEqual(['Within your budget of up to ₹50 L', '2 BHK, as you asked', 'In Bopal, your preferred area']);
  });

  it('builds API params and labels', () => {
    expect(filtersToParams({ ...EMPTY_FILTERS, purpose: 'rent', bhk: 1, maxPrice: 20000 }).toString()).toBe('purpose=rent&bhk=1&max_price=20000');
    expect(listingLabel(home({}))).toBe('2 BHK · ₹44 L');
    expect(listingLabel(home({ property_type: 'commercial', bedrooms: null, price: '3500000' }))).toBe('Shop · ₹35 L');
    expect(listingLabel(home({ property_type: 'commercial', bedrooms: null, price: '23000000' }))).toBe('Shop · ₹2.3 Cr');
    expect(listingLabel(home({ listing_purpose: 'rent', price: '18000', bedrooms: 1 }))).toBe('1 BHK · ₹18,000/mo');
    expect(describeFilters({ ...EMPTY_FILTERS, bhk: 2, purpose: 'sale', maxPrice: 50_00_000, locality: 'bopal' }, LOCALITIES)).toBe('2 BHK · Buy · up to ₹50 L · Bopal');
  });

  it('toggles quick filters', () => {
    const under = QUICK_FILTERS.find((q) => q.id === 'under50')!;
    const on = under.apply(EMPTY_FILTERS);
    expect(on).toMatchObject({ purpose: 'sale', maxPrice: 50_00_000 });
    expect(under.active(on)).toBe(true);
    expect(under.apply(on).maxPrice).toBeNull();
  });
});

describe('discovery search', () => {
  it('reads BHK, locality, type and budget', () => {
    expect(parseDiscoveryQuery('2 bhk in bopal under 50 lakh', LOCALITIES)).toEqual({ bhk: 2, locality: 'bopal', maxPrice: 50_00_000 });
    expect(parseDiscoveryQuery('3BHK south bopal 60l-90l', LOCALITIES)).toEqual({ bhk: 3, locality: 'south-bopal', minPrice: 60_00_000, maxPrice: 90_00_000 });
    expect(parseDiscoveryQuery('villa for rent in prahlad nagar under 50k', LOCALITIES)).toEqual({ purpose: 'rent', type: 'villa', locality: 'prahlad-nagar', maxPrice: 50_000 });
    expect(parseDiscoveryQuery('flat under 1.2 cr', LOCALITIES)).toEqual({ type: 'apartment', maxPrice: 1_20_00_000 });
    expect(parseDiscoveryQuery('rent under 20', LOCALITIES)).toEqual({ purpose: 'rent', maxPrice: 20_000 });
    expect(parseDiscoveryQuery('something nice', LOCALITIES)).toEqual({});
  });
});
