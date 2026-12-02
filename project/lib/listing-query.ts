/** Builds the public search API query for server-rendered and client-side listing pages. */
export const LISTING_PAGE_SIZE = 12;

export type ListingScope = 'all' | 'sale' | 'rent';

type ParamSource = { get(key: string): string | null };

/** Filters that come from clean search URLs or area pages rather than query parameters. */
export interface FixedFilters {
  locality?: string;
  bhk?: string;
  type?: string;
}

const SORT_OPTIONS = new Set(['newest', 'price_asc', 'price_desc', 'area_desc']);
const FILTER_KEYS = ['locality', 'bhk', 'type', 'min_price', 'max_price', 'furnishing', 'q', 'featured'] as const;

/**
 * Create one normalized API query string. `all` intentionally omits purpose so the Laravel API
 * returns both sale and rental listings, even if a stale `purpose` query parameter is present.
 */
export function listingApiQuery(scope: ListingScope, params: ParamSource, fixed: FixedFilters = {}): string {
  const query = new URLSearchParams();
  if (scope !== 'all') query.set('purpose', scope);

  const requestedSort = params.get('sort') ?? '';
  query.set('sort', SORT_OPTIONS.has(requestedSort) ? requestedSort : 'newest');

  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  query.set('page', String(page));
  query.set('per_page', String(LISTING_PAGE_SIZE));

  for (const key of FILTER_KEYS) {
    const fixedValue = key === 'locality' || key === 'bhk' || key === 'type' ? fixed[key] : undefined;
    const value = fixedValue ?? params.get(key);
    if (value !== null && value !== undefined && value.trim() !== '') query.set(key, value.trim());
  }

  return query.toString();
}

/** Adapts Next.js page `searchParams` to the same get() interface as URLSearchParams. */
export function searchParamsSource(searchParams: Record<string, string | string[] | undefined>): ParamSource {
  return {
    get: (key) => {
      const value = searchParams[key];
      return Array.isArray(value) ? value[0] ?? null : value ?? null;
    },
  };
}
