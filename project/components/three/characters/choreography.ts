/**
 * Timeline helpers for character scenes: looping step sequences, easing and paths. A scene is a
 * pure function of time, so props (a dosa, a ball) and characters stay in step and can be tested
 * without a renderer.
 */

/** What a character does at one moment of a scene. */
export type CharacterPose = {
  clip: string;
  /** Played instead when `clip` is not in the loaded packs. */
  fallback?: string;
  /** Play the clip at exactly this time (seconds, wraps) instead of letting it run. */
  time?: number;
  timeScale?: number;
  x?: number;
  y?: number;
  z?: number;
  rotationY?: number;
};

export type CharacterDriver = (t: number) => CharacterPose;

export type Step = {
  /** Clip name in a clip pack. */
  clip: string;
  /** Seconds this step lasts. */
  duration: number;
};

export type StepAt = { index: number; step: Step; local: number; progress: number; cycle: number };

export function sequenceDuration(steps: readonly Step[]): number {
  return steps.reduce((sum, s) => sum + s.duration, 0);
}

/** The step playing at time `t` (seconds) of a looping sequence. */
export function stepAt(steps: readonly Step[], t: number): StepAt {
  if (steps.length === 0) throw new Error('empty sequence');
  const total = sequenceDuration(steps);
  if (!(total > 0)) throw new Error('sequence has no length');
  const cycle = Math.floor(t / total);
  let local = t - cycle * total;
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index];
    if (local < step.duration || index === steps.length - 1) {
      local = Math.min(local, step.duration);
      return { index, step, local, progress: step.duration > 0 ? local / step.duration : 1, cycle };
    }
    local -= step.duration;
  }
  throw new Error('unreachable');
}

/** Start time of the named step within one cycle, or -1. */
export function stepStart(steps: readonly Step[], clip: string): number {
  let at = 0;
  for (const step of steps) {
    if (step.clip === clip) return at;
    at += step.duration;
  }
  return -1;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};
/** 0 → 1 as `t` goes from `a` to `b`. */
export const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/** Point at distance fraction `k` (0..1, wraps) along a closed polyline, and the heading there. */
export function alongLoop(points: readonly { x: number; z: number }[], k: number): { x: number; z: number; heading: number } {
  const n = points.length;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    lengths.push(len);
    total += len;
  }
  let d = (((k % 1) + 1) % 1) * total;
  for (let i = 0; i < n; i++) {
    if (d <= lengths[i] || i === n - 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const f = lengths[i] > 0 ? Math.min(1, d / lengths[i]) : 0;
      return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), heading: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    d -= lengths[i];
  }
  return { x: points[0].x, z: points[0].z, heading: 0 };
}

/** Length of a closed polyline. */
export function loopLength(points: readonly { x: number; z: number }[]): number {
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

/** Heading (rotation about y, three.js convention: 0 faces +z) from one point towards another. */
export const headingTo = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);

/** Point at fraction `k` (0..1, clamped) along an open polyline, and the heading there. */
export function alongPath(points: readonly { x: number; z: number }[], k: number): { x: number; z: number; heading: number } {
  if (points.length === 1) return { x: points[0].x, z: points[0].z, heading: 0 };
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    lengths.push(len);
    total += len;
  }
  let d = clamp01(k) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i] || i === lengths.length - 1) {
      const a = points[i];
      const b = points[i + 1];
      const f = lengths[i] > 0 ? Math.min(1, d / lengths[i]) : 0;
      return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), heading: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    d -= lengths[i];
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z, heading: 0 };
}
