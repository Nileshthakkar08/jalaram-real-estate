/**
 * Manek Chowk's square on the board: the stalls around its edge and the tables in the middle.
 * Shared by the stylised square (landmarks.tsx) and its characters (manek-chowk-life.tsx).
 */

export const MANEK = { x: 2.18, z: 0.5, w: 0.44, d: 0.36 } as const;
/** Top of the board under the square (people and carts stand here). */
export const MANEK_GROUND = 0.013;
/** Top of a cart's counter. */
export const COUNTER_TOP = MANEK_GROUND + 0.026;

export type Stall = { x: number; z: number; rot: number; palette: number };

/**
 * Five stalls on each long side and two on each short side, facing in. Indices alternate north
 * and south along the long sides: 0, 2, 4, 6, 8 are on the north side (rot 0, facing south).
 */
export function manekStalls(): Stall[] {
  const stalls: Stall[] = [];
  const hw = MANEK.w / 2 - 0.04;
  const hd = MANEK.d / 2 - 0.04;
  for (let i = 0; i < 5; i++) {
    const x = MANEK.x - hw + (i / 4) * hw * 2;
    stalls.push({ x, z: MANEK.z - hd, rot: 0, palette: i });
    stalls.push({ x, z: MANEK.z + hd, rot: Math.PI, palette: i + 3 });
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      stalls.push({ x: MANEK.x + side * hw, z: MANEK.z - hd * 0.45 + i * hd * 0.9, rot: (side * Math.PI) / 2, palette: i + side + 6 });
    }
  }
  return stalls;
}

export function manekTables(): { x: number; z: number }[] {
  const tables: { x: number; z: number }[] = [];
  for (let i = 0; i < 9; i++) tables.push({ x: MANEK.x - 0.1 + (i % 3) * 0.1, z: MANEK.z - 0.07 + Math.floor(i / 3) * 0.07 });
  return tables;
}
