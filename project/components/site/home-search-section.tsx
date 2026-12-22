import { HeroSearch } from '@/components/site/hero-search';
import type { Locality } from '@/lib/types';

/**
 * Homepage property search: the existing search form (purpose tabs, locality, type, budget, BHK,
 * listing navigation) on a calm ivory band, without a photographic hero behind it.
 */
export function HomeSearchSection({ localities }: { localities: Locality[] }) {
  return (
    <section className="home-search-section" id="home-property-search" aria-label="Property search">
      <div className="home-search-section-inner container-mw container-px">
        <HeroSearch localities={localities} />
      </div>
    </section>
  );
}
