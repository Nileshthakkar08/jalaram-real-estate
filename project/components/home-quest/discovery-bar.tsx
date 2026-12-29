'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { FURNISHING_TYPES, PROPERTY_TYPES } from '@/lib/format';
import type { FurnishingStatus, PropertyType } from '@/lib/types';
import { SearchableSelect } from '@/components/shared/searchable-select';
import {
  EMPTY_FILTERS,
  QUICK_FILTERS,
  budgetRange,
  describeFilters,
  filtersToParams,
  formatBudget,
  isFiltering,
  parseDiscoveryQuery,
  type DiscoveryFilters,
  type DiscoveryPurpose,
} from '@/lib/home-quest/discovery';

type Area = { slug: string; name: string };

type Props = {
  filters: DiscoveryFilters;
  onChange: (next: DiscoveryFilters) => void;
  areas: readonly Area[];
  /** Matching homes among those drawn in the city, and how many are drawn. */
  matchCount: number;
  ready: boolean;
  /** Opens the list of matching homes; the result line becomes its button. */
  onShowMatches?: () => void;
};

/** The site's search page for the same filters, so "see all" shows every match, not only those in the city. */
export function searchHref(f: DiscoveryFilters): string {
  const params = filtersToParams(f);
  params.delete('purpose');
  const base = f.purpose === 'rent' ? '/rent' : f.purpose === 'sale' ? '/buy' : '/properties';
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/**
 * Find homes in the city: a short free-text search ("2 BHK in Bopal under 50 lakh"), quick filter
 * chips and a filter panel with a budget slider. Filtering only changes which listings are
 * highlighted; the city itself is never rebuilt.
 */
export function DiscoveryBar({ filters, onChange, areas, matchCount, ready, onShowMatches }: Props) {
  const uid = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const active = isFiltering(filters);
  const summary = describeFilters(filters, areas);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    const parsed = parseDiscoveryQuery(value, areas);
    if (Object.keys(parsed).length === 0) {
      setNotice('Try a locality, BHK or budget, like "2 BHK in Bodakdev under 60 lakh".');
      return;
    }
    onChange({ ...EMPTY_FILTERS, ...parsed });
  };

  const phone = usePhone();

  const reset = () => {
    setText('');
    onChange(EMPTY_FILTERS);
  };

  return (
    <div className="hq-discover">
      <form className="hq-discover-search" role="search" onSubmit={submit}>
        <Search aria-hidden="true" />
        <label htmlFor={`${uid}-q`} className="sr-only">Find homes by locality, BHK or budget</label>
        <input
          id={`${uid}-q`}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Find homes by locality, BHK or budget"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="button" className="hq-discover-filter-btn" aria-expanded={open} aria-controls={`${uid}-panel`} onClick={() => setOpen((v) => !v)}>
          <SlidersHorizontal aria-hidden="true" />
          <span>Filters</span>
          {active && <span className="hq-discover-dot" aria-label="Filters on" />}
        </button>
      </form>

      <div className="hq-discover-chips" role="group" aria-label="Quick filters">
        <button
          type="button"
          aria-pressed={filters.purpose === 'all'}
          onClick={() => onChange({ ...filters, purpose: 'all', minPrice: null, maxPrice: null })}
        >
          All homes
        </button>
        {QUICK_FILTERS.map((chip) => (
          <button key={chip.id} type="button" aria-pressed={chip.active(filters)} onClick={() => onChange(chip.apply(filters))}>
            {chip.label}
          </button>
        ))}
      </div>

      {notice && <p className="hq-discover-notice" role="status">{notice}</p>}

      {active && !open && (
        <div className="hq-discover-result" role="status">
          {onShowMatches ? (
            <button type="button" className="hq-discover-result-open" onClick={onShowMatches}>
              <span>
                <strong>{ready ? `${matchCount} ${matchCount === 1 ? 'home' : 'homes'}` : 'Looking…'}</strong>
                {summary && <> · {summary}</>}
              </span>
              <span className="hq-discover-result-view">View <ArrowRight aria-hidden="true" /></span>
            </button>
          ) : (
            <span>
              <strong>{ready ? `${matchCount} ${matchCount === 1 ? 'home' : 'homes'}` : 'Looking…'}</strong>
              {summary && <> · {summary}</>}
            </span>
          )}
          <button type="button" onClick={reset} aria-label="Clear filters"><X aria-hidden="true" /></button>
        </div>
      )}

      {open && (
        <FilterPanel
          id={`${uid}-panel`}
          filters={filters}
          onChange={onChange}
          areas={areas}
          matchCount={matchCount}
          ready={ready}
          onReset={reset}
          onClose={() => setOpen(false)}
          sheet={phone}
        />
      )}
    </div>
  );
}

function FilterPanel({
  id,
  filters,
  onChange,
  areas,
  matchCount,
  ready,
  onReset,
  onClose,
  sheet = false,
}: Omit<Props, never> & { id: string; onReset: () => void; onClose: () => void; sheet?: boolean }) {
  const uid = useId();
  const range = budgetRange(filters.purpose);
  const lo = filters.minPrice ?? range.min;
  const hi = filters.maxPrice ?? range.max;
  const set = (patch: Partial<DiscoveryFilters>) => onChange({ ...filters, ...patch });

  // The slider ends mean "no limit", so moving a thumb back to its end clears that side.
  const setLo = (v: number) => set({ minPrice: v <= range.min ? null : Math.min(v, hi - range.step) });
  const setHi = (v: number) => set({ maxPrice: v >= range.max ? null : Math.max(v, lo + range.step) });
  const setPurpose = (purpose: DiscoveryPurpose) => set({ purpose, minPrice: null, maxPrice: null });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const panelRef = useRef<HTMLElement>(null);
  // Phones: the panel is a bottom sheet over a dimmed city. The page behind must not scroll.
  useEffect(() => {
    if (!sheet) return;
    const { body, documentElement: html } = document;
    const previous = [body.style.overflow, html.style.overflow];
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    body.classList.add('hq-filter-sheet-open');
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      [body.style.overflow, html.style.overflow] = previous;
      body.classList.remove('hq-filter-sheet-open');
    };
  }, [sheet]);

  const pct = (v: number) => ((v - range.min) / (range.max - range.min)) * 100;

  const panel = (
    <section
      id={id}
      ref={panelRef}
      className={sheet ? 'hq-discover-panel hq-filter-sheet' : 'hq-discover-panel'}
      aria-label="Filter homes"
      {...(sheet ? { role: 'dialog', 'aria-modal': true, tabIndex: -1 } : {})}
    >
      {sheet && <span className="hq-filter-sheet-grip" aria-hidden="true" />}
      <div className="hq-discover-panel-head">
        <h3>Find a home within your budget.</h3>
        <button type="button" onClick={onClose} aria-label="Close filters"><X aria-hidden="true" /></button>
      </div>

      <div className="hq-segment hq-discover-purpose" role="group" aria-label="Buy or rent">
        {(['all', 'sale', 'rent'] as const).map((p) => (
          <button key={p} type="button" aria-pressed={filters.purpose === p} onClick={() => setPurpose(p)}>
            {p === 'all' ? 'All' : p === 'sale' ? 'Buy' : 'Rent'}
          </button>
        ))}
      </div>

      <fieldset className="hq-budget">
        <legend>Budget</legend>
        <p className="hq-budget-values" aria-live="polite">
          <span>{filters.minPrice === null ? 'No minimum' : formatBudget(lo, filters.purpose === 'rent' ? 'rent' : 'sale')}</span>
          <span>{filters.maxPrice === null ? 'No maximum' : formatBudget(hi, filters.purpose === 'rent' ? 'rent' : 'sale')}</span>
        </p>
        <div className="hq-budget-track" style={{ '--lo': `${pct(lo)}%`, '--hi': `${pct(hi)}%` } as React.CSSProperties}>
          <input
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={lo}
            onChange={(e) => setLo(Number(e.target.value))}
            aria-label="Minimum budget"
            aria-valuetext={filters.minPrice === null ? 'No minimum' : formatBudget(lo, filters.purpose)}
          />
          <input
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={hi}
            onChange={(e) => setHi(Number(e.target.value))}
            aria-label="Maximum budget"
            aria-valuetext={filters.maxPrice === null ? 'No maximum' : formatBudget(hi, filters.purpose)}
          />
        </div>
        <p className="hq-budget-ends" aria-hidden="true">
          <span>{formatBudget(range.min, filters.purpose === 'rent' ? 'rent' : 'sale')}</span>
          <span>{formatBudget(range.max, filters.purpose === 'rent' ? 'rent' : 'sale')}+</span>
        </p>
      </fieldset>

      <fieldset className="hq-discover-bhk">
        <legend>BHK</legend>
        <div role="group">
          {[null, 1, 2, 3, 4, 5].map((n) => (
            <button key={String(n)} type="button" aria-pressed={filters.bhk === n} onClick={() => set({ bhk: n })}>
              {n === null ? 'Any' : n === 5 ? '5+' : n}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="hq-discover-selects">
        <label htmlFor={`${uid}-type`}>
          Property type
          <select id={`${uid}-type`} value={filters.type ?? ''} onChange={(e) => set({ type: (e.target.value || null) as PropertyType | null })}>
            <option value="">Any type</option>
            {PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label htmlFor={`${uid}-area`}>
          Locality
          <SearchableSelect
            id={`${uid}-area`}
            value={filters.locality ?? ''}
            onValueChange={(value) => set({ locality: value || null })}
            options={areas.map((a) => ({ value: a.slug, label: a.name }))}
            placeholder="Any locality"
            clearLabel="Any locality"
            searchPlaceholder="Search Ahmedabad localities…"
            emptyMessage="No locality matches that search."
            className="hq-locality-select"
          />
        </label>
        <label htmlFor={`${uid}-furn`}>
          Furnishing
          <select id={`${uid}-furn`} value={filters.furnishing ?? ''} onChange={(e) => set({ furnishing: (e.target.value || null) as FurnishingStatus | null })}>
            <option value="">Any</option>
            {FURNISHING_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </div>

      <div className="hq-discover-panel-foot">
        <button type="button" className="hq-btn hq-btn-outline" onClick={onReset} disabled={!isFiltering(filters)}>Reset</button>
        <button type="button" className="hq-btn hq-btn-primary" onClick={onClose}>
          {ready ? `Show ${matchCount} ${matchCount === 1 ? 'home' : 'homes'}` : 'Show homes'}
        </button>
      </div>
      {isFiltering(filters) && (
        <Link href={searchHref(filters)} className="hq-discover-all">
          See every match in the listings <ArrowRight aria-hidden="true" />
        </Link>
      )}
    </section>
  );

  if (!sheet) return panel;
  // Rendered at the top of the page (or inside the fullscreen city) so it sits above the site's
  // tab bar and contact buttons instead of inside the city's stacking context.
  const host = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return createPortal(
    <div className="home-quest hq-filter-sheet-layer">
      <div className="hq-filter-sheet-backdrop" onClick={onClose} aria-hidden="true" />
      {panel}
    </div>,
    host
  );
}

/** True on phone-width screens, where the filter opens as a bottom sheet. */
function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}
