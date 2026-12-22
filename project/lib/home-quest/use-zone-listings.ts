'use client';

import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/api';
import type { Paginated, PublicProperty } from '@/lib/types';
import type { ListingsByZone } from './listings';
import type { QuestZone } from './zones';

/** Most listings drawn per zone; matches the plots reserved for them in the city layout. */
export const LISTINGS_PER_ZONE = 12;

export type ZoneListingsState = {
  status: 'idle' | 'loading' | 'ready' | 'failed';
  byZone: ListingsByZone;
};

/**
 * Published listings for every zone's locality, from the public search API (one request per zone,
 * cached by the API). Nothing is invented: a zone that fails or has no listings shows none.
 */
export function useZoneListings(zones: readonly QuestZone[], enabled: boolean): ZoneListingsState {
  const [state, setState] = useState<ZoneListingsState>({ status: 'idle', byZone: {} });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setState((s) => ({ ...s, status: 'loading' }));
    Promise.allSettled(
      zones.map((zone) =>
        api
          .get<Paginated<PublicProperty>>(`/properties${qs({ locality: zone.localitySlug, per_page: LISTINGS_PER_ZONE })}`)
          .then((page) => [zone.id, page] as const)
      )
    ).then((results) => {
      if (cancelled) return;
      const byZone: ListingsByZone = {};
      let ok = 0;
      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        ok += 1;
        const [zoneId, page] = result.value;
        const zone = zones.find((z) => z.id === zoneId)!;
        // Keep only listings the API places in this locality.
        const items = (page.data ?? []).filter((p) => !p.locality || p.locality.slug === zone.localitySlug);
        byZone[zoneId] = { items, total: page.meta?.total ?? items.length };
      }
      setState({ status: ok > 0 ? 'ready' : 'failed', byZone });
    });
    return () => {
      cancelled = true;
    };
  }, [zones, enabled]);

  return state;
}
