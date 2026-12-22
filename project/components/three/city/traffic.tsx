'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useCityLayout } from './layout-context';
import { RING_RADIUS, WORLD_HALF, riverX, seeded, sgHighwayX } from './shared';

function colored(geo: THREE.BufferGeometry, color: string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Car: body tinted by instance colour (white vertex colour), dark glass cabin and tyres. */
function carGeometry() {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(0.046, 0.011, 0.021).translate(0, 0.0085, 0), '#ffffff'),
    colored(new THREE.BoxGeometry(0.026, 0.009, 0.0185).translate(-0.003, 0.0185, 0), '#22272c'),
    colored(new THREE.BoxGeometry(0.03, 0.006, 0.022).translate(0, 0.004, 0), '#151617'),
  ])!;
}

function busGeometry() {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(0.11, 0.026, 0.026).translate(0, 0.017, 0), '#ffffff'),
    colored(new THREE.BoxGeometry(0.104, 0.008, 0.0265).translate(0, 0.02, 0), '#25313a'),
    colored(new THREE.BoxGeometry(0.08, 0.006, 0.027).translate(0, 0.004, 0), '#151617'),
  ])!;
}

/** Autorickshaw: green body, yellow canopy, as seen across Ahmedabad. */
function autoGeometry() {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(0.026, 0.01, 0.016).translate(0, 0.009, 0), '#1E7A3C'),
    colored(new THREE.BoxGeometry(0.024, 0.004, 0.017).translate(-0.001, 0.02, 0), '#E7C21E'),
    colored(new THREE.BoxGeometry(0.003, 0.008, 0.015).translate(0.011, 0.015, 0), '#E7C21E'),
    colored(new THREE.BoxGeometry(0.018, 0.005, 0.017).translate(0, 0.003, 0), '#151617'),
  ])!;
}

type Path = (t: number) => { x: number; z: number; heading: number };

const ring = (lane: number, dir: 1 | -1): Path => (t) => {
  const a = dir * t * Math.PI * 2;
  const r = RING_RADIUS + lane;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, heading: dir > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2 };
};

const straight = (from: [number, number], to: [number, number], lane: number): Path => {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const nx = -dz / len;
  const nz = dx / len;
  return (t) => ({ x: from[0] + dx * t + nx * lane, z: from[1] + dz * t + nz * lane, heading: Math.atan2(-dz, dx) });
};

const L = WORLD_HALF - 3;
const ROUTES: { path: Path; speed: number }[] = [
  { path: ring(0.09, 1), speed: 0.012 },
  { path: ring(0.045, 1), speed: 0.016 },
  { path: ring(-0.045, -1), speed: 0.014 },
  { path: ring(-0.09, -1), speed: 0.011 },
  { path: straight([sgHighwayX(-L), -L], [sgHighwayX(L), L], -0.06), speed: 0.006 },
  { path: straight([sgHighwayX(L), L], [sgHighwayX(-L), -L], -0.06), speed: 0.0065 },
  { path: straight([-L, 1.9], [L, 1.9], -0.04), speed: 0.005 },
  { path: straight([L, 1.9], [-L, 1.9], -0.04), speed: 0.005 },
  { path: straight([-L, -1.9], [L, -1.9], -0.04), speed: 0.0045 },
  { path: straight([L, -1.9], [-L, -1.9], -0.04), speed: 0.005 },
  { path: straight([2.8, -L], [2.8, L], -0.04), speed: 0.005 },
  { path: straight([2.8, L], [2.8, -L], -0.04), speed: 0.0055 },
];

const COLORS = ['#F4F4F2', '#F4F4F2', '#F4F4F2', '#C8CBCE', '#9DA2A7', '#2A2D31', '#8E1F1F', '#1E3A6A', '#C9B88F', '#4B5D4A'];

type Vehicle = { route: number; offset: number; color: string; kind: 'car' | 'bus' | 'auto' };

function MovingSet({ geometry, material, vehicles, animate }: { geometry: THREE.BufferGeometry; material: THREE.Material; vehicles: Vehicle[]; animate: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  const update = (time: number) => {
    const mesh = ref.current;
    if (!mesh) return;
    vehicles.forEach((v, i) => {
      const route = ROUTES[v.route];
      const t = (((v.offset + time * route.speed) % 1) + 1) % 1;
      const at = route.path(t);
      // Vehicles crossing the river stay on the bridge deck height.
      const onBridge = Math.abs(at.x - riverX(at.z)) < 0.8 && Math.abs(Math.abs(at.z) - 1.9) < 0.1;
      q.setFromAxisAngle(up, at.heading);
      m.compose(p.set(at.x, onBridge ? 0.027 : 0.007, at.z), q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const color = new THREE.Color();
    vehicles.forEach((v, i) => mesh.setColorAt(i, color.set(v.color)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    update(0);
    mesh.computeBoundingSphere();
    // Vehicles move across the whole world; skip per-frame bounds checks.
    mesh.frustumCulled = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles]);

  useFrame(({ clock }) => {
    if (animate) update(clock.elapsedTime);
  });

  return <instancedMesh ref={ref} args={[geometry, material, vehicles.length]} castShadow />;
}

function ParkedCars({ geometry, material }: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const cars = useCityLayout().parkedCars;
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    cars.forEach((c, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rot);
      m.compose(new THREE.Vector3(c.x, 0.016, c.z), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(c.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cars]);
  return <instancedMesh ref={ref} args={[geometry, material, cars.length]} castShadow />;
}

export function CityTraffic({ animate, lowPower }: { animate: boolean; lowPower: boolean }) {
  const assets = useMemo(
    () => ({
      car: carGeometry(),
      bus: busGeometry(),
      auto: autoGeometry(),
      paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    }),
    []
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);

  const vehicles = useMemo(() => {
    const rand = seeded(99);
    const out: Vehicle[] = [];
    const perRoute = lowPower ? 4 : 9;
    ROUTES.forEach((_, route) => {
      const count = route < 4 ? perRoute + 3 : perRoute;
      for (let i = 0; i < count; i++) {
        const roll = rand();
        const kind: Vehicle['kind'] = roll < 0.08 ? 'bus' : roll < 0.3 ? 'auto' : 'car';
        out.push({ route, offset: i / count + rand() * 0.04, color: kind === 'bus' ? (rand() < 0.5 ? '#B8322A' : '#2D5DA8') : kind === 'auto' ? '#ffffff' : COLORS[Math.floor(rand() * COLORS.length)], kind });
      }
    });
    return {
      car: out.filter((v) => v.kind === 'car'),
      bus: out.filter((v) => v.kind === 'bus'),
      auto: out.filter((v) => v.kind === 'auto'),
    };
  }, [lowPower]);

  return (
    <group>
      <MovingSet geometry={assets.car} material={assets.paint} vehicles={vehicles.car} animate={animate} />
      <MovingSet geometry={assets.bus} material={assets.paint} vehicles={vehicles.bus} animate={animate} />
      <MovingSet geometry={assets.auto} material={assets.paint} vehicles={vehicles.auto} animate={animate} />
      <ParkedCars geometry={assets.car} material={assets.paint} />
    </group>
  );
}
