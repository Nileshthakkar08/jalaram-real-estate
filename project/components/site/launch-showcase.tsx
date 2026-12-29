'use client';

/**
 * TEMPORARY, with the launch reel (launch-reel.tsx): when the reel ends it asks the 3D city to show
 * one real published listing. The city flies to that building, opens its card, and this callout
 * points at "Book site visit". Remove with the reel: delete this file and the block marked
 * "TEMPORARY (launch reel)" in components/home-quest/city-explorer.tsx.
 */

import { useEffect, useRef, useState } from 'react';
import type { PlacedListing } from '@/lib/home-quest/listings';

export const LAUNCH_SHOWCASE_EVENT = 'aapnu:launch-showcase';

/** Set while this page view has the launch reel, so the city's first-visit card stays away. */
export function markReelPlaying() {
  document.documentElement.dataset.launchReel = '1';
}
export function reelPlaying() {
  return typeof document !== 'undefined' && document.documentElement.dataset.launchReel === '1';
}
export type LaunchShowcaseDetail = { delay: number; pick: string | null };

/** Asks the city to show a listing after `delay` ms. `?showcase=<id or slug>` picks one. */
export function requestShowcase(delay: number) {
  const pick = new URLSearchParams(window.location.search).get('showcase');
  window.dispatchEvent(new CustomEvent<LaunchShowcaseDetail>(LAUNCH_SHOWCASE_EVENT, { detail: { delay, pick } }));
}

/**
 * The listing to show: the one named in the URL if it is in the city; otherwise a featured listing
 * with photos, then any with photos, then any (more photos first). Only listings already
 * published and placed in the city are candidates.
 */
export function pickShowcase(placed: readonly PlacedListing[], pick: string | null): PlacedListing | null {
  if (placed.length === 0) return null;
  if (pick) {
    const named = placed.find((l) => String(l.property.id) === pick || l.property.slug === pick);
    if (named) return named;
  }
  const score = (l: PlacedListing) => (l.property.is_featured ? 1000 : 0) + (l.property.cover_image ? 100 : 0) + Math.min(99, l.property.images?.length ?? 0);
  return [...placed].sort((a, b) => score(b) - score(a))[0];
}

/** A gold bubble above the open card's "Book site visit" button, for `ms` or until a tap. */
export function ShowcaseCallout({ stage, ms = 15000, onDone }: { stage: HTMLElement | null; ms?: number; onDone: () => void }) {
  const [box, setBox] = useState<{ x: number; y: number } | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!stage) return;
    let frame = 0;
    const started = performance.now();
    const tick = () => {
      const button = stage.querySelector<HTMLElement>('.hq-sheet-primary .hq-btn-primary');
      const r = button?.getBoundingClientRect();
      setBox(r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top } : null);
      if (performance.now() - started > ms) done.current();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const stop = () => done.current();
    stage.addEventListener('pointerdown', stop);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener('pointerdown', stop);
    };
  }, [stage, ms]);

  if (!box) return null;
  return (
    <>
      <style>{`
        @keyframes aapnu-callout-bob { 50% { transform: translate(-50%, calc(-100% - 8px)); } }
        @keyframes aapnu-callout-in { from { opacity: 0; transform: translate(-50%, calc(-100% + 10px)) scale(0.9); } }
        @keyframes aapnu-book-glow { 0%, 100% { box-shadow: 0 0 0 0 hsl(42 80% 60% / 0.75); } 50% { box-shadow: 0 0 0 10px hsl(42 80% 60% / 0); } }
        .hq-stage[data-showcase='1'] .hq-sheet-primary .hq-btn-primary { animation: aapnu-book-glow 1.4s ease-in-out infinite; }
      `}</style>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: box.x,
          top: box.y - 10,
          zIndex: 60,
          transform: 'translate(-50%, -100%)',
          animation: 'aapnu-callout-in 0.5s ease both, aapnu-callout-bob 1.4s ease-in-out 0.5s infinite',
          pointerEvents: 'none',
          padding: '0.55rem 0.95rem',
          borderRadius: 999,
          background: 'linear-gradient(135deg, hsl(44 90% 70%), hsl(42 60% 52%))',
          color: '#1c1400',
          fontWeight: 700,
          fontSize: '0.9rem',
          whiteSpace: 'nowrap',
          boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
        }}
      >
        Tap here to book a site visit
        <span
          style={{
            position: 'absolute',
            left: '50%',
            bottom: -6,
            width: 12,
            height: 12,
            background: 'hsl(42 60% 52%)',
            transform: 'translateX(-50%) rotate(45deg)',
          }}
        />
      </div>
    </>
  );
}
