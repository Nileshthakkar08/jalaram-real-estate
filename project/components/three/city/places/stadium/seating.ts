/**
 * Seats on the stadium's lower tier: rows on the visible slope of the bowl (the outer rows are
 * under the roof and cannot be seen from above). Must match the bowl profile in
 * `MoteraStadium` (landmarks.tsx): it rises from (r 0.64, y 0.02) to (r 0.84, y 0.1) in unit
 * radius, then is scaled to the stadium's oval.
 */

import { STADIUM, seeded } from '../../shared';
import { headingTo } from '@/components/three/characters/choreography';

export const BOWL_SLOPE = { r0: 0.64, y0: 0.02, r1: 0.84, y1: 0.1 } as const;
/** First and last row, in unit radius: clear of the pitch wall and of the roof (r 0.8). */
export const SEAT_ROWS = { first: 0.665, last: 0.785, count: 9 } as const;
/** Standing height; seated, a spectator still fits inside one row (rows are 0.006 apart). */
export const SPECTATOR_HEIGHT = 0.02;
const SEAT_SPACING = 0.0068;

export type Seat = { x: number; y: number; z: number; rotationY: number; row: number; angle: number };

/** Height of the bowl's surface at unit radius r. */
export function bowlHeight(r: number) {
  const k = (r - BOWL_SLOPE.r0) / (BOWL_SLOPE.r1 - BOWL_SLOPE.r0);
  return BOWL_SLOPE.y0 + (BOWL_SLOPE.y1 - BOWL_SLOPE.y0) * Math.min(1, Math.max(0, k));
}

/** Every seat on the lower tier, facing the middle. */
export function allSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let row = 0; row < SEAT_ROWS.count; row++) {
    const r = SEAT_ROWS.first + ((SEAT_ROWS.last - SEAT_ROWS.first) * row) / (SEAT_ROWS.count - 1);
    const a = STADIUM.rx * r;
    const b = STADIUM.rz * r;
    // Ramanujan's ellipse perimeter.
    const perimeter = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    const n = Math.floor(perimeter / SEAT_SPACING);
    const offset = (row % 2) * 0.5;
    for (let i = 0; i < n; i++) {
      const angle = ((i + offset) / n) * Math.PI * 2;
      const x = Math.cos(angle) * a;
      const z = Math.sin(angle) * b;
      seats.push({ x, y: bowlHeight(r), z, rotationY: headingTo({ x, z }, { x: 0, z: 0 }), row, angle });
    }
  }
  return seats;
}

/** `count` occupied seats, spread over the whole bowl, the same on every visit. */
export function occupiedSeats(count: number, seed = 11): Seat[] {
  const seats = allSeats();
  const rand = seeded(seed);
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  return seats.slice(0, Math.min(count, seats.length));
}
