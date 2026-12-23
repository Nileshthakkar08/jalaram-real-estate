'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState, type MouseEvent } from 'react';
import { MapPin, Maximize, BedDouble, Bath, Share2, Video, ArrowRight, Heart, Scale } from 'lucide-react';
import { formatAreaShort, formatDate, listingPrice, propertyTypeLabel } from '@/lib/format';
import type { PublicProperty } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { readSavedPropertySlugs, writeSavedPropertySlugs } from '@/lib/saved-properties';
import { COMPARE_EVENT, COMPARE_MAX, readCompare, toggleCompare } from '@/lib/compare';

interface PropertyCardProps {
  property: PublicProperty;
  className?: string;
}

const FALLBACK_IMAGE = '/images/property-image-fallback.svg';

export function PropertyCard({ property, className }: PropertyCardProps) {
  const source = property.cover_image?.url || FALLBACK_IMAGE;
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [compared, setCompared] = useState(false);
  const imageUrl = failedSource === source ? FALLBACK_IMAGE : source;
  const hasBedroomCount = typeof property.bedrooms === 'number' && property.bedrooms > 0;
  const hasBathroomCount = typeof property.bathrooms === 'number' && property.bathrooms > 0;
  const hasArea = Number.isFinite(property.area_sqft) && property.area_sqft > 0;
  const locality = property.locality?.name;
  const location = [locality, 'Ahmedabad'].filter(Boolean).join(', ');
  const propertyHref = `/property/${property.slug}`;

  useEffect(() => {
    setSaved(readSavedPropertySlugs().includes(property.slug));
    const sync = () => setCompared(readCompare().includes(property.slug));
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    return () => window.removeEventListener(COMPARE_EVENT, sync);
  }, [property.slug]);

  const compare = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const result = toggleCompare(property.slug);
    if (result === 'full') toast({ title: `Compare up to ${COMPARE_MAX} homes`, description: 'Remove one from your compare list first.' });
    else if (result === 'added') toast({ title: 'Added to compare', description: readCompare().length >= 2 ? 'Open Compare homes to see them side by side.' : 'Pick one more home to compare.' });
    else if (result === 'removed') toast({ title: 'Removed from compare' });
  };

  const toggleSaved = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const slugs = readSavedPropertySlugs();
    const nextSaved = !slugs.includes(property.slug);
    const next = nextSaved ? [...slugs, property.slug] : slugs.filter((slug) => slug !== property.slug);
    if (!writeSavedPropertySlugs(next)) {
      toast({ title: 'Could not save property', description: 'Your browser storage is unavailable. Please check your privacy settings and try again.' });
      return;
    }
    setSaved(nextSaved);
    window.dispatchEvent(new Event('aapnu-saved-changed'));
    toast({ title: nextSaved ? 'Property saved' : 'Removed from saved', description: nextSaved ? 'You can find it in your saved homes.' : 'This property was removed from your shortlist.' });
  };

  const share = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const url = `${window.location.origin}${propertyHref}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: property.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copied', description: 'The property link is on your clipboard.' });
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') toast({ title: 'Could not share', description: 'Please copy the property link from your browser.' });
    }
  };

  return (
    <article className={cn('property-card group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow duration-200 hover:shadow-md hover:shadow-primary/5', className)}>
      <div className="property-card-media relative">
        <Link href={propertyHref} className="block" aria-label={`View ${property.title}`}>
          <div className="relative aspect-[4/3] overflow-hidden bg-[#f7f6f1]">
            <Image
              key={imageUrl}
              src={imageUrl}
              alt={imageUrl === FALLBACK_IMAGE ? `Property photo unavailable for ${property.title}` : (property.cover_image?.alt || property.title)}
              fill
              sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, (max-width: 1535px) 33vw, 25vw"
              className="object-cover transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.025]"
              onError={() => setFailedSource(source)}
            />

            <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-2">
              <Badge className="bg-primary text-primary-foreground">For {property.listing_purpose === 'sale' ? 'Sale' : 'Rent'}</Badge>
              {property.is_featured && <Badge className="bg-accent text-accent-foreground">Featured</Badge>}
            </div>

            {property.has_video && (
              <Badge className="absolute bottom-3 left-3 z-10 gap-1 bg-card/95 text-foreground shadow-sm">
                <Video className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Tour available
              </Badge>
            )}
          </div>
        </Link>

        <button
          type="button"
          onClick={toggleSaved}
          className="absolute right-14 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-primary shadow-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-label={`${saved ? 'Remove' : 'Save'} ${property.title}`}
          aria-pressed={saved}
        >
          <Heart className={`h-4 w-4 ${saved ? 'fill-current text-rose-600' : ''}`} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={compare}
          className="absolute right-[6.25rem] top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-primary shadow-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          aria-label={`${compared ? 'Remove' : 'Add'} ${property.title} ${compared ? 'from' : 'to'} compare`}
          aria-pressed={compared}
        >
          <Scale className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={share}
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-primary shadow-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-label={`Share ${property.title}`}
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="property-card-content flex flex-1 flex-col p-4 sm:p-[18px]">
        <Link href={propertyHref} className="property-card-details block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <p className="property-card-price text-[21px] font-semibold leading-tight text-primary">
            {listingPrice(property.price, property.listing_purpose)}
          </p>
          <h3 className="property-card-title mt-2 line-clamp-2 min-h-[2.7em] font-serif text-[17px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
            {property.title}
          </h3>
          <p className="property-card-location mt-2 flex min-w-0 items-start gap-1.5 text-sm text-muted-foreground" title={location}>
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span className="line-clamp-1 min-w-0">{location}</span>
          </p>
          {property.listing_purpose === 'rent' && property.available_from && (
            <p className="mt-2 text-xs font-medium text-primary">Available {formatDate(property.available_from)}</p>
          )}
        </Link>

        <div className="property-card-information mt-auto pt-4">
          {(hasBedroomCount || hasBathroomCount || hasArea) && (
            <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-sm text-muted-foreground">
              {hasBedroomCount && <span className="inline-flex items-center gap-1.5"><BedDouble className="h-4 w-4 text-accent" aria-hidden="true" />{property.bedrooms} BHK</span>}
              {hasBathroomCount && <span className="inline-flex items-center gap-1.5"><Bath className="h-4 w-4 text-accent" aria-hidden="true" />{property.bathrooms} bath</span>}
              {hasArea && <span className="inline-flex items-center gap-1.5"><Maximize className="h-4 w-4 text-accent" aria-hidden="true" />{formatAreaShort(property.area_sqft, property.area_unit)}</span>}
            </div>
          )}
          <div className="flex min-w-0 items-center justify-between gap-3 pt-3">
            <span className="truncate text-xs font-medium text-muted-foreground">{propertyTypeLabel(property.property_type, property.land_type)}</span>
            <span className="shrink-0 text-[11px] tracking-wide text-muted-foreground">{property.reference_code}</span>
          </div>
        </div>
      </div>

      <div className="property-card-actions mt-auto px-4 pb-4 sm:px-[18px] sm:pb-[18px]">
        <Link href={`${propertyHref}#request-visit`} className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[#064a34] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          Request Site Visit <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
