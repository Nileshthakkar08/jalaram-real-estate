'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { ArrowRight, LocateFixed, MapPin, X } from 'lucide-react';
import { api, qs } from '@/lib/api';
import type { Paginated, PublicProperty } from '@/lib/types';
import type { LocalityLike } from '@/lib/home-quest/zones';
import { canLocate, nearbyWithListings, nearestLocality } from '@/lib/home-quest/nearest-locality';
import type { DiscoveryPurpose } from '@/lib/home-quest/discovery';
import { SearchableSelect } from '@/components/shared/searchable-select';

type Status = 'idle' | 'locating' | 'denied' | 'unavailable' | 'outside' | 'chosen';
type Counts = { state: 'loading' | 'ready' | 'failed'; sale: number; rent: number };

/** The browser has geolocation and the site's Permissions-Policy allows it here. */
function geolocationAllowed(): boolean {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return false;
  const doc = document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  return policy ? policy.allowsFeature('geolocation') : true;
}

async function countHomes(slug: string, purpose: 'sale' | 'rent'): Promise<number> {
  const page = await api.get<Paginated<PublicProperty>>(`/properties${qs({ locality: slug, purpose, per_page: 1 })}`);
  return page.meta?.total ?? page.data?.length ?? 0;
}

/**
 * "Find homes near you": the visitor either shares their location (only after pressing the
 * button; it is compared with verified locality centres in the browser and never sent or kept)
 * or picks their area. Counts come from the listings API, split into buy and rent.
 */
export function LocatePanel({
  localities,
  intent = null,
  onExplore,
  onShowAll,
  onClose,
}: {
  localities: readonly LocalityLike[];
  /** Set when the visitor already said they want to buy or rent (first-visit card). */
  intent?: 'sale' | 'rent' | null;
  onExplore: (slug: string, purpose: DiscoveryPurpose) => void;
  /** Show every home to buy or rent, without choosing an area. */
  onShowAll?: (purpose: 'sale' | 'rent') => void;
  onClose: () => void;
}) {
  const uid = useId();
  const [status, setStatus] = useState<Status>('idle');
  const [slug, setSlug] = useState<string | null>(null);
  const [fromLocation, setFromLocation] = useState(false);
  const [counts, setCounts] = useState<Counts>({ state: 'loading', sale: 0, rent: 0 });
  const locatable = canLocate(localities) && geolocationAllowed();
  const chosen = localities.find((l) => l.slug === slug) ?? null;
  const sorted = [...localities].sort((a, b) => a.name.localeCompare(b.name));

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setCounts({ state: 'loading', sale: 0, rent: 0 });
    Promise.all([countHomes(slug, 'sale'), countHomes(slug, 'rent')])
      .then(([sale, rent]) => !cancelled && setCounts({ state: 'ready', sale, rent }))
      .catch(() => !cancelled && setCounts({ state: 'failed', sale: 0, rent: 0 }));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const locate = () => {
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Used once, here, and dropped: only the matching locality is kept.
        const match = nearestLocality({ lat: pos.coords.latitude, lng: pos.coords.longitude }, localities);
        if (!match) {
          setStatus('outside');
          return;
        }
        setFromLocation(true);
        setSlug(match.locality.slug);
        setStatus('chosen');
      },
      (error) => setStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 }
    );
  };

  const choose = (value: string) => {
    if (!value) return;
    setFromLocation(false);
    setSlug(value);
    setStatus('chosen');
  };

  const picker = (
    <label className="hq-locate-pick" htmlFor={`${uid}-area`}>
      <span>{status === 'chosen' ? 'Change area' : 'Choose your area'}</span>
      <SearchableSelect
        id={`${uid}-area`}
        value={status === 'chosen' ? slug ?? '' : ''}
        onValueChange={(value) => { if (value) choose(value); }}
        options={sorted.map((l) => ({ value: l.slug, label: l.name }))}
        placeholder="Select a locality"
        searchPlaceholder="Search Ahmedabad localities…"
        emptyMessage="No locality matches that search."
        className="hq-locality-select"
      />
    </label>
  );

  const total = counts.sale + counts.rent;
  const verb = intent === 'rent' ? 'rent' : 'buy';
  const wanted = intent ? counts[intent] : total;
  const other = intent === 'rent' ? counts.sale : counts.rent;

  return (
    <aside className="hq-zone-card hq-locate-card" aria-live="polite" aria-label="Find homes near you">
      <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close">
        <X aria-hidden="true" />
      </button>

      {status === 'chosen' && chosen ? (
        <>
          <p className="hq-eyebrow"><MapPin aria-hidden="true" /> {fromLocation ? 'Your area' : 'Area you chose'}</p>
          <h3>{fromLocation ? `Welcome to ${chosen.name}!` : `Homes in ${chosen.name}`}</h3>
          {counts.state === 'loading' && <p className="hq-zone-summary">Counting listed homes…</p>}
          {counts.state === 'failed' && <p className="hq-zone-summary">Listed homes could not be counted right now.</p>}
          {counts.state === 'ready' && intent && wanted > 0 && (
            <>
              <p className="hq-zone-summary">
                We found {wanted} {wanted === 1 ? 'home' : 'homes'} to {verb} in {chosen.name}.
              </p>
              <div className="hq-zone-actions">
                <button type="button" className="hq-btn hq-btn-primary" onClick={() => onExplore(chosen.slug, intent)}>
                  Explore {wanted} {wanted === 1 ? 'home' : 'homes'} to {verb} <ArrowRight aria-hidden="true" />
                </button>
                {other > 0 && (
                  <button type="button" className="hq-btn hq-btn-text" onClick={() => onExplore(chosen.slug, 'all')}>
                    All {total} here
                  </button>
                )}
              </div>
            </>
          )}
          {counts.state === 'ready' && intent && wanted === 0 && total > 0 && (
            <>
              <p className="hq-zone-summary">
                No homes to {verb} are listed in {chosen.name} right now, but {other} {other === 1 ? 'is' : 'are'} listed to {verb === 'buy' ? 'rent' : 'buy'}.
              </p>
              <div className="hq-zone-actions">
                <button type="button" className="hq-btn hq-btn-outline" onClick={() => onExplore(chosen.slug, 'all')}>
                  See homes in {chosen.name} <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </>
          )}
          {counts.state === 'ready' && !intent && total > 0 && (
            <>
              <p className="hq-zone-summary">
                We found {total} listed {total === 1 ? 'home' : 'homes'} in {chosen.name}.
              </p>
              <div className="hq-locate-counts" role="group" aria-label="Buy or rent">
                <button type="button" onClick={() => onExplore(chosen.slug, 'sale')} disabled={counts.sale === 0}>
                  <strong>{counts.sale}</strong> to buy
                </button>
                <button type="button" onClick={() => onExplore(chosen.slug, 'rent')} disabled={counts.rent === 0}>
                  <strong>{counts.rent}</strong> to rent
                </button>
              </div>
              <div className="hq-zone-actions">
                <button type="button" className="hq-btn hq-btn-primary" onClick={() => onExplore(chosen.slug, 'all')}>
                  Explore properties <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </>
          )}
          {counts.state === 'ready' && total === 0 && (
            <NoHomes name={chosen.name} nearby={nearbyWithListings(chosen, localities)} onPick={(s) => onExplore(s, intent ?? 'all')} />
          )}
          {picker}
        </>
      ) : (
        <>
          <p className="hq-eyebrow"><MapPin aria-hidden="true" /> {intent ? `Homes to ${verb}` : 'Homes near you'}</p>
          <h3>{intent ? 'Find homes near you?' : 'Find homes in your area'}</h3>
          {status === 'idle' && locatable && (
            <p className="hq-zone-summary">Share your location once to jump to your locality. It stays on this device and is never saved.</p>
          )}
          {status === 'idle' && !locatable && <p className="hq-zone-summary">Choose your area to see the homes listed there.</p>}
          {status === 'locating' && <p className="hq-zone-summary" role="status"><span className="hq-spinner" aria-hidden="true" /> Finding your area…</p>}
          {status === 'denied' && <p className="hq-zone-summary">Location is turned off for this site. Choose your area instead.</p>}
          {status === 'unavailable' && <p className="hq-zone-summary">Your location could not be found right now. Choose your area instead.</p>}
          {status === 'outside' && <p className="hq-zone-summary">You seem to be outside the areas we cover. Choose an area to explore.</p>}
          {locatable && (status === 'idle' || status === 'unavailable') && (
            <div className="hq-zone-actions">
              <button type="button" className="hq-btn hq-btn-primary" onClick={locate}>
                <LocateFixed aria-hidden="true" /> Use my location
              </button>
            </div>
          )}
          {picker}
          {intent && onShowAll && (
            <button type="button" className="hq-locate-all" onClick={() => onShowAll(intent)}>
              Or show all homes to {verb} <ArrowRight aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </aside>
  );
}

function NoHomes({ name, nearby, onPick }: { name: string; nearby: LocalityLike[]; onPick: (slug: string) => void }) {
  return (
    <div className="hq-locate-empty">
      <p className="hq-zone-summary">No homes are listed in {name} right now. New homes are added as owners list them.</p>
      {nearby.length > 0 && (
        <>
          <p className="hq-zone-label hq-sheet-label">Homes in other areas</p>
          <div className="hq-locate-nearby">
            {nearby.map((l) => (
              <button key={l.slug} type="button" onClick={() => onPick(l.slug)}>
                {l.name} <span className="hq-chip-count">{l.listing_count}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <Link href="/requirement" className="hq-zone-listings-more">
        Tell us what you need <ArrowRight aria-hidden="true" />
      </Link>
    </div>
  );
}
