'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { PublicProperty } from '@/lib/types';

type DetailState = { status: 'loading' | 'ready' | 'failed'; data: PublicProperty | null };

// Details already fetched in this visit (public data only), so reopening a home is instant.
const cache = new Map<string, PublicProperty>();

/**
 * The public detail of a listing (description, photos, video, amenities) from the existing
 * `GET /properties/{slug}` endpoint, fetched only when a visitor opens that home.
 */
export function usePropertyDetail(slug: string): DetailState {
  const [state, setState] = useState<DetailState>(() => {
    const hit = cache.get(slug);
    return hit ? { status: 'ready', data: hit } : { status: 'loading', data: null };
  });

  useEffect(() => {
    const hit = cache.get(slug);
    if (hit) {
      setState({ status: 'ready', data: hit });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading', data: null });
    api
      .get<{ data: PublicProperty }>(`/properties/${encodeURIComponent(slug)}`)
      .then((res) => {
        cache.set(slug, res.data);
        if (!cancelled) setState({ status: 'ready', data: res.data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'failed', data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return state;
}
