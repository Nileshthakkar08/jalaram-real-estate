'use client';

import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';

/** Scene time shared by every character and prop of one place, so they stay in step. */
export type PlaceClock = { t: number; running: boolean };

/**
 * Seconds since the place opened, advancing only while the city animates. Runs before the
 * characters each frame (negative priority keeps R3F's automatic rendering).
 */
export function usePlaceClock(running: boolean, start = 0): PlaceClock {
  const clock = useMemo<PlaceClock>(() => ({ t: start, running }), [start]); // eslint-disable-line react-hooks/exhaustive-deps
  clock.running = running;
  useFrame((_, delta) => {
    if (clock.running) clock.t += Math.min(delta, 0.1);
  }, -1);
  return clock;
}
