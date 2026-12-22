'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { CityExplorer } from './city-explorer';
import type { LocalityLike } from '@/lib/home-quest/zones';
import '@/app/home-quest/home-quest.css';

const KEY = 'aapnu.homeCity.minimized';

/**
 * Home page opening screen: the 3D city, edge to edge and screen-high. Minimize hides it to show the
 * rest of the site; a small button brings it back. The choice lasts for this browser tab's session.
 */
/** `localities`: from the localities API; the ones with listings become the city's areas. */
export function HomeCityHero({ localities }: { localities: LocalityLike[] | null }) {
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(KEY) === '1') setMinimized(true);
    } catch {
      /* storage unavailable: always open */
    }
  }, []);

  const set = useCallback((next: boolean) => {
    setMinimized(next);
    try {
      window.sessionStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0 });
  }, []);

  if (minimized) {
    return (
      <button type="button" className="hq-city-restore" onClick={() => set(false)} aria-label="Open the 3D city of Ahmedabad">
        <Building2 aria-hidden="true" /> <span>3D City</span>
      </button>
    );
  }

  return (
    <section className="home-quest hq-home-hero" aria-label="Explore Ahmedabad in 3D">
      <h2 className="sr-only">Explore Ahmedabad in 3D and find homes area by area</h2>
      <CityExplorer variant="full" onMinimize={() => set(true)} localities={localities} />
      {/* A quiet close to the city that leads on to the tower. */}
      <a
        className="hq-city-next"
        href="#choose-your-floor"
        onClick={(event) => {
          const tower = document.getElementById('choose-your-floor');
          if (!tower) return;
          event.preventDefault();
          // Land the tower just below the sticky header.
          const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
          const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: tower.getBoundingClientRect().top + window.scrollY - header, behavior: reduce ? 'auto' : 'smooth' });
        }}
      >
        <span className="hq-city-next-rule" aria-hidden="true" />
        <span className="hq-city-next-label">
          From the city to your floor
          <ChevronDown aria-hidden="true" />
        </span>
        <span className="hq-city-next-rule" aria-hidden="true" />
      </a>
    </section>
  );
}
