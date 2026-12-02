'use client';

import { useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from '@/components/shared/states';
import { PropertyCard } from '@/components/site/property-card';
import type { PublicProperty } from '@/lib/types';

export function FeaturedPropertyCarousel({ properties }: { properties: PublicProperty[] }) {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const suppressClick = useRef(false);

  if (properties.length === 0) {
    return <EmptyState title="No featured properties right now" description="Browse all available homes or check back soon for new featured listings." action={<Link href="/buy" className="home-button home-button-green">Browse properties <ChevronRight className="h-4 w-4" /></Link>} />;
  }

  const activeIndex = Math.min(index, properties.length - 1);
  const property = properties[activeIndex];
  const goTo = (nextIndex: number) => setIndex((nextIndex + properties.length) % properties.length);
  const previous = () => goTo(activeIndex - 1);
  const next = () => goTo(activeIndex + 1);

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartX.current;
    touchStartX.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined || Math.abs(end - start) < 48 || properties.length < 2) return;
    suppressClick.current = true;
    if (end < start) next();
    else previous();
    window.setTimeout(() => { suppressClick.current = false; }, 350);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); previous(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
  };

  return (
    <div
      className="featured-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured properties"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      <div className="featured-grid featured-count-1">
        <div className="featured-properties-list" aria-live="polite" aria-atomic="true">
          <PropertyCard key={property.id} property={property} className="featured-property-card" />
        </div>
        <aside className="featured-advisor-panel">
          <span className="home-kicker">PERSONAL PROPERTY SUPPORT</span>
          <h3>Take a closer look.</h3>
          <p>Want to know more about this property? Our Ahmedabad team can check availability, answer your questions and coordinate a visit.</p>
          <Link href={`/property/${property.slug}#request-visit`} className="home-button home-button-green">Talk to an advisor <ChevronRight className="h-4 w-4" /></Link>
        </aside>
      </div>

      <div className="featured-carousel-controls" aria-label="Featured property navigation">
        <button type="button" className="featured-carousel-arrow" onClick={previous} disabled={properties.length < 2} aria-label="Previous featured property">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="featured-carousel-pagination">
          <div className="featured-carousel-dots" role="group" aria-label="Choose a featured property">
            {properties.map((item, itemIndex) => <button
              key={item.id}
              type="button"
              aria-label={`Show featured property ${itemIndex + 1}: ${item.title}`}
              aria-current={itemIndex === activeIndex ? 'true' : undefined}
              className={`featured-carousel-dot${itemIndex === activeIndex ? ' is-active' : ''}`}
              onClick={() => goTo(itemIndex)}
            />)}
          </div>
          <span aria-live="polite" className="featured-carousel-count">{String(activeIndex + 1).padStart(2, '0')} <span>/</span> {String(properties.length).padStart(2, '0')}</span>
        </div>
        <button type="button" className="featured-carousel-arrow" onClick={next} disabled={properties.length < 2} aria-label="Next featured property">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
