'use client';

import Link from 'next/link';
import { ArrowRight, Check, ChevronRight, Sparkles, X } from 'lucide-react';
import type { PlacedListing } from '@/lib/home-quest/listings';
import { describeFilters, listingLabel, matchReasons, type DiscoveryFilters } from '@/lib/home-quest/discovery';
import { searchHref } from './discovery-bar';

const priceOf = (l: PlacedListing) => {
  const n = Number(l.property.price);
  return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
};

/**
 * Find My Dream Home: the listed homes in the city that meet every choice, each with the plain
 * reasons it matches. Picking one flies to its building and opens it. Nothing is ranked by
 * invented scores; homes are listed from the lowest price.
 */
export function MatchList({
  matches,
  filters,
  areas,
  ready,
  onPick,
  onReset,
  onClose,
}: {
  matches: PlacedListing[];
  filters: DiscoveryFilters;
  areas: readonly { slug: string; name: string }[];
  ready: boolean;
  onPick: (listing: PlacedListing) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const sorted = [...matches].sort((a, b) => priceOf(a) - priceOf(b));
  const summary = describeFilters(filters, areas);

  return (
    <aside className="hq-zone-card hq-match-card" aria-live="polite" aria-label="Homes that match">
      <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close matches">
        <X aria-hidden="true" />
      </button>
      <p className="hq-eyebrow"><Sparkles aria-hidden="true" /> Find my dream home</p>
      <h3>{!ready ? 'Looking for matches…' : sorted.length === 0 ? 'No exact match yet' : `${sorted.length} ${sorted.length === 1 ? 'home matches' : 'homes match'}`}</h3>
      {summary && <p className="hq-zone-summary">{summary}</p>}

      {ready && sorted.length === 0 ? (
        <div className="hq-match-empty">
          <p>No listed home in the city meets all of these right now. Try a wider budget or clear a filter. New homes are added as owners list them.</p>
          <div className="hq-zone-actions">
            <button type="button" className="hq-btn hq-btn-outline" onClick={onReset}>Clear filters</button>
            <Link href="/requirement" className="hq-btn hq-btn-primary">Tell us what you need <ArrowRight aria-hidden="true" /></Link>
          </div>
        </div>
      ) : (
        <ol className="hq-match-list">
          {sorted.map((l) => (
            <li key={l.property.id}>
              <button type="button" onClick={() => onPick(l)}>
                <span className="hq-match-main">
                  <strong>{l.property.title}</strong>
                  <small>{listingLabel(l.property)}{l.property.locality ? ` · ${l.property.locality.name}` : ''}</small>
                  <span className="hq-match-reasons">
                    {matchReasons(l.property, filters).slice(0, 3).map((r) => (
                      <span key={r}><Check aria-hidden="true" /> {r}</span>
                    ))}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <Link href={searchHref(filters)} className="hq-zone-listings-more">
        See every match in the listings <ArrowRight aria-hidden="true" />
      </Link>
    </aside>
  );
}
