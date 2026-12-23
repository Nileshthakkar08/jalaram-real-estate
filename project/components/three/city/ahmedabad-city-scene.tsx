'use client';

/**
 * Home Quest: a stylised miniature Ahmedabad on a model plinth.
 *
 * Illustrative only: zones are broad areas laid out by compass direction around the river,
 * not map positions, and the buildings are procedural, not real properties.
 * Rendering: physical sky, local environment lighting (no HDR download), ACES tone mapping in sRGB,
 * one sun whose shadow frustum follows the camera target, and instanced geometry throughout.
 * Loaded with next/dynamic({ ssr:false }); never part of the server bundle.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { zoneById, type QuestZone, type ZoneId } from '@/lib/home-quest/zones';
import type { CityLayout } from './layout';
import { CityLayoutProvider } from './layout-context';
import type { PlacedListing } from '@/lib/home-quest/listings';
import { CityBoard } from './board';
import { CityListings } from './listings';
import { CityLandmarks } from './landmarks';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';
import { LabelDeclutter } from './label-declutter';
import { CityZone, createZoneAssets, disposeZoneAssets } from './zone';

export type CityCommand = { id: number; type: 'zoom-in' | 'zoom-out' | 'reset' };

export type CitySceneProps = {
  /** Zones for the localities that have listings, and the city laid out around them. */
  zones: QuestZone[];
  layout: CityLayout;
  selected: ZoneId | null;
  hovered: ZoneId | null;
  visited: ZoneId[];
  command: CityCommand | null;
  reducedMotion: boolean;
  active: boolean;
  lowPower: boolean;
  onSelect: (id: ZoneId | null) => void;
  onHover: (id: ZoneId | null) => void;
  onReady: () => void;
  /** Published listings placed on their zone's reserved plots (empty while loading or offline). */
  listings: PlacedListing[];
  hiddenSlots: ReadonlySet<string>;
  selectedListing: number | null;
  /** Published listings per zone (all of them, not only the ones drawn). */
  listingTotals: Partial<Record<ZoneId, number>>;
  onSelectListing: (listing: PlacedListing) => void;
  /** Discovery filters are on: \`listings\` holds only the matches. */
  filtering?: boolean;
  selectedLandmark: LandmarkId | null;
  onSelectLandmark: (id: LandmarkId) => void;
  /**
   * Page-friendly controls for a full-screen city in a scrolling page: the wheel scrolls the page
   * (Ctrl/⌘ + wheel zooms) and one finger scrolls (two fingers turn and zoom).
   */
  scrollFriendly?: boolean;
};

function ScrollFriendlyControls() {
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    if (!controls) return;
    const el = controls.domElement as HTMLElement | undefined;
    if (!el) return;
    const previousTouches = { ...controls.touches };
    // One finger: with touch-action pan-y the browser keeps vertical swipes (the page scrolls and
    // the controls get pointercancel); sideways swipes reach the controls and turn the city.
    // Two fingers: turn and zoom.
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
    el.style.touchAction = 'pan-y';
    // Runs before the controls' own wheel handler (capture phase on window): without Ctrl/⌘ the
    // controls skip the event and the page scrolls.
    let restore = 0;
    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof Node) || !el.contains(event.target)) return;
      controls.enableZoom = event.ctrlKey || event.metaKey;
      window.clearTimeout(restore);
      restore = window.setTimeout(() => (controls.enableZoom = true), 0);
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.clearTimeout(restore);
      controls.enableZoom = true;
      controls.touches = previousTouches;
      el.style.touchAction = 'none';
    };
  }, [controls]);
  return null;
}

/** A point the camera comes in close to: a listed property or a landmark. */
type Focus = { x: number; z: number; distance: number };

const OVERVIEW = { position: new THREE.Vector3(11, 12.5, 14), target: new THREE.Vector3(-0.4, 0, 0) };
const INTRO_FROM = new THREE.Vector3(20, 24, 26);

/**
 * Camera goal for looking at `subject` from `offset`. On portrait screens the details card covers
 * the lower half, so aim a little nearer the camera: the subject then sits above the card.
 */
function framed(subject: THREE.Vector3, offset: THREE.Vector3, aspect: number) {
  const target = subject.clone();
  if (aspect < 0.9) {
    const flat = new THREE.Vector3(offset.x, 0, offset.z);
    if (flat.lengthSq() > 0) target.add(flat.setLength(offset.length() * 0.1));
  }
  return { position: target.clone().add(offset), target };
}

function CameraRig({ zones, selected, focus, command, reducedMotion }: Pick<CitySceneProps, 'zones' | 'selected' | 'command' | 'reducedMotion'> & { focus: Focus | null }) {
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  // Portrait screens need the camera further back to fit the whole board.
  const fit = aspect < 0.9 ? 1.6 : aspect < 1.4 ? 1.2 : 1;
  const overview = useMemo(
    () => ({ position: OVERVIEW.position.clone().sub(OVERVIEW.target).multiplyScalar(fit).add(OVERVIEW.target), target: OVERVIEW.target }),
    [fit]
  );
  const goal = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const introDone = useRef(false);

  // Intro: a short descent onto the board (skipped with reduced motion).
  useEffect(() => {
    if (!controls || introDone.current) return;
    introDone.current = true;
    if (reducedMotion) {
      camera.position.copy(overview.position);
    } else {
      camera.position.copy(INTRO_FROM);
      goal.current = { position: overview.position.clone(), target: overview.target.clone() };
    }
    controls.target.copy(overview.target);
    controls.update();
    invalidate();
  }, [controls, camera, reducedMotion, invalidate, overview]);

  useEffect(() => {
    if (!controls || !introDone.current) return;
    const zone = zoneById(zones, selected);
    if (focus) {
      // A listing: come in close enough to see the building and its neighbours.
      const target = new THREE.Vector3(focus.x, 0.35, focus.z);
      const dir = camera.position.clone().sub(controls.target).normalize();
      // Look down steeply, so a low house or an open plot is not hidden behind taller neighbours.
      const flat = Math.hypot(dir.x, dir.z) || 1;
      dir.set((dir.x / flat) * 0.55, 1, (dir.z / flat) * 0.55).normalize();
      goal.current = framed(target, dir.multiplyScalar(focus.distance * fit), aspect);
    } else if (!zone) {
      goal.current = { position: overview.position.clone(), target: overview.target.clone() };
    } else {
      const target = new THREE.Vector3(zone.position[0], 0.4, zone.position[1]);
      // Keep the current viewing direction, just come closer.
      const dir = camera.position.clone().sub(controls.target).normalize();
      dir.y = Math.max(dir.y, 0.75);
      dir.normalize();
      goal.current = framed(target, dir.multiplyScalar(10 * fit), aspect);
    }
    invalidate();
  }, [zones, selected, focus, controls, camera, invalidate, overview, fit, aspect]);

  useEffect(() => {
    if (!command || !controls) return;
    if (command.type === 'reset') {
      goal.current = { position: overview.position.clone(), target: overview.target.clone() };
    } else {
      const factor = command.type === 'zoom-in' ? 0.72 : 1.35;
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      const distance = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance);
      goal.current = { position: controls.target.clone().add(offset.setLength(distance)), target: controls.target.clone() };
    }
    invalidate();
  }, [command, controls, camera, invalidate, overview]);

  // The visitor takes over as soon as they drag.
  useEffect(() => {
    if (!controls) return;
    const cancel = () => (goal.current = null);
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  useFrame((_, delta) => {
    const g = goal.current;
    if (!g || !controls) return;
    const k = reducedMotion ? 1 : 1 - Math.exp(-delta * 3.2);
    camera.position.lerp(g.position, k);
    controls.target.lerp(g.target, k);
    controls.update();
    if (camera.position.distanceTo(g.position) < 0.01 && controls.target.distanceTo(g.target) < 0.01) goal.current = null;
    else invalidate();
  });

  return null;
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const fired = useRef(false);
  useFrame(() => {
    if (fired.current) return;
    fired.current = true;
    // Wait one more frame so the first visible frame is fully drawn before the still fades out.
    requestAnimationFrame(onReady);
  });
  return null;
}

const SUN_DIRECTION = new THREE.Vector3(-0.66, 0.6, 0.32).normalize();

/** Sun that follows the camera target, so shadows stay crisp at every zoom level. */
function Sun({ castShadow }: { castShadow: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const camera = useThree((state) => state.camera);
  useFrame(() => {
    const sun = light.current;
    if (!sun || !controls) return;
    const target = controls.target;
    const distance = camera.position.distanceTo(target);
    const extent = THREE.MathUtils.clamp(distance * 0.75, 3, 16);
    sun.position.copy(target).addScaledVector(SUN_DIRECTION, 30);
    sun.target.position.copy(target);
    sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera;
    if (cam.right !== extent) {
      cam.left = -extent;
      cam.right = extent;
      cam.top = extent;
      cam.bottom = -extent;
      cam.updateProjectionMatrix();
    }
  });
  return (
    <directionalLight
      ref={light}
      intensity={4.2}
      color="#FFF1DA"
      castShadow={castShadow}
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0003}
      shadow-normalBias={0.012}
      shadow-camera-near={5}
      shadow-camera-far={60}
    />
  );
}

function Stage(props: CitySceneProps) {
  const { selected, hovered, visited, reducedMotion, lowPower, onSelect, onHover, onReady, listings, hiddenSlots, selectedListing, onSelectListing } = props;
  const { selectedLandmark, onSelectLandmark } = props;
  const focus = useMemo<Focus | null>(() => {
    const listing = listings.find((l) => l.property.id === selectedListing);
    if (listing) return { x: listing.x, z: listing.z, distance: 5 };
    const landmark = LANDMARKS.find((l) => l.id === selectedLandmark);
    if (landmark) return { x: landmark.position[0], z: landmark.position[1], distance: landmark.id === 'manek-chowk' ? 2.6 : 4.2 };
    return null;
  }, [listings, selectedListing, selectedLandmark]);
  const listingCounts = props.listingTotals;
  const animate = !reducedMotion;
  const zoneAssets = useMemo(() => createZoneAssets(), []);
  useEffect(() => () => disposeZoneAssets(zoneAssets), [zoneAssets]);
  useEffect(() => () => void (document.body.style.cursor = ''), []);
  const sunPosition = useMemo(() => SUN_DIRECTION.clone().multiplyScalar(100).toArray() as [number, number, number], []);

  return (
    <CityLayoutProvider layout={props.layout}>
      {/* Daylight: physical sky for the background, a soft sky/ground fill, and the sun. */}
      <Sky distance={450} sunPosition={sunPosition} turbidity={5.5} rayleigh={1.1} mieCoefficient={0.004} mieDirectionalG={0.86} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={0.75} color="#BFD8F2" position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[30, 30, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#E9F1F8" position={[0, 3, -14]} scale={[30, 6, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#FFE6C2" position={[-14, 4, 6]} rotation-y={Math.PI / 2} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#9FAE84" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[30, 30, 1]} />
      </Environment>
      <hemisphereLight args={['#CFE3F6', '#7A7458', 0.3]} />
      <Sun castShadow={!lowPower} />
      <fog attach="fog" args={['#D7E1E8', 22, 62]} />

      {/* Clicking empty ground clears the selection. */}
      <group onPointerMissed={() => onSelect(null)}>
        <CityBoard animate={animate} lowPower={lowPower} onSelect={onSelect} onHover={onHover} hiddenSlots={hiddenSlots} />
        <CityLandmarks selected={selectedLandmark} animate={animate} lowPower={lowPower} onSelect={onSelectLandmark} />
        <CityListings listings={listings} selectedZone={selected} selectedListing={selectedListing} animate={animate} onSelect={onSelectListing} filtering={props.filtering} />
        {props.zones.map((zone) => (
          <CityZone
            key={zone.id}
            zone={zone}
            assets={zoneAssets}
            selected={selected === zone.id}
            hovered={hovered === zone.id}
            visited={visited.includes(zone.id)}
            listings={listingCounts[zone.id] ?? 0}
            animate={animate}
            onSelect={onSelect}
            onHover={onHover}
          />
        ))}
      </group>

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={1.6}
        maxDistance={34}
        minPolarAngle={0.25}
        maxPolarAngle={1.25}
        enablePan
        screenSpacePanning={false}
        zoomSpeed={0.8}
      />
      <CameraRig zones={props.zones} selected={selected} focus={focus} command={props.command} reducedMotion={reducedMotion} />
      {props.scrollFriendly && <ScrollFriendlyControls />}
      <LabelDeclutter />
      <ReadySignal onReady={onReady} />
    </CityLayoutProvider>
  );
}

export default function AhmedabadCityScene(props: CitySceneProps) {
  const { active, reducedMotion, lowPower } = props;
  // Continuous frames only for the gentle ambient motion; otherwise render on demand.
  const frameloop = !active ? 'never' : reducedMotion ? 'demand' : 'always';
  return (
    <Canvas
      className="hq-city-canvas"
      frameloop={frameloop}
      shadows={lowPower ? false : 'soft'}
      dpr={lowPower ? [1, 1.25] : [1, 1.75]}
      camera={{ fov: 32, near: 0.05, far: 500, position: INTRO_FROM.toArray() }}
      gl={{ antialias: !lowPower, powerPreference: lowPower ? 'low-power' : 'high-performance', toneMappingExposure: 0.8 }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
