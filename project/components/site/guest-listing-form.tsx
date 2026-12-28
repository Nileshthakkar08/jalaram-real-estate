'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ImagePlus, X } from 'lucide-react';
import { PropertyForm } from '@/components/property/property-form';
import { Section } from '@/components/shared/section';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { BUSINESS } from '@/lib/business';

const MAX_PHOTOS = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Turns the form payload into multipart fields Laravel reads (arrays as key[], booleans as 1/0). */
function toFormData(payload: Record<string, unknown>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value)) value.forEach((v) => fd.append(`${key}[]`, String(v)));
    else if (typeof value === 'boolean') fd.append(key, value ? '1' : '0');
    else fd.append(key, String(value));
  }
  return fd;
}

/**
 * Full listing form for visitors without an owner account. The listing goes to the team's review
 * queue; the team calls the visitor to verify it before it is published.
 */
export function GuestListingForm() {
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState<{ reference: string; message: string } | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => photos.map((file) => URL.createObjectURL(file)), [photos]);

  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const addPhotos = (list: FileList | null) => {
    if (!list) return;
    const picked = Array.from(list);
    const valid = picked.filter((f) => PHOTO_TYPES.includes(f.type) && f.size <= MAX_BYTES);
    const room = MAX_PHOTOS - photos.length;
    const notes: string[] = [];
    if (valid.length < picked.length) notes.push('Some files were skipped: photos must be JPEG, PNG or WebP and 5 MB or smaller.');
    if (valid.length > room) notes.push(`Only ${MAX_PHOTOS} photos can be added.`);
    setPhotoNote(notes.join(' ') || null);
    setPhotos((prev) => [...prev, ...valid.slice(0, Math.max(room, 0))]);
  };

  if (done) {
    return (
      <div className="workspace-panel mx-auto max-w-xl rounded-xl border border-border bg-card p-8 text-center" role="status">
        <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
        <h2 className="mt-4 font-serif text-2xl font-bold">Listing received</h2>
        <p className="mt-2 text-sm text-muted-foreground">{done.message}</p>
        <p className="mt-4 text-sm">
          Your reference: <strong className="font-mono">{done.reference}</strong>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-lg border border-border px-5 py-2.5 text-sm font-semibold hover:bg-muted">Back to home</Link>
          <Link href="/properties" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Browse properties</Link>
        </div>
      </div>
    );
  }

  return (
    <PropertyForm
      guest
      submitLabel="Submit listing"
      onSubmit={async (payload) => {
        const fd = toFormData(payload);
        photos.forEach((file) => fd.append('images[]', file));
        fd.append('consent_contact', consent ? '1' : '0');
        fd.append('website', honeypot.current?.value ?? '');
        fd.append('source_page', window.location.pathname);
        const res = await api.post<{ data: { reference: string }; message: string }>('/property-submissions', fd);
        setDone({ reference: res.data.reference, message: res.message });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      renderExtras={(errors) => {
        const photoError = errors.images ?? Object.entries(errors).find(([k]) => k.startsWith('images.'))?.[1];
        return (
          <>
            <Section title={`Photos * (${photos.length}/${MAX_PHOTOS})`}>
              <p className="mb-4 text-sm text-muted-foreground">
                Add at least one clear photo. Listings with 3 or more photos of each room get more enquiries. JPEG, PNG or WebP, up to 5 MB each.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {previews.map((url, i) => (
                  <div key={url} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a file that is not uploaded yet */}
                    <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                      aria-label={`Remove photo ${i + 1}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-border text-sm text-muted-foreground hover:border-primary hover:text-primary">
                    <ImagePlus className="h-6 w-6" aria-hidden="true" />
                    Add photos
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        addPhotos(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              {photoNote && <p className="mt-3 text-sm text-muted-foreground">{photoNote}</p>}
              {photoError && <p className="mt-3 text-sm text-destructive" role="alert">{photoError}</p>}
            </Section>

            <div className="space-y-2">
              {/* Honeypot — hidden from people, filled in by bots. */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="guest-website">Website</label>
                <input id="guest-website" ref={honeypot} tabIndex={-1} autoComplete="off" />
              </div>
              <div className="flex items-start gap-2">
                <Checkbox id="guest-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} aria-invalid={!!errors.consent_contact} />
                <Label htmlFor="guest-consent" className="text-sm font-normal leading-relaxed text-muted-foreground">
                  I am the owner (or authorised by the owner) and agree to be contacted by {BUSINESS.name} about this listing, as described in the{' '}
                  <a href="/privacy-policy" className="underline" target="_blank">privacy policy</a>. *
                </Label>
              </div>
              {errors.consent_contact && <p className="text-sm text-destructive" role="alert">{errors.consent_contact}</p>}
            </div>
          </>
        );
      }}
    />
  );
}
