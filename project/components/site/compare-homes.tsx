'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, ImageOff, LoaderCircle, Scale, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { PublicProperty } from '@/lib/types';
import { COMPARE_EVENT, readCompare, removeFromCompare } from '@/lib/compare';
import { formatAreaShort, formatDate, humanize, listingPrice, propertyTypeLabel } from '@/lib/format';

type Row = { label: string; value: (p: PublicProperty) => string | null | undefined };

// Only fields every public listing exposes; a missing value shows as "Not stated", never a guess.
const ROWS: Row[] = [
  { label: 'Price', value: (p) => listingPrice(p.price, p.listing_purpose) + (p.price_negotiable ? ' (negotiable)' : '') },
  { label: 'For', value: (p) => (p.listing_purpose === 'rent' ? 'Rent' : 'Sale') },
  { label: 'Type', value: (p) => propertyTypeLabel(p.property_type, p.land_type) },
  { label: 'Locality', value: (p) => p.locality?.name },
  { label: 'Bedrooms', value: (p) => (p.bedrooms ? `${p.bedrooms} BHK` : null) },
  { label: 'Bathrooms', value: (p) => (p.bathrooms ? String(p.bathrooms) : null) },
  { label: 'Balconies', value: (p) => (p.balconies ? String(p.balconies) : null) },
  { label: 'Area', value: (p) => (p.area_sqft > 0 ? formatAreaShort(p.area_sqft, p.area_unit) : null) },
  { label: 'Furnishing', value: (p) => (p.furnishing ? humanize(p.furnishing) : null) },
  { label: 'Floor', value: (p) => (p.floor_number != null ? (p.total_floors ? `${p.floor_number} of ${p.total_floors}` : String(p.floor_number)) : null) },
  { label: 'Facing', value: (p) => (p.facing ? humanize(p.facing) : null) },
  { label: 'Age', value: (p) => (p.property_age_years != null ? (p.property_age_years === 0 ? 'New' : `${p.property_age_years} years`) : null) },
  { label: 'Available from', value: (p) => (p.available_from ? formatDate(p.available_from) : null) },
  { label: 'Maintenance', value: (p) => (p.maintenance_charges ? listingPrice(p.maintenance_charges, 'rent') : null) },
  { label: 'Deposit', value: (p) => (p.listing_purpose === 'rent' && p.security_deposit ? listingPrice(p.security_deposit, 'sale') : null) },
  { label: 'Photos', value: (p) => (p.images ? String(p.images.length) : null) },
  { label: 'Video tour', value: (p) => (p.video ? 'Yes' : 'No') },
  { label: 'Amenities', value: (p) => (p.amenities?.length ? p.amenities.map((a) => a.name).join(', ') : null) },
];

export function CompareHomes() {
  const [items, setItems] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const slugs = readCompare();
      const found = await Promise.all(
        slugs.map(async (slug) => {
          try {
            return (await api.get<{ data: PublicProperty }>(`/properties/${encodeURIComponent(slug)}`)).data;
          } catch {
            return null;
          }
        })
      );
      if (!active) return;
      setItems(found.filter((p): p is PublicProperty => p !== null));
      setLoading(false);
    };
    void load();
    const refresh = () => void load();
    window.addEventListener(COMPARE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(COMPARE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  if (loading) return <div className="flex min-h-64 items-center justify-center text-primary" role="status"><LoaderCircle className="mr-2 h-5 w-5 animate-spin" />Loading homes…</div>;
  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-64 max-w-lg flex-col items-center justify-center px-6 text-center">
        <Scale className="h-10 w-10 text-accent" />
        <h2 className="mt-4 font-serif text-2xl">Nothing to compare yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">Open a home in the 3D city and tap Compare. Pick two or three to see them side by side.</p>
        <Link href="/" className="mt-5 text-sm font-semibold text-primary underline-offset-4 hover:underline">Explore the city</Link>
      </div>
    );
  }

  return (
    <div className="compare-wrap">
      {items.length === 1 && <p className="mb-4 text-sm text-muted-foreground">Add one or two more homes to compare them side by side.</p>}
      <div className="compare-scroll">
        <table className="compare-table" style={{ '--cols': items.length } as React.CSSProperties}>
          <caption className="sr-only">Comparison of {items.length} homes</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Detail</span></th>
              {items.map((p) => (
                <th key={p.slug} scope="col">
                  <div className="compare-photo">
                    {p.cover_image?.url ? (
                      <Image src={p.cover_image.url} alt={p.cover_image.alt || p.title} fill sizes="280px" className="object-cover" />
                    ) : (
                      <span><ImageOff aria-hidden="true" /> No photos shared yet</span>
                    )}
                    <button type="button" onClick={() => removeFromCompare(p.slug)} aria-label={`Remove ${p.title} from compare`}><X aria-hidden="true" /></button>
                  </div>
                  <Link href={`/property/${p.slug}`} className="compare-title">{p.title} <ArrowUpRight aria-hidden="true" /></Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {items.map((p) => {
                  const value = row.value(p);
                  return <td key={p.slug} data-empty={!value || undefined}>{value || 'Not stated'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
