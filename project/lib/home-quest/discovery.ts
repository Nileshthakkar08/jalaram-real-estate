/**
 * Property discovery in the 3D city: filters, why a listing matches, a small free-text search
 * parser and label text. Pure functions over the public listing fields only, so every count and
 * match comes from real approved listings and can be tested without the API or three.js.
 */

import { PROPERTY_TYPES, FURNISHING_TYPES, formatPriceShort } from '@/lib/format';
import type { FurnishingStatus, PropertyType, PublicProperty } from '@/lib/types';

export type DiscoveryPurpose = 'all' | 'sale' | 'rent';

export type DiscoveryFilters = {
  purpose: DiscoveryPurpose;
  /** Rupees; null = no limit. */
  minPrice: number | null;
  maxPrice: number | null;
  /** 1–4, or 5 for 5+; null = any. */
  bhk: number | null;
  type: PropertyType | null;
  /** Locality slug. */
  locality: string | null;
  furnishing: FurnishingStatus | null;
};

export const EMPTY_FILTERS: DiscoveryFilters = {
  purpose: 'all',
  minPrice: null,
  maxPrice: null,
  bhk: null,
  type: null,
  locality: null,
  furnishing: null,
};

/** Budget slider ranges. The ends mean "no limit", so nothing is hidden by accident. */
export const BUDGET_RANGE = {
  sale: { min: 10_00_000, max: 1_50_00_000, step: 1_00_000 },
  rent: { min: 5_000, max: 1_00_000, step: 1_000 },
} as const;

export function budgetRange(purpose: DiscoveryPurpose) {
  return purpose === 'rent' ? BUDGET_RANGE.rent : BUDGET_RANGE.sale;
}

export function isFiltering(f: DiscoveryFilters): boolean {
  return (
    f.purpose !== 'all' ||
    f.minPrice !== null ||
    f.maxPrice !== null ||
    f.bhk !== null ||
    f.type !== null ||
    f.locality !== null ||
    f.furnishing !== null
  );
}

const priceOf = (p: PublicProperty) => {
  const n = Number(p.price);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** True if a published listing satisfies every filter that is set. */
export function matchesFilters(p: PublicProperty, f: DiscoveryFilters): boolean {
  if (f.purpose !== 'all' && p.listing_purpose !== f.purpose) return false;
  if (f.type && p.property_type !== f.type) return false;
  if (f.furnishing && p.furnishing !== f.furnishing) return false;
  if (f.locality && p.locality?.slug !== f.locality) return false;
  if (f.bhk !== null) {
    const beds = p.bedrooms ?? 0;
    if (f.bhk >= 5 ? beds < 5 : beds !== f.bhk) return false;
  }
  if (f.minPrice !== null || f.maxPrice !== null) {
    const price = priceOf(p);
    // "Price on request" cannot be checked against a budget, so it does not count as a match.
    if (price === null) return false;
    if (f.minPrice !== null && price < f.minPrice) return false;
    if (f.maxPrice !== null && price > f.maxPrice) return false;
  }
  return true;
}

export function formatBudget(value: number, purpose: DiscoveryPurpose): string {
  return purpose === 'rent' ? `${formatPriceShort(value)}/mo` : formatPriceShort(value);
}

const typeLabel = (t: string) => PROPERTY_TYPES.find((x) => x.value === t)?.label ?? t;
const furnishingLabel = (v: string) => FURNISHING_TYPES.find((x) => x.value === v)?.label ?? v;

/** Plain reasons a listing matches the visitor's choices, from its public fields only. */
export function matchReasons(p: PublicProperty, f: DiscoveryFilters): string[] {
  const reasons: string[] = [];
  const price = priceOf(p);
  if (price !== null && (f.minPrice !== null || f.maxPrice !== null)) {
    const purpose = p.listing_purpose;
    if (f.minPrice !== null && f.maxPrice !== null) reasons.push(`Within your budget of ${formatBudget(f.minPrice, purpose)} – ${formatBudget(f.maxPrice, purpose)}`);
    else if (f.maxPrice !== null) reasons.push(`Within your budget of up to ${formatBudget(f.maxPrice, purpose)}`);
    else if (f.minPrice !== null) reasons.push(`Above your minimum of ${formatBudget(f.minPrice, purpose)}`);
  }
  if (f.bhk !== null && p.bedrooms) reasons.push(`${p.bedrooms} BHK, as you asked`);
  if (f.type) reasons.push(`${typeLabel(p.property_type)}, the type you chose`);
  if (f.locality && p.locality) reasons.push(`In ${p.locality.name}, your preferred area`);
  if (f.furnishing && p.furnishing) reasons.push(furnishingLabel(p.furnishing));
  if (f.purpose !== 'all') reasons.push(p.listing_purpose === 'rent' ? 'Available to rent' : 'Available to buy');
  return reasons;
}

/** Query parameters for the public listings API (and the site's search pages). */
export function filtersToParams(f: DiscoveryFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (f.purpose !== 'all') params.set('purpose', f.purpose);
  if (f.locality) params.set('locality', f.locality);
  if (f.type) params.set('type', f.type);
  if (f.bhk !== null) params.set('bhk', String(f.bhk));
  if (f.minPrice !== null) params.set('min_price', String(f.minPrice));
  if (f.maxPrice !== null) params.set('max_price', String(f.maxPrice));
  if (f.furnishing) params.set('furnishing', f.furnishing);
  return params;
}

/** Short type names for map labels. */
const SHORT_TYPE: Record<string, string> = {
  apartment: 'Apartment',
  independent_house: 'House',
  villa: 'Villa',
  plot: 'Plot',
  commercial: 'Shop',
};

/** "2 BHK · ₹44 L", "Shop · ₹2.3 Cr", "Plot · Price on request". */
export function listingLabel(p: PublicProperty): string {
  const price = priceOf(p);
  const amount = price === null ? 'Price on request' : p.listing_purpose === 'rent' ? `${formatPriceShort(price)}/mo` : formatPriceShort(price);
  const config = p.bedrooms && p.property_type !== 'plot' && p.property_type !== 'commercial' ? `${p.bedrooms} BHK` : SHORT_TYPE[p.property_type] ?? typeLabel(p.property_type);
  return `${config} · ${amount}`;
}

const AMOUNT = /(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k|thousand)?\b/;

function amountToRupees(value: number, unit: string | undefined): number {
  switch (unit) {
    case 'cr':
    case 'crore':
    case 'crores':
      return Math.round(value * 1_00_00_000);
    case 'l':
    case 'lac':
    case 'lacs':
    case 'lakh':
    case 'lakhs':
      return Math.round(value * 1_00_000);
    case 'k':
    case 'thousand':
      return Math.round(value * 1_000);
    default:
      // A bare number: lakhs for small values ("under 50"), rupees for large ones.
      return value < 1000 ? Math.round(value * 1_00_000) : Math.round(value);
  }
}

/**
 * Reads a short search such as "2 bhk in bopal under 50 lakh", "villa for rent" or
 * "3bhk 60l-90l". Only words it understands become filters; nothing is guessed.
 */
export function parseDiscoveryQuery(text: string, localities: readonly { slug: string; name: string }[]): Partial<DiscoveryFilters> {
  const q = ` ${text.toLowerCase().replace(/[₹,]/g, ' ').replace(/\s+/g, ' ')} `;
  const out: Partial<DiscoveryFilters> = {};

  if (/\b(rent|rental|lease)\b/.test(q)) out.purpose = 'rent';
  else if (/\b(buy|sale|purchase)\b/.test(q)) out.purpose = 'sale';

  const bhk = q.match(/\b([1-9])\s*-?\s*(?:bhk|bed|beds|bedroom|bedrooms|rk)\b/);
  if (bhk) out.bhk = Math.min(5, Number(bhk[1]));

  if (/\b(villa|villas)\b/.test(q)) out.type = 'villa';
  else if (/\b(plot|plots|land)\b/.test(q)) out.type = 'plot';
  else if (/\b(shop|shops|commercial|office)\b/.test(q)) out.type = 'commercial';
  else if (/\b(bungalow|house|houses|independent)\b/.test(q)) out.type = 'independent_house';
  else if (/\b(flat|flats|apartment|apartments)\b/.test(q)) out.type = 'apartment';

  if (/\b(fully furnished|furnished)\b/.test(q) && !/\b(semi|un)\s*-?\s*furnished\b/.test(q)) out.furnishing = 'fully_furnished';
  if (/\bsemi\s*-?\s*furnished\b/.test(q)) out.furnishing = 'semi_furnished';
  if (/\bunfurnished\b/.test(q)) out.furnishing = 'unfurnished';

  // Longest names first, so "south bopal" wins over "bopal".
  const byLength = [...localities].sort((a, b) => b.name.length - a.name.length);
  for (const l of byLength) {
    const name = l.name.toLowerCase();
    const slugWords = l.slug.replace(/-/g, ' ');
    if (q.includes(` ${name} `) || q.includes(` ${slugWords} `) || q.includes(` ${name}`)) {
      out.locality = l.slug;
      break;
    }
  }

  const range = q.match(new RegExp(`${AMOUNT.source}\\s*(?:-|to)\\s*${AMOUNT.source}`));
  const under = q.match(new RegExp(`\\b(?:under|below|upto|up to|within|max|less than)\\s*${AMOUNT.source}`));
  const above = q.match(new RegExp(`\\b(?:above|over|from|min|more than)\\s*${AMOUNT.source}`));
  if (range) {
    const unitB = range[4];
    out.minPrice = amountToRupees(Number(range[1]), range[2] ?? unitB);
    out.maxPrice = amountToRupees(Number(range[3]), unitB ?? range[2]);
  } else {
    if (under) out.maxPrice = amountToRupees(Number(under[1]), under[2]);
    if (above) out.minPrice = amountToRupees(Number(above[1]), above[2]);
  }
  if (out.purpose === 'rent') {
    // Rents are monthly rupees: "under 20k" or "under 20000", never lakhs for bare small numbers.
    if (under && !under[2] && Number(under[1]) < 1000) out.maxPrice = Number(under[1]) * 1000;
    if (above && !above[2] && Number(above[1]) < 1000) out.minPrice = Number(above[1]) * 1000;
  }
  return out;
}

/** Quick filter chips: each one sets real filters, nothing else. */
export const QUICK_FILTERS = [
  { id: 'buy', label: 'Buy', apply: (f: DiscoveryFilters): DiscoveryFilters => ({ ...f, purpose: f.purpose === 'sale' ? 'all' : 'sale', minPrice: null, maxPrice: null }), active: (f: DiscoveryFilters) => f.purpose === 'sale' },
  { id: 'rent', label: 'Rent', apply: (f: DiscoveryFilters): DiscoveryFilters => ({ ...f, purpose: f.purpose === 'rent' ? 'all' : 'rent', minPrice: null, maxPrice: null }), active: (f: DiscoveryFilters) => f.purpose === 'rent' },
  { id: '1bhk', label: '1 BHK', apply: (f: DiscoveryFilters): DiscoveryFilters => ({ ...f, bhk: f.bhk === 1 ? null : 1 }), active: (f: DiscoveryFilters) => f.bhk === 1 },
  { id: '2bhk', label: '2 BHK', apply: (f: DiscoveryFilters): DiscoveryFilters => ({ ...f, bhk: f.bhk === 2 ? null : 2 }), active: (f: DiscoveryFilters) => f.bhk === 2 },
  { id: '3bhk', label: '3 BHK', apply: (f: DiscoveryFilters): DiscoveryFilters => ({ ...f, bhk: f.bhk === 3 ? null : 3 }), active: (f: DiscoveryFilters) => f.bhk === 3 },
  {
    id: 'under50',
    label: 'Under ₹50 L',
    apply: (f: DiscoveryFilters): DiscoveryFilters =>
      f.purpose !== 'rent' && f.maxPrice === 50_00_000 ? { ...f, maxPrice: null } : { ...f, purpose: 'sale', minPrice: null, maxPrice: 50_00_000 },
    active: (f: DiscoveryFilters) => f.purpose === 'sale' && f.maxPrice === 50_00_000 && f.minPrice === null,
  },
] as const;

/** A short human summary of the active filters, e.g. "2 BHK · Buy · up to ₹50 L · Bopal". */
export function describeFilters(f: DiscoveryFilters, localities: readonly { slug: string; name: string }[] = []): string {
  const parts: string[] = [];
  if (f.bhk !== null) parts.push(f.bhk >= 5 ? '5+ BHK' : `${f.bhk} BHK`);
  if (f.type) parts.push(typeLabel(f.type));
  if (f.purpose !== 'all') parts.push(f.purpose === 'rent' ? 'Rent' : 'Buy');
  if (f.minPrice !== null && f.maxPrice !== null) parts.push(`${formatBudget(f.minPrice, f.purpose)} – ${formatBudget(f.maxPrice, f.purpose)}`);
  else if (f.maxPrice !== null) parts.push(`up to ${formatBudget(f.maxPrice, f.purpose)}`);
  else if (f.minPrice !== null) parts.push(`from ${formatBudget(f.minPrice, f.purpose)}`);
  if (f.furnishing) parts.push(furnishingLabel(f.furnishing));
  if (f.locality) parts.push(localities.find((l) => l.slug === f.locality)?.name ?? f.locality);
  return parts.join(' · ');
}
