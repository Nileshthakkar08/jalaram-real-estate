'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LAUNCH_SHOWCASE_EVENT, ShowcaseCallout, pickShowcase, reelPlaying, type LaunchShowcaseDetail } from '@/components/site/launch-showcase';
import { ArrowRight, BedDouble, Box, Building2, ChevronRight, ChevronsDown, Compass, Map as MapIcon, Maximize2, MapPin, Minimize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { WebGLBoundary } from '@/components/three/webgl-boundary';
import { canLoad3D, useInViewOnce, usePrefersReducedMotion } from '@/lib/three/capability';
import { CHARACTER_LABEL, zoneById, zonesFromLocalities, type LocalityLike, type QuestZone, type ZoneId } from '@/lib/home-quest/zones';
import { withBadgesSeen, withBudgetFound, withChecklistDone, withDreamFound, withOpened, withZoneVisited } from '@/lib/home-quest/progress';
import { EMPTY_FILTERS, isFiltering, type DiscoveryPurpose, matchReasons, matchesFilters, type DiscoveryFilters } from '@/lib/home-quest/discovery';
import { newlyUnlocked, type Badge } from '@/lib/home-quest/missions';
import { useQuestProgress } from '@/lib/home-quest/use-progress';
import { listingPrice } from '@/lib/format';
import { placeListings, takenSlotKeys, type PlacedListing } from '@/lib/home-quest/listings';
import { useZoneListings } from '@/lib/home-quest/use-zone-listings';
import { cityLayout } from '@/components/three/city/layout';
import type { CityCommand } from '@/components/three/city/ahmedabad-city-scene';
import { CityMap2D } from './city-map-2d';
import { ListingCard } from './listing-card';
import { MediaViewer, type MediaRequest } from './media-viewer';
import { DiscoveryBar } from './discovery-bar';
import { BadgeToast, QuestButton, QuestSheet } from './quest-sheet';
import { MatchList } from './match-list';
import { CompareTray } from './compare-tray';
import { CityHint } from './city-hint';
import { LocatePanel } from './locate-panel';
import { WelcomeIntent, rememberWelcome, shouldWelcome } from './welcome-intent';
import { CityCard } from './city-card';
import { LandmarkCard } from './landmark-card';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';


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
  // Phones: publish where the top controls end (--hq-chrome), so the band behind them and the
  // zoom buttons line up without fixed offsets. Measured on resize only, never per frame.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const top = stage.getBoundingClientRect().top;
      const parts = stage.querySelectorAll<HTMLElement>('.hq-stage-top, .hq-discover-search, .hq-discover-chips');
      let bottom = 0;
      parts.forEach((el) => {
        if (el.offsetParent !== null) bottom = Math.max(bottom, el.getBoundingClientRect().bottom - top);
      });
      stage.style.setProperty('--hq-chrome', `${Math.round(bottom)}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    stage.querySelectorAll('.hq-stage-top, .hq-discover').forEach((el) => observer.observe(el));
    measure();
    return () => observer.disconnect();
  }, []);
  const reducedMotion = usePrefersReducedMotion();
  const { progress, update } = useQuestProgress();

  const [view, setView] = useState<View>('2d');
  const [sceneState, setSceneState] = useState<SceneState>('idle');
  const [lowPower, setLowPower] = useState(false);
  const [selected, setSelected] = useState<ZoneId | null>(null);
  const [hovered, setHovered] = useState<ZoneId | null>(null);
  const [command, setCommand] = useState<CityCommand | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [selectedListing, setSelectedListing] = useState<number | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkId | null>(null);
  const [filters, setFilters] = useState<DiscoveryFilters>(EMPTY_FILTERS);
  const [media, setMedia] = useState<MediaRequest | null>(null);
  const [questOpen, setQuestOpen] = useState(false);
  const [matchesOpen, setMatchesOpen] = useState(false);
  const [locateOpen, setLocateOpen] = useState(false);
  const [locateIntent, setLocateIntent] = useState<'sale' | 'rent' | null>(null);
  // First visit on this device: ask what the visitor is here for, once the city is on screen.
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const dismissWelcome = useCallback(() => {
    setWelcomeOpen((open) => {
      if (open) rememberWelcome();
      return false;
    });
  }, []);
  // "Sell my property" from the welcome card: a short form that stays open until closed.
  const router = useRouter();
  const [celebrate, setCelebrate] = useState<Badge[]>([]);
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
  const placed = useMemo(() => placeListings(listingsState.byZone, layout.slots, zones), [listingsState.byZone, layout, zones]);
  // Filtering only chooses which placed listings stand out; the city layout is never rebuilt.
  // Listings that do not match go back to being plain buildings on their plots.
  const filtering = isFiltering(filters);
  const shown = useMemo(() => (filtering ? placed.filter((l) => matchesFilters(l.property, filters)) : placed), [placed, filters, filtering]);
  const hiddenSlots = useMemo(() => takenSlotKeys(shown), [shown]);
  const listingTotals = useMemo(() => {
    const totals: Partial<Record<ZoneId, number>> = {};
    for (const zone of zones) {
      // With filters on, real matches among the drawn listings; otherwise the API's own total
      // (the localities API's count until the listings themselves arrive).
      totals[zone.id] = filtering ? shown.filter((l) => l.zone === zone.id).length : listingsState.byZone[zone.id]?.total ?? zone.listingCount;
    }
    return totals;
  }, [zones, listingsState.byZone, filtering, shown]);
  const activeListing = placed.find((l) => l.property.id === selectedListing) ?? null;
  const listingsReady = listingsState.status === 'ready' || listingsState.status === 'failed';
  const areas = useMemo(() => zones.map((z) => ({ slug: z.localitySlug, name: z.name })), [zones]);

  // Budget Master: homes found within a budget the visitor set.
  useEffect(() => {
    if (filters.minPrice === null && filters.maxPrice === null) return;
    if (shown.length === 0) return;
    update((current) => withBudgetFound(current, shown.map((l) => l.property.id)));
  }, [filters.minPrice, filters.maxPrice, shown, update]);

  // Celebrate badges as they unlock (once each, remembered on this device).
  useEffect(() => {
    const fresh = newlyUnlocked(progress);
    if (fresh.length === 0) return;
    setCelebrate(fresh);
    update((current) => withBadgesSeen(current, fresh.map((b) => b.id)));
  }, [progress, update]);
  const endCelebrate = useCallback(() => setCelebrate([]), []);
  const closeMedia = useCallback(() => setMedia(null), []);
  const closeQuest = useCallback(() => setQuestOpen(false), []);
  const checklistDone = useCallback((id: number) => update((current) => withChecklistDone(current, id)), [update]);

  useEffect(() => {
    // TEMPORARY (launch reel): the reel ends on a listing card instead of the first-visit card.
    if (reelPlaying()) return;
    if (!shouldWelcome()) return;
    // Wait for the 3D city (or the 2D map when 3D is not available) before greeting.
    if (sceneState === 'ready' || sceneState === 'failed') {
      setWelcomeOpen(true);
      return;
    }
    if (sceneState === 'idle') {
      const t = window.setTimeout(() => setWelcomeOpen(shouldWelcome()), 4000);
      return () => window.clearTimeout(t);
    }
  }, [sceneState]);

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
      setLocateOpen(false);
      if (id) {
        dismissWelcome();
        update((current) => withZoneVisited(current, id));
      }
    },
    [update, dismissWelcome]
  );

  // From the welcome card: fly to the chosen locality, optionally showing only buy or rent homes.
  const exploreLocality = useCallback(
    (slug: string, purpose: DiscoveryPurpose) => {
      const target = zones.find((z) => z.localitySlug === slug);
      setFilters(purpose === 'all' ? EMPTY_FILTERS : { ...EMPTY_FILTERS, purpose, locality: slug });
      setMatchesOpen(false);
      setQuestOpen(false);
      setLocateOpen(false);
      if (view === '2d' && sceneState === 'idle') setSceneState('loading');
      if (target) select(target.id);
      else if (purpose === 'all') setFilters({ ...EMPTY_FILTERS, locality: slug });
    },
    [zones, select, view, sceneState]
  );

  const selectListing = useCallback(
    (listing: PlacedListing) => {
      setSelected(listing.zone);
      setSelectedListing(listing.property.id);
      setSelectedLandmark(null);
      setMatchesOpen(false);
      setQuestOpen(false);
      setLocateOpen(false);
      dismissWelcome();
      const dream = (filters.bhk === 2 || filters.bhk === 3) && matchesFilters(listing.property, filters);
      update((current) => {
        let next = withOpened(withZoneVisited(current, listing.zone), listing.property.id);
        if (dream) next = withDreamFound(next);
        return next;
      });
    },
    [update, filters, dismissWelcome]
  );

  const selectLandmark = useCallback(
    (id: LandmarkId | null) => {
      setSelected(null);
      setSelectedListing(null);
      setSelectedLandmark(id);
      if (id) dismissWelcome();
    },
    [dismissWelcome]
  );

  // TEMPORARY (launch reel): when the launch reel ends, fly to one real listing and open its card,
  // with a callout on "Book site visit". Remove with components/site/launch-showcase.tsx.
  const [showcase, setShowcase] = useState<{ at: number; pick: string | null } | null>(null);
  const [showcaseHint, setShowcaseHint] = useState(false);
  useEffect(() => {
    const onShowcase = (event: Event) => {
      const detail = (event as CustomEvent<LaunchShowcaseDetail>).detail;
      setShowcase({ at: Date.now() + (detail?.delay ?? 0), pick: detail?.pick ?? null });
    };
    window.addEventListener(LAUNCH_SHOWCASE_EVENT, onShowcase);
    return () => window.removeEventListener(LAUNCH_SHOWCASE_EVENT, onShowcase);
  }, []);
  useEffect(() => {
    if (!showcase || !listingsReady || sceneState === 'idle' || sceneState === 'loading') return;
    const listing = pickShowcase(placed, showcase.pick);
    if (!listing) {
      setShowcase(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowcase(null);
      selectListing(listing);
      setShowcaseHint(true);
    }, Math.max(0, showcase.at - Date.now()));
    return () => window.clearTimeout(timer);
  }, [showcase, listingsReady, sceneState, placed, selectListing]);
  const endShowcaseHint = useCallback(() => setShowcaseHint(false), []);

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
  const zoomButtons = (
    <>
      <button type="button" className="hq-tool" onClick={() => send('zoom-in')} aria-label="Zoom in"><Plus aria-hidden="true" /></button>
      <button type="button" className="hq-tool" onClick={() => send('zoom-out')} aria-label="Zoom out"><Minus aria-hidden="true" /></button>
      <button type="button" className="hq-tool" onClick={() => { select(null); send('reset'); }} aria-label="Reset view"><RotateCcw aria-hidden="true" /></button>
    </>
  );
  const show3D = view === '3d' && (sceneState === 'loading' || sceneState === 'ready');
  const visitedCount = zones.filter((z) => progress.zonesVisited.includes(z.id)).length;

  return (
    <div className="hq-explorer">
      <div ref={stageRef} className={full ? 'hq-stage hq-stage-full' : 'hq-stage'} data-view={view} data-scene={sceneState} data-panel={Boolean(selectedLandmark || activeListing || welcomeOpen || locateOpen || questOpen || (matchesOpen && filtering) || zone)} data-showcase={showcaseHint && activeListing ? '1' : undefined}>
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
                scrollFriendly={full && !fullscreen}
                listings={shown}
                filtering={filtering}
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
            {view === '3d' && sceneState === 'ready' && <span className="hq-tools-zoom">{zoomButtons}</span>}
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

        {/* Phones: zoom and reset stand on the map's right edge, clear of the top controls. */}
        {view === '3d' && sceneState === 'ready' && (
          <div className="hq-stage-zoom" role="group" aria-label="Zoom">{zoomButtons}</div>
        )}

        {selectedLandmark ? (
          <LandmarkCard key={selectedLandmark} id={selectedLandmark} onClose={() => selectLandmark(null)} />
        ) : activeListing ? (
          <ListingCard
            key={activeListing.property.id}
            listing={activeListing}
            onBack={() => setSelectedListing(null)}
            onClose={() => select(null)}
            onMedia={setMedia}
            onChecklistDone={checklistDone}
            reasons={filtering ? matchReasons(activeListing.property, filters) : []}
          />
        ) : welcomeOpen ? (
          <WelcomeIntent
            onChoose={(intent) => {
              dismissWelcome();
              setLocateIntent(intent);
              setLocateOpen(true);
            }}
            onSell={() => {
              dismissWelcome();
              router.push('/post-property');
            }}
            onClose={dismissWelcome}
          />
        ) : locateOpen ? (
          <LocatePanel
            key={locateIntent ?? 'any'}
            localities={localities ?? []}
            intent={locateIntent}
            onExplore={exploreLocality}
            onShowAll={(purpose) => {
              setLocateOpen(false);
              setSelected(null);
              setFilters({ ...EMPTY_FILTERS, purpose });
              setMatchesOpen(true);
            }}
            onClose={() => setLocateOpen(false)}
          />
        ) : questOpen ? (
          <QuestSheet progress={progress} onClose={closeQuest} />
        ) : matchesOpen && filtering ? (
          <MatchList
            matches={shown}
            filters={filters}
            areas={areas}
            ready={listingsReady}
            onPick={selectListing}
            onReset={() => { setFilters(EMPTY_FILTERS); setMatchesOpen(false); }}
            onClose={() => setMatchesOpen(false)}
          />
        ) : zone ? (
          <CityCard
            key={zone.id}
            className="hq-area-card"
            aria-live="polite"
            aria-label={`${zone.name} details`}
            eyebrow={`${zone.side} Ahmedabad · ${CHARACTER_LABEL[zone.character]}`}
            title={zone.name}
            onClose={() => select(null)}
            closeLabel="Close zone details"
            footerClassName="hq-area-foot"
            footer={
              <>
                <Link href={`/areas/${zone.localitySlug}`} className="hq-btn hq-btn-primary">
                  <span>Homes in {zone.name}</span> <ArrowRight aria-hidden="true" />
                </Link>
                <button type="button" className="hq-btn hq-btn-text" onClick={() => { select(null); send('reset'); }}>
                  <RotateCcw aria-hidden="true" /> Back to city
                </button>
              </>
            }
          >
            <p className="hq-zone-summary">{zone.summary}</p>
            <p className="hq-zone-label">Worth knowing</p>
            <ul>
              {zone.lookFor.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <ZoneListings zone={zone} placed={shown} state={listingsState} filtering={filtering} onPick={selectListing} />
          </CityCard>
        ) : (
          <CityHint
            mode={view === '3d' && sceneState === 'ready' ? (full && !fullscreen ? (coarse ? 'touch-page' : 'mouse-page') : coarse ? 'touch' : 'mouse') : 'map'}
          />
        )}
        <div className="hq-stage-discover">
          <DiscoveryBar
            filters={filters}
            onChange={(next) => { setFilters(next); setSelectedListing(null); if (isFiltering(next)) { setMatchesOpen(true); setQuestOpen(false); } }}
            areas={areas}
            matchCount={shown.length}
            ready={listingsReady}
            onShowMatches={() => { dismissWelcome(); setLocateOpen(false); setQuestOpen(false); setSelectedListing(null); setSelectedLandmark(null); setMatchesOpen(true); }}
          />
          <div className="hq-stage-discover-side">
            <button
              type="button"
              className="hq-quest-btn hq-locate-btn"
              aria-label="Homes near me"
              aria-pressed={locateOpen}
              onClick={() => { dismissWelcome(); setLocateIntent(null); setLocateOpen((v) => !v); setQuestOpen(false); setMatchesOpen(false); setSelectedListing(null); setSelectedLandmark(null); setSelected(null); }}
            >
              <MapPin aria-hidden="true" /> <span><span className="hq-locate-btn-homes">Homes n</span><span className="hq-locate-btn-near">N</span>ear me</span>
            </button>
            <QuestButton progress={progress} onOpen={() => { dismissWelcome(); setQuestOpen((v) => !v); setLocateOpen(false); setSelectedListing(null); setSelectedLandmark(null); setMatchesOpen(false); }} />
          </div>
        </div>
        <CompareTray />
        {celebrate.length > 0 && (
          <BadgeToast badges={celebrate} onDone={endCelebrate} onOpen={() => { setCelebrate([]); setQuestOpen(true); setSelectedListing(null); }} />
        )}
        {/* TEMPORARY (launch reel) */}
        {showcaseHint && activeListing && <ShowcaseCallout stage={stageRef.current} onDone={endShowcaseHint} />}
        {media && <MediaViewer media={media} onClose={closeMedia} />}

        <p className="hq-stage-caption">
          Illustrative map. Gold-crowned buildings are published listings, shown in their locality or its approximate part, never at an exact address.
        </p>
      </div>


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
  filtering = false,
  onPick,
}: {
  zone: QuestZone;
  placed: PlacedListing[];
  state: ReturnType<typeof useZoneListings>;
  filtering?: boolean;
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
    body = (
      <p className="hq-zone-listings-note">
        {filtering ? `No home in ${zone.name} matches your filters.` : `No published listings in ${zone.name} at the moment.`}
      </p>
    );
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
        {state.status === 'ready' && filtering
          ? `${mine.length} matching ${mine.length === 1 ? 'home' : 'homes'} in ${zone.name}`
          : state.status === 'ready' && total > 0
            ? `${total} listed ${total === 1 ? 'home' : 'homes'} in ${zone.name}`
            : 'Listed homes'}
      </p>
      {body}
      {!filtering && total > mine.length && mine.length > 0 && (
        <Link href={`/areas/${zone.localitySlug}`} className="hq-zone-listings-more">
          See all {total} <ArrowRight aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
