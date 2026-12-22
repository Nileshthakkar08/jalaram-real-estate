'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, Bath, BedDouble, CalendarCheck, Maximize, Sofa, X } from 'lucide-react';
import { EnquiryForm } from '@/components/site/enquiry-form';
import { formatAreaShort, humanize, listingPrice, propertyTypeLabel } from '@/lib/format';
import type { PlacedListing } from '@/lib/home-quest/listings';

/**
 * Details of a listed property picked in the 3D city, with site-visit booking in place.
 * Shows only public listing fields; the locality is named, never the address.
 */
export function ListingCard({ listing, onBack, onClose }: { listing: PlacedListing; onBack: () => void; onClose: () => void }) {
  const [booking, setBooking] = useState(false);
  const p = listing.property;
  const locality = p.locality?.name ?? '';
  const hasBeds = typeof p.bedrooms === 'number' && p.bedrooms > 0;
  const hasBaths = typeof p.bathrooms === 'number' && p.bathrooms > 0;

  return (
    <aside className="hq-zone-card hq-listing-card" aria-live="polite" aria-label={`${p.title} details`}>
      <div className="hq-listing-head">
        <button type="button" className="hq-listing-back" onClick={booking ? () => setBooking(false) : onBack}>
          <ArrowLeft aria-hidden="true" /> {booking ? 'Back to details' : locality ? `Homes in ${locality}` : 'Back to homes'}
        </button>
        <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close property details">
          <X aria-hidden="true" />
        </button>
      </div>

      {!booking && p.cover_image?.url && (
        <div className="hq-listing-photo">
          <Image src={p.cover_image.url} alt={p.cover_image.alt || p.title} fill sizes="340px" className="object-cover" />
        </div>
      )}

      <p className="hq-eyebrow">
        <span className="hq-listing-badge">For {p.listing_purpose === 'rent' ? 'rent' : 'sale'}</span>
        {propertyTypeLabel(p.property_type, p.land_type)} · {locality}
      </p>
      <h3 className="hq-listing-title">{p.title}</h3>
      <p className="hq-listing-price">
        {listingPrice(p.price, p.listing_purpose)}
        {p.price_negotiable && <span>Negotiable</span>}
      </p>

      {booking ? (
        <div className="hq-listing-form">
          <EnquiryForm
            mode="visit"
            compact
            propertyId={p.id}
            propertyTitle={p.title}
            leadType={p.listing_purpose === 'rent' ? 'rent' : 'buy'}
            submitLabel="Request site visit"
          />
        </div>
      ) : (
        <>
          <ul className="hq-listing-specs">
            {hasBeds && <li><BedDouble aria-hidden="true" /> {p.bedrooms} BHK</li>}
            {hasBaths && <li><Bath aria-hidden="true" /> {p.bathrooms} bath</li>}
            {p.area_sqft > 0 && <li><Maximize aria-hidden="true" /> {formatAreaShort(p.area_sqft, p.area_unit)}</li>}
            {p.furnishing && <li><Sofa aria-hidden="true" /> {humanize(p.furnishing)}</li>}
          </ul>
          <div className="hq-zone-actions">
            <button type="button" className="hq-btn hq-btn-primary" onClick={() => setBooking(true)}>
              <CalendarCheck aria-hidden="true" /> Book site visit
            </button>
            <Link href={`/property/${p.slug}`} className="hq-btn hq-btn-outline">
              Full details <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
          <p className="hq-listing-note">
            The building in the 3D city is illustrative and shows the locality only, not the property&apos;s exact position.
          </p>
        </>
      )}
    </aside>
  );
}
