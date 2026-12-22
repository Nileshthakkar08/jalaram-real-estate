'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Hand, ImageOff } from 'lucide-react';

/**
 * One interior photograph, shown edge to edge.
 * - About 2:1 or wider: a 360° panorama that wraps round as you drag.
 * - Otherwise: the photo fills the view; when it is wider than the screen (phones), drag to look
 *   across it. A slow drift keeps it alive (off with reduced motion).
 */
export function RoomViewer({ src, alt, label, reducedMotion }: { src: string; alt: string; label?: string; reducedMotion: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<HTMLDivElement>(null);
  const driftRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const offset = useRef(0);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [failed, setFailed] = useState(false);

  const panorama = !!size && size.w / size.h >= 1.9;
  // Rendered size: fill the height; never narrower than the view.
  const scale = size && box.h ? Math.max(box.h / size.h, box.w / size.w) : 1;
  const imgW = size ? size.w * scale : 0;
  const imgH = size ? size.h * scale : 0;
  const overflow = Math.max(0, imgW - box.w);
  const draggable = !failed && (panorama || overflow > 24);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const apply = useCallback(
    (x: number) => {
      if (!panRef.current) return;
      if (panorama && imgW > 0) {
        // Wrap round: two copies side by side.
        const wrapped = ((x % imgW) + imgW) % imgW;
        offset.current = wrapped;
        panRef.current.style.transform = `translate3d(${-wrapped}px,0,0)`;
      } else {
        const clamped = Math.min(overflow, Math.max(0, x));
        offset.current = clamped;
        panRef.current.style.transform = `translate3d(${-clamped}px,0,0)`;
      }
    },
    [panorama, imgW, overflow]
  );

  // Start centred whenever the photo or the view changes.
  useLayoutEffect(() => {
    apply(panorama ? 0 : overflow / 2);
  }, [apply, panorama, overflow, src]);

  // Slow drift: a gentle push-in that eases back, so the photo never feels frozen.
  useEffect(() => {
    const el = driftRef.current;
    if (!el || reducedMotion) return;
    const tween = gsap.fromTo(el, { scale: 1.0 }, { scale: 1.06, xPercent: -1, yPercent: -0.6, duration: 16, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    return () => {
      tween.kill();
    };
  }, [src, reducedMotion]);

  // Smoothed dragging with momentum.
  const velocity = useRef(0);
  const glide = useRef<gsap.core.Tween | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (!draggable) return;
    glide.current?.kill();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, start: offset.current };
    velocity.current = 0;
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const next = d.start - (e.clientX - d.x);
    velocity.current = next - offset.current;
    apply(next);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    const state = { x: offset.current };
    glide.current = gsap.to(state, { x: offset.current + velocity.current * 14, duration: 0.9, ease: 'power3.out', onUpdate: () => apply(state.x) });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!draggable) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const state = { x: offset.current };
      glide.current?.kill();
      glide.current = gsap.to(state, { x: offset.current + (e.key === 'ArrowRight' ? 1 : -1) * box.w * 0.25, duration: 0.6, ease: 'power2.out', onUpdate: () => apply(state.x) });
    }
  };
  useEffect(() => () => void glide.current?.kill(), []);

  if (failed) {
    return (
      <div className="tw-room-box tw-room-missing" role="img" aria-label={`${label ?? 'Room'} photo unavailable`}>
        <div>
          <ImageOff aria-hidden="true" />
          <p>{label ?? 'This room'}</p>
          <span>Photo unavailable right now. Try another room.</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      className="tw-room-box"
      data-draggable={draggable}
      data-dragging={dragging}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
      tabIndex={draggable ? 0 : -1}
      role="img"
      aria-label={draggable ? `${alt}. Drag or use the arrow keys to look around.` : alt}
    >
      <div ref={driftRef} className="tw-room-drift">
        <div ref={panRef} className="tw-room-pan" style={{ width: panorama ? imgW * 2 : imgW, height: imgH, top: (box.h - imgH) / 2 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- plain img: needs natural size for panning */}
          <img
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setFailed(true)}
            style={{ width: imgW || '100%', height: imgH || '100%' }}
          />
          {panorama && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" aria-hidden="true" draggable={false} style={{ width: imgW, height: imgH }} />
          )}
        </div>
      </div>
      {draggable && (
        <span className="tw-room-hint" aria-hidden="true">
          <Hand /> {panorama ? 'Drag to look around 360°' : 'Drag to look around'}
        </span>
      )}
    </div>
  );
}
