/**
 * How many characters each device draws, by tier:
 *  - hero: full rigged characters near the camera, each with its own animation mixer;
 *  - mid: lighter rigged characters, their mixers updated every few frames;
 *  - far: one instanced mesh per variant, a baked pose moved by a vertex shader (no skeleton).
 * Pure numbers, so they are tested and tuned in one place.
 */

export type Quality = 'high' | 'medium' | 'low';

export type CastBudget = {
  hero: number;
  mid: number;
  far: number;
  /** Only hero characters ever cast shadows, and only on high quality. */
  heroShadows: boolean;
  /** Mid-tier mixers advance once every this many frames. */
  midUpdateEvery: number;
};

export const CAST_BUDGETS: Record<Quality, CastBudget> = {
  high: { hero: 14, mid: 36, far: 1400, heroShadows: true, midUpdateEvery: 2 },
  medium: { hero: 10, mid: 18, far: 800, heroShadows: false, midUpdateEvery: 2 },
  low: { hero: 6, mid: 10, far: 420, heroShadows: false, midUpdateEvery: 3 },
};

/**
 * Phones and weak hardware start on low. Desktops start on high and drop to medium if the frame
 * rate falls (drei's PerformanceMonitor reports `degraded`).
 */
export function qualityFor({ lowPower, degraded }: { lowPower: boolean; degraded: boolean }): Quality {
  if (lowPower) return 'low';
  return degraded ? 'medium' : 'high';
}

/** The `count` items closest to `from` (stable for ties), for giving the nearest ones more detail. */
export function nearestFirst<T extends { x: number; z: number }>(items: readonly T[], from: { x: number; z: number }, count: number): T[] {
  return items
    .map((item, index) => ({ item, index, d: (item.x - from.x) ** 2 + (item.z - from.z) ** 2 }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .slice(0, Math.max(0, count))
    .map((entry) => entry.item);
}

/** Splits placements into a detailed near set and the rest, by distance from a viewpoint. */
export function splitByDistance<T extends { x: number; z: number }>(items: readonly T[], from: { x: number; z: number }, near: number): { near: T[]; rest: T[] } {
  const chosen = new Set(nearestFirst(items, from, near));
  return { near: items.filter((i) => chosen.has(i)), rest: items.filter((i) => !chosen.has(i)) };
}
