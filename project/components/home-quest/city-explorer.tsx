'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BedDouble, Box, Building2, ChevronRight, ChevronsDown, Compass, DoorOpen, Map as MapIcon, Maximize2, Minimize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { WebGLBoundary } from '@/components/three/webgl-boundary';
import { canLoad3D, useInViewOnce, usePrefersReducedMotion } from '@/lib/three/capability';
import { CHARACTER_LABEL, zoneById, zonesFromLocalities, type LocalityLike, type QuestZone, type ZoneId } from '@/lib/home-quest/zones';
import { withZoneVisited } from '@/lib/home-quest/progress';
import { useQuestProgress } from '@/lib/home-quest/use-progress';
import { listingPrice } from '@/lib/format';
import { placeListings, takenSlotKeys, type PlacedListing } from '@/lib/home-quest/listings';
import { useZoneListings } from '@/lib/home-quest/use-zone-listings';
import { cityLayout } from '@/components/three/city/layout';
import type { CityCommand } from '@/components/three/city/ahmedabad-city-scene';
import { CityMap2D } from './city-map-2d';
import { ListingCard } from './listing-card';
import { LandmarkCard } from './landmark-card';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';

// The interior tour (models, textures, its own canvas) loads only when a visitor opens it.
const ApartmentTour = dynamic(() => import('./apartment-tour').then((m) => m.ApartmentTour), { ssr: false, loading: () => null });

const AhmedabadCityScene = dynamic(() => import('@/components/three/city/ahmedabad-city-scene'), {
  ssr: false,
  loading: () => null,
});

type View = '2d' | '3d';
type SceneState = 'idle' | 'loading' | 'ready' | 'failed';

function useOnScreen(ref: React.RefObject<HTMLElement>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.02 });
    observer.observe(ref.current);
    const onVisibility = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ref]);
  return visible;
}

type ExplorerProps = {
  /** `full`: edge-to-edge, screen-high stage (home page) without the chip rows below it. */
  variant?: 'card' | 'full';
  /** Shown as a Minimize button in the toolbar when given. */
  onMinimize?: () => void;
  /**
   * The site's localities (from the localities API). Only those with published listings become
   * zones, so the city shows exactly where homes are listed.
   */
  localities: readonly LocalityLike[] | null;
};

export function CityExplorer({ variant = 'card', onMinimize, localities }: ExplorerProps) {
  const full = variant === 'full';
  const zones = useMemo(() => zonesFromLocalities(localities), [localities]);
  const layout = useMemo(() => cityLayout(zones), [zones]);
  const stageRef = useRef<HTMLDivElement>(null);
  const inView = useInViewOnce(stageRef, '100px');
  const onScreen = useOnScreen(stageRef);
  const reducedMotion = usePrefersReducedMotion();
  const { progress, update } = useQuestProgress();

  const [view, setView] = useState<View>('2d');
  const [sceneState, setSceneState] = useState<SceneState>('idle');
  const [lowPower, setLowPower] = useState(false);
  const [selected, setSelected] = useState<ZoneId | null>(null);
  const [hovered, setHovered] = useState<ZoneId | null>(null);
  const [command, setCommand] = useState<CityCommand | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [tourZone, setTourZone] = useState<QuestZone | null>(null);
  const [selectedListing, setSelectedListing] = useState<number | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkId | null>(null);
  const commandId = useRef(0);
  // Full-screen city on the home page: the wheel scrolls the page; a short tip explains zooming.
  const [coarse, setCoarse] = useState(false);
  const [zoomTip, setZoomTip] = useState(false);
  useEffect(() => setCoarse(window.matchMedia('(pointer: coarse)').matches), []);
  useEffect(() => {
    const el = stageRef.current;
    if (!full || !el) return;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || !(e.target instanceof HTMLCanvasElement)) return;
      setZoomTip(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setZoomTip(false), 1400);
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(timer);
    };
  }, [full]);

  // Published listings per zone, each standing on one of its zone's reserved plots.
  const listingsState = useZoneListings(zones, inView);
  const placed = useMemo(() => placeListings(listingsState.byZone, layout.slots), [listingsState.byZone, layout]);
  const hiddenSlots = useMemo(() => takenSlotKeys(placed), [placed]);
  const listingTotals = useMemo(() => {
    const totals: Partial<Record<ZoneId, number>> = {};
    // The localities API's count until the listings themselves arrive.
    for (const zone of zones) totals[zone.id] = listingsState.byZone[zone.id]?.total ?? zone.listingCount;
    return totals;
  }, [zones, listingsState.byZone]);
  const activeListing = placed.find((l) => l.property.id === selectedListing) ?? null;

  // Start in 3D when the device can handle it; phones get a lighter render.
  useEffect(() => {
    if (!inView || sceneState !== 'idle') return;
    if (!canLoad3D()) return;
    // Lighter render on phones and on clearly weak hardware (few cores and little memory).
    const nav = navigator as Navigator & { deviceMemory?: number };
    const weak = (nav.hardwareConcurrency ?? 8) <= 2 || ((nav.deviceMemory ?? 8) <= 2 && (nav.hardwareConcurrency ?? 8) <= 4);
    setLowPower(window.matchMedia('(max-width: 767px)').matches || weak);
    setView('3d');
    setSceneState('loading');
  }, [inView, sceneState]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const select = useCallback(
    (id: ZoneId | null) => {
      setSelected(id);
      setSelectedListing(null);
      setSelectedLandmark(null);
      if (id) update((current) => withZoneVisited(current, id));
    },
    [update]
  );

  const closeTour = useCallback(() => setTourZone(null), []);

  const selectListing = useCallback(
    (listing: PlacedListing) => {
      setSelected(listing.zone);
      setSelectedListing(listing.property.id);
      setSelectedLandmark(null);
      update((current) => withZoneVisited(current, listing.zone));
    },
    [update]
  );

  const selectLandmark = useCallback((id: LandmarkId | null) => {
    setSelected(null);
    setSelectedListing(null);
    setSelectedLandmark(id);
  }, []);

  const send = (type: CityCommand['type']) => {
    commandId.current += 1;
    setCommand({ id: commandId.current, type });
  };

  const switchTo = (next: View) => {
    if (next === '3d' && sceneState === 'idle') setSceneState('loading');
    setView(next);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen?.();
  };

  const zone = zoneById(zones, selected);
  const can3D = sceneState !== 'failed';
  // The city canvas is unmounted during the interior tour so only one WebGL scene runs at a time.
  const show3D = !tourZone && view === '3d' && (sceneState === 'loading' || sceneState === 'ready');
  const visitedCount = zones.filter((z) => progress.zonesVisited.includes(z.id)).length;

  return (
    <div className="hq-explorer">
      <div ref={stageRef} className={full ? 'hq-stage hq-stage-full' : 'hq-stage'} data-view={view} data-scene={sceneState}>
        <div className="hq-stage-map" aria-hidden={show3D && sceneState === 'ready'}>
          <CityMap2D zones={zones} selected={selected} visited={progress.zonesVisited} onSelect={select} listings={listingTotals} landmark={selectedLandmark} onSelectLandmark={selectLandmark} />
        </div>

        {show3D && (
          <WebGLBoundary fallback={null} onError={() => { setSceneState('failed'); setView('2d'); }}>
            <div className="hq-stage-canvas" aria-hidden="true">
              <AhmedabadCityScene
                zones={zones}
                layout={layout}
                selected={selected}
                hovered={hovered}
                visited={progress.zonesVisited}
                command={command}
                reducedMotion={reducedMotion}
                active={onScreen}
                lowPower={lowPower}
                onSelect={select}
                onHover={setHovered}
                onReady={() => setSceneState('ready')}
                scrollFriendly={full}
                listings={placed}
                hiddenSlots={hiddenSlots}
                selectedListing={selectedListing}
                listingTotals={listingTotals}
                selectedLandmark={selectedLandmark}
                onSelectLandmark={selectLandmark}
                onSelectListing={selectListing}
              />
            </div>
          </WebGLBoundary>
        )}

        {zoomTip && (
          <p className="hq-zoom-tip" role="status">
            Hold <kbd>{typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'}</kbd> and scroll to zoom the city
          </p>
        )}

        {view === '3d' && sceneState === 'loading' && (
          <div className="hq-stage-loading" role="status">
            <span className="hq-spinner" aria-hidden="true" /> Building the city…
          </div>
        )}

        <div className="hq-stage-top">
          <div className="hq-stage-badge">
            <Compass aria-hidden="true" /> <span>Explore Ahmedabad</span>
            <span className="hq-stage-count" aria-label={`${visitedCount} of ${zones.length} areas explored`}>
              {visitedCount}/{zones.length}
            </span>
          </div>
          <div className="hq-stage-tools" role="toolbar" aria-label="Map controls">
            <div className="hq-segment" role="group" aria-label="View">
              <button type="button" aria-pressed={view === '3d'} disabled={!can3D} onClick={() => switchTo('3d')}>
                <Box aria-hidden="true" /> 3D
              </button>
              <button type="button" aria-pressed={view === '2d'} onClick={() => switchTo('2d')}>
                <MapIcon aria-hidden="true" /> 2D
              </button>
            </div>
            {view === '3d' && sceneState === 'ready' && (
              <>
                <button type="button" className="hq-tool" onClick={() => send('zoom-in')} aria-label="Zoom in"><Plus aria-hidden="true" /></button>
                <button type="button" className="hq-tool" onClick={() => send('zoom-out')} aria-label="Zoom out"><Minus aria-hidden="true" /></button>
                <button type="button" className="hq-tool" onClick={() => { select(null); send('reset'); }} aria-label="Reset view"><RotateCcw aria-hidden="true" /></button>
              </>
            )}
            <button type="button" className="hq-tool" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
              {fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
          </div>
          {onMinimize && (
            <button
              type="button"
              className="hq-tool hq-tool-minimize"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                onMinimize();
              }}
              aria-label="Minimize the 3D city and see the website"
            >
              <ChevronsDown aria-hidden="true" /> <span>Minimize</span>
            </button>
          )}
        </div>

        {selectedLandmark ? (
          <LandmarkCard id={selectedLandmark} onClose={() => selectLandmark(null)} />
        ) : activeListing ? (
          <ListingCard
            key={activeListing.property.id}
            listing={activeListing}
            onBack={() => setSelectedListing(null)}
            onClose={() => select(null)}
          />
        ) : zone ? (
          <aside className="hq-zone-card" aria-live="polite" aria-label={`${zone.name} details`}>
            <button type="button" className="hq-zone-close" onClick={() => select(null)} aria-label="Close zone details">
              <X aria-hidden="true" />
            </button>
            <p className="hq-eyebrow">{zone.side} Ahmedabad · {CHARACTER_LABEL[zone.character]}</p>
            <h3>{zone.name}</h3>
            <p className="hq-zone-summary">{zone.summary}</p>
            <p className="hq-zone-label">Worth knowing</p>
            <ul>
              {zone.lookFor.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <ZoneListings zone={zone} placed={placed} state={listingsState} onPick={selectListing} />
            <div className="hq-zone-actions">
              {can3D && (
                <button
                  type="button"
                  className="hq-btn hq-btn-primary"
                  onClick={() => {
                    if (document.fullscreenElement) void document.exitFullscreen();
                    setSceneState('loading');
                    setTourZone(zone);
                  }}
                >
                  <DoorOpen aria-hidden="true" /> Explore inside a sample home
                </button>
              )}
              <Link href={`/areas/${zone.localitySlug}`} className="hq-btn hq-btn-outline">
                Homes in {zone.name} <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </aside>
        ) : (
          <p className="hq-stage-hint">
            {view === '3d' && sceneState === 'ready'
              ? full
                ? coarse
                  ? 'Two fingers to turn and zoom the city. Tap a zone to explore it.'
                  : 'Drag to turn the city, Ctrl + scroll to zoom. Tap a zone to explore it.'
                : 'Drag to turn the city, scroll or pinch to zoom. Tap a zone to explore it.'
              : 'Tap a zone on the map to explore it.'}
          </p>
        )}
        <p className="hq-stage-caption">
          Illustrative map. Gold-crowned buildings are published listings, shown in their locality, not at their exact position.
        </p>
      </div>

      {tourZone && <ApartmentTour zone={tourZone} cityZones={zones} lowPower={lowPower} onClose={closeTour} />}

      {/* Same choices as the map, for keyboard and screen-reader users. */}
      <div className="hq-zone-chips" role="group" aria-label="Explore zones" data-sr-only={full || undefined}>
        {zones.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected === item.id}
            data-visited={progress.zonesVisited.includes(item.id)}
            onClick={() => select(selected === item.id ? null : item.id)}
            onMouseEnter={() => setHovered(item.id)}
            onMouseLeave={() => setHovered(null)}
          >
            {item.name}
            {(listingTotals[item.id] ?? 0) > 0 && <span className="hq-chip-count">{listingTotals[item.id]}</span>}
          </button>
        ))}
      </div>
      <div className="hq-zone-chips hq-landmark-chips" role="group" aria-label="Famous places" data-sr-only={full || undefined}>
        <span className="hq-chips-heading">Famous places</span>
        {LANDMARKS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selectedLandmark === item.id}
            onClick={() => selectLandmark(selectedLandmark === item.id ? null : item.id)}
          >
            <span aria-hidden="true">{item.emoji}</span> {item.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The zone's published listings as a short list; each row flies to its building. */
function ZoneListings({
  zone,
  placed,
  state,
  onPick,
}: {
  zone: QuestZone;
  placed: PlacedListing[];
  state: ReturnType<typeof useZoneListings>;
  onPick: (listing: PlacedListing) => void;
}) {
  const zoneId = zone.id;
  const mine = placed.filter((l) => l.zone === zoneId);
  const total = state.byZone[zoneId]?.total ?? 0;

  let body: React.ReactNode;
  if (state.status === 'idle' || state.status === 'loading') {
    body = <p className="hq-zone-listings-note">Loading listed homes…</p>;
  } else if (state.status === 'failed' || !state.byZone[zoneId]) {
    body = <p className="hq-zone-listings-note">Listed homes could not be loaded right now.</p>;
  } else if (mine.length === 0) {
    body = <p className="hq-zone-listings-note">No published listings in {zone.name} at the moment.</p>;
  } else {
    body = (
      <ol className="hq-zone-listings">
        {mine.map((l) => (
          <li key={l.property.id}>
            <button type="button" onClick={() => onPick(l)}>
              <Building2 aria-hidden="true" />
              <span>
                <strong>{l.property.title}</strong>
                <small>
                  {listingPrice(l.property.price, l.property.listing_purpose)}
                  {l.property.bedrooms ? <> · <BedDouble aria-hidden="true" /> {l.property.bedrooms} BHK</> : null}
                </small>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="hq-zone-listings-wrap">
      <p className="hq-zone-label hq-zone-label-listings">
        {state.status === 'ready' && total > 0 ? `${total} listed ${total === 1 ? 'home' : 'homes'} in ${zone.name}` : 'Listed homes'}
      </p>
      {body}
      {total > mine.length && mine.length > 0 && (
        <Link href={`/areas/${zone.localitySlug}`} className="hq-zone-listings-more">
          See all {total} <ArrowRight aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
