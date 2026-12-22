'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useProgress } from '@react-three/drei';
import { ArrowLeft, ArrowRight, Hand, Minus, Moon, Paintbrush, Plus, RotateCcw, Sofa, Sun, X } from 'lucide-react';
import { WebGLBoundary } from '@/components/three/webgl-boundary';
import { usePrefersReducedMotion } from '@/lib/three/capability';
import type { QuestZone } from '@/lib/home-quest/zones';
import {
  FLOOR_CHOICES,
  FLOOR_OPTIONS,
  FURNITURE_CHOICES,
  ROOMS,
  WALL_PAINTS,
  defaultDesign,
  roomArea,
  type ApartmentDesign,
  type FurnitureSlot,
  type RoomId,
} from '@/components/three/apartment/plan';
import type { TourCommand, TourView } from '@/components/three/apartment/apartment-scene';

const ApartmentScene = dynamic(() => import('@/components/three/apartment/apartment-scene'), { ssr: false, loading: () => null });

const TOUR_ROOMS = ROOMS.filter((r) => r.tour);

const FURNITURE_FOR_ROOM: Partial<Record<RoomId, FurnitureSlot[]>> = {
  living: ['sofa', 'coffeeTable', 'accentChair'],
  bedroom: ['bed'],
};

const SLOT_LABEL: Record<FurnitureSlot, string> = { sofa: 'Sofa', coffeeTable: 'Coffee table', accentChair: 'Accent chair', bed: 'Bed' };

function LoadingVeil({ ready }: { ready: boolean }) {
  const { progress, active } = useProgress();
  if (ready) return null;
  const pct = Math.round(active ? progress : Math.max(progress, 5));
  return (
    <div className="hq-tour-loading" role="status" aria-live="polite">
      <p className="hq-eyebrow">Sample home</p>
      <p className="hq-tour-loading-title">Furnishing the apartment…</p>
      <div className="hq-tour-loading-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
      <p className="hq-tour-loading-pct">{pct}%</p>
    </div>
  );
}

/** `zone`: the area the visitor picked; `cityZones`: all current zones, for the view from the windows. */
export function ApartmentTour({ zone, cityZones, lowPower, onClose }: { zone: QuestZone; cityZones: QuestZone[]; lowPower: boolean; onClose: () => void }) {
  const reducedMotion = usePrefersReducedMotion();
  const [design, setDesign] = useState<ApartmentDesign>(defaultDesign);
  const [view, setView] = useState<TourView>('overview');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState(true);
  const [command, setCommand] = useState<TourCommand | null>(null);
  const commandId = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const zoneInfo = zone;

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const send = (type: TourCommand['type']) => {
    commandId.current += 1;
    setCommand({ id: commandId.current, type });
  };

  const room = view === 'overview' ? null : ROOMS.find((r) => r.id === view) ?? null;
  const area = room ? roomArea(room.rect) : null;
  const setPaint = (id: RoomId, paint: ApartmentDesign['paint'][RoomId]) => setDesign((d) => ({ ...d, paint: { ...d.paint, [id]: paint } }));
  const setFloor = (id: RoomId, floor: ApartmentDesign['floor'][RoomId]) => setDesign((d) => ({ ...d, floor: { ...d.floor, [id]: floor } }));
  const setFurniture = (slot: FurnitureSlot, value: string) => setDesign((d) => ({ ...d, furniture: { ...d.furniture, [slot]: value } as ApartmentDesign['furniture'] }));
  const handleView = useCallback((next: TourView) => setView(next), []);

  // Rendered at the end of <body> so no page section's stacking context (or the site header) can cover it.
  return createPortal(
    <div className="hq-tour" role="dialog" aria-modal="true" aria-label={`Sample home tour in ${zoneInfo?.name ?? 'Ahmedabad'}`}>
      <div className="hq-tour-stage" data-ready={ready}>
        {!failed ? (
          <WebGLBoundary fallback={null} onError={() => setFailed(true)}>
            <ApartmentScene
              zone={zone}
              cityZones={cityZones}
              design={design}
              view={view}
              command={command}
              reducedMotion={reducedMotion}
              lowPower={lowPower}
              onView={handleView}
              onReady={() => setReady(true)}
            />
          </WebGLBoundary>
        ) : (
          <div className="hq-tour-failed">
            <p>The 3D tour could not start on this device.</p>
            <button type="button" className="hq-btn hq-btn-primary" onClick={onClose}>Back to the city</button>
          </div>
        )}
        <LoadingVeil ready={ready || failed} />
      </div>

      <header className="hq-tour-top">
        <button ref={closeRef} type="button" className="hq-tour-back" onClick={onClose}>
          <ArrowLeft aria-hidden="true" /> <span>City</span>
        </button>
        <div className="hq-tour-title">
          <p className="hq-eyebrow">Sample home · {zoneInfo?.name}</p>
          <h2>{room ? room.label : 'Your sample apartment'}</h2>
        </div>
        <div className="hq-tour-top-actions">
          <button
            type="button"
            className="hq-tour-toggle"
            aria-pressed={design.night}
            onClick={() => setDesign((d) => ({ ...d, night: !d.night }))}
            aria-label={design.night ? 'Switch to daylight' : 'Switch to evening lighting'}
          >
            {design.night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            <span>{design.night ? 'Day' : 'Evening'}</span>
          </button>
          <button type="button" className="hq-tour-icon" onClick={() => setPanel((p) => !p)} aria-pressed={panel} aria-label={panel ? 'Hide design panel' : 'Show design panel'}>
            <Paintbrush aria-hidden="true" />
          </button>
          <button type="button" className="hq-tour-icon" onClick={onClose} aria-label="Close tour">
            <X aria-hidden="true" />
          </button>
        </div>
      </header>

      <nav className="hq-tour-rooms" aria-label="Rooms">
        <button type="button" aria-pressed={view === 'overview'} onClick={() => setView('overview')}>Overview</button>
        {TOUR_ROOMS.map((r) => (
          <button key={r.id} type="button" aria-pressed={view === r.id} onClick={() => setView(r.id)}>
            {r.label}
          </button>
        ))}
      </nav>

      <div className="hq-tour-controls">
        <p className="hq-tour-hint">
          <Hand aria-hidden="true" />
          {view === 'overview' ? 'Drag to turn the home. Pick a room, or tap any floor to step inside.' : 'Drag to look around. Tap the floor to walk there.'}
        </p>
        <div className="hq-tour-zoom">
          <button type="button" onClick={() => send('zoom-in')} aria-label="Zoom in"><Plus aria-hidden="true" /></button>
          <button type="button" onClick={() => send('zoom-out')} aria-label="Zoom out"><Minus aria-hidden="true" /></button>
        </div>
      </div>

      {panel && (
        <aside className="hq-tour-panel" aria-label="Room details and design">
          {room && area ? (
            <section>
              <p className="hq-eyebrow">Room details</p>
              <h3>{room.label}</h3>
              <p className="hq-tour-area">
                About {area.w.toFixed(1)} m × {area.d.toFixed(1)} m · {Math.round(area.m2)} m² ({area.sqft} sq ft)
              </p>
              <ul className="hq-tour-features">
                {room.features.map((f) => <li key={f}>{f}</li>)}
              </ul>

              {!room.outdoor && room.id !== 'bathroom' && (
                <fieldset className="hq-tour-field">
                  <legend>Wall colour</legend>
                  <div className="hq-swatches">
                    {WALL_PAINTS.map((paint) => (
                      <button
                        key={paint.id}
                        type="button"
                        className="hq-swatch"
                        style={{ background: paint.color }}
                        aria-pressed={design.paint[room.id] === paint.id}
                        aria-label={paint.label}
                        title={paint.label}
                        onClick={() => setPaint(room.id, paint.id)}
                      />
                    ))}
                  </div>
                </fieldset>
              )}

              {FLOOR_CHOICES[room.id].length > 1 && (
                <fieldset className="hq-tour-field">
                  <legend>Flooring</legend>
                  <div className="hq-chip-row">
                    {FLOOR_CHOICES[room.id].map((id) => {
                      const option = FLOOR_OPTIONS.find((f) => f.id === id)!;
                      return (
                        <button key={id} type="button" className="hq-floor-chip" aria-pressed={design.floor[room.id] === id} onClick={() => setFloor(room.id, id)}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/textures/apartment/${option.texture}_diff.webp`} alt="" width={28} height={28} loading="lazy" />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {(FURNITURE_FOR_ROOM[room.id] ?? []).map((slot) => (
                <fieldset key={slot} className="hq-tour-field">
                  <legend><Sofa aria-hidden="true" /> {SLOT_LABEL[slot]}</legend>
                  <div className="hq-chip-row">
                    {FURNITURE_CHOICES[slot].map((choice) => (
                      <button key={choice.id} type="button" className="hq-floor-chip" aria-pressed={design.furniture[slot] === choice.id} onClick={() => setFurniture(slot, choice.id)}>
                        {choice.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </section>
          ) : (
            <section>
              <p className="hq-eyebrow">Overview</p>
              <h3>A furnished sample home</h3>
              <p className="hq-tour-area">Living and dining, kitchen, bedroom, bathroom, balcony and entrance foyer, on a high floor.</p>
              <p className="hq-tour-note">Pick a room to see its size, change the wall colour and flooring, and try different furniture.</p>
            </section>
          )}

          <div className="hq-tour-panel-foot">
            <button type="button" className="hq-btn hq-btn-ghost-active" onClick={() => setDesign((d) => ({ ...defaultDesign(), night: d.night }))}>
              <RotateCcw aria-hidden="true" /> Reset design
            </button>
            {zoneInfo && (
              <Link href={`/areas/${zoneInfo.localitySlug}`} className="hq-btn hq-btn-primary">
                Homes in {zoneInfo.name} <ArrowRight aria-hidden="true" />
              </Link>
            )}
          </div>
          <p className="hq-tour-disclaimer">Illustrative sample home with example furniture. It is not a listed property, and sizes are approximate.</p>
        </aside>
      )}
    </div>,
    document.body
  );
}
