'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Images, MapPin } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { PropertyImage } from '@/lib/types';

export function PropertyGallery({ images, title }: { images: PropertyImage[]; title: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const [mobileIndex, setMobileIndex] = useState(0);
  const open = (i: number) => setIndex(i);
  const go = (delta: number) => setIndex((i) => (i === null ? null : (i + delta + images.length) % images.length));

  if (images.length === 0) {
    return (
      <div className="property-gallery-empty flex aspect-[16/7] flex-col items-center justify-center rounded-2xl border border-border bg-muted text-center">
        <MapPin className="h-10 w-10 text-accent/70" />
        <p className="mt-3 text-sm font-medium text-muted-foreground">Photos are not available for this property</p>
      </div>
    );
  }

  return (
    <>
      <div className="property-gallery-mobile" aria-label="Swipe through property photos">
        <div className="property-gallery-mobile-track" onScroll={(event) => {
          const track = event.currentTarget;
          const next = Math.round(track.scrollLeft / track.clientWidth);
          setMobileIndex(next);
        }}>
          {images.map((image, i) => <button key={image.id} type="button" onClick={() => open(i)} aria-label={`Open photo ${i + 1} of ${images.length}`}>
            <Image src={image.url} alt={image.alt || `${title} — photo ${i + 1}`} fill priority={i === 0} sizes="100vw" className="object-cover" />
          </button>)}
        </div>
        <span className="property-gallery-mobile-count">{mobileIndex + 1} / {images.length}</span>
        <span className="property-gallery-mobile-hint">Swipe to see photos</span>
      </div>
      <div className="property-gallery-grid grid gap-3 lg:grid-cols-[1.9fr_1fr]">
        <button type="button" onClick={() => open(0)} className="property-gallery-main relative aspect-[16/10] overflow-hidden rounded-2xl bg-muted lg:row-span-2" aria-label="Open photo 1">
          <Image src={images[0].url} alt={images[0].alt || title} fill priority sizes="(max-width: 1024px) 100vw, 66vw" className="object-cover" />
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#17231f]/80 px-3 py-1.5 text-xs font-medium text-white"><Images className="h-3.5 w-3.5" /> 1 / {images.length}</span>
        </button>
        {images.slice(1, 3).map((img, i) => (
          <button key={img.id} type="button" onClick={() => open(i + 1)} className="property-gallery-side relative hidden aspect-[16/10] overflow-hidden rounded-2xl bg-muted lg:block" aria-label={`Open photo ${i + 2}`}>
            <Image src={img.url} alt={`${title} — photo ${i + 2}`} fill sizes="33vw" className="object-cover" />
            {i === 1 && images.length > 3 && (
              <span className="absolute inset-0 flex items-center justify-center bg-[#17231f]/60 text-lg font-semibold text-white">
                <span className="flex items-center gap-2"><Images className="h-5 w-5" /> +{images.length - 3} photos</span>
              </span>
            )}
          </button>
        ))}
      </div>
      {images.length > 1 && <div className="property-gallery-thumbnails mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Property photo thumbnails">
        {images.map((image, i) => <button key={image.id} type="button" onClick={() => open(i)} className="relative h-[68px] w-[92px] flex-none overflow-hidden rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-[76px] sm:w-[108px]" aria-label={`View photo ${i + 1}`}>
          <Image src={image.url} alt={image.alt || `${title} — photo ${i + 1}`} fill sizes="108px" className="object-cover" />
          {i === 0 && <span className="absolute inset-0 border-2 border-accent" aria-hidden="true" />}
        </button>)}
      </div>}

      <Dialog open={index !== null} onOpenChange={(o) => !o && setIndex(null)}>
        <DialogContent className="property-gallery-dialog border-0 bg-black p-0 sm:rounded-xl" onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
          <DialogTitle className="sr-only">{title} photos</DialogTitle>
          {index !== null && (
            <div className="relative aspect-[4/3] w-full sm:aspect-[16/10]">
              <Image src={images[index].url} alt={`${title} — photo ${index + 1}`} fill sizes="100vw" className="object-contain" />
              {images.length > 1 && (
                <>
                  <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white hover:bg-black/70" aria-label="Previous photo">
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white hover:bg-black/70" aria-label="Next photo">
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                {index + 1} / {images.length}
              </span>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
