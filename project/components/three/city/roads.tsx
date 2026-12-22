'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY, RING_RADIUS, RIVERFRONT, RIVER_WIDTH, WORLD_HALF, riverX, sgHighwayX } from './shared';

type P2 = [number, number];

/** A road or strip as a polyline with its width. */
export type Strip = { points: P2[]; width: number; kind: 'highway' | 'street' };

const LIMIT = WORLD_HALF - 1;

function line(from: P2, to: P2, steps = 2): P2[] {
  return Array.from({ length: steps + 1 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
}

function circle(r: number, steps = 256): P2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

export const ROADS: Strip[] = [
  { points: circle(RING_RADIUS), width: 0.3, kind: 'highway' },
  { points: line([sgHighwayX(-LIMIT), -LIMIT], [sgHighwayX(LIMIT), LIMIT]), width: 0.34, kind: 'highway' },
  { points: line([-LIMIT, 1.9], [LIMIT, 1.9]), width: 0.18, kind: 'street' },
  { points: line([-LIMIT, -1.9], [LIMIT, -1.9]), width: 0.18, kind: 'street' },
  { points: line([2.8, -LIMIT], [2.8, LIMIT]), width: 0.18, kind: 'street' },
];

/** Riverfront roads follow the river on both banks. */
export function riverfrontPath(side: -1 | 1, offset: number, from = -LIMIT, to = LIMIT, steps = 160): P2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const z = from + ((to - from) * i) / steps;
    return [riverX(z) + side * offset, z];
  });
}

/** Triangle strip along a polyline; u runs across (0..1), v along in units of `tile`. */
export function ribbon(points: P2[], width: number, y: number, tile = 0.3): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;
    if (i > 0) dist += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    const [x, z] = points[i];
    pos.push(x + nx * width * 0.5, y, z + nz * width * 0.5, x - nx * width * 0.5, y, z - nz * width * 0.5);
    uv.push(0, dist / tile, 1, dist / tile);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Ribbons built in this winding face down; flip so they face the sky.
  const normals = geo.getAttribute('normal');
  if (normals.getY(0) < 0) {
    geo.setIndex(idx.map((_, k) => idx[k - (k % 3) + (2 - (k % 3))]));
    geo.computeVertexNormals();
  }
  return geo;
}

/** Shifts a polyline sideways by `offset` (positive = left of travel direction). */
export function offsetPath(points: P2[], offset: number): P2[] {
  return points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    return [p[0] - (dz / len) * offset, p[1] + (dx / len) * offset];
  });
}

/* ---------------------------------------------------------------- textures */

function noiseCanvas(size: number, base: string, spread: number, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  let s = seed;
  for (let i = 0; i < image.data.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const n = ((s / 2147483647) - 0.5) * spread;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, ctx };
}

function roadTexture(kind: 'highway' | 'street') {
  const { canvas, ctx } = noiseCanvas(128, CITY.asphalt, 22, kind === 'highway' ? 3 : 7);
  ctx.fillStyle = 'rgba(240, 240, 232, 0.92)';
  // Edge lines
  ctx.fillRect(4, 0, 3, 128);
  ctx.fillRect(121, 0, 3, 128);
  if (kind === 'highway') {
    // Median kerb is separate geometry; two dashed lanes each side.
    for (const x of [36, 90]) for (let y = 0; y < 128; y += 64) ctx.fillRect(x, y, 2, 34);
    ctx.fillStyle = 'rgba(214, 178, 72, 0.95)';
    ctx.fillRect(58, 0, 2, 128);
    ctx.fillRect(68, 0, 2, 128);
  } else {
    for (let y = 0; y < 128; y += 64) ctx.fillRect(63, y, 2, 30);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function paverTexture() {
  const { canvas, ctx } = noiseCanvas(64, CITY.footpath, 18, 11);
  ctx.strokeStyle = 'rgba(120, 112, 100, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 64; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(64, i); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function zebraTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = CITY.asphalt;
  ctx.fillRect(0, 0, 64, 16);
  ctx.fillStyle = '#F1F0EA';
  for (let x = 2; x < 64; x += 8) ctx.fillRect(x, 0, 4, 16);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ---------------------------------------------------------------- street furniture */

function streetLightGeometry() {
  const pole = new THREE.CylinderGeometry(0.0016, 0.0022, 0.09, 6).translate(0, 0.045, 0);
  const arm = new THREE.BoxGeometry(0.03, 0.002, 0.002).translate(0.013, 0.088, 0);
  const head = new THREE.BoxGeometry(0.012, 0.003, 0.006).translate(0.028, 0.086, 0);
  return mergeGeometries([pole, arm, head])!;
}

function signalGeometry() {
  const pole = new THREE.CylinderGeometry(0.0018, 0.0018, 0.07, 6).translate(0, 0.035, 0);
  const box = new THREE.BoxGeometry(0.008, 0.022, 0.007).translate(0, 0.075, 0);
  return mergeGeometries([pole, box])!;
}

function busStopGeometry() {
  const roof = new THREE.BoxGeometry(0.1, 0.004, 0.04).translate(0, 0.045, 0);
  const back = new THREE.BoxGeometry(0.1, 0.035, 0.003).translate(0, 0.024, -0.018);
  const postA = new THREE.BoxGeometry(0.003, 0.045, 0.003).translate(-0.045, 0.0225, 0.016);
  const postB = postA.clone().translate(0.09, 0, 0);
  const bench = new THREE.BoxGeometry(0.08, 0.004, 0.012).translate(0, 0.012, -0.01);
  return mergeGeometries([roof, back, postA, postB, bench])!;
}

type Placement = { x: number; z: number; rot: number };

function pointsAlong(points: P2[], spacing: number, offset: number, skip: (x: number, z: number) => boolean): Placement[] {
  const out: Placement[] = [];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    let t = carry;
    while (t < len) {
      for (const side of [-1, 1]) {
        const x = ax + dx * t - dz * offset * side;
        const z = az + dz * t + dx * offset * side;
        if (!skip(x, z)) out.push({ x, z, rot: Math.atan2(dx, dz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
      }
      t += spacing;
    }
    carry = t - len;
  }
  return out;
}

/** Where the ring road crosses each straight road. */
function junctions(): { x: number; z: number; along: number }[] {
  const out: { x: number; z: number; along: number }[] = [];
  for (const z of [1.9, -1.9]) {
    const x = Math.sqrt(RING_RADIUS ** 2 - z * z);
    out.push({ x, z, along: 0 }, { x: -x, z, along: 0 });
  }
  const zx = Math.sqrt(RING_RADIUS ** 2 - 2.8 ** 2);
  out.push({ x: 2.8, z: zx, along: Math.PI / 2 }, { x: 2.8, z: -zx, along: Math.PI / 2 });
  for (const sign of [-1, 1]) {
    // SG Highway meets the ring road (x ≈ -4.1).
    const z = sign * Math.sqrt(RING_RADIUS ** 2 - 4.1 ** 2);
    out.push({ x: sgHighwayX(z), z, along: Math.PI / 2 });
  }
  return out;
}

function InstancedProps({ geometry, material, items, y = 0, castShadow = false }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Placement[]; y?: number; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    items.forEach((item, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.rot);
      m.compose(new THREE.Vector3(item.x, y, item.z), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, y]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} />;
}

export function CityRoads({ lowPower }: { lowPower: boolean }) {
  const assets = useMemo(() => {
    const highwayTex = roadTexture('highway');
    const streetTex = roadTexture('street');
    const paver = paverTexture();
    paver.repeat.set(1, 1);
    const zebra = zebraTexture();
    const mats = {
      highway: new THREE.MeshStandardMaterial({ map: highwayTex, roughness: 0.92 }),
      street: new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.92 }),
      footpath: new THREE.MeshStandardMaterial({ map: paver, roughness: 0.95 }),
      median: new THREE.MeshStandardMaterial({ color: '#6F8F4E', roughness: 1 }),
      kerb: new THREE.MeshStandardMaterial({ color: '#D9D5CB', roughness: 0.9 }),
      promenade: new THREE.MeshStandardMaterial({ color: '#D8CCB4', roughness: 0.85 }),
      embankment: new THREE.MeshStandardMaterial({ color: '#B9AE98', roughness: 0.9 }),
      zebra: new THREE.MeshStandardMaterial({ map: zebra, roughness: 0.9 }),
      metal: new THREE.MeshStandardMaterial({ color: '#5A5F63', roughness: 0.45, metalness: 0.6 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#F1EEE4', emissive: '#FFF3D6', emissiveIntensity: 0.2 }),
      signal: new THREE.MeshStandardMaterial({ color: '#232527', roughness: 0.5 }),
      shelter: new THREE.MeshStandardMaterial({ color: '#2F6B4F', roughness: 0.6 }),
      water: new THREE.MeshPhysicalMaterial({ color: '#4F7F86', roughness: 0.12, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      bridge: new THREE.MeshStandardMaterial({ color: '#CFCAC0', roughness: 0.8 }),
    };

    const geos: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow?: boolean }[] = [];
    for (const road of ROADS) {
      geos.push({ geo: ribbon(road.points, road.width, 0.006, road.width * 1.6), mat: road.kind === 'highway' ? mats.highway : mats.street });
      for (const side of [-1, 1]) {
        geos.push({ geo: ribbon(offsetPath(road.points, side * (road.width / 2 + 0.03)), 0.06, 0.009, 0.06), mat: mats.footpath });
        geos.push({ geo: ribbon(offsetPath(road.points, side * (road.width / 2 + 0.002)), 0.006, 0.011, 1), mat: mats.kerb });
      }
      if (road.kind === 'highway') {
        geos.push({ geo: ribbon(road.points, 0.022, 0.012, 1), mat: mats.median });
      }
    }
    // Riverfront: embankment, promenade and a riverside road on each bank.
    for (const side of [-1, 1] as const) {
      geos.push({ geo: ribbon(riverfrontPath(side, RIVER_WIDTH / 2 + 0.02), 0.04, 0.012, 1), mat: mats.embankment });
      geos.push({ geo: ribbon(riverfrontPath(side, RIVER_WIDTH / 2 + 0.02 + RIVERFRONT / 2), RIVERFRONT - 0.04, 0.008, 0.2), mat: mats.promenade });
      geos.push({ geo: ribbon(riverfrontPath(side, RIVER_WIDTH / 2 + RIVERFRONT + 0.08), 0.14, 0.006, 0.22), mat: mats.street });
    }
    // River water, just above the ground plane and below the embankments.
    geos.push({ geo: ribbon(riverfrontPath(1, 0), RIVER_WIDTH + 0.04, 0.004, 1), mat: mats.water });

    // Bridges across the river.
    const bridges: THREE.BufferGeometry[] = [];
    for (const z of [-1.9, 1.9, 5.2, -5.6]) {
      const deck = new THREE.BoxGeometry(RIVER_WIDTH + RIVERFRONT * 2 + 0.1, 0.014, 0.16).translate(riverX(z), 0.02, z);
      const railA = new THREE.BoxGeometry(RIVER_WIDTH + RIVERFRONT * 2 + 0.1, 0.012, 0.006).translate(riverX(z), 0.032, z - 0.078);
      const railB = railA.clone().translate(0, 0, 0.156);
      bridges.push(deck, railA, railB);
      for (let k = -1; k <= 1; k++) bridges.push(new THREE.BoxGeometry(0.02, 0.03, 0.12).translate(riverX(z) + k * 0.3, 0.0, z));
    }
    geos.push({ geo: mergeGeometries(bridges)!, mat: mats.bridge, shadow: true });

    const zebraGeos: THREE.BufferGeometry[] = [];
    const signals: Placement[] = [];
    for (const j of junctions()) {
      for (const sign of [-1, 1]) {
        // Crossing on the straight road, just outside the ring.
        const ox = Math.cos(j.along) * 0.32 * sign;
        const oz = Math.sin(j.along) * 0.32 * sign;
        const g = new THREE.PlaneGeometry(0.06, 0.18).rotateX(-Math.PI / 2);
        if (j.along === 0) g.rotateY(0);
        else g.rotateY(Math.PI / 2);
        zebraGeos.push(g.translate(j.x + ox, 0.0105, j.z + oz));
      }
      signals.push({ x: j.x + 0.2, z: j.z + 0.2, rot: 0 }, { x: j.x - 0.2, z: j.z - 0.2, rot: Math.PI });
    }
    geos.push({ geo: mergeGeometries(zebraGeos)!, mat: mats.zebra });

    const onRoad = (x: number, z: number) => Math.abs(x) > WORLD_HALF - 2 || Math.abs(z) > WORLD_HALF - 2;
    const lights: Placement[] = [];
    for (const road of ROADS) lights.push(...pointsAlong(road.points, road.kind === 'highway' ? 0.45 : 0.6, road.width / 2 + 0.035, (x, z) => onRoad(x, z) || Math.max(Math.abs(x), Math.abs(z)) > 13));
    const busStops: Placement[] = [
      { x: -3.86, z: -0.8, rot: -Math.PI / 2 },
      { x: 2.58, z: 0.6, rot: Math.PI / 2 },
      { x: 0.0, z: 2.07, rot: Math.PI },
      { x: -2.4, z: -2.07, rot: 0 },
      { x: 5.2, z: 1.73, rot: 0 },
    ];

    return { mats, geos, lights: lowPower ? lights.filter((_, i) => i % 2 === 0) : lights, signals, busStops, textures: [highwayTex, streetTex, paver, zebra] };
  }, [lowPower]);

  const propGeo = useMemo(() => ({ light: streetLightGeometry(), signal: signalGeometry(), bus: busStopGeometry() }), []);

  useEffect(
    () => () => {
      assets.geos.forEach(({ geo }) => geo.dispose());
      Object.values(assets.mats).forEach((m) => m.dispose());
      assets.textures.forEach((t) => t.dispose());
    },
    [assets]
  );
  useEffect(() => () => Object.values(propGeo).forEach((g) => g.dispose()), [propGeo]);

  return (
    <group>
      {assets.geos.map(({ geo, mat, shadow }, i) => (
        <mesh key={i} geometry={geo} material={mat} receiveShadow castShadow={shadow} />
      ))}
      <InstancedProps geometry={propGeo.light} material={assets.mats.metal} items={assets.lights} castShadow={!lowPower} />
      <InstancedProps geometry={propGeo.signal} material={assets.mats.signal} items={assets.signals} castShadow />
      <InstancedProps geometry={propGeo.bus} material={assets.mats.shelter} items={assets.busStops} castShadow />
    </group>
  );
}
