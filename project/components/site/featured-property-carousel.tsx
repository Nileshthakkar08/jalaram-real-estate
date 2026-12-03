
import Link from 'next/link';
import { ArrowRight, Building2 } from 'lucide-react';
import { PropertyCard } from '@/components/site/property-card';
import type { PublicProperty } from '@/lib/types';

type Props = {
  properties: PublicProperty[];
};

export function FeaturedPropertyCarousel({ properties }: Props) {
  const property = properties?.[0];

  if (!property) {
    return (
      <div className="featured-empty">
        <div className="featured-empty-icon">
          <Building2 className="h-7 w-7" />
        </div>

        <h3>A new home is on its way.</h3>

        <p>
          We’re preparing our next selected property. In the meantime, explore
          all available homes across Ahmedabad.
        </p>

        <Link href="/buy" className="home-button home-button-green">
          Browse available properties
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="featured-carousel">
      <div className="featured-grid featured-count-1">
        <div className="featured-properties-list">
          <PropertyCard
            property={property}
            className="featured-property-card"
          />
        </div>
      </div>
    </div>
  );
}
