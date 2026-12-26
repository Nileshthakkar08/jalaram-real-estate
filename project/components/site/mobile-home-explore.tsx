'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { MobileHomeSearch, type HomeSearchFilters } from '@/components/site/mobile-home-search';
import { PropertyCard } from '@/components/site/property-card';
import { api, errorMessage } from '@/lib/api';
import type { Locality, Paginated, PublicProperty } from '@/lib/types';

type Purpose = 'all' | 'sale' | 'rent';

export function MobileHomeExplore({
  initial,
  initialQuery,
  localities,
}: {
  initial: Paginated<PublicProperty> | null;
  initialQuery: string;
  localities: Locality[];
}) {
  const [purpose, setPurpose] = useState<Purpose>('all');
  const [filters, setFilters] = useState('');
  const [items, setItems] = useState(initial?.data ?? []);
  const [page, setPage] = useState(initial?.meta.current_page ?? 1);
  const [lastPage, setLastPage] = useState(initial?.meta.last_page ?? 1);
  const [total, setTotal] = useState(initial?.meta.total ?? initial?.data.length ?? 0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sentinelRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const busy = useRef(false);
  const stickyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);

  /** After a filter change from deep in the list, bring the new results' top up under the pinned bar. */
  const revealResults = useCallback(() => {
    const bar = stickyRef.current?.getBoundingClientRect();
    const heading = headingRef.current?.getBoundingClientRect();
    if (!bar || !heading || heading.top >= bar.bottom) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: window.scrollY + heading.top - bar.bottom, behavior: reduce ? 'auto' : 'smooth' });
  }, []);

  const queryFor = useCallback((pageNumber: number, filterString = '') => {
    const params = new URLSearchParams(filterString || initialQuery);
    params.set('sort', 'newest');
    params.set('per_page', '12');
    params.set('page', String(pageNumber));
    return params.toString();
  }, [initialQuery]);

  const applyFilters = useCallback(async (next: HomeSearchFilters) => {
    const nextPurpose = next.purpose;
    const params = new URLSearchParams();
    if (next.locality) params.set('locality', next.locality);
    if (next.type) params.set('type', next.type);
    if (next.bhk) params.set('bhk', next.bhk);
    if (next.minimum) params.set('min_price', next.minimum);
    if (next.maximum) params.set('max_price', next.maximum);
    if (next.keyword.trim()) params.set('q', next.keyword.trim());
    if (nextPurpose !== 'all') params.set('purpose', nextPurpose);

    const filterString = params.toString();
    revealResults();
    setPurpose(nextPurpose);
    setFilters(filterString);
    setItems([]);
    setPage(1);
    setLastPage(1);
    setLoading(true);
    setError('');
    busy.current = true;
    const requestId = ++sequence.current;
    try {
      const result = await api.get<Paginated<PublicProperty>>(`/properties?${queryFor(1, filterString)}`);
      if (requestId !== sequence.current) return;
      setItems(result.data);
      setPage(result.meta.current_page);
      setLastPage(result.meta.last_page);
      setTotal(result.meta.total);
    } catch (cause) {
      if (requestId === sequence.current) setError(errorMessage(cause));
    } finally {
      if (requestId === sequence.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [queryFor, revealResults]);

  useEffect(() => {
    if (!initial) {
      void applyFilters({ purpose: 'all', locality: '', type: '', bhk: '', minimum: '', maximum: '', keyword: '' });
    }
  }, [applyFilters, initial]);

  const changePurpose = (nextPurpose: Purpose) => {
    const params = new URLSearchParams(filters);
    applyFilters({
      purpose: nextPurpose,
      locality: params.get('locality') ?? '',
      type: params.get('type') ?? '',
      bhk: params.get('bhk') ?? '',
      minimum: params.get('min_price') ?? '',
      maximum: params.get('max_price') ?? '',
      keyword: params.get('q') ?? '',
    });
  };

  const loadNextPage = useCallback(async () => {
    if (busy.current || loading || page >= lastPage) return;
    busy.current = true;
    setLoading(true);
    setError('');
    const requestId = ++sequence.current;
    try {
      const result = await api.get<Paginated<PublicProperty>>(`/properties?${queryFor(page + 1, filters)}`);
      if (requestId !== sequence.current) return;
      setItems((current) => {
        const known = new Set(current.map((property) => property.id));
        return [...current, ...result.data.filter((property) => !known.has(property.id))];
      });
      setPage(result.meta.current_page);
      setLastPage(result.meta.last_page);
      setTotal(result.meta.total);
    } catch (cause) {
      if (requestId === sequence.current) setError(errorMessage(cause));
    } finally {
      if (requestId === sequence.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [filters, lastPage, loading, page, queryFor]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || page >= lastPage || error) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadNextPage();
    }, { rootMargin: '500px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [error, items.length, lastPage, loadNextPage, page]);

  return (
    <>
      <section className="mobile-home-explore" aria-label="Explore available homes">
        <div className="mobile-home-explore-inner">
          <p className="mobile-explore-eyebrow">AAPNU HOMES · AHMEDABAD</p>
          <h1>Search homes.</h1>
          <p className="mobile-explore-subtitle">Find a place that feels right.</p>
          {/* Search and purpose chips stay pinned under the header while the homes scroll. */}
          <div ref={stickyRef} className="mobile-explore-sticky">
          <MobileHomeSearch localities={localities} purpose={purpose} onSearch={applyFilters} />
          <div className="mobile-explore-filter-group" aria-label="Browse by listing purpose">
            <span>EXPLORE</span>
            <nav>
              {([['all', 'All homes'], ['sale', 'For sale'], ['rent', 'For rent']] as const).map(([value, label]) => (
                <button key={value} type="button" className={purpose === value ? 'is-selected' : ''} onClick={() => changePurpose(value)}>{label}</button>
              ))}
              <Link href="/services">Owner services</Link>
            </nav>
          </div>
          </div>
          <div ref={headingRef} className="mobile-explore-results-heading">
            <h2>{loading && !items.length ? 'Finding homes…' : `${total} homes to explore`}</h2>
            <Link href="/properties">Full search</Link>
          </div>
          {error && <div className="mobile-explore-error" role="alert"><p>{error}</p><button type="button" onClick={() => {
            if (items.length) return void loadNextPage();
            const params = new URLSearchParams(filters);
            return void applyFilters({ purpose, locality: params.get('locality') ?? '', type: params.get('type') ?? '', bhk: params.get('bhk') ?? '', minimum: params.get('min_price') ?? '', maximum: params.get('max_price') ?? '', keyword: params.get('q') ?? '' });
          }}>Try again</button></div>}
          {items.length ? (
            <div className="listing-results-grid">
              {items.map((property) => <PropertyCard key={property.id} property={property} className="listing-property-card" />)}
            </div>
          ) : !loading ? (
            <div className="mobile-explore-empty"><p>No homes match those filters.</p><button type="button" onClick={() => void applyFilters({ purpose: 'all', locality: '', type: '', bhk: '', minimum: '', maximum: '', keyword: '' })}>Clear filters</button></div>
          ) : null}
          <div ref={sentinelRef} className="mobile-home-feed-sentinel" aria-hidden="true" />
          {loading && items.length > 0 && <p className="mobile-home-feed-status" role="status"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading more homes…</p>}
          {items.length > 0 && page >= lastPage && <p className="mobile-home-feed-end">You’re all caught up on available homes.</p>}
        </div>
      </section>

    </>
  );
}
