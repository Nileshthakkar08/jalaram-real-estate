'use client';

import { useEffect, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CEILING,
  FLOOR_OPTIONS,
  FOOTPRINT,
  OPENINGS,
  ROOMS,
  WALL,
  WALL_PAINTS,
  type ApartmentDesign,
  type FloorId,
  type Opening,
  type RoomDef,
  type RoomId,
} from './plan';

const HALF = WALL / 2;
const TEX = '/textures/apartment';

/* ---------------------------------------------------------------- floor materials */

export function useFloorMaterials(): Record<FloorId, THREE.MeshStandardMaterial> {
  const names = useMemo(() => Array.from(new Set(FLOOR_OPTIONS.map((f) => f.texture))), []);
  const urls = useMemo(() => names.flatMap((n) => [`${TEX}/${n}_diff.webp`, `${TEX}/${n}_nor.webp`, `${TEX}/${n}_rough.webp`]), [names]);
  const textures = useTexture(urls);
  const materials = useMemo(() => {
    const byName: Record<string, THREE.Texture[]> = {};
    names.forEach((n, i) => (byName[n] = textures.slice(i * 3, i * 3 + 3)));
    const out = {} as Record<FloorId, THREE.MeshStandardMaterial>;
    for (const option of FLOOR_OPTIONS) {
      // Clone so each finish can have its own tile size (UVs are in metres).
      const [diff, nor, rough] = byName[option.texture].map((t) => t.clone());
      for (const t of [diff, nor, rough]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1 / option.tile, 1 / option.tile);
        t.anisotropy = 8;
        t.needsUpdate = true;
      }
      diff.colorSpace = THREE.SRGBColorSpace;
      out[option.id] = new THREE.MeshStandardMaterial({
        map: diff,
        normalMap: nor,
        roughnessMap: rough,
        roughness: option.roughness * 1.6,
        color: option.tint ?? '#ffffff',
        envMapIntensity: 0.9,
      });
    }
    return out;
  }, [names, textures]);
  useEffect(
    () => () =>
      Object.values(materials).forEach((m) => {
        m.map?.dispose();
        m.normalMap?.dispose();
        m.roughnessMap?.dispose();
        m.dispose();
      }),
    [materials]
  );
  return materials;
}

export function useTileMaterial() {
  const [diff, nor, rough] = useTexture([`${TEX}/long_white_tiles_diff.webp`, `${TEX}/long_white_tiles_nor.webp`, `${TEX}/long_white_tiles_rough.webp`]);
  const material = useMemo(() => {
    const maps = [diff, nor, rough].map((t) => {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(1 / 1.2, 1 / 1.2);
      c.needsUpdate = true;
      return c;
    });
    maps[0].colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], roughnessMap: maps[2], roughness: 0.6, envMapIntensity: 1.2 });
  }, [diff, nor, rough]);
  useEffect(() => () => {
    material.map?.dispose();
    material.normalMap?.dispose();
    material.roughnessMap?.dispose();
    material.dispose();
  }, [material]);
  return material;
}

/* ---------------------------------------------------------------- wall pieces */

type Piece = { center: [number, number, number]; size: [number, number, number] };

type Side = { axis: 'x' | 'z'; at: number; from: number; to: number; inward: 1 | -1; exterior: boolean };

function roomSides(room: RoomDef): Side[] {
  const { x0, x1, z0, z1 } = room.rect;
  const onEdge = (axis: 'x' | 'z', at: number) =>
    room.outdoor || (axis === 'z' ? at === FOOTPRINT.z0 || at === FOOTPRINT.z1 : at === FOOTPRINT.x0 || at === FOOTPRINT.x1);
  return [
    { axis: 'z', at: z0, from: x0, to: x1, inward: 1, exterior: onEdge('z', z0) },
    { axis: 'z', at: z1, from: x0, to: x1, inward: -1, exterior: onEdge('z', z1) },
    { axis: 'x', at: x0, from: z0, to: z1, inward: 1, exterior: onEdge('x', x0) },
    { axis: 'x', at: x1, from: z0, to: z1, inward: -1, exterior: onEdge('x', x1) },
  ];
}

/** Splits one side of a room into solid pieces around its openings. `offset` is the slab centre from the wall line. */
function sidePieces(side: Side, offset: number, thickness: number, height: number): Piece[] {
  const openings = OPENINGS.filter((o) => o.axis === side.axis && o.at === side.at && o.to > side.from && o.from < side.to)
    .map((o) => ({ ...o, from: Math.max(o.from, side.from), to: Math.min(o.to, side.to) }))
    .sort((a, b) => a.from - b.from);
  const out: Piece[] = [];
  const push = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 0.001 || y1 - y0 < 0.001) return;
    const along = (a + b) / 2;
    const across = side.at + offset;
    out.push(
      side.axis === 'z'
        ? { center: [along, (y0 + y1) / 2, across], size: [b - a, y1 - y0, thickness] }
        : { center: [across, (y0 + y1) / 2, along], size: [thickness, y1 - y0, b - a] }
    );
  };
  let cursor = side.from;
  for (const o of openings) {
    push(cursor, o.from, 0, height);
    push(o.from, o.to, 0, Math.min(o.bottom, height));
    push(o.from, o.to, Math.min(o.top, height), height);
    cursor = o.to;
  }
  push(cursor, side.to, 0, height);
  return out;
}

function mergedBoxes(pieces: Piece[]): THREE.BufferGeometry | null {
  if (!pieces.length) return null;
  const geos = pieces.map((p) => new THREE.BoxGeometry(...p.size).translate(...p.center));
  const merged = mergeBoxes(geos);
  geos.forEach((g) => g.dispose());
  return merged;
}

function mergeBoxes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Small local merge (all BoxGeometry share attribute layout).
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let offset = 0;
  for (const g of geos) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      // World-space UVs in metres so tiles line up across pieces.
      const ax = Math.abs(n.getX(i));
      const az = Math.abs(n.getZ(i));
      uv.push(ax > 0.5 ? p.getZ(i) : p.getX(i), az > 0.5 || ax > 0.5 ? p.getY(i) : p.getZ(i));
    }
    const idx = g.getIndex()!;
    for (let i = 0; i < idx.count; i++) index.push(idx.getX(i) + offset);
    offset += p.count;
    void u;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

export type RoomGeometry = {
  room: RoomDef;
  floor: THREE.BufferGeometry;
  ceiling: THREE.BufferGeometry;
  walls: THREE.BufferGeometry | null;
  exterior: THREE.BufferGeometry | null;
  skirting: THREE.BufferGeometry | null;
};

function buildRoom(room: RoomDef): RoomGeometry {
  const { x0, x1, z0, z1 } = room.rect;
  const w = x1 - x0;
  const d = z1 - z0;
  const floor = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  // UVs in metres so floor textures keep their real scale.
  const uv = floor.getAttribute('uv');
  const pos = floor.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
  const ceiling = new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2).translate((x0 + x1) / 2, CEILING, (z0 + z1) / 2);

  const inner: Piece[] = [];
  const outer: Piece[] = [];
  const skirting: Piece[] = [];
  for (const side of roomSides(room)) {
    if (room.outdoor && side.inward === 1 && side.axis === 'z') continue; // balcony's open north edge has a railing
    const height = room.outdoor && side.axis === 'x' ? 1.05 : CEILING;
    inner.push(...sidePieces(side, (side.inward * HALF) / 2, HALF, height));
    if (side.exterior) outer.push(...sidePieces(side, (-side.inward * HALF) / 2, HALF, height));
    if (!room.outdoor) {
      for (const p of sidePieces(side, side.inward * (HALF + 0.006), 0.012, 0.09)) {
        // Skirting only where the wall reaches the floor.
        if (p.center[1] - p.size[1] / 2 < 0.001) skirting.push(p);
      }
    }
  }
  return { room, floor, ceiling, walls: mergedBoxes(inner), exterior: mergedBoxes(outer), skirting: mergedBoxes(skirting) };
}

export function useRoomGeometries(): RoomGeometry[] {
  const rooms = useMemo(() => ROOMS.map(buildRoom), []);
  useEffect(
    () => () =>
      rooms.forEach((r) => {
        r.floor.dispose();
        r.ceiling.dispose();
        r.walls?.dispose();
        r.exterior?.dispose();
        r.skirting?.dispose();
      }),
    [rooms]
  );
  return rooms;
}

/* ---------------------------------------------------------------- windows & doors */

function OpeningFixture({ o, mats }: { o: Opening; mats: ShellMaterials }) {
  const len = o.to - o.from;
  const h = o.top - o.bottom;
  const mid = (o.from + o.to) / 2;
  // Local frame: x runs along the wall, z across it.
  const position: [number, number, number] = o.axis === 'z' ? [mid, o.bottom, o.at] : [o.at, o.bottom, mid];
  const rotation = o.axis === 'z' ? 0 : Math.PI / 2;
  const f = 0.05; // frame profile

  if (o.kind === 'open') {
    return (
      <group position={position} rotation-y={rotation}>
        {/* Painted architrave around the opening. */}
        <mesh material={mats.trim} position={[0, h - 0.02, 0]}><boxGeometry args={[len, 0.04, WALL + 0.02]} /></mesh>
      </group>
    );
  }

  if (o.kind === 'door' || o.kind === 'entrance') {
    const open = o.kind === 'door';
    return (
      <group position={position} rotation-y={rotation}>
        <mesh material={mats.doorFrame} position={[-len / 2 + 0.03, h / 2, 0]}><boxGeometry args={[0.06, h, WALL + 0.03]} /></mesh>
        <mesh material={mats.doorFrame} position={[len / 2 - 0.03, h / 2, 0]}><boxGeometry args={[0.06, h, WALL + 0.03]} /></mesh>
        <mesh material={mats.doorFrame} position={[0, h - 0.03, 0]}><boxGeometry args={[len, 0.06, WALL + 0.03]} /></mesh>
        {/* Door leaf: interior doors stand open, the entrance door is shut. */}
        <group position={[-len / 2 + 0.06, 0, open ? -WALL / 2 : 0]} rotation-y={open ? Math.PI / 2 - 0.25 : 0}>
          <mesh material={open ? mats.door : mats.entrance} position={[(len - 0.12) / 2, (h - 0.06) / 2, 0]} castShadow>
            <boxGeometry args={[len - 0.12, h - 0.06, 0.04]} />
          </mesh>
          {!open && (
            <>
              <mesh material={mats.entranceInlay} position={[(len - 0.12) / 2, (h - 0.06) / 2, 0.021]}>
                <boxGeometry args={[0.08, h * 0.7, 0.004]} />
              </mesh>
            </>
          )}
          <mesh material={mats.chrome} position={[len - 0.22, 1.02, 0.04]}><boxGeometry args={[0.14, 0.022, 0.02]} /></mesh>
          <mesh material={mats.chrome} position={[len - 0.22, 1.02, -0.04]}><boxGeometry args={[0.14, 0.022, 0.02]} /></mesh>
        </group>
      </group>
    );
  }

  const panes = o.kind === 'slider' ? 2 : Math.max(2, Math.round(len / 1.1));
  return (
    <group position={position} rotation-y={rotation}>
      {/* Aluminium frame */}
      <mesh material={mats.frame} position={[0, f / 2, 0]}><boxGeometry args={[len, f, 0.09]} /></mesh>
      <mesh material={mats.frame} position={[0, h - f / 2, 0]}><boxGeometry args={[len, f, 0.09]} /></mesh>
      <mesh material={mats.frame} position={[-len / 2 + f / 2, h / 2, 0]}><boxGeometry args={[f, h, 0.09]} /></mesh>
      <mesh material={mats.frame} position={[len / 2 - f / 2, h / 2, 0]}><boxGeometry args={[f, h, 0.09]} /></mesh>
      {Array.from({ length: panes - 1 }, (_, i) => (
        <mesh key={i} material={mats.frame} position={[-len / 2 + ((i + 1) * len) / panes, h / 2, 0.01]}>
          <boxGeometry args={[0.04, h, 0.07]} />
        </mesh>
      ))}
      {Array.from({ length: panes }, (_, i) => (
        <mesh key={`g${i}`} material={mats.glass} position={[-len / 2 + ((i + 0.5) * len) / panes, h / 2, (i % 2) * 0.03 - 0.015]} renderOrder={3}>
          <planeGeometry args={[len / panes - 0.03, h - f * 2]} />
        </mesh>
      ))}
      {/* Marble sill inside */}
      {o.kind === 'window' && o.bottom > 0.2 && (
        <mesh material={mats.sill} position={[0, -0.015, 0]} receiveShadow><boxGeometry args={[len + 0.1, 0.03, WALL + 0.08]} /></mesh>
      )}
    </group>
  );
}

export type ShellMaterials = ReturnType<typeof createShellMaterials>;

export function createShellMaterials() {
  return {
    ceiling: new THREE.MeshStandardMaterial({ color: '#F6F4EF', roughness: 0.95 }),
    exterior: new THREE.MeshStandardMaterial({ color: '#E7E1D4', roughness: 0.9 }),
    skirting: new THREE.MeshStandardMaterial({ color: '#E9E4D9', roughness: 0.5 }),
    trim: new THREE.MeshStandardMaterial({ color: '#F1EEE7', roughness: 0.6 }),
    frame: new THREE.MeshStandardMaterial({ color: '#3B3F42', roughness: 0.35, metalness: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#E8F1F4', roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.12, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }),
    sill: new THREE.MeshStandardMaterial({ color: '#E4DED2', roughness: 0.2 }),
    door: new THREE.MeshStandardMaterial({ color: '#B08A62', roughness: 0.5 }),
    doorFrame: new THREE.MeshStandardMaterial({ color: '#7A5A3D', roughness: 0.5 }),
    entrance: new THREE.MeshStandardMaterial({ color: '#5A3B26', roughness: 0.45 }),
    entranceInlay: new THREE.MeshStandardMaterial({ color: '#C5A45A', roughness: 0.3, metalness: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#D9DCDE', roughness: 0.15, metalness: 1 }),
    slab: new THREE.MeshStandardMaterial({ color: '#CFC9BD', roughness: 0.9 }),
  };
}

/* ---------------------------------------------------------------- the shell */

export function ApartmentShell({
  design,
  rooms,
  shell,
  floors,
  bathTiles,
  showCeiling,
  onFloorClick,
}: {
  design: ApartmentDesign;
  rooms: RoomGeometry[];
  shell: ShellMaterials;
  floors: Record<FloorId, THREE.MeshStandardMaterial>;
  bathTiles: THREE.MeshStandardMaterial;
  showCeiling: boolean;
  onFloorClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  // One paint material per room; colour follows the design.
  const paints = useMemo(() => {
    const out = {} as Record<RoomId, THREE.MeshStandardMaterial>;
    for (const r of ROOMS) out[r.id] = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, envMapIntensity: 0.6 });
    return out;
  }, []);
  useEffect(() => () => Object.values(paints).forEach((m) => m.dispose()), [paints]);
  useEffect(() => {
    for (const r of ROOMS) {
      const paint = WALL_PAINTS.find((p) => p.id === design.paint[r.id]) ?? WALL_PAINTS[0];
      paints[r.id].color.set(r.outdoor ? '#ECE6DA' : paint.color);
    }
  }, [design.paint, paints]);

  return (
    <group>
      {rooms.map(({ room, floor, ceiling, walls, exterior, skirting }) => (
        <group key={room.id}>
          <mesh geometry={floor} material={floors[design.floor[room.id]]} receiveShadow onClick={onFloorClick} userData={{ room: room.id }} />
          {showCeiling && <mesh geometry={ceiling} material={shell.ceiling} />}
          {walls && <mesh geometry={walls} material={room.id === 'bathroom' ? bathTiles : paints[room.id]} castShadow receiveShadow />}
          {exterior && <mesh geometry={exterior} material={shell.exterior} castShadow receiveShadow />}
          {skirting && room.id !== 'bathroom' && <mesh geometry={skirting} material={shell.skirting} />}
        </group>
      ))}
      {OPENINGS.map((o, i) => (
        <OpeningFixture key={i} o={o} mats={shell} />
      ))}
      {/* Floor slab under the flat and the building's edge around it. */}
      <mesh material={shell.slab} position={[0, -0.16, -0.85]} receiveShadow>
        <boxGeometry args={[12.4, 0.3, 12.2]} />
      </mesh>
    </group>
  );
}
