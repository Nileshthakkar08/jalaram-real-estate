export const CITY = {
  forest: '#063D2C',
  green: '#07563B',
  gold: '#C5A45A',
  ivory: '#F7F6F1',
  river: '#5E8C8F',
  asphalt: '#3B3E42',
  footpath: '#B9B4A8',
  paving: '#CFCAC0',
  grass: '#7E9A5B',
} as const;

/** Realistic wall colours: ivory, off-white, sandstone, greys, terracotta, brown, brick. */
export const WALL_COLORS = {
  ivory: '#EFE8D8',
  offWhite: '#F4F2EC',
  sandstone: '#D8BF93',
  lightGrey: '#C9CBCB',
  concrete: '#A7A8A6',
  terracotta: '#B8664A',
  brown: '#8C6A52',
  brick: '#A5523C',
  peach: '#E3C2A2',
  sage: '#B9C2A6',
  glass: '#8FA9BC',
  shedGrey: '#9AA3A6',
} as const;

/** The interactive area. Ground, roads and distant buildings continue beyond it. */
export const BOARD_HALF = 9.6;
export const WORLD_HALF = 34;
export const ZONE_RADIUS = 1.3;

/** Centre-line of the Sabarmati on the board, as x for a given z. */
export function riverX(z: number): number {
  return 0.8 + 0.7 * Math.sin(z * 0.35);
}
export const RIVER_WIDTH = 0.9;
export const RIVERFRONT = 0.32; // promenade width on each bank

export function sgHighwayX(z: number): number {
  return -4.1 - z * 0.03;
}

/** Small deterministic RNG so the city looks the same on every visit. */
export function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const RING_RADIUS = 7.5;

/** Distance from a point to the nearest road centre-line, minus that road's half width. */
export function roadClearance(x: number, z: number): number {
  const ring = Math.abs(Math.hypot(x, z) - RING_RADIUS) - 0.16;
  const sg = Math.abs(x - sgHighwayX(z)) - 0.18;
  const ew1 = Math.abs(z - 1.9) - 0.1;
  const ew2 = Math.abs(z + 1.9) - 0.1;
  const ns = Math.abs(x - 2.8) - 0.1;
  return Math.min(ring, sg, ew1, ew2, ns);
}

export function riverClearance(x: number, z: number): number {
  return Math.abs(x - riverX(z)) - RIVER_WIDTH / 2 - RIVERFRONT;
}

/** A zone's centre on the board; zones themselves come from the localities that have listings. */
export type ZoneCentre = { position: [number, number] };

export function zoneClearance(x: number, z: number, zones: readonly ZoneCentre[]): number {
  let best = Infinity;
  for (const zone of zones) best = Math.min(best, Math.hypot(x - zone.position[0], z - zone.position[1]) - ZONE_RADIUS);
  return best;
}

/** True if a point is free for filler buildings or trees: off the river, roads and zones. */
export function isOpenGround(x: number, z: number, zones: readonly ZoneCentre[], margin = 0.3, limit = BOARD_HALF - 0.3): boolean {
  if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
  if (riverClearance(x, z) < margin * 0.5) return false;
  if (zoneClearance(x, z, zones) < margin) return false;
  if (roadClearance(x, z) < margin * 0.5) return false;
  return true;
}

/* ---------- Landmark footprints (kept clear of filler buildings, trees and plots) ---------- */

/** The walled city: the east bank between the river road and the north–south street. */
export const OLD_CITY = { zMin: -1.72, zMax: 1.72, bank: 0.96, xMax: 2.56 } as const;
export const KANKARIA = { x: 3.55, z: 5.5, lake: 0.42, park: 0.62 } as const;
export const PATANG = { x: -0.17, z: 0.95, r: 0.18 } as const;
export const ATAL_Z = 1.15;

export function inOldCity(x: number, z: number, margin = 0): boolean {
  return z > OLD_CITY.zMin - margin && z < OLD_CITY.zMax + margin && x > riverX(z) + OLD_CITY.bank - margin && x < OLD_CITY.xMax + margin;
}

/** True if a point (with `margin` of room) falls on a landmark's ground. */
export function onLandmark(x: number, z: number, margin = 0): boolean {
  if (inOldCity(x, z, margin)) return true;
  if (Math.hypot(x - KANKARIA.x, z - KANKARIA.z) < KANKARIA.park + margin) return true;
  if (Math.hypot(x - PATANG.x, z - PATANG.z) < PATANG.r + margin) return true;
  // Atal Bridge spans the river and both promenades.
  if (Math.abs(z - ATAL_Z) < 0.1 + margin && Math.abs(x - riverX(z)) < 0.85) return true;
  return false;
}
