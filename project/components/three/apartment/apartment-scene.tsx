'use client';

/**
 * Sample apartment tour. An illustrative furnished home on the 10th floor of a tower in the
 * selected zone, so the windows look out over the same miniature city (scaled to metres).
 *
 * - Walk mode: the camera stands at eye height and looks around (drag), zooms with the lens
 *   (wheel / pinch / buttons), and walks to any point of the floor that is clicked or tapped.
 * - Overview: a dollhouse view with the ceilings removed.
 * Models and textures load only when the tour opens and are disposed when it closes.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { QuestZone } from '@/lib/home-quest/zones';
import { cityLayout } from '../city/layout';
import { CityLayoutProvider } from '../city/layout-context';
import { CityBuildings } from '@/components/three/city/buildings';
import { CityNature } from '@/components/three/city/nature';
import { CityRoads } from '@/components/three/city/roads';
import { CityTraffic } from '@/components/three/city/traffic';
import { ApartmentShell, createShellMaterials, useFloorMaterials, useRoomGeometries, useTileMaterial } from './shell';
import { ApartmentFurniture, clearApartmentModelCache, useFurnitureMaterials } from './furniture';
import { EYE, ROOMS, STATIONS, roomAt, type ApartmentDesign, type RoomId } from './plan';

export type TourView = RoomId | 'overview';
export type TourCommand = { id: number; type: 'zoom-in' | 'zoom-out' };

export type ApartmentSceneProps = {
  zone: QuestZone;
  /** All current zones, so the city outside matches the one the visitor came from. */
  cityZones: QuestZone[];
  design: ApartmentDesign;
  view: TourView;
  command: TourCommand | null;
  reducedMotion: boolean;
  lowPower: boolean;
  onView: (view: TourView) => void;
  onReady: () => void;
};

/** City board units → metres outside the windows, and how high the flat is. */
const CITY_SCALE = 50;
const FLOOR_HEIGHT = 30;

const FOV_DEFAULT = 62;

/* ---------------------------------------------------------------- camera */

type WalkTarget = { id: number; room: RoomId; position: [number, number, number]; look: [number, number, number] };

function TourCamera({ view, walk, command, reducedMotion, onView }: Pick<ApartmentSceneProps, 'view' | 'command' | 'reducedMotion' | 'onView'> & { walk: WalkTarget | null }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const goal = useRef<{ position: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const lastWalk = useRef(0);
  const fovGoal = useRef(FOV_DEFAULT);
  const walking = view !== 'overview';
  // The room the camera reported by itself while walking: that view change must not move it.
  const reported = useRef<TourView | null>(null);

  // Move to the chosen station, or to the point that was clicked.
  useEffect(() => {
    if (!controls) return;
    if (reported.current === view && !(walk && walk.room === view && walk.id !== lastWalk.current)) {
      reported.current = null;
    } else {
      const station = walk && walk.room === view && walk.id !== lastWalk.current ? walk : STATIONS[view];
      if (walk) lastWalk.current = walk.id;
      goal.current = { position: new THREE.Vector3(...station.position), look: new THREE.Vector3(...station.look) };
      fovGoal.current = FOV_DEFAULT;
    }
    controls.enableZoom = !walking;
    controls.enablePan = false;
    controls.rotateSpeed = walking ? -0.32 : 0.6;
    controls.minDistance = walking ? 0.001 : 6;
    controls.maxDistance = walking ? 0.2 : 26;
    controls.minPolarAngle = walking ? 0.35 : 0.2;
    controls.maxPolarAngle = walking ? Math.PI - 0.45 : 1.25;
  }, [view, walk, controls, walking]);

  // Lens zoom while walking (wheel and buttons).
  useEffect(() => {
    if (!command) return;
    if (walking) fovGoal.current = THREE.MathUtils.clamp(fovGoal.current + (command.type === 'zoom-in' ? -10 : 10), 30, 80);
    else if (controls) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(command.type === 'zoom-in' ? 0.78 : 1.28);
      offset.setLength(THREE.MathUtils.clamp(offset.length(), 6, 26));
      goal.current = { position: controls.target.clone().add(offset), look: controls.target.clone() };
    }
  }, [command, walking, controls, camera]);

  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!walking) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      fovGoal.current = THREE.MathUtils.clamp(fovGoal.current + Math.sign(event.deltaY) * 4, 30, 80);
    };
    gl.domElement.addEventListener('wheel', onWheel, { passive: false });
    return () => gl.domElement.removeEventListener('wheel', onWheel);
  }, [gl, walking]);

  useEffect(() => {
    if (!controls) return;
    const cancel = () => {
      if (goal.current && !walking) goal.current = null;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls, walking]);

  // Keep the room tab in sync while walking around.
  const lastRoom = useRef<RoomId | null>(null);

  useFrame((_, delta) => {
    if (!controls) return;
    const k = reducedMotion ? 1 : 1 - Math.exp(-delta * 3.6);
    const g = goal.current;
    if (g) {
      camera.position.lerp(g.position, k);
      if (walking) {
        // Look target sits just in front of the eye so dragging turns the head.
        const dir = g.look.clone().sub(camera.position).normalize();
        const current = controls.target.clone().sub(camera.position).normalize();
        current.lerp(dir, k).normalize();
        controls.target.copy(camera.position).addScaledVector(current, 0.05);
      } else {
        controls.target.lerp(g.look, k);
      }
      if (camera.position.distanceTo(g.position) < 0.005) goal.current = null;
    } else if (walking) {
      // Hold the target at a fixed short distance (OrbitControls would otherwise drift it).
      const dir = controls.target.clone().sub(camera.position).normalize();
      controls.target.copy(camera.position).addScaledVector(dir, 0.05);
    }
    if (Math.abs(camera.fov - fovGoal.current) > 0.05) {
      camera.fov += (fovGoal.current - camera.fov) * k;
      camera.updateProjectionMatrix();
    }
    controls.update();
    if (walking && !goal.current) {
      const room = roomAt(camera.position.x, camera.position.z);
      if (room && room !== lastRoom.current) {
        lastRoom.current = room;
        if (room !== view && room !== 'corridor' && room !== 'foyer') {
          reported.current = room;
          onView(room);
        }
      }
    }
  });

  return null;
}

/* ---------------------------------------------------------------- lighting */

const SUN = new THREE.Vector3(-26, 30, -14);

function Lighting({ night, lowPower }: { night: boolean; lowPower: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    if (sun.current) {
      sun.current.target.position.set(-1, 0, -1);
      sun.current.target.updateMatrixWorld();
    }
  }, []);

  // Warm interior lights: one per room at night, a couple of soft fills by day.
  const lamps: { p: [number, number, number]; i: number }[] = [
    { p: [-3.9, 2.5, -2.2], i: 14 },
    { p: [-0.65, 2.1, -3.25], i: 9 },
    { p: [3.4, 2.5, -3.2], i: 10 },
    { p: [-3.2, 2.4, 2.6], i: 10 },
    { p: [-4.65, 1.0, 0.85], i: 3 },
    { p: [-1.75, 1.0, 0.85], i: 3 },
    { p: [4.5, 2.5, 0], i: 6 },
    { p: [3.5, 2.5, 3.2], i: 6 },
    { p: [-3.2, 2.5, -5.85], i: 5 },
  ];

  return (
    <>
      {night ? (
        <>
          <color attach="background" args={['#0A1322']} />
          <fog attach="fog" args={['#0A1322', 120, 1400]} />
          <Stars radius={900} depth={60} count={2500} factor={18} fade speed={0} />
          <hemisphereLight args={['#2B3B5C', '#1A1A20', 0.25]} />
          <directionalLight position={SUN.toArray()} intensity={0.25} color="#9FB4E0" />
          {lamps.map((l, i) => (
            <pointLight key={i} position={l.p} intensity={l.i} distance={9} decay={2} color="#FFD3A1" />
          ))}
        </>
      ) : (
        <>
          <Sky distance={4500} sunPosition={SUN.toArray()} turbidity={4} rayleigh={0.9} mieCoefficient={0.004} mieDirectionalG={0.82} />
          <fog attach="fog" args={['#D3DEE7', 200, 2200]} />
          <hemisphereLight args={['#DCEBFA', '#8A7E66', 0.55]} />
          <directionalLight
            ref={sun}
            position={SUN.toArray()}
            intensity={4.2}
            color="#FFEAD0"
            castShadow={!lowPower}
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.03}
            shadow-camera-left={-10}
            shadow-camera-right={10}
            shadow-camera-top={10}
            shadow-camera-bottom={-10}
            shadow-camera-near={10}
            shadow-camera-far={80}
          />
          {lamps.slice(0, 4).map((l, i) => (
            <pointLight key={i} position={l.p} intensity={2.2} distance={7} decay={2} color="#FFF4E6" />
          ))}
        </>
      )}
      {/* Local environment for reflections and soft bounce light; no HDR download. */}
      <Environment resolution={256} frames={1} background={false}>
        <Lightformer form="rect" intensity={night ? 0.15 : 2.2} color="#E8F2FB" position={[-12, 3, -2]} rotation-y={Math.PI / 2} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={night ? 0.1 : 1.6} color="#F4F0E6" position={[0, 3, -12]} scale={[14, 4, 1]} />
        <Lightformer form="rect" intensity={night ? 0.8 : 0.6} color="#FFE2BD" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[12, 10, 1]} />
        <Lightformer form="rect" intensity={night ? 0.05 : 0.4} color="#D9CDB6" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
    </>
  );
}

/* ---------------------------------------------------------------- city outside */

function CityView({ zone, cityZones, night, lowPower }: { zone: QuestZone; cityZones: QuestZone[]; night: boolean; lowPower: boolean }) {
  const [cx, cz] = zone.position;
  const layout = useMemo(() => cityLayout(cityZones), [cityZones]);
  return (
    <CityLayoutProvider layout={layout}>
      <group position={[-cx * CITY_SCALE, -FLOOR_HEIGHT, -cz * CITY_SCALE]} scale={CITY_SCALE}>
        <CityNature lowPower />
        <CityRoads lowPower={lowPower} />
        <CityBuildings lowPower={lowPower} night={night} />
        {!lowPower && <CityTraffic animate={!night} lowPower />}
      </group>
    </CityLayoutProvider>
  );
}

/** The flat's own tower below it, so the dollhouse view does not float. */
function TowerBelow() {
  return (
    <group>
      <mesh position={[0, -FLOOR_HEIGHT / 2 - 0.31, -0.85]} receiveShadow>
        <boxGeometry args={[12.4, FLOOR_HEIGHT - 0.3, 12.2]} />
        <meshStandardMaterial color="#DCD5C6" roughness={0.9} />
      </mesh>
      {/* Floor bands every 3 m */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[0, -3 * (i + 1) - 0.3, -0.85]}>
          <boxGeometry args={[12.6, 0.22, 12.4]} />
          <meshStandardMaterial color="#EEE9DE" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------------------------------------- the flat */

function Flat({ design, view, onWalk }: { design: ApartmentDesign; view: TourView; onWalk: (event: ThreeEvent<MouseEvent>) => void }) {
  const rooms = useRoomGeometries();
  const floors = useFloorMaterials();
  const tiles = useTileMaterial();
  const shell = useMemo(() => createShellMaterials(), []);
  useEffect(() => () => Object.values(shell).forEach((m) => m.dispose()), [shell]);
  const furniture = useFurnitureMaterials();
  const showCeiling = view !== 'overview';
  return (
    <group>
      <ApartmentShell design={design} rooms={rooms} shell={shell} floors={floors} bathTiles={tiles} showCeiling={showCeiling} onFloorClick={onWalk} />
      <ApartmentFurniture design={design} mats={furniture} tiles={tiles} showCeiling={showCeiling} />
    </group>
  );
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(onReady);
  });
  return null;
}

/** Disposes everything left in the scene graph when the tour closes (loaded models included). */
function DisposeOnUnmount() {
  const scene = useThree((s) => s.scene);
  useEffect(
    () => () => {
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          for (const value of Object.values(material ?? {})) if (value instanceof THREE.Texture) value.dispose();
          material?.dispose();
        }
      });
      clearApartmentModelCache();
    },
    [scene]
  );
  return null;
}

function Stage(props: ApartmentSceneProps) {
  const { design, view, zone, cityZones, lowPower, onView } = props;
  const [walk, setWalk] = useState<WalkTarget | null>(null);
  const walkId = useRef(0);

  const onWalk = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      // Ignore the click that ends a drag.
      if (event.delta > 6) return;
      event.stopPropagation();
      const { x, z } = event.point;
      const room = roomAt(x, z);
      if (!room) return;
      const r = ROOMS.find((item) => item.id === room)!.rect;
      const px = THREE.MathUtils.clamp(x, r.x0 + 0.35, r.x1 - 0.35);
      const pz = THREE.MathUtils.clamp(z, r.z0 + 0.35, r.z1 - 0.35);
      // Walk there at eye level, facing the same way as that room's station.
      const station = STATIONS[room];
      const dx = station.look[0] - station.position[0];
      const dz = station.look[2] - station.position[2];
      walkId.current += 1;
      setWalk({ id: walkId.current, room, position: [px, room === 'balcony' ? 1.5 : EYE, pz], look: [px + dx, EYE * 0.75, pz + dz] });
      onView(room);
    },
    [onView]
  );

  return (
    <>
      <Lighting night={design.night} lowPower={lowPower} />
      <Suspense fallback={null}>
        <Flat design={design} view={view} onWalk={onWalk} />
        <CityView zone={zone} cityZones={cityZones} night={design.night} lowPower={lowPower} />
        <TowerBelow />
        <ReadySignal onReady={props.onReady} />
      </Suspense>
      <OrbitControls makeDefault enableDamping dampingFactor={0.1} />
      <TourCamera view={view} walk={walk} command={props.command} reducedMotion={props.reducedMotion} onView={onView} />
      <DisposeOnUnmount />
    </>
  );
}

export default function ApartmentScene(props: ApartmentSceneProps) {
  const { lowPower } = props;
  return (
    <Canvas
      className="hq-tour-canvas"
      shadows={lowPower ? false : 'soft'}
      dpr={lowPower ? [1, 1.25] : [1, 1.75]}
      camera={{ fov: FOV_DEFAULT, near: 0.05, far: 5000, position: STATIONS.overview.position }}
      gl={{ antialias: true, toneMappingExposure: 0.9, powerPreference: lowPower ? 'low-power' : 'high-performance' }}
    >
      <Stage {...props} />
    </Canvas>
  );
}

