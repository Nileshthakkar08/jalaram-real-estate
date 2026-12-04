'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { PropertyCard } from '@/components/site/property-card';
import { Pager } from '@/components/shared/pager';
import { Search, SlidersHorizontal, X, AlertTriangle, RefreshCw, ChevronRight, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { api, errorMessage } from '@/lib/api';
import type { Locality, Paginated, PublicProperty } from '@/lib/types';
import { PROPERTY_TYPES, FURNISHING_TYPES, formatPriceShort } from '@/lib/format';
import { listingApiQuery, type ListingScope } from '@/lib/listing-query';
import { listingHeading, listingPath, type PathFilters } from '@/lib/listing-path';
import { Checkbox } from '@/components/ui/checkbox';

interface ListingBrowserProps {
  /** `all` = sale and rent together (/properties); filters then stay ?query parameters. */
  listingType: ListingScope;
  title: string;
  subtitle: string;
  /** Fix the locality (area landing pages). */
  fixedLocality?: string;
  localities?: Locality[];
  /** Server-rendered first page, so listings are in the HTML crawlers receive. */
  initial?: { query: string; result: Paginated<PublicProperty> | null };
  /** Use h2 when the page already has its own h1 (area pages). */
  titleAs?: 'h1' | 'h2';
  /** Area / BHK / type taken from a clean search URL (/3-bhk-flats-for-rent-in-shilaj-ahmedabad). */
  pathFilters?: PathFilters;
  /** Keep every result on the active feature promotion page. */
  fixedFeatured?: boolean;
}

/** These filters live in the URL path; everything else stays a ?query parameter. */
const PATH_KEYS = ['locality', 'bhk', 'type'];

function isListingPurpose(value: string | undefined): value is 'sale' | 'rent' {
  return value === 'sale' || value === 'rent';
}

export function ListingBrowser({ listingType, title, subtitle, fixedLocality, localities: initialLocalities, initial, titleAs = 'h1', pathFilters, fixedFeatured = false }: ListingBrowserProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [result, setResult] = useState<Paginated<PublicProperty> | null>(initial?.result ?? null);
  const [localities, setLocalities] = useState<Locality[]>(initialLocalities ?? []);
  const [loading, setLoading] = useState(!initial?.result);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const locality = fixedLocality ?? pathFilters?.locality ?? searchParams.get('locality') ?? '';
  const propertyType = pathFilters?.type ?? searchParams.get('type') ?? '';
  const bhk = pathFilters?.bhk ?? searchParams.get('bhk') ?? '';
  const minPrice = searchParams.get('min_price') ?? '';
  const maxPrice = searchParams.get('max_price') ?? '';
  const furnishing = searchParams.get('furnishing') ?? '';
  const featuredOnly = fixedFeatured || searchParams.get('featured') === '1';
  const q = searchParams.get('q') ?? '';
  const requestedSort = searchParams.get('sort') ?? 'newest';
  const sort = ['newest', 'price_asc', 'price_desc', 'area_desc'].includes(requestedSort) ? requestedSort : 'newest';
  const sortSelection = searchParams.get('sort') ? sort : 'recommended';
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Local state for free-text inputs so typing doesn't navigate on every keystroke.
  const [draft, setDraft] = useState({ min_price: minPrice, max_price: maxPrice, q });
  useEffect(() => setDraft({ min_price: minPrice, max_price: maxPrice, q }), [minPrice, maxPrice, q]);

  useEffect(() => {
    if (initialLocalities?.length) return;
    api.get<{ data: Locality[] }>('/localities').then((r) => setLocalities(r.data)).catch(() => setLocalities([]));
  }, [initialLocalities]);

  const fixedLocalityValue = fixedLocality ?? pathFilters?.locality;
  const fixedBhk = pathFilters?.bhk;
  const fixedType = pathFilters?.type;
  const query = useMemo(
    () => {
      const params = new URLSearchParams(searchParams.toString());
      if (fixedFeatured) params.set('featured', '1');
      return listingApiQuery(listingType, params, { locality: fixedLocalityValue, bhk: fixedBhk, type: fixedType });
    },
    [listingType, searchParams, fixedLocalityValue, fixedBhk, fixedType, fixedFeatured]
  );
  // Skip the first browser fetch when the server already rendered this exact query.
  const skipFetch = useRef(!!initial?.result && initial.query === query);

  useEffect(() => {
    if (skipFetch.current) {
      skipFetch.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.get<Paginated<PublicProperty>>(`/properties?${query}`)
      .then((res) => { if (!cancelled) setResult(res); })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query, reloadKey]);

  const updateFilters = (changes: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (listingType === 'all' || !PATH_KEYS.includes(key)) value ? params.set(key, value) : params.delete(key);
    });
    if (!('page' in changes)) params.delete('page');

    // Area / BHK / type changes go to the matching clean search URL. On /properties, choosing
    // Buy or Rent moves to that purpose's URL with the same filters.
    let path = pathname;
    const changedPurpose = changes.purpose;
    const purpose = listingType === 'all'
      ? (isListingPurpose(changedPurpose) ? changedPurpose : undefined)
      : listingType;
    if (purpose && (listingType === 'all' || PATH_KEYS.some((key) => key in changes))) {
      const pick = (key: string, current: string) => ((key in changes ? changes[key] : current) || undefined);
      path = listingPath(purpose, {
        locality: fixedLocality ?? pick('locality', locality),
        bhk: pick('bhk', bhk),
        type: pick('type', propertyType),
      });
      ['locality', 'bhk', 'type', 'purpose'].forEach((key) => params.delete(key));
    }

    const s = params.toString();
    router.push(s ? `${path}?${s}` : path, { scroll: 'page' in changes });
  };
  const updateFilter = (key: string, value: string) => updateFilters({ [key]: value });

  const applyDraft = () => updateFilters({ min_price: draft.min_price, max_price: draft.max_price, q: draft.q.trim() });

  const clearFilters = () => {
    if (fixedFeatured) {
      router.push('/featured');
      return;
    }
    // Area pages keep their area; search pages go back to /buy or /rent.
    router.push(fixedLocality ? pathname : listingType === 'all' ? '/properties' : listingPath(listingType, {}));
  };

  const hasFilters = !!((!fixedLocality && locality) || propertyType || bhk || minPrice || maxPrice || furnishing || featuredOnly || q);
  const count = result?.meta.total ?? 0;
  const activeFilters = [
    !fixedLocality && locality ? {
      label: `Locality: ${localities.find((item) => item.slug === locality)?.name ?? locality}`,
      clear: () => updateFilter('locality', ''),
    } : null,
    propertyType ? {
      label: `Type: ${PROPERTY_TYPES.find((item) => item.value === propertyType)?.label ?? propertyType}`,
      clear: () => updateFilter('type', ''),
    } : null,
    bhk ? { label: `${Number(bhk) >= 5 ? '5+' : bhk} BHK`, clear: () => updateFilter('bhk', '') } : null,
    minPrice || maxPrice ? {
      label: `Budget: ${minPrice ? formatPriceShort(minPrice) : 'Any'} – ${maxPrice ? formatPriceShort(maxPrice) : 'Any'}`,
      clear: () => updateFilters({ min_price: '', max_price: '' }),
    } : null,
    furnishing ? {
      label: FURNISHING_TYPES.find((item) => item.value === furnishing)?.label ?? furnishing,
      clear: () => updateFilter('furnishing', ''),
    } : null,
    featuredOnly && !fixedFeatured ? { label: 'Featured only', clear: () => updateFilter('featured', '') } : null,
    q ? { label: `Search: ${q}`, clear: () => updateFilter('q', '') } : null,
  ].filter((filter): filter is { label: string; clear: () => void } => filter !== null);
  const activeFilterCount = activeFilters.length;

  const localityName = localities.find((item) => item.slug === locality)?.name;
  const pageTitle = titleAs === 'h2'
    ? title
    : listingType === 'all'
      ? (locality ? `Properties in ${localityName ?? locality}, Ahmedabad` : title)
      : (locality || bhk || propertyType
        ? listingHeading(listingType, { locality, bhk, type: propertyType }, localityName)
        : title);

  const FilterContent = ({ prefix }: { prefix: string }) => (
    <form
      className="listing-filter-form"
      onSubmit={(e) => {
        e.preventDefault();
        applyDraft();
        setFilterSheetOpen(false);
      }}
    >
      <div className="listing-filter-main">
        {listingType === 'all' && <div className="listing-control listing-control-purpose">
          <Label htmlFor={`${prefix}-purpose`}>Purpose</Label>
          <Select value="all" onValueChange={(v) => v !== 'all' && updateFilter('purpose', v)}>
            <SelectTrigger id={`${prefix}-purpose`} aria-label="Buy or rent"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Buy or Rent</SelectItem>
              <SelectItem value="sale">Buy</SelectItem>
              <SelectItem value="rent">Rent</SelectItem>
            </SelectContent>
          </Select>
        </div>}

        {!fixedLocality && <div className="listing-control listing-control-locality">
          <Label htmlFor={`${prefix}-locality`}>Locality</Label>
          <Select value={locality || 'all'} onValueChange={(v) => updateFilter('locality', v === 'all' ? '' : v)}>
            <SelectTrigger id={`${prefix}-locality`} aria-label="Locality"><SelectValue placeholder="Any locality" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any locality</SelectItem>
              {localities.map((item) => <SelectItem key={item.id} value={item.slug}>{item.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>}

        <div className="listing-control listing-control-type">
          <Label htmlFor={`${prefix}-type`}>Property Type</Label>
          <Select value={propertyType || 'all'} onValueChange={(v) => updateFilter('type', v === 'all' ? '' : v)}>
            <SelectTrigger id={`${prefix}-type`} aria-label="Property type"><SelectValue placeholder="Any type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any type</SelectItem>
              {PROPERTY_TYPES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="listing-control listing-control-bhk">
          <Label htmlFor={`${prefix}-bhk`}>BHK</Label>
          <Select value={bhk || 'all'} onValueChange={(v) => updateFilter('bhk', v === 'all' ? '' : v)}>
            <SelectTrigger id={`${prefix}-bhk`} aria-label="Bedrooms"><SelectValue placeholder="Any BHK" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any BHK</SelectItem>
              {[1, 2, 3, 4].map((n) => <SelectItem key={n} value={String(n)}>{n} BHK</SelectItem>)}
              <SelectItem value="5">5+ BHK</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="listing-control listing-control-min">
          <Label htmlFor={`${prefix}-min`}>Min {listingType === 'rent' ? 'Rent' : 'Budget'} (₹)</Label>
          <Input id={`${prefix}-min`} type="number" min={0} inputMode="numeric" placeholder="No minimum" value={draft.min_price}
            onChange={(e) => setDraft({ ...draft, min_price: e.target.value })} />
        </div>
        <div className="listing-control listing-control-max">
          <Label htmlFor={`${prefix}-max`}>Max {listingType === 'rent' ? 'Rent' : 'Budget'} (₹)</Label>
          <Input id={`${prefix}-max`} type="number" min={0} inputMode="numeric" placeholder="No maximum" value={draft.max_price}
            onChange={(e) => setDraft({ ...draft, max_price: e.target.value })} />
        </div>

        <details className="listing-more-filters">
          <summary><SlidersHorizontal className="h-4 w-4" /> More Filters</summary>
          <div className="listing-advanced-panel">
            <div className="listing-control">
              <Label htmlFor={`${prefix}-keyword`}>Keyword</Label>
              <Input id={`${prefix}-keyword`} placeholder="Area, landmark or reference" value={draft.q}
                onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
            </div>
            <div className="listing-control">
              <Label htmlFor={`${prefix}-furnishing`}>Furnishing</Label>
              <Select value={furnishing || 'all'} onValueChange={(v) => updateFilter('furnishing', v === 'all' ? '' : v)}>
                <SelectTrigger id={`${prefix}-furnishing`} aria-label="Furnishing"><SelectValue placeholder="Any furnishing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any furnishing</SelectItem>
                  {FURNISHING_TYPES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {!fixedFeatured && <label className="listing-featured-toggle">
              <Checkbox checked={featuredOnly} onCheckedChange={(checked) => updateFilter('featured', checked ? '1' : '')} />
              <span>Featured properties only</span>
            </label>}
            {(draft.min_price || draft.max_price) && <p className="listing-budget-hint">
              {draft.min_price ? formatPriceShort(draft.min_price) : 'Any'} – {draft.max_price ? formatPriceShort(draft.max_price) : 'Any'}
              {listingType === 'rent' ? ' per month' : ''}
            </p>}
          </div>
        </details>

        <Button type="submit" className="listing-search-button"><Search aria-hidden="true" className="h-4 w-4" /> Search</Button>
      </div>
      {hasFilters && <Button type="button" variant="ghost" onClick={() => { clearFilters(); setFilterSheetOpen(false); }} className="listing-inline-clear">
        <X className="h-4 w-4" /> Clear filters
      </Button>}
    </form>
  );

  return (
    <div className={`listing-experience container-mw container-px py-8 sm:py-10 lg:py-12${fixedFeatured ? ' featured-listing-experience' : ''}`}>
      {titleAs === 'h1' && !fixedFeatured && <nav aria-label="Breadcrumb" className="listing-breadcrumbs">
        <Link href="/">Home</Link>
        <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
        <span aria-current="page">{listingType === 'all' ? 'All Properties' : listingType === 'sale' ? 'Buy Properties' : 'Rent Properties'}</span>
      </nav>}
      {fixedFeatured ? <h1 className="sr-only">Featured properties in Ahmedabad</h1> : <div className="listing-page-heading">
        {titleAs === 'h1' ? (
          <h1 className="listing-page-title">{pageTitle}</h1>
        ) : (
          <h2 className="listing-page-title">{pageTitle}</h2>
        )}
        <p className="mt-2 text-muted-foreground">{subtitle}</p>
      </div>}

      <section className="listing-search-surface" aria-label="Search properties">
        <div className="listing-desktop-filters">
          {FilterContent({ prefix: 'desktop' })}
        </div>
        <div className="listing-mobile-tools">
          <form className="listing-mobile-search" role="search" onSubmit={(event) => { event.preventDefault(); updateFilter('q', draft.q.trim()); }}>
            <Search aria-hidden="true" className="h-4 w-4" />
            <Input aria-label="Search neighborhood, address, or building" placeholder="Neighborhood, address, or building" value={draft.q} onChange={(event) => setDraft({ ...draft, q: event.target.value })} />
          </form>
          <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="listing-mobile-filter-trigger" aria-label={`Open property filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}>
                <SlidersHorizontal className="h-5 w-5" />
                {activeFilterCount > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">{activeFilterCount}</span>}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="listing-filter-sheet max-h-[88dvh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Search and filter properties</SheetTitle>
              </SheetHeader>
              <div className="mt-5">
                {FilterContent({ prefix: 'mobile' })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </section>

      <div className="listing-mobile-chip-row lg:hidden" aria-label="Quick property filters">
        <button type="button" className="listing-quick-chip listing-quick-chip-primary" onClick={() => setFilterSheetOpen(true)}><SlidersHorizontal className="h-4 w-4" /> Filters{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}</button>
        <button type="button" className="listing-quick-chip" onClick={() => setFilterSheetOpen(true)}>Budget</button>
        {!fixedLocality && <button type="button" className="listing-quick-chip" onClick={() => setFilterSheetOpen(true)}>Locality</button>}
        {[1, 2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={bhk === String(n)} className={`listing-quick-chip ${bhk === String(n) ? 'is-selected' : ''}`} onClick={() => updateFilter('bhk', bhk === String(n) ? '' : String(n))}>{n}+ BHK</button>)}
        {PROPERTY_TYPES.slice(0, 4).map((item) => <button key={item.value} type="button" aria-pressed={propertyType === item.value} className={`listing-quick-chip ${propertyType === item.value ? 'is-selected' : ''}`} onClick={() => updateFilter('type', propertyType === item.value ? '' : item.value)}>{item.label}</button>)}
      </div>

      <section className="listing-results-section" aria-label="Property results">
        <div className="listing-results-toolbar">
          <div>
            <span className="listing-results-label">Available properties</span>
            {activeFilterCount > 0 && <span className="listing-applied-count">{activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'} applied</span>}
            <span className="listing-results-count" aria-live="polite">
              {loading ? 'Searching…' : `${count.toLocaleString('en-IN')} ${count === 1 ? 'property' : 'properties'} found`}
            </span>
          </div>
          <div className="listing-sort-control">
            <span>Sort by</span>
            <Select value={sortSelection} onValueChange={(value) => updateFilter('sort', value === 'recommended' ? '' : value)}>
            <SelectTrigger className="listing-sort-select" aria-label="Sort properties"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="recommended">Recommended</SelectItem>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="price_asc">Price: Low to High</SelectItem>
                <SelectItem value="price_desc">Price: High to Low</SelectItem>
                <SelectItem value="area_desc">Largest Area</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {activeFilters.length > 0 && <div className="listing-active-filters" aria-label="Active filters">
          {activeFilters.map((filter) => <button key={filter.label} type="button" onClick={filter.clear} className="listing-filter-chip">
            {filter.label}<X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>)}
          <button type="button" onClick={clearFilters} className="listing-clear-link">Clear all</button>
        </div>}

        {loading ? (
          <div className="listing-results-grid grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" role="status" aria-label="Loading properties" aria-busy="true">
            {Array.from({ length: 8 }, (_, index) => <article key={index} className="listing-card-skeleton overflow-hidden rounded-xl border border-border bg-card">
              <div className="aspect-[4/3] animate-pulse bg-[#e8ece7] motion-reduce:animate-none" />
              <div className="space-y-3 p-4 sm:p-[18px]">
                <div className="h-6 w-2/5 animate-pulse rounded bg-[#e8ece7] motion-reduce:animate-none" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-[#eef0eb] motion-reduce:animate-none" />
                <div className="h-4 w-3/5 animate-pulse rounded bg-[#eef0eb] motion-reduce:animate-none" />
                <div className="mt-5 h-10 animate-pulse rounded bg-[#eef0eb] motion-reduce:animate-none" />
                <div className="h-12 animate-pulse rounded bg-[#e8ece7] motion-reduce:animate-none" />
              </div>
            </article>)}
          </div>
        ) : error ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center border border-dashed border-destructive/40 bg-card p-6 text-center" role="alert">
            <AlertTriangle className="h-10 w-10 text-destructive/70" />
            <h3 className="mt-4 font-serif text-lg font-semibold">We couldn&apos;t load properties</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">Property listings are temporarily unavailable. Please try again in a moment.</p>
            <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)} className="mt-4 gap-2">
              <RefreshCw className="h-4 w-4" /> Try again
            </Button>
          </div>
        ) : !result || result.data.length === 0 ? (
          <div className="listing-empty-state">
            <div className="listing-empty-icon"><Search aria-hidden="true" className="h-7 w-7" /></div>
            <h3>No properties found</h3>
            <p>Try another locality or remove a filter. If you still need help, our team can search with you.</p>
            <Button asChild className="listing-empty-cta"><Link href="/requirement">Share Your Requirement <ArrowRight className="h-4 w-4" /></Link></Button>
            {hasFilters && <button type="button" onClick={clearFilters} className="listing-clear-link">Clear all filters</button>}
          </div>
        ) : (
          <>
            <div className="listing-results-grid grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {result.data.map((property) => <PropertyCard key={property.id} property={property} className="listing-property-card" />)}
            </div>
            <Pager
              className="mt-8"
              page={result.meta.current_page}
              lastPage={result.meta.last_page}
              onChange={(page) => updateFilter('page', page === 1 ? '' : String(page))}
            />
          </>
        )}
      </section>
    </div>
  );
}
