'use client';

/**
 * Choose Your Floor: a tower photograph with one outline per floor (from floors.json). Hover or
 * tap a floor to light it, read its type and price in the panel, then Enter: the camera glides to
 * that floor, a warm flash, and the apartment's rooms open. Back to Tower plays it in reverse.
 * Photos and SVG only; animation with GSAP.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowLeft, ArrowRight, Building2 } from 'lucide-react';
import { RoomViewer } from './room-viewer';
import {
  DEFAULT_LEVEL,
  FLOORS_URL,
  FLOOR_CONFIG,
  ROOMS,
  TOWER_IMAGE,
  floorInfo,
  floorShapes,
  isFloorsFile,
  roomLabel,
  type FloorShape,
  type RoomPhoto,
  type FloorsFile,
} from './tower-config';
import './tower.css';

type Phase = 'tower' | 'entering' | 'inside' | 'leaving';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

const preloaded = new Set<string>();
function preload(src: string) {
  if (preloaded.has(src) || typeof window === 'undefined') return;
  preloaded.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}

export function TowerExperience({ rooms: roomsProp }: { rooms?: RoomPhoto[] } = {}) {
  const rooms = roomsProp && roomsProp.length > 0 ? roomsProp : ROOMS;
  const reducedMotion = usePrefersReducedMotion();
  const [file, setFile] = useState<FloorsFile | null>(null);
  const [floorsMissing, setFloorsMissing] = useState(false);
  const [selected, setSelected] = useState(DEFAULT_LEVEL);
  const [hovered, setHovered] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('tower');
  const [room, setRoom] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const insideRef = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);

  // Floor outlines: fetched so they can be re-marked without a rebuild. Without them the slider
  // and panel still work; only the outlines on the photo are missing.
  useEffect(() => {
    let cancelled = false;
    fetch(FLOORS_URL, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json) => {
        if (cancelled) return;
        if (isFloorsFile(json)) setFile(json);
        else setFloorsMissing(true);
      })
      .catch(() => !cancelled && setFloorsMissing(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const shapes = useMemo(() => (file ? floorShapes(file) : []), [file]);
  const [imgW, imgH] = file?.image ?? [TOWER_IMAGE.width, TOWER_IMAGE.height];
  const levels = useMemo(() => {
    const fromShapes = shapes.map((s) => s.level);
    const all = fromShapes.length ? fromShapes : FLOOR_CONFIG.map((f) => f.level);
    return { min: Math.min(...all), max: Math.max(...all) };
  }, [shapes]);

  // Keep the selection on a real floor once the outlines arrive.
  useEffect(() => {
    setSelected((level) => Math.min(levels.max, Math.max(levels.min, level)));
  }, [levels]);

  // The panel and the Enter button always describe the selected floor; hover only previews.
  const info = floorInfo(selected);
  const preview = hovered !== null && hovered !== selected ? hovered : null;
  const selectedShape = shapes.find((s) => s.level === selected) ?? null;
  const previewShape = preview !== null ? shapes.find((s) => s.level === preview) ?? null : null;
  const busy = phase !== 'tower';

  /* ---------- Enter: glide to the floor, warm flash, open the apartment ---------- */

  const focusPoint = useCallback(
    (level: number) => {
      const s: FloorShape | undefined = shapes.find((f) => f.level === level);
      if (s) return { x: s.cx, y: s.cy, h: s.height };
      // No outlines: estimate along the tower's height.
      const t = (levels.max - level) / Math.max(1, levels.max - levels.min);
      return { x: imgW / 2, y: imgH * (0.1 + t * 0.65), h: imgH * 0.033 };
    },
    [shapes, levels, imgW, imgH]
  );

  const enter = () => {
    if (busy) return;
    setHovered(null);
    setRoom(0);
    preload(rooms[0].src);
    setPhase('entering');
  };

  // Build and play the timeline once the apartment layer is in the DOM.
  useLayoutEffect(() => {
    if (phase !== 'entering') return;
    const viewport = viewportRef.current;
    const camera = cameraRef.current;
    const frame = frameRef.current;
    const flash = flashRef.current;
    const inside = insideRef.current;
    if (!viewport || !camera || !frame || !flash || !inside) return;

    const vp = viewport.getBoundingClientRect();
    const fr = frame.getBoundingClientRect();
    const p = focusPoint(selected);
    const k = fr.width / imgW;
    const px = fr.left - vp.left + p.x * k;
    const py = fr.top - vp.top + p.y * k;
    // Close enough that the floor fills a good part of the view.
    const s = gsap.utils.clamp(2.4, 5, (vp.height * 0.18) / Math.max(1, p.h * k));
    const tx = vp.width / 2 - s * px;
    const ty = vp.height / 2 - s * py;

    const quick = reducedMotion;
    const tl = gsap.timeline({
      defaults: { ease: 'power3.inOut' },
      onComplete: () => {
        setPhase('inside');
      },
      onReverseComplete: () => {
        gsap.set(camera, { clearProps: 'transform' });
        setPhase('tower');
      },
    });
    tl.set(camera, { transformOrigin: '0 0' })
      .set(inside, { autoAlpha: 0, scale: 1.12 })
      .set(flash, { autoAlpha: 0 })
      .to(camera, { x: tx, y: ty, scale: s, duration: quick ? 0.01 : 1.5 }, 0)
      .to(flash, { autoAlpha: 0.9, duration: quick ? 0.01 : 0.45, ease: 'power2.in' }, quick ? 0 : 1.05)
      .to(inside, { autoAlpha: 1, scale: 1, duration: quick ? 0.2 : 0.9, ease: 'power2.out' }, quick ? 0 : 1.4)
      .to(flash, { autoAlpha: 0, duration: quick ? 0.01 : 0.8, ease: 'power2.out' }, quick ? 0.2 : 1.5);
    timeline.current = tl;
    return () => {
      // Only on unmount: the timeline lives on for Back to Tower.
    };
  }, [phase, selected, focusPoint, imgW, reducedMotion]);

  const back = () => {
    if (phase !== 'inside' || !timeline.current) return;
    setPhase('leaving');
    timeline.current.timeScale(reducedMotion ? 4 : 1.25).reverse();
  };

  // Focus follows the experience: Back button inside, Enter button on return.
  useEffect(() => {
    if (phase === 'inside') backButton.current?.focus({ preventScroll: true });
    if (phase === 'tower' && timeline.current) {
      enterButton.current?.focus({ preventScroll: true });
      timeline.current.kill();
      timeline.current = null;
    }
  }, [phase]);

  // Escape leaves the apartment.
  useEffect(() => {
    if (phase !== 'inside') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => () => void timeline.current?.kill(), []);

  /* ---------- floor label position (percent of the photo) ---------- */
  const labelAt = (s: FloorShape) => ({ left: `${((s.right + 14) / imgW) * 100}%`, top: `${(s.cy / imgH) * 100}%` });
  const inApartment = phase !== 'tower';

  return (
    <section ref={sectionRef} id="choose-your-floor" className="tw-section" aria-label="Choose your floor: an interactive apartment tower" data-phase={phase}>
      <div ref={viewportRef} className="tw-viewport">
        <div ref={cameraRef} className="tw-camera">
          <div ref={frameRef} className="tw-frame" style={{ aspectRatio: `${imgW} / ${imgH}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- exact pixel alignment with the SVG outlines */}
            <img
              className="tw-photo"
              src={TOWER_IMAGE.src}
              alt="Illustrative luxury apartment tower at dusk"
              width={imgW}
              height={imgH}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            {shapes.length > 0 && (
              <svg
                className="tw-floors"
                viewBox={`0 0 ${imgW} ${imgH}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                onPointerLeave={() => setHovered(null)}
              >
                <defs>
                  <linearGradient id="tw-glow" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#FFD58A" stopOpacity="0.75" />
                    <stop offset="0.55" stopColor="#F2B45A" stopOpacity="0.55" />
                    <stop offset="1" stopColor="#E99A3C" stopOpacity="0.7" />
                  </linearGradient>
                </defs>
                {shapes.map((s) => (
                  <polygon
                    key={s.level}
                    className="tw-floor"
                    data-active={s.level === (preview ?? selected)}
                    data-selected={s.level === selected}
                    data-sold={!floorInfo(s.level).available}
                    points={s.points.map((p) => p.join(',')).join(' ')}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && !busy && setHovered(s.level)}
                    onClick={() => {
                      if (busy) return;
                      // A second click on the selected floor goes inside.
                      if (s.level === selected) enter();
                      else {
                        setSelected(s.level);
                        setHovered(null);
                      }
                    }}
                  />
                ))}
              </svg>
            )}
            {selectedShape && !inApartment && !previewShape && (
              <button
                type="button"
                className="tw-floor-label tw-floor-label-enter"
                style={labelAt(selectedShape)}
                onClick={enter}
                disabled={busy}
                tabIndex={-1}
                aria-hidden="true"
              >
                <span>Level</span> {selected} <em>Enter ›</em>
              </button>
            )}
            {previewShape && preview !== null && !inApartment && (
              <div className="tw-floor-label tw-floor-label-preview" style={labelAt(previewShape)} aria-hidden="true">
                <span>Level</span> {preview} · {floorInfo(preview).price}
                <em>Click to select</em>
              </div>
            )}
          </div>
        </div>
        <div className="tw-shade" aria-hidden="true" />
      </div>

      {/* Intro, over the sky. */}
      <div className="tw-intro" aria-hidden={inApartment}>
        <p className="tw-kicker">
          <Building2 aria-hidden="true" /> AAPNU HOMES · INTERACTIVE TOWER
        </p>
        <h2>
          Choose your floor.
          <br />
          <em>Step inside.</em>
        </h2>
        <p className="tw-intro-text">Tap a floor to select it, then enter the apartment and walk through its rooms.</p>
      </div>

      {/* Floor panel */}
      <div className="tw-panel" aria-hidden={inApartment} data-hidden={inApartment}>
        <p className="tw-panel-eyebrow">Choose Your Floor</p>
        <button
          type="button"
          className="tw-panel-main"
          onClick={enter}
          disabled={busy}
          aria-label={`Enter level ${selected}: ${info.type}, ${info.price}, ${info.available ? 'available' : 'booked'}`}
        >
          <div className="tw-level" aria-live="polite">
            <span className="tw-level-label">Level</span>
            <span className="tw-level-number">{selected}</span>
          </div>
          <dl className="tw-facts">
            <div>
              <dt>Apartment</dt>
              <dd>{info.type}</dd>
            </div>
            <div>
              <dt>Indicative price</dt>
              <dd className="tw-price">{info.price}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd data-available={info.available}>{info.available ? 'Available' : 'Booked'}</dd>
            </div>
          </dl>
          <span className="tw-panel-go" aria-hidden="true">
            View apartment <ArrowRight />
          </span>
        </button>
        <label className="tw-slider">
          <span className="sr-only">Select a floor</span>
          <span aria-hidden="true">{levels.min}</span>
          <input
            type="range"
            min={levels.min}
            max={levels.max}
            step={1}
            value={selected}
            disabled={busy}
            onChange={(e) => {
              setHovered(null);
              setSelected(Number(e.target.value));
            }}
            aria-valuetext={`Level ${selected}, ${floorInfo(selected).type}, ${floorInfo(selected).price}`}
          />
          <span aria-hidden="true">{levels.max}</span>
        </label>
        <button
          ref={enterButton}
          type="button"
          className="tw-enter"
          onClick={enter}
          onPointerEnter={() => preload(rooms[0].src)}
          onFocus={() => preload(rooms[0].src)}
          disabled={busy}
        >
          Enter level {selected} <ArrowRight aria-hidden="true" />
        </button>
        <p className="tw-note">
          Concept tower for illustration. Floors, layouts and prices are examples, not a listed property.
          {floorsMissing && ' Floor outlines are unavailable; use the slider.'}
        </p>
      </div>

      {/* Warm flash between tower and apartment */}
      <div ref={flashRef} className="tw-flash" aria-hidden="true" />

      {/* Apartment */}
      {inApartment && (
        <div ref={insideRef} className="tw-inside" role="dialog" aria-label={`Level ${selected} apartment`} aria-modal="false">
          <RoomViewer key={rooms[room].src} src={rooms[room].src} label={roomLabel(rooms[room])} alt={`${roomLabel(rooms[room])}, level ${selected}`} reducedMotion={reducedMotion} />
          <div className="tw-inside-top">
            <button ref={backButton} type="button" className="tw-back" onClick={back} disabled={phase !== 'inside'}>
              <ArrowLeft aria-hidden="true" /> Back to Tower
            </button>
            <div className="tw-inside-chip">
              <p>
                <strong>Level {selected}</strong> · {floorInfo(selected).type} · {floorInfo(selected).price}
              </p>
              <span>Illustrative interior</span>
            </div>
          </div>
          <div className="tw-rooms" role="group" aria-label="Rooms">
            {rooms.map((r, i) => (
              <button
                key={r.src}
                type="button"
                aria-pressed={room === i}
                onClick={() => setRoom(i)}
                onPointerEnter={() => preload(r.src)}
                onFocus={() => preload(r.src)}
              >
                {roomLabel(r)}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
