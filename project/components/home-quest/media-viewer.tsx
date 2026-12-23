'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Expand, ImageOff, X } from 'lucide-react';
import type { PropertyImage, PropertyVideo } from '@/lib/types';

export type MediaRequest =
  | { kind: 'photos'; title: string; images: PropertyImage[]; start?: number }
  | { kind: 'video'; title: string; video: PropertyVideo; poster?: string | null };

/**
 * Photo gallery and video tour over the city. Only the listing's own uploaded media is shown;
 * photos load one at a time (thumbnails lazily) and the video loads only after it is opened.
 */
export function MediaViewer({ media, onClose }: { media: MediaRequest; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(media.kind === 'photos' ? Math.min(media.start ?? 0, Math.max(0, media.images.length - 1)) : 0);
  const [broken, setBroken] = useState<Record<number, boolean>>({});
  const count = media.kind === 'photos' ? media.images.length : 0;
  const go = useCallback((delta: number) => count > 0 && setIndex((i) => (i + delta + count) % count), [count]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  // Horizontal swipe between photos.
  const startX = useRef<number | null>(null);
  const onPointerDown = (e: React.PointerEvent) => (startX.current = e.clientX);
  const onPointerUp = (e: React.PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  };

  const fullscreen = () => {
    const el = ref.current;
    if (!el) return;
    if (document.fullscreenElement === el) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  };

  const image = media.kind === 'photos' ? media.images[index] : null;

  // Above the site header: rendered into the page body, or into the full-screen city when it is
  // full screen (only the full-screen element's own subtree is visible then).
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => setHost(document.fullscreenElement ?? document.body), []);
  if (!host) return null;

  return createPortal(
    <div ref={ref} className="hq-media" role="dialog" aria-modal="true" aria-label={media.kind === 'photos' ? `Photos of ${media.title}` : `Video tour of ${media.title}`}>
      <div className="hq-media-top">
        <p>
          <strong>{media.title}</strong>
          {media.kind === 'photos' && count > 0 && <span> · {index + 1} / {count}</span>}
          {media.kind === 'video' && <span> · Video tour</span>}
        </p>
        <div>
          <button type="button" onClick={fullscreen} aria-label="Full screen"><Expand aria-hidden="true" /></button>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button>
        </div>
      </div>

      {media.kind === 'video' ? (
        <div className="hq-media-stage">
          {/* preload="none": nothing downloads until the visitor presses play. */}
          <video className="hq-media-video" controls preload="none" playsInline poster={media.poster ?? undefined}>
            <source src={media.video.url} type={media.video.mime} />
            Your browser cannot play this video.
          </video>
        </div>
      ) : count === 0 ? (
        <div className="hq-media-stage hq-media-empty">
          <ImageOff aria-hidden="true" />
          <p>No photos have been shared for this home yet.</p>
        </div>
      ) : (
        <>
          <div className="hq-media-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
            {image && !broken[image.id] ? (
              <Image
                key={image.id}
                src={image.url}
                alt={image.alt || `${media.title}, photo ${index + 1}`}
                fill
                sizes="100vw"
                className="hq-media-img"
                onError={() => setBroken((b) => ({ ...b, [image.id]: true }))}
              />
            ) : (
              <div className="hq-media-empty">
                <ImageOff aria-hidden="true" />
                <p>This photo could not be loaded.</p>
              </div>
            )}
            {count > 1 && (
              <>
                <button type="button" className="hq-media-nav hq-media-prev" onClick={() => go(-1)} aria-label="Previous photo"><ChevronLeft aria-hidden="true" /></button>
                <button type="button" className="hq-media-nav hq-media-next" onClick={() => go(1)} aria-label="Next photo"><ChevronRight aria-hidden="true" /></button>
              </>
            )}
          </div>
          {count > 1 && (
            <ol className="hq-media-thumbs" aria-label="All photos">
              {media.images.map((img, i) => (
                <li key={img.id}>
                  <button type="button" aria-current={i === index} aria-label={`Photo ${i + 1}`} onClick={() => setIndex(i)}>
                    <Image src={img.url} alt="" fill sizes="88px" loading="lazy" className="object-cover" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>,
    host
  );
}
