/**
 * Manek Chowk's cooking, as pure functions of time. Each station loops through the real order of
 * preparing its dish; the vendor's clips and the food on the counter read the same timeline, so a
 * dosa is spread only while the ladle is spreading it.
 *
 *  - Gotala dosa: pour batter on the hot tawa, spread it thin in a spiral with the ladle's base,
 *    dot with butter, spread the gotala filling on top, chop it into the dosa with the spatula,
 *    fold, lift onto a plate, hand over.
 *  - Pav bhaji: stir the bhaji on the big flat pan, mash it, add butter, toast the buttered pav
 *    on the pan's edge (flipped half way), plate both, hand over.
 *  - Ghughra sandwich: butter the bread, spread green chutney, layer the spiced filling, grate
 *    cheese, close, grill in the clamshell toaster, cut, plate, hand over.
 *
 * Coordinates are board units; stations sit on north-side stalls (facing south, towards the
 * usual camera direction).
 */

import { alongPath, headingTo, ramp, sequenceDuration, smooth, stepAt, stepStart, type CharacterPose, type Step } from '@/components/three/characters/choreography';
import { MANEK, MANEK_GROUND, manekStalls, manekTables } from './layout';

export type StationId = 'dosa' | 'pav-bhaji' | 'sandwich';

/** Stall index for each station (north side: 0, 2, 4, 6, 8). */
export const STATION_STALLS: Record<StationId, number> = { dosa: 2, 'pav-bhaji': 4, sandwich: 6 };

export const VENDOR_HEIGHT = 0.042;
export const VISITOR_HEIGHT = 0.04;

export const DOSA_STEPS: Step[] = [
  { clip: 'dosa-pour', duration: 1.6 },
  { clip: 'dosa-spread', duration: 2.6 },
  { clip: 'dosa-butter', duration: 1.2 },
  { clip: 'dosa-filling', duration: 2.4 },
  { clip: 'dosa-chop', duration: 2.6 },
  { clip: 'dosa-fold', duration: 1.6 },
  { clip: 'dosa-lift', duration: 1.2 },
  { clip: 'plate-up', duration: 1.2 },
  { clip: 'hand-over', duration: 1.4 },
  { clip: 'cook-idle', duration: 1.2 },
];

export const PAV_BHAJI_STEPS: Step[] = [
  { clip: 'bhaji-stir', duration: 3.2 },
  { clip: 'bhaji-mash', duration: 2.8 },
  { clip: 'bhaji-butter', duration: 1.2 },
  { clip: 'pav-toast', duration: 3.0 },
  { clip: 'plate-up', duration: 1.4 },
  { clip: 'hand-over', duration: 1.4 },
  { clip: 'cook-idle', duration: 1.0 },
];

export const SANDWICH_STEPS: Step[] = [
  { clip: 'sandwich-butter', duration: 1.8 },
  { clip: 'sandwich-chutney', duration: 1.8 },
  { clip: 'sandwich-layer', duration: 2.4 },
  { clip: 'sandwich-cheese', duration: 1.6 },
  { clip: 'sandwich-grill', duration: 4.0 },
  { clip: 'sandwich-cut', duration: 1.6 },
  { clip: 'plate-up', duration: 1.2 },
  { clip: 'hand-over', duration: 1.4 },
  { clip: 'cook-idle', duration: 1.0 },
];

export const STATION_STEPS: Record<StationId, Step[]> = { dosa: DOSA_STEPS, 'pav-bhaji': PAV_BHAJI_STEPS, sandwich: SANDWICH_STEPS };

/** Each station starts at a different point of its loop, so the three are never in step. */
export const STATION_OFFSET: Record<StationId, number> = { dosa: 0, 'pav-bhaji': 4.3, sandwich: 8.9 };

export type StationPlace = { id: StationId; x: number; z: number; vendor: { x: number; z: number }; counterFront: { x: number; z: number } };

export function stationPlace(id: StationId): StationPlace {
  const stall = manekStalls()[STATION_STALLS[id]];
  return {
    id,
    x: stall.x,
    z: stall.z,
    // Just behind the cart (its back edge is at z - 0.014), facing the customers, so the cook's
    // hands reach the tawa, pan and board; the cooking clips are posed for this spot.
    vendor: { x: stall.x, z: stall.z - 0.019 },
    // Where a customer stands to order.
    counterFront: { x: stall.x, z: stall.z + 0.027 },
  };
}

export const stationTime = (id: StationId, t: number) => t + STATION_OFFSET[id];

/** The window (seconds into the station's loop) in which the vendor hands the plate over. */
export function handOverWindow(id: StationId) {
  const steps = STATION_STEPS[id];
  const start = stepStart(steps, 'hand-over');
  return { start, end: start + steps.find((s) => s.clip === 'hand-over')!.duration, length: sequenceDuration(steps) };
}

export type Tool = 'ladle' | 'butter' | 'spoon' | 'spatula' | 'masher' | 'knife' | 'grater' | null;

const local = (steps: Step[], t: number) => {
  const s = stepAt(steps, t);
  const start = stepStart(steps, s.step.clip);
  return { ...s, at: start + s.local };
};

/** In-window progress 0..1 of a named step, given seconds into the loop. */
const within = (steps: Step[], clip: string, at: number) => {
  const start = stepStart(steps, clip);
  const step = steps.find((s) => s.clip === clip)!;
  return ramp(at, start, start + step.duration);
};

/* --------------------------------- Gotala dosa --------------------------------- */

export type DosaState = {
  /** Batter on the tawa (radius in board units, 0 when none). */
  radius: number;
  /** 0 pale batter … 1 golden. */
  brown: number;
  /** Butter dots, 1 fresh … 0 melted. */
  butter: number;
  /** Filling spread over the dosa, 0..1. */
  filling: number;
  chopping: boolean;
  /** 0 flat … 1 folded into a roll. */
  fold: number;
  /** Roll travelling from the tawa to the plate, 0..1. */
  lift: number;
  plate: boolean;
  /** Plate pushed across the counter to the customer, 0..1. */
  handOver: number;
  tool: Tool;
};

export const DOSA_MAX_RADIUS = 0.0095;

export function dosaState(t: number): DosaState {
  const s = local(DOSA_STEPS, t);
  const at = s.at;
  const p = (clip: string) => within(DOSA_STEPS, clip, at);
  const after = (clip: string) => at >= stepStart(DOSA_STEPS, clip);
  const poured = after('dosa-pour');
  const spreading = p('dosa-spread');
  const radius = !poured || after('plate-up') ? 0 : 0.0025 + p('dosa-pour') * 0.0015 + smooth(spreading) * (DOSA_MAX_RADIUS - 0.004);
  const tools: Record<string, Tool> = {
    'dosa-pour': 'ladle',
    'dosa-spread': 'ladle',
    'dosa-butter': 'butter',
    'dosa-filling': 'spoon',
    'dosa-chop': 'spatula',
    'dosa-fold': 'spatula',
    'dosa-lift': 'spatula',
  };
  return {
    radius,
    brown: ramp(at, stepStart(DOSA_STEPS, 'dosa-spread'), stepStart(DOSA_STEPS, 'dosa-fold')) * 0.9,
    butter: after('dosa-butter') && !after('dosa-chop') ? 1 - ramp(at, stepStart(DOSA_STEPS, 'dosa-butter') + 0.4, stepStart(DOSA_STEPS, 'dosa-chop')) : 0,
    filling: after('dosa-filling') && !after('dosa-fold') ? smooth(p('dosa-filling')) : 0,
    chopping: s.step.clip === 'dosa-chop',
    fold: after('dosa-fold') ? smooth(p('dosa-fold')) : 0,
    lift: after('dosa-lift') ? smooth(p('dosa-lift')) : 0,
    plate: after('plate-up') && !after('cook-idle'),
    handOver: after('hand-over') ? smooth(p('hand-over')) : 0,
    tool: tools[s.step.clip] ?? null,
  };
}

/* ---------------------------------- Pav bhaji ---------------------------------- */

export type PavBhajiState = {
  /** Stirring angle of the bhaji (radians), changes only while stirring. */
  stir: number;
  /** 0 chunky … 1 mashed smooth (flatter mound). */
  mash: number;
  butter: number;
  pavBrown: number;
  /** Pav turned over: 0 first side, 1 second side. */
  flip: number;
  plate: boolean;
  handOver: number;
  tool: Tool;
};

export function pavBhajiState(t: number): PavBhajiState {
  const s = local(PAV_BHAJI_STEPS, t);
  const at = s.at;
  const p = (clip: string) => within(PAV_BHAJI_STEPS, clip, at);
  const after = (clip: string) => at >= stepStart(PAV_BHAJI_STEPS, clip);
  const toast = p('pav-toast');
  const tools: Record<string, Tool> = { 'bhaji-stir': 'spatula', 'bhaji-mash': 'masher', 'bhaji-butter': 'butter', 'pav-toast': 'spatula' };
  return {
    stir: s.step.clip === 'bhaji-stir' ? s.local * 2.4 : after('bhaji-mash') ? 3.2 * 2.4 : 0,
    mash: after('plate-up') ? 1 : smooth(p('bhaji-mash')),
    butter: after('bhaji-butter') && !after('plate-up') ? 1 - ramp(at, stepStart(PAV_BHAJI_STEPS, 'bhaji-butter') + 0.3, stepStart(PAV_BHAJI_STEPS, 'plate-up')) : 0,
    pavBrown: after('pav-toast') && !after('cook-idle') ? toast : 0,
    flip: smooth(ramp(toast, 0.45, 0.6)),
    plate: after('plate-up') && !after('cook-idle'),
    handOver: after('hand-over') ? smooth(p('hand-over')) : 0,
    tool: tools[s.step.clip] ?? null,
  };
}

/* ------------------------------- Ghughra sandwich ------------------------------- */

export type SandwichState = {
  butter: number;
  chutney: number;
  filling: number;
  cheese: number;
  /** Top slice closed over the filling. */
  closed: boolean;
  /** Sandwich inside the grill, 0 (on the board) … 1 (in the grill). */
  inGrill: number;
  /** Grill lid: 0 shut … 1 open. */
  lidOpen: number;
  /** Smoke from the shut grill. */
  smoke: boolean;
  toast: number;
  /** Cut halves pulled apart, 0..1. */
  cut: number;
  plate: boolean;
  handOver: number;
  tool: Tool;
};

export function sandwichState(t: number): SandwichState {
  const s = local(SANDWICH_STEPS, t);
  const at = s.at;
  const p = (clip: string) => within(SANDWICH_STEPS, clip, at);
  const after = (clip: string) => at >= stepStart(SANDWICH_STEPS, clip);
  const grill = p('sandwich-grill');
  const grilling = s.step.clip === 'sandwich-grill';
  const lidShut = grilling && grill >= 0.17 && grill <= 0.83;
  const tools: Record<string, Tool> = { 'sandwich-butter': 'knife', 'sandwich-chutney': 'knife', 'sandwich-cheese': 'grater', 'sandwich-cut': 'knife' };
  return {
    butter: smooth(p('sandwich-butter')),
    chutney: smooth(p('sandwich-chutney')),
    filling: smooth(p('sandwich-layer')),
    cheese: smooth(p('sandwich-cheese')),
    closed: after('sandwich-grill'),
    inGrill: grilling ? smooth(ramp(grill, 0, 0.12)) * (1 - smooth(ramp(grill, 0.88, 1))) : 0,
    lidOpen: grilling ? 1 - smooth(ramp(grill, 0.1, 0.17)) + smooth(ramp(grill, 0.83, 0.9)) : 1,
    smoke: lidShut,
    toast: after('sandwich-grill') ? ramp(grill, 0.17, 0.83) : 0,
    cut: after('sandwich-cut') ? smooth(p('sandwich-cut')) : 0,
    plate: after('plate-up') && !after('cook-idle'),
    handOver: after('hand-over') ? smooth(p('hand-over')) : 0,
    tool: tools[s.step.clip] ?? null,
  };
}

/* ----------------------------------- People ----------------------------------- */

export function vendorPose(id: StationId, t: number): CharacterPose {
  const place = stationPlace(id);
  const s = stepAt(STATION_STEPS[id], stationTime(id, t));
  return { clip: s.step.clip, fallback: 'cook-idle', time: s.local, x: place.vendor.x, y: MANEK_GROUND, z: place.vendor.z, rotationY: 0 };
}

/** Stools beside the tables: two per table, where diners sit facing the table. */
export function stools(): { x: number; z: number; table: { x: number; z: number }; heading: number }[] {
  const out: { x: number; z: number; table: { x: number; z: number }; heading: number }[] = [];
  for (const table of manekTables()) {
    for (const side of [-1, 1]) {
      const p = { x: table.x + side * 0.024, z: table.z };
      out.push({ ...p, table, heading: headingTo(p, table) });
    }
  }
  return out;
}

/** The aisle just inside the stalls, where people walk between them and the tables. */
export const AISLE = { north: MANEK.z - 0.105, south: MANEK.z + 0.105, west: MANEK.x - 0.152, east: MANEK.x + 0.152 } as const;

export const AISLE_LOOP = [
  { x: AISLE.west, z: AISLE.north },
  { x: AISLE.east, z: AISLE.north },
  { x: AISLE.east, z: AISLE.south },
  { x: AISLE.west, z: AISLE.south },
];

/** Stool each station's customer eats at. */
export const CUSTOMER_STOOLS: Record<StationId, number> = { dosa: 0, 'pav-bhaji': 3, sandwich: 5 };
const WALK = 3;

/**
 * A customer of one station, over two of its loops: orders, takes the plate at the hand-over, walks
 * to a stool, eats, and walks back to order again.
 */
export function customerPose(id: StationId, t: number): CharacterPose & { holdingPlate: boolean; plateOnTable: boolean } {
  const place = stationPlace(id);
  const win = handOverWindow(id);
  const cycle = win.length * 2;
  const u = (((stationTime(id, t) % cycle) + cycle) % cycle);
  const stool = stools()[CUSTOMER_STOOLS[id]];
  const order = place.counterFront;
  const path = [order, { x: order.x, z: AISLE.north }, { x: stool.x, z: AISLE.north }, stool];
  const facingStall = Math.PI;
  const ground = MANEK_GROUND;
  if (u < win.start) {
    return { clip: u < 1.6 ? 'order' : 'stand-idle', fallback: 'order', x: order.x, y: ground, z: order.z, rotationY: facingStall, holdingPlate: false, plateOnTable: false };
  }
  if (u < win.end) {
    return { clip: 'receive-plate', time: u - win.start, x: order.x, y: ground, z: order.z, rotationY: facingStall, holdingPlate: u > win.start + 0.8, plateOnTable: false };
  }
  if (u < win.end + WALK) {
    const p = alongPath(path, (u - win.end) / WALK);
    return { clip: 'walk-carry', fallback: 'walk', x: p.x, y: ground, z: p.z, rotationY: p.heading, holdingPlate: true, plateOnTable: false };
  }
  if (u < cycle - WALK) {
    return { clip: 'sit-eat', x: stool.x, y: ground, z: stool.z, rotationY: stool.heading, holdingPlate: false, plateOnTable: true };
  }
  const p = alongPath([...path].reverse(), (u - (cycle - WALK)) / WALK);
  return { clip: 'walk', x: p.x, y: ground, z: p.z, rotationY: p.heading, holdingPlate: false, plateOnTable: false };
}

/** Diner served by the server at the dosa station's second hand-over. */
export const SERVED_STOOL = 9;

/**
 * The server: waits by the dosa stall, takes the second plate of each pair of loops, carries it to
 * a seated diner and walks back.
 */
export function serverPose(t: number): CharacterPose & { holdingPlate: boolean; served: number } {
  const id: StationId = 'dosa';
  const place = stationPlace(id);
  const win = handOverWindow(id);
  const cycle = win.length * 2;
  // Seconds since this cycle's pick-up (the dosa stall's second hand-over).
  const pickUp = win.length + win.start;
  const v = ((((stationTime(id, t) - pickUp) % cycle) + cycle) % cycle);
  const wait = { x: place.counterFront.x + 0.016, z: place.counterFront.z - 0.002 };
  const stool = stools()[SERVED_STOOL];
  const beside = { x: stool.table.x, z: stool.table.z - 0.022 };
  const path = [wait, { x: wait.x, z: AISLE.north }, { x: beside.x, z: AISLE.north }, beside];
  const ground = MANEK_GROUND;
  const facingStall = Math.PI;
  const served = v >= WALK + 2.1 && v < cycle - 1 ? 1 : 0;
  if (v < 1.4) return { clip: 'receive-plate', time: v, x: wait.x, y: ground, z: wait.z, rotationY: facingStall, holdingPlate: v > 0.8, served };
  if (v < 1.4 + WALK) {
    const p = alongPath(path, (v - 1.4) / WALK);
    return { clip: 'walk-carry', fallback: 'walk', x: p.x, y: ground, z: p.z, rotationY: p.heading, holdingPlate: true, served };
  }
  if (v < 2.8 + WALK) {
    return { clip: 'hand-over', fallback: 'stand-idle', time: v - 1.4 - WALK, x: beside.x, y: ground, z: beside.z, rotationY: headingTo(beside, stool.table), holdingPlate: v < WALK + 2.1, served };
  }
  if (v < 2.8 + 2 * WALK) {
    const p = alongPath([...path].reverse(), (v - 2.8 - WALK) / WALK);
    return { clip: 'walk', x: p.x, y: ground, z: p.z, rotationY: p.heading, holdingPlate: false, served };
  }
  return { clip: 'stand-idle', fallback: 'walk-carry', x: wait.x, y: ground, z: wait.z, rotationY: facingStall, holdingPlate: false, served };
}

/** The diner the server brings food to; eats while there is food, otherwise chats. */
export function servedDinerPose(t: number, served: number): CharacterPose {
  const stool = stools()[SERVED_STOOL];
  return { clip: served ? 'sit-eat' : 'sit-idle', fallback: 'sit-eat', x: stool.x, y: MANEK_GROUND, z: stool.z, rotationY: stool.heading, timeScale: 0.9 + 0.1 * Math.sin(t * 0.1) };
}

/** Walkers going round the aisle, half of them each way. */
export function walkerPose(index: number, count: number, t: number): CharacterPose {
  const speed = 0.026 * (0.9 + ((index * 37) % 20) / 100);
  const length = 2 * ((AISLE.east - AISLE.west) + (AISLE.south - AISLE.north));
  const reverse = index % 2 === 1;
  const k = index / Math.max(1, count) + (t * speed) / length;
  const p = alongLoopPoint(reverse ? [...AISLE_LOOP].reverse() : AISLE_LOOP, k);
  // Keep left (offset from the aisle centre line) so the two directions pass each other.
  const side = 0.006;
  const nx = Math.cos(p.heading);
  const nz = -Math.sin(p.heading);
  return { clip: 'walk', x: p.x + nx * side, y: MANEK_GROUND, z: p.z + nz * side, rotationY: p.heading, timeScale: speed / 0.026 };
}

function alongLoopPoint(points: readonly { x: number; z: number }[], k: number) {
  return alongPath([...points, points[0]], ((k % 1) + 1) % 1);
}

/** Standing groups in front of the other stalls (the far tier), facing their stall. */
export function stallCrowd(perStall: number): { x: number; y: number; z: number; rotationY: number }[] {
  const busy = new Set(Object.values(STATION_STALLS));
  const out: { x: number; y: number; z: number; rotationY: number }[] = [];
  manekStalls().forEach((stall, i) => {
    if (busy.has(i)) return;
    const fx = Math.sin(stall.rot);
    const fz = Math.cos(stall.rot);
    for (let k = 0; k < perStall; k++) {
      const across = (k - (perStall - 1) / 2) * 0.011;
      const x = stall.x + fx * 0.027 + fz * across;
      const z = stall.z + fz * 0.027 - fx * across;
      out.push({ x, y: MANEK_GROUND, z, rotationY: stall.rot + Math.PI });
    }
  });
  return out;
}
