'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bath,
  BedDouble,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Heart,
  ImageOff,
  Maximize,
  PlayCircle,
  Scale,
  Share2,
  Sofa,
  X,
} from 'lucide-react';
import { EnquiryForm } from '@/components/site/enquiry-form';
import { formatAreaShort, humanize, listingPrice, propertyTypeLabel } from '@/lib/format';
import type { PlacedListing } from '@/lib/home-quest/listings';
import { usePropertyDetail } from '@/lib/home-quest/use-property-detail';
import { INSPECTION_CHECKLIST } from '@/lib/home-quest/missions';
import { readSavedPropertySlugs, writeSavedPropertySlugs } from '@/lib/saved-properties';
import { COMPARE_EVENT, COMPARE_MAX, readCompare, toggleCompare } from '@/lib/compare';
import { listingLabel } from '@/lib/home-quest/discovery';
import { absoluteUrl, makeShareCard, shareDiscovery } from '@/lib/share';
import type { MediaRequest } from './media-viewer';

type Props = {
  listing: PlacedListing;
  onBack: () => void;
  onClose: () => void;
  onMedia: (media: MediaRequest) => void;
  onChecklistDone: (id: number) => void;
  /** Plain reasons the home matches the visitor's filters, if any are set. */
  reasons?: string[];
};

function availability(date: string | null | undefined): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() <= Date.now()) return 'Available now';
  return `Available from ${d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`;
}

/**
 * A listed home picked in the 3D city: a bottom sheet on phones (drag down to close, up to
 * expand) and a side panel on larger screens. Shows only public listing fields; the locality is
 * named, never the address. Photos, video and description come from the public detail endpoint,
 * fetched when the home is opened.
 */
export function ListingCard({ listing, onBack, onClose, onMedia, onChecklistDone, reasons = [] }: Props) {
  const p = listing.property;
  const detail = usePropertyDetail(p.slug);
  const d = detail.data;
  const [booking, setBooking] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [saved, setSaved] = useState(false);
  const [compared, setCompared] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const reported = useRef(false);

  const locality = p.locality?.name ?? '';
  const hasBeds = typeof p.bedrooms === 'number' && p.bedrooms > 0;
  const hasBaths = typeof p.bathrooms === 'number' && p.bathrooms > 0;
  const images = d?.images?.length ? d.images : p.cover_image ? [p.cover_image] : [];
  const photoCount = d?.images ? d.images.length : null;
  const video = d?.video ?? null;
  const hasVideo = Boolean(video) || (detail.status !== 'ready' && p.has_video);
  const available = availability(d?.available_from);
  const inCompare = compared.includes(p.slug);

  useEffect(() => {
    setSaved(readSavedPropertySlugs().includes(p.slug));
    const sync = () => setCompared(readCompare());
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(COMPARE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [p.slug]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!reported.current && ticked.length === INSPECTION_CHECKLIST.length) {
      reported.current = true;
      onChecklistDone(p.id);
    }
  }, [ticked, onChecklistDone, p.id]);

  const toggleSave = () => {
    const current = readSavedPropertySlugs();
    const next = current.includes(p.slug) ? current.filter((s) => s !== p.slug) : [...current, p.slug];
    if (writeSavedPropertySlugs(next)) {
      setSaved(next.includes(p.slug));
      window.dispatchEvent(new Event('aapnu-saved-changed'));
      setNotice(next.includes(p.slug) ? 'Saved on this device' : 'Removed from saved homes');
    }
  };

  const compare = () => {
    const result = toggleCompare(p.slug);
    if (result === 'full') setNotice(`You can compare up to ${COMPARE_MAX} homes. Remove one first.`);
    else if (result === 'added') setNotice('Added to compare');
    else if (result === 'removed') setNotice('Removed from compare');
  };

  const share = async () => {
    const url = absoluteUrl(`/property/${p.slug}`);
    const text = `${listingLabel(p)}${locality ? ` in ${locality}` : ''}, on Aapnu Homes`;
    const card = typeof navigator !== 'undefined' && 'share' in navigator
      ? await makeShareCard({ kicker: locality ? `Home in ${locality}` : 'Listed home', title: p.title, lines: [listingLabel(p), `For ${p.listing_purpose === 'rent' ? 'rent' : 'sale'}`], emoji: '🏠', url })
      : null;
    const result = await shareDiscovery({ title: p.title, text, url }, card);
    if (result === 'copied') setNotice('Link copied');
    else if (result === 'failed') setNotice('Sharing is not available here');
  };

  // Drag the handle: down closes (or collapses when expanded), up expands. Phones only.
  const sheetRef = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const onHandleDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onHandleMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return;
    drag.current.dy = e.clientY - drag.current.y;
    sheetRef.current.style.transform = drag.current.dy > 0 ? `translateY(${drag.current.dy}px)` : '';
  };
  const onHandleUp = () => {
    const dy = drag.current?.dy ?? 0;
    drag.current = null;
    if (sheetRef.current) sheetRef.current.style.transform = '';
    if (dy > 80) {
      if (expanded) setExpanded(false);
      else onClose();
    } else if (dy < -50) setExpanded(true);
  };

  return (
    <aside
      ref={sheetRef}
      className="hq-zone-card hq-listing-card hq-sheet"
      data-expanded={expanded}
      aria-live="polite"
      aria-label={`${p.title} details`}
    >
      <div
        className="hq-sheet-handle"
        role="button"
        tabIndex={0}
        aria-label={expanded ? 'Collapse details' : 'Expand details'}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setExpanded((v) => !v))}
      >
        <span aria-hidden="true" />
      </div>
      <div className="hq-listing-head">
        <button type="button" className="hq-listing-back" onClick={booking ? () => setBooking(false) : onBack}>
          <ArrowLeft aria-hidden="true" /> {booking ? 'Back to details' : locality ? `Homes in ${locality}` : 'Back to homes'}
        </button>
        <div className="hq-listing-head-tools">
          <button type="button" className="hq-zone-close hq-sheet-expand" onClick={() => setExpanded((v) => !v)} aria-label={expanded ? 'Collapse details' : 'Expand details'}>
            {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          </button>
          <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close property details">
            <X aria-hidden="true" />
          </button>
        </div>
      </div>

      {!booking && (
        <button
          type="button"
          className={p.cover_image?.url ? 'hq-listing-photo' : 'hq-listing-photo hq-listing-photo-none'}
          onClick={() => onMedia({ kind: 'photos', title: p.title, images })}
          aria-label={images.length ? `View photos of ${p.title}` : 'No photos shared yet'}
          disabled={images.length === 0}
        >
          {p.cover_image?.url ? (
            <Image src={p.cover_image.url} alt={p.cover_image.alt || p.title} fill sizes="(max-width: 767px) 100vw, 340px" className="object-cover" />
          ) : (
            <span className="hq-listing-photo-empty">
              <ImageOff aria-hidden="true" /> No photos shared yet
            </span>
          )}
          {(photoCount ?? 0) > 0 && (
            <span className="hq-listing-photo-count"><Camera aria-hidden="true" /> {photoCount}</span>
          )}
          {hasVideo && <span className="hq-listing-photo-video"><PlayCircle aria-hidden="true" /> Video</span>}
        </button>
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
            {available && <li><CalendarDays aria-hidden="true" /> {available}</li>}
          </ul>

          {reasons.length > 0 && (
            <ul className="hq-listing-reasons" aria-label="Why this home matches">
              {reasons.map((r) => <li key={r}><Check aria-hidden="true" /> {r}</li>)}
            </ul>
          )}

          <div className="hq-zone-actions hq-sheet-primary">
            <button type="button" className="hq-btn hq-btn-primary" onClick={() => setBooking(true)}>
              <CalendarCheck aria-hidden="true" /> Book site visit
            </button>
            <Link href={`/property/${p.slug}`} className="hq-btn hq-btn-outline">
              View full details <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
          <div className="hq-sheet-actions" role="group" aria-label="More actions">
            <button type="button" onClick={() => onMedia({ kind: 'photos', title: p.title, images })} disabled={images.length === 0}>
              <Camera aria-hidden="true" /> Photos{photoCount ? ` (${photoCount})` : ''}
            </button>
            {hasVideo && (
              <button type="button" onClick={() => video && onMedia({ kind: 'video', title: p.title, video, poster: p.cover_image?.url })} disabled={!video}>
                <PlayCircle aria-hidden="true" /> Watch tour
              </button>
            )}
            <button type="button" onClick={share}><Share2 aria-hidden="true" /> Share</button>
            <button type="button" onClick={toggleSave} aria-pressed={saved}><Heart aria-hidden="true" /> {saved ? 'Saved' : 'Save'}</button>
            <button type="button" onClick={compare} aria-pressed={inCompare}><Scale aria-hidden="true" /> {inCompare ? 'Comparing' : 'Compare'}</button>
          </div>
          {notice && <p className="hq-sheet-notice" role="status">{notice}</p>}

          <div className="hq-sheet-more">
            {detail.status === 'loading' && <p className="hq-zone-listings-note">Loading more details…</p>}
            {d?.description && <p className="hq-listing-desc">{d.description}</p>}
            {d?.amenities && d.amenities.length > 0 && (
              <>
                <p className="hq-zone-label hq-sheet-label">Amenities</p>
                <ul className="hq-listing-amenities">
                  {d.amenities.slice(0, 12).map((a) => <li key={a.slug}>{a.name}</li>)}
                </ul>
              </>
            )}
          </div>

          <div className="hq-checklist">
            <button type="button" className="hq-checklist-toggle" aria-expanded={checklistOpen} onClick={() => setChecklistOpen((v) => !v)}>
              <ClipboardCheck aria-hidden="true" /> Inspection checklist
              <span>{ticked.length}/{INSPECTION_CHECKLIST.length}</span>
            </button>
            {checklistOpen && (
              <ul>
                {INSPECTION_CHECKLIST.map((item, i) => (
                  <li key={item}>
                    <label>
                      <input
                        type="checkbox"
                        checked={ticked.includes(i)}
                        onChange={(e) => setTicked((t) => (e.target.checked ? [...t, i] : t.filter((x) => x !== i)))}
                      />
                      {item}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="hq-listing-note">
            {listing.positioned
              ? 'The building stands in the approximate part of the locality (to about 300 m), not at the property’s exact position.'
              : 'The building in the 3D city is illustrative and shows the locality only, not the property’s exact position.'}
          </p>
        </>
      )}
    </aside>
  );
}
