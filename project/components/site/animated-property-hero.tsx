
import { ArrowDown, Sparkles } from 'lucide-react';
import { HeroSearch } from '@/components/site/hero-search';

export function AnimatedPropertyHero({
  localities,
}: {
  localities: import('@/lib/types').Locality[];
}) {
  return (
    <section className="cinematic-property-hero">
      <div className="cinematic-hero-background" aria-hidden="true" />

      <div className="cinematic-hero-overlay" aria-hidden="true" />

      <div className="cinematic-hero-content">
        <div className="cinematic-hero-copy">
          <span className="cinematic-hero-eyebrow">
            <Sparkles size={14} />
            AAPNU HOMES · YOUR PROPERTY. YOUR PLACE.
          </span>

          <h1>
            Find a place
            <br />
            <span>where life feels</span>
            <br />
            <em>at home.</em>
          </h1>

          <p>
            More than finding a property. Discover a place that
            fits your lifestyle, with a team that guides you
            through every step.
          </p>

          <a href="#home-property-search" className="cinematic-hero-link">
            Explore properties
            <ArrowDown size={17} />
          </a>
        </div>

        <div className="cinematic-hero-stamp" aria-hidden="true">
          <span>FIND</span>
          <span>YOUR</span>
          <span>PLACE.</span>
          <i />
          <small>AHMEDABAD · INDIA</small>
        </div>
      </div>

      <div
        className="cinematic-hero-search-wrap"
        id="home-property-search"
      >
        <HeroSearch localities={localities} />
      </div>

      <div className="cinematic-hero-bottom" aria-hidden="true">
        <span>DISCOVER</span>
        <span className="cinematic-hero-bottom-line" />
        <span>CONNECT</span>
        <span className="cinematic-hero-bottom-line" />
        <span>MOVE IN</span>
      </div>
    </section>
  );
}
