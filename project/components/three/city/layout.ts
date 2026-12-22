/**
 * Deterministic layout of the whole city: buildings (zone neighbourhoods, filler, distant skyline),
 * paved plots, parks, trees and parked cars. Pure data, no three.js objects, so it is cheap to test.
 */

import type { QuestZone, ZoneCharacter, ZoneId } from '@/lib/home-quest/zones';
import type { FacadeStyle } from './facade-material';
import {
  BOARD_HALF,
  RING_RADIUS,
  WALL_COLORS,
  WORLD_HALF,
  ZONE_RADIUS,
  KANKARIA,
  isOpenGround,
  onLandmark,
  riverClearance,
  roadClearance,
  seeded,
  zoneClearance,
} from './shared';

export type BuildingKind = 'tower' | 'midrise' | 'bungalow' | 'office' | 'mall' | 'shop' | 'shed';

export type Building = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  kind: BuildingKind;
  style: FacadeStyle;
  color: string;
  floorH: number;
  bayW: number;
  seed: number;
  zone: ZoneId | null;
  /** Index of the listing slot this building stands on (zone neighbourhoods only). */
  slot?: number;
};

/** A plot near a zone's centre that a listed property can take over in the 3D city. */
export type ListingSlot = { zone: ZoneId; index: number; x: number; z: number };

/** Grid cells (around the zone's central plaza) reserved for listings, nearest first. */
const SLOT_CELLS: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2],
];
export const LISTING_SLOTS_PER_ZONE = SLOT_CELLS.length;

export type Plot = { x: number; z: number; w: number; d: number; rot: number; kind: 'paving' | 'garden' };
export type TreeSpecies = 'neem' | 'ashoka' | 'palm' | 'gulmohar';
export type Tree = { x: number; z: number; species: TreeSpecies; s: number; tint: number };
export type Park = { x: number; z: number; r: number };
export type ParkedCar = { x: number; z: number; rot: number; color: string };

export const FLOOR_H = 0.062;

const KIND_STYLE: Record<BuildingKind, FacadeStyle> = {
  tower: 'residential',
  midrise: 'residential',
  bungalow: 'bungalow',
  office: 'glass',
  mall: 'mall',
  shop: 'shop',
  shed: 'shed',
};

const KIND_COLORS: Record<BuildingKind, string[]> = {
  tower: [WALL_COLORS.offWhite, WALL_COLORS.ivory, WALL_COLORS.lightGrey, WALL_COLORS.sandstone, WALL_COLORS.peach],
  midrise: [WALL_COLORS.ivory, WALL_COLORS.sandstone, WALL_COLORS.terracotta, WALL_COLORS.brick, WALL_COLORS.peach, WALL_COLORS.lightGrey, WALL_COLORS.sage],
  bungalow: [WALL_COLORS.offWhite, WALL_COLORS.terracotta, WALL_COLORS.sandstone, WALL_COLORS.peach, WALL_COLORS.brown],
  office: [WALL_COLORS.glass, '#7C98AC', '#9DB3C2'],
  mall: [WALL_COLORS.lightGrey, WALL_COLORS.concrete, WALL_COLORS.offWhite],
  shop: [WALL_COLORS.ivory, WALL_COLORS.peach, WALL_COLORS.sandstone, WALL_COLORS.lightGrey, WALL_COLORS.brick],
  shed: [WALL_COLORS.shedGrey, WALL_COLORS.concrete, '#B5B9B3'],
};

/** Which kinds of building a zone is mostly made of, as weights, by the area's character. */
const ZONE_MIX: Record<ZoneCharacter, Partial<Record<BuildingKind, number>>> = {
  central: { office: 3, midrise: 4, shop: 3, mall: 1, tower: 1 },
  growing: { tower: 5, midrise: 3, bungalow: 1, shop: 1 },
  established: { midrise: 5, bungalow: 2, shop: 2, tower: 1 },
  suburban: { bungalow: 4, tower: 3, mall: 1, shop: 1, midrise: 1 },
  industrial: { shed: 4, midrise: 3, shop: 2 },
};

function pick<T>(rand: () => number, list: T[]): T {
  return list[Math.floor(rand() * list.length)];
}

function pickWeighted<K extends string>(rand: () => number, weights: Partial<Record<K, number>>): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = rand() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r <= 0) return key;
  }
  return entries[0][0];
}

function makeBuilding(rand: () => number, kind: BuildingKind, x: number, z: number, plot: number, heightScale: number, zone: ZoneId | null): Building {
  const floors = (min: number, max: number) => Math.round(min + rand() * (max - min));
  let w = plot * (0.62 + rand() * 0.25);
  let d = plot * (0.55 + rand() * 0.3);
  let n = 2;
  switch (kind) {
    case 'tower':
      w = plot * (0.5 + rand() * 0.2);
      d = plot * (0.45 + rand() * 0.2);
      n = floors(12, 26 * heightScale);
      break;
    case 'midrise':
      n = floors(4, 9);
      break;
    case 'bungalow':
      w = plot * (0.36 + rand() * 0.14);
      d = plot * (0.34 + rand() * 0.12);
      n = floors(1, 2);
      break;
    case 'office':
      w = plot * (0.55 + rand() * 0.2);
      d = plot * (0.5 + rand() * 0.2);
      n = floors(6, 16 * heightScale);
      break;
    case 'mall':
      w = plot * 0.92;
      d = plot * 0.8;
      n = floors(2, 4);
      break;
    case 'shop':
      w = plot * (0.7 + rand() * 0.2);
      d = plot * (0.4 + rand() * 0.15);
      n = floors(1, 3);
      break;
    case 'shed':
      w = plot * 0.85;
      d = plot * (0.55 + rand() * 0.25);
      n = 1;
      break;
  }
  const floorH = kind === 'shed' ? FLOOR_H * 1.8 : kind === 'mall' ? FLOOR_H * 1.35 : kind === 'office' ? FLOOR_H * 0.9 : FLOOR_H;
  const bayW = kind === 'office' ? 0.028 : kind === 'shop' ? 0.05 : kind === 'bungalow' ? 0.045 : 0.048;
  return {
    x,
    z,
    w,
    d,
    h: n * floorH + 0.012,
    rot: Math.floor(rand() * 4) * (Math.PI / 2),
    kind,
    style: KIND_STYLE[kind],
    color: pick(rand, KIND_COLORS[kind]),
    floorH,
    bayW,
    seed: rand() * 100,
    zone,
  };
}

export type CityLayout = {
  buildings: Building[];
  plots: Plot[];
  trees: Tree[];
  parks: Park[];
  parkedCars: ParkedCar[];
  benches: { x: number; z: number; rot: number }[];
  flowers: { x: number; z: number; color: string }[];
  slots: ListingSlot[];
};

const CAR_COLORS = ['#F2F2F0', '#F2F2F0', '#C9CCCF', '#9EA3A8', '#2B2E33', '#8E1F1F', '#1F3B6B', '#F2F2F0', '#B7B09C'];
const FLOWER_COLORS = ['#E2574C', '#F2B134', '#E77FB0', '#F4F0E6', '#C5A45A'];

function zoneLayout(zone: QuestZone, rand: () => number, out: CityLayout) {
  const cell = 0.36;
  const plot = 0.31;
  const [cx, cz] = zone.position;
  const mix = ZONE_MIX[zone.character] ?? ZONE_MIX.established;
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      const lx = gx * cell;
      const lz = gz * cell;
      const r = Math.hypot(lx, lz);
      if (r > ZONE_RADIUS - 0.22) continue;
      const x = cx + lx;
      const z = cz + lz;
      // Central plaza under the map pin: a small garden with trees and benches.
      if (gx === 0 && gz === 0) {
        out.plots.push({ x, z, w: plot, d: plot, rot: 0, kind: 'garden' });
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          out.trees.push({ x: x + Math.cos(a) * 0.11, z: z + Math.sin(a) * 0.11, species: 'neem', s: 0.55, tint: rand() });
        }
        continue;
      }
      // Reserved slot: always one apartment block, which a listed property can replace.
      const slot = SLOT_CELLS.findIndex(([sx, sz]) => sx === gx && sz === gz);
      if (slot >= 0) {
        out.plots.push({ x, z, w: plot, d: plot, rot: 0, kind: 'paving' });
        out.slots.push({ zone: zone.id, index: slot, x, z });
        // Low blocks, so a listed tower or house on a neighbouring plot stays easy to see.
        const kind: BuildingKind = 'midrise';
        out.buildings.push({ ...makeBuilding(rand, kind, x, z, plot, 0.6 + zone.height * 0.5, zone.id), slot });
        continue;
      }
      const roll = rand();
      if (roll < 0.1) {
        // Pocket park or parking lot
        out.plots.push({ x, z, w: plot, d: plot, rot: 0, kind: roll < 0.05 ? 'garden' : 'paving' });
        if (roll < 0.05) {
          out.trees.push({ x, z, species: pick(rand, ['neem', 'gulmohar'] as TreeSpecies[]), s: 0.8 + rand() * 0.3, tint: rand() });
        } else {
          for (let k = 0; k < 6; k++) {
            out.parkedCars.push({ x: x - 0.1 + (k % 3) * 0.1, z: z + (k < 3 ? -0.06 : 0.06), rot: Math.PI / 2, color: pick(rand, CAR_COLORS) });
          }
        }
        continue;
      }
      out.plots.push({ x, z, w: plot, d: plot, rot: 0, kind: 'paving' });
      const kind = pickWeighted(rand, mix);
      const heightScale = 0.6 + zone.height * 0.5;
      if (kind === 'bungalow') {
        // Bungalows come in pairs on a plot, each with a garden tree.
        for (const side of [-1, 1]) {
          out.buildings.push(makeBuilding(rand, 'bungalow', x + side * 0.075, z, plot, heightScale, zone.id));
        }
        out.trees.push({ x: x, z: z + 0.11, species: pick(rand, ['ashoka', 'palm', 'neem'] as TreeSpecies[]), s: 0.45, tint: rand() });
      } else {
        out.buildings.push(makeBuilding(rand, kind, x, z, plot, heightScale, zone.id));
        if (rand() < 0.5) {
          out.trees.push({ x: x + (rand() - 0.5) * 0.26, z: z + 0.135, species: pick(rand, ['ashoka', 'neem', 'palm'] as TreeSpecies[]), s: 0.4 + rand() * 0.2, tint: rand() });
        }
      }
    }
  }
}

function fillerLayout(rand: () => number, out: CityLayout, zones: readonly QuestZone[]) {
  const step = 0.4;
  for (let x = -BOARD_HALF + 0.4; x < BOARD_HALF - 0.3; x += step) {
    for (let z = -BOARD_HALF + 0.4; z < BOARD_HALF - 0.3; z += step) {
      const jx = x + (rand() - 0.5) * 0.06;
      const jz = z + (rand() - 0.5) * 0.06;
      if (!isOpenGround(jx, jz, zones, 0.28)) continue;
      const roll = rand();
      if (roll < 0.62) {
        const nearRoad = roadClearance(jx, jz) < 0.5;
        const kind: BuildingKind = nearRoad && rand() < 0.6 ? 'shop' : pickWeighted(rand, { midrise: 3, bungalow: 3, shop: 1, tower: 0.4 });
        out.plots.push({ x: jx, z: jz, w: 0.34, d: 0.34, rot: 0, kind: 'paving' });
        if (kind === 'bungalow') {
          for (const side of [-1, 1]) out.buildings.push(makeBuilding(rand, 'bungalow', jx + side * 0.08, jz, 0.34, 0.6, null));
        } else {
          out.buildings.push(makeBuilding(rand, kind, jx, jz, 0.34, 0.6, null));
        }
      } else if (roll < 0.86) {
        for (let k = 0; k < 4; k++) {
          out.trees.push({
            x: jx + (rand() - 0.5) * 0.3,
            z: jz + (rand() - 0.5) * 0.3,
            species: pickWeighted(rand, { neem: 4, gulmohar: 1.5, ashoka: 1.5, palm: 0.6 }),
            s: 0.75 + rand() * 0.5,
            tint: rand(),
          });
        }
      }
    }
  }
}

function parksLayout(rand: () => number, out: CityLayout, zones: readonly QuestZone[]) {
  const parks: Park[] = [
    { x: 2.3, z: -5.0, r: 0.85 },
    { x: -2.8, z: 4.9, r: 1.0 },
    { x: 6.9, z: 0.9, r: 0.75 },
    { x: -7.3, z: -4.9, r: 0.8 }, // Science park grounds
    { x: 1.6, z: 6.6, r: 0.7 },
  ].filter((park) => zoneClearance(park.x, park.z, zones) > park.r);
  out.parks = parks;
  for (const park of parks) {
    // Ring of trees around the edge, flower beds and benches along the inner path.
    const ringCount = Math.round(park.r * 18);
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2 + rand() * 0.1;
      const rr = park.r * (0.82 + rand() * 0.1);
      out.trees.push({ x: park.x + Math.cos(a) * rr, z: park.z + Math.sin(a) * rr, species: pickWeighted(rand, { neem: 3, gulmohar: 2, ashoka: 1, palm: 1 }), s: 0.7 + rand() * 0.4, tint: rand() });
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      out.benches.push({ x: park.x + Math.cos(a) * park.r * 0.52, z: park.z + Math.sin(a) * park.r * 0.52, rot: -a + Math.PI / 2 });
    }
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2;
      const rr = park.r * (0.18 + rand() * 0.18);
      out.flowers.push({ x: park.x + Math.cos(a) * rr, z: park.z + Math.sin(a) * rr, color: pick(rand, FLOWER_COLORS) });
    }
    out.trees.push({ x: park.x, z: park.z, species: 'gulmohar', s: 1.2, tint: rand() });
  }
}

function riverfrontTrees(rand: () => number, out: CityLayout) {
  for (let z = -WORLD_HALF * 0.6; z < WORLD_HALF * 0.6; z += 0.34) {
    for (const side of [-1, 1]) {
      const x = 0.8 + 0.7 * Math.sin(z * 0.35) + side * (0.45 + 0.24);
      if (Math.abs(z) > BOARD_HALF && rand() < 0.5) continue;
      out.trees.push({ x, z: z + (rand() - 0.5) * 0.1, species: rand() < 0.3 ? 'palm' : 'neem', s: 0.55 + rand() * 0.2, tint: rand() });
    }
  }
}

/** Road-side trees along the ring road median and verges. */
function avenueTrees(rand: () => number, out: CityLayout, zones: readonly QuestZone[]) {
  const count = 150;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    for (const off of [-0.27, 0.27]) {
      const r = RING_RADIUS + off;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (zoneClearance(x, z, zones) < 0.05 || riverClearance(x, z) < 0) continue;
      if (rand() < 0.35) continue;
      out.trees.push({ x, z, species: 'ashoka', s: 0.5 + rand() * 0.2, tint: rand() });
    }
  }
}

/** Low-detail buildings beyond the board, fading into the haze. */
function skylineLayout(rand: () => number, out: CityLayout) {
  let guard = 0;
  let placed = 0;
  while (placed < 520 && guard++ < 20000) {
    const x = (rand() * 2 - 1) * WORLD_HALF;
    const z = (rand() * 2 - 1) * WORLD_HALF;
    if (Math.max(Math.abs(x), Math.abs(z)) < BOARD_HALF + 0.4) continue;
    if (riverClearance(x, z) < 0.2 || roadClearance(x, z) < 0.15) continue;
    const kind = pickWeighted<BuildingKind>(rand, { midrise: 5, tower: 2, shop: 1, office: 0.6 });
    out.buildings.push(makeBuilding(rand, kind, x, z, 0.4 + rand() * 0.2, 0.7, null));
    if (rand() < 0.5) out.trees.push({ x: x + 0.25, z: z + 0.1, species: 'neem', s: 0.9, tint: rand() });
    placed++;
  }
}

// Layouts are pure and deterministic, so each set of zones is built once and reused.
const cache = new Map<string, CityLayout>();

/** The whole city for these zones (the localities that have listings); `[]` gives the city alone. */
export function cityLayout(zones: readonly QuestZone[] = []): CityLayout {
  const key = zones.map((z) => `${z.id}@${z.position.join(',')}:${z.character}:${z.height}`).join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const rand = seeded(2026);
  const out: CityLayout = { buildings: [], plots: [], trees: [], parks: [], parkedCars: [], benches: [], flowers: [], slots: [] };
  for (const zone of zones) zoneLayout(zone, rand, out);
  parksLayout(rand, out, zones);
  fillerLayout(rand, out, zones);
  riverfrontTrees(rand, out);
  avenueTrees(rand, out, zones);
  skylineLayout(rand, out);
  // Nothing may stand in a park, on a road or in the river.
  out.buildings = out.buildings.filter((b) => b.zone || out.parks.every((p) => Math.hypot(b.x - p.x, b.z - p.z) > p.r + 0.15));
  out.trees = out.trees.filter((t) => riverClearance(t.x, t.z) > -0.3 && roadClearance(t.x, t.z) > 0.015);
  // Landmarks (old city, Kankaria, Patang, Atal Bridge) bring their own buildings and trees.
  out.buildings = out.buildings.filter((b) => b.zone || !onLandmark(b.x, b.z, Math.max(b.w, b.d) / 2));
  out.plots = out.plots.filter((p) => !onLandmark(p.x, p.z, p.w / 2));
  out.trees = out.trees.filter((t) => !onLandmark(t.x, t.z, 0.02));
  out.parkedCars = out.parkedCars.filter((c) => !onLandmark(c.x, c.z, 0.03));
  // Kankaria: a ring of shade trees outside the promenade and a few on Nagina Wadi island.
  for (let i = 0; i < 30; i++) {
    const ang = (i / 30) * Math.PI * 2;
    const r = KANKARIA.park - 0.05;
    out.trees.push({ x: KANKARIA.x + Math.cos(ang) * r, z: KANKARIA.z + Math.sin(ang) * r, species: i % 4 === 0 ? 'palm' : i % 3 === 0 ? 'gulmohar' : 'neem', s: 0.55 + rand() * 0.2, tint: rand() });
  }
  for (const [dx, dz] of [[0.06, 0.03], [-0.05, 0.05], [-0.02, -0.07]]) {
    out.trees.push({ x: KANKARIA.x + dx, z: KANKARIA.z + dz, species: 'palm', s: 0.35, tint: rand() });
  }
  if (cache.size > 8) cache.clear();
  cache.set(key, out);
  return out;
}
