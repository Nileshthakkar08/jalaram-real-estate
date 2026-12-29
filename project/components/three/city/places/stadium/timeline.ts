/**
 * A generic demonstration match at the stadium, as a pure function of time: one ball every
 * BALL_SECONDS, cycling through a fixed set of outcomes (a single, a dot ball, a four, two runs, a
 * six…). The players, ball, scoreboard and crowd all read from here so they agree.
 *
 * Coordinates are board units relative to the stadium centre (x east, z south); the pitch runs
 * north–south, the striker at the north end facing the bowler. Players, stumps and ball keep their
 * true proportions to each other but are drawn PLAYER_SCALE times life size (BODY is one metre of a
 * player), so they can be seen from the stadium view without zooming in.
 */

import { STADIUM } from '../../shared';
import { headingTo, lerp, ramp, smooth, type CharacterPose } from '@/components/three/characters/choreography';

export const FIELD = { rx: STADIUM.rx * 0.62, rz: STADIUM.rz * 0.62 };
export const BALL_SECONDS = 11.5;

export type Outcome = 0 | 1 | 2 | 4 | 6;
export const OUTCOMES: readonly Outcome[] = [1, 0, 4, 2, 6, 0, 1, 4];
/** Shot direction per ball, as a heading from the striker (0 = straight down the ground). */
const SHOT_HEADINGS = [2.4, 0, 0.75, 1.9, 1.2, 0, 4.4, 2.05];

/** At the popping crease (1.22 m in front of the stumps), on the leg side: 0.4 m of BODY east of the stumps at x 0.003, so the grounded bat is in front of them. */
export const STRIKER_END = { x: 0.0194, z: -0.058 };
export const NON_STRIKER_END = { x: -0.01, z: 0.07 };
export const KEEPER_SPOT = { x: 0.002, z: -0.1 };
/** Behind the bowler's stumps, to the side of the run-up so the bowler passes clear of him. */
export const UMPIRE_SPOT = { x: -0.009, z: 0.096 };
export const RUNUP_START = { x: 0.009, z: 0.19 };
/** Where the bowler stands as the V2 delivery clip starts (the clip itself carries him forward). */
export const CREASE = { x: 0.005, z: 0.074 };
export const STUMPS_Z = 0.066;
/** One metre in board units: the stumps at the two ends are 22 yards (20.12 m) apart. */
export const METRE = (2 * STUMPS_Z) / 20.12;
/** How much larger than life players (and their stumps and ball) are drawn. */
export const PLAYER_SCALE = 2.5;
/** One metre of a player's body, in board units. */
export const BODY = METRE * PLAYER_SCALE;
/**
 * Height the character models are drawn at, feet to the top of the bounds. The V2 cricket player's
 * bounds are 1.856 m: 1.82 m stature, plus shoe soles and hair.
 */
export const PLAYER_HEIGHT = 1.856 * BODY;
/** Seconds into the V2 `bat-drive` clip at which the bat meets the ball. */
export const DRIVE_IMPACT = 1.24;
/** Length of the V2 `bat-drive` clip. */
const DRIVE_LENGTH = 2.5;
/** Ground speed of the V2 `bat-run` clip at timeScale 1 (metres per second). */
export const RUN_CLIP_SPEED = 3.35;
/** V2 bats side-on, the bowler off its left shoulder (model +x): this turns +x down the pitch. */
const SIDE_ON = -Math.PI / 2;
/** Seconds into the V2 `bowl-delivery` clip at which the ball leaves the hand, and the clip's length. */
export const DELIVERY_RELEASE = 0.9;
const DELIVERY_LENGTH = 2.3;
/** Ground speeds of the V2 clips at timeScale 1 (metres per second): stride ÷ stance time. */
export const RUNUP_CLIP_SPEED = 0.7 / (0.36 * 0.72);
export const FIELD_RUN_SPEED = 0.82 / (0.36 * 0.68);
export const WALK_CLIP_SPEED = 0.72 / (0.6 * 1.1);
/** Fastest a run clip is played; a longer chase than that glides a little rather than blurring. */
export const MAX_RUN_SCALE = 2.6;
/** The delivery clip starts with the bowler 0.28 m behind where it plants him, and ends 0.3 m ahead. */
const RUNUP_END = { x: CREASE.x, z: CREASE.z + 0.28 * BODY };
const FOLLOW_THROUGH = { x: CREASE.x, z: CREASE.z - 0.3 * BODY };
/** Height above the ground at which the keeper takes the ball, and how far in front of him. */
const KEEPER_HANDS = { y: 1.05 * BODY, ahead: 0.45 * BODY };

/** Key moments within one ball (seconds from its start). */
export const T = { release: 3.0, bounce: 3.3, contact: 3.5, runStart: 3.9, runLength: 2.4, score: 7.0, reset: 7.8 } as const;

const FIELDER_HEADINGS = [0.6, 1.5, 2.3, 3.05, 3.9, 4.7, 5.5];
export const FIELDER_HOMES = FIELDER_HEADINGS.map((h) => ({ x: Math.sin(h) * FIELD.rx * 0.7, z: Math.cos(h) * FIELD.rz * 0.7 }));

/** Height of the playing surface: the pitch strip is slightly raised. */
export function groundY(x: number, z: number) {
  return Math.abs(x) < 0.025 && Math.abs(z) < 0.08 ? 0.009 : 0.0065;
}

export function ballAt(t: number) {
  const index = Math.floor(t / BALL_SECONDS);
  return { index, local: t - index * BALL_SECONDS };
}

export function outcomeOf(index: number): Outcome {
  return OUTCOMES[((index % OUTCOMES.length) + OUTCOMES.length) % OUTCOMES.length];
}

function headingOf(index: number) {
  return SHOT_HEADINGS[((index % SHOT_HEADINGS.length) + SHOT_HEADINGS.length) % SHOT_HEADINGS.length];
}

/** Where a ray from `from` along `heading` crosses the ellipse FIELD scaled by `scale`. */
export function boundaryPoint(from: { x: number; z: number }, heading: number, scale: number) {
  const a = FIELD.rx * scale;
  const b = FIELD.rz * scale;
  const dx = Math.sin(heading);
  const dz = Math.cos(heading);
  // ((fx + s dx)/a)^2 + ((fz + s dz)/b)^2 = 1
  const A = (dx * dx) / (a * a) + (dz * dz) / (b * b);
  const B = 2 * ((from.x * dx) / (a * a) + (from.z * dz) / (b * b));
  const C = (from.x * from.x) / (a * a) + (from.z * from.z) / (b * b) - 1;
  const s = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  return { x: from.x + dx * s, z: from.z + dz * s };
}

export type Landing = { x: number; z: number; y: number; arrive: number; aerial: boolean };

/** Where ball `index` ends up after the shot, and when. */
export function landingOf(index: number): Landing {
  const outcome = outcomeOf(index);
  const h = headingOf(index);
  const from = STRIKER_END;
  switch (outcome) {
    case 0:
      return { x: KEEPER_SPOT.x, z: KEEPER_SPOT.z + KEEPER_HANDS.ahead, y: groundY(KEEPER_SPOT.x, KEEPER_SPOT.z) + KEEPER_HANDS.y, arrive: 3.75, aerial: false };
    case 1:
      return { x: from.x + Math.sin(h) * 0.12, z: from.z + Math.cos(h) * 0.12, y: 0, arrive: 5.0, aerial: false };
    case 2:
      return { x: from.x + Math.sin(h) * 0.19, z: from.z + Math.cos(h) * 0.19, y: 0, arrive: 5.3, aerial: false };
    case 4: {
      const p = boundaryPoint(from, h, 0.97);
      return { ...p, y: 0, arrive: 5.6, aerial: false };
    }
    case 6: {
      const p = boundaryPoint(from, h, 1.14);
      return { ...p, y: 0.05, arrive: 5.6, aerial: true };
    }
  }
}

/** The fielder who chases ball `index` (nearest to where it goes), or -1 when nobody does. */
export function chaserOf(index: number): number {
  const outcome = outcomeOf(index);
  if (outcome === 0 || outcome === 6) return -1;
  const l = landingOf(index);
  let best = 0;
  let bestD = Infinity;
  FIELDER_HOMES.forEach((f, i) => {
    const d = Math.hypot(f.x - l.x, f.z - l.z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** When the chasing fielder reaches the ball, releases the throw, and the throw reaches the keeper. */
export function fieldingOf(index: number) {
  const l = landingOf(index);
  const reach = outcomeOf(index) === 4 ? l.arrive + 0.35 : l.arrive + 0.15;
  const release = reach + 0.35;
  const target = { x: KEEPER_SPOT.x, z: KEEPER_SPOT.z + KEEPER_HANDS.ahead };
  const flight = 0.5 + Math.hypot(l.x - target.x, l.z - target.z) * 2.2;
  return { reach, release, catchAt: release + flight, target };
}

export type BallState = { visible: boolean; x: number; y: number; z: number };

/** Ball radius: about 6 cm, a little over true size so it stays visible. */
export const BALL_R = 0.04 * BODY;

/** Where the ball is at time t. Hidden in the bowler's hand before release and after it is dead. */
export function ballPosition(t: number): BallState {
  const { index, local } = ballAt(t);
  const outcome = outcomeOf(index);
  const hidden = { visible: false, x: 0, y: 0, z: 0 };
  if (local < T.release || local >= T.reset) return hidden;
  // The bowling hand at release: over the right shoulder, a little ahead of the planted bowler.
  const release = { x: CREASE.x + 0.2 * BODY, y: groundY(CREASE.x, CREASE.z) + 2.15 * BODY, z: CREASE.z - 0.15 * BODY };
  const bounce = { x: 0.003, y: 0.009 + BALL_R, z: -0.02 };
  // The middle of the V2 bat at impact: in front of the striker's chest, just ahead of the stride.
  const bat = { x: STRIKER_END.x - 0.44 * BODY, y: 0.009 + 0.3 * BODY, z: STRIKER_END.z + 0.2 * BODY };
  if (local < T.bounce) {
    const k = ramp(local, T.release, T.bounce);
    return { visible: true, x: lerp(release.x, bounce.x, k), y: lerp(release.y, bounce.y, k * k), z: lerp(release.z, bounce.z, k) };
  }
  if (local < T.contact) {
    const k = ramp(local, T.bounce, T.contact);
    return { visible: true, x: lerp(bounce.x, bat.x, k), y: lerp(bounce.y, bat.y, Math.sqrt(k)), z: lerp(bounce.z, bat.z, k) };
  }
  const l = landingOf(index);
  if (outcome === 0) {
    const k = ramp(local, T.contact, l.arrive);
    return { visible: true, x: lerp(bat.x, l.x, k), y: lerp(bat.y, l.y, k), z: lerp(bat.z, l.z, k) };
  }
  if (outcome === 6) {
    if (local > l.arrive) return hidden;
    const k = ramp(local, T.contact, l.arrive);
    return { visible: true, x: lerp(bat.x, l.x, k), y: lerp(bat.y, l.y, k) + Math.sin(k * Math.PI) * 0.14, z: lerp(bat.z, l.z, k) };
  }
  const rollY = groundY(l.x, l.z) + BALL_R;
  if (local < l.arrive) {
    // Along the ground, slowing down.
    const k = 1 - (1 - ramp(local, T.contact, l.arrive)) ** 2;
    return { visible: true, x: lerp(bat.x, l.x, k), y: lerp(bat.y, rollY, Math.min(1, k * 4)), z: lerp(bat.z, l.z, k) };
  }
  const f = fieldingOf(index);
  if (local < f.release) return { visible: true, x: l.x, y: rollY, z: l.z };
  if (local < f.catchAt) {
    const k = ramp(local, f.release, f.catchAt);
    const arc = 0.02 + Math.hypot(l.x - f.target.x, l.z - f.target.z) * 0.1;
    const handY = groundY(f.target.x, f.target.z) + KEEPER_HANDS.y;
    return { visible: true, x: lerp(l.x, f.target.x, k), y: lerp(groundY(l.x, l.z) + 1.8 * BODY, handY, k) + Math.sin(k * Math.PI) * arc, z: lerp(l.z, f.target.z, k) };
  }
  return { visible: true, x: f.target.x, y: groundY(f.target.x, f.target.z) + KEEPER_HANDS.y, z: f.target.z };
}

/** Runs scored before ball `index` (all balls before it are complete). */
export function runsBefore(index: number): number {
  const cycle = OUTCOMES.reduce<number>((s, o) => s + o, 0);
  const full = Math.floor(index / OUTCOMES.length);
  let runs = full * cycle;
  for (let i = full * OUTCOMES.length; i < index; i++) runs += outcomeOf(i);
  return runs;
}

/** Times the batters crossed (odd runs) before ball `index`. */
export function swapsBefore(index: number): number {
  const odd = (o: Outcome) => (o === 1 ? 1 : 0);
  const cycle = OUTCOMES.reduce<number>((s, o) => s + odd(o), 0);
  const full = Math.floor(index / OUTCOMES.length);
  let swaps = full * cycle;
  for (let i = full * OUTCOMES.length; i < index; i++) swaps += odd(outcomeOf(i));
  return swaps;
}

/** What the scoreboard shows at time t: it updates when a ball is complete. */
export function scoreAt(t: number): { runs: number; balls: number; last: Outcome | null } {
  const { index, local } = ballAt(t);
  const done = local >= T.score ? index + 1 : index;
  if (done <= 0) return { runs: 0, balls: 0, last: null };
  return { runs: runsBefore(done), balls: done, last: outcomeOf(done - 1) };
}

export function oversText(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

/** How excited the crowd is (0..1): boundaries bring them to their feet. */
export function excitement(t: number): number {
  const { index, local } = ballAt(t);
  const outcome = outcomeOf(index);
  const l = landingOf(index);
  if (outcome === 4 || outcome === 6) {
    const start = outcome === 6 ? T.contact + 0.6 : l.arrive - 0.25;
    return ramp(local, start, l.arrive + 0.2) * (1 - ramp(local, l.arrive + 2.6, l.arrive + 3.6));
  }
  if (outcome > 0) return 0.3 * ramp(local, T.contact, T.contact + 0.3) * (1 - ramp(local, T.contact + 1.2, T.contact + 1.8));
  return 0;
}

/** A celebration burst over the stands where a boundary lands, while it lasts. */
export function celebrationAt(t: number): { active: boolean; x: number; z: number; age: number } {
  const { index, local } = ballAt(t);
  const outcome = outcomeOf(index);
  if (outcome !== 4 && outcome !== 6) return { active: false, x: 0, z: 0, age: 0 };
  const l = landingOf(index);
  const age = local - l.arrive;
  return { active: age >= 0 && age < 3, x: l.x, z: l.z, age };
}

/* ------------------------------- Players ------------------------------- */

const toward = (from: { x: number; z: number }, to: { x: number; z: number }) => headingTo(from, to);
const at = (p: { x: number; z: number }) => ({ x: p.x, y: groundY(p.x, p.z), z: p.z });

export function bowlerPose(t: number): CharacterPose {
  const { local } = ballAt(t);
  const facing = Math.PI; // towards the striker (north)
  const deliveryStart = T.release - DELIVERY_RELEASE;
  if (local < 0.2) return { clip: 'field-ready', ...at(RUNUP_START), rotationY: facing };
  if (local < deliveryStart) {
    const k = ramp(local, 0.2, deliveryStart);
    const p = { x: lerp(RUNUP_START.x, RUNUP_END.x, k), z: lerp(RUNUP_START.z, RUNUP_END.z, k) };
    const speed = Math.hypot(RUNUP_END.x - RUNUP_START.x, RUNUP_END.z - RUNUP_START.z) / BODY / (deliveryStart - 0.2);
    return { clip: 'bowl-runup', timeScale: speed / RUNUP_CLIP_SPEED, ...at(p), rotationY: facing };
  }
  // The clip carries the bowler through the crease and into the follow-through.
  if (local < deliveryStart + DELIVERY_LENGTH) return { clip: 'bowl-delivery', time: local - deliveryStart, ...at(CREASE), rotationY: facing };
  if (local < 6.2) return { clip: 'field-ready', ...at(FOLLOW_THROUGH), rotationY: facing };
  if (local < 10.6) {
    const k = ramp(local, 6.2, 10.6);
    const p = { x: lerp(FOLLOW_THROUGH.x, RUNUP_START.x, k), z: lerp(FOLLOW_THROUGH.z, RUNUP_START.z, k) };
    const speed = Math.hypot(RUNUP_START.x - FOLLOW_THROUGH.x, RUNUP_START.z - FOLLOW_THROUGH.z) / BODY / 4.4;
    return { clip: 'walk', fallback: 'field-run', timeScale: speed / WALK_CLIP_SPEED, ...at(p), rotationY: 0 };
  }
  return { clip: 'field-ready', ...at(RUNUP_START), rotationY: facing };
}

/**
 * The two batters, 'a' and 'b'. They swap ends on odd runs, so who is on strike follows the score.
 */
export function batterPose(which: 'a' | 'b', t: number): CharacterPose {
  const { index, local } = ballAt(t);
  const outcome = outcomeOf(index);
  const aOnStrike = swapsBefore(index) % 2 === 0;
  const striker = (which === 'a') === aOnStrike;
  const home = striker ? STRIKER_END : NON_STRIKER_END;
  const other = striker ? NON_STRIKER_END : STRIKER_END;
  const runs = outcome === 1 || outcome === 2 ? outcome : 0;
  if (runs && local >= T.runStart) {
    const k = Math.min(runs, (local - T.runStart) / T.runLength);
    const leg = Math.min(runs - 1, Math.floor(k));
    const from = leg % 2 === 0 ? home : other;
    const to = leg % 2 === 0 ? other : home;
    if (k < runs) {
      const u = k - leg;
      const f = smooth(u);
      const p = { x: lerp(from.x, to.x, f), z: lerp(from.z, to.z, f) };
      // The legs keep pace with the ground: smoothstep's speed is 6u(1-u) times the average.
      const speed = (Math.hypot(to.x - from.x, to.z - from.z) / BODY / T.runLength) * 6 * u * (1 - u);
      return { clip: 'bat-run', timeScale: speed / RUN_CLIP_SPEED, ...at(p), rotationY: toward(from, to) };
    }
    const end = runs % 2 === 1 ? other : home;
    return { clip: 'bat-stance', ...at(end), rotationY: (end === STRIKER_END ? 0 : Math.PI) + SIDE_ON };
  }
  if (!striker) return { clip: 'bat-stance', ...at(home), rotationY: Math.PI + SIDE_ON };
  // Striker faces down the pitch (south, towards the bowler); the drive is timed so the bat meets
  // the ball at contact.
  const driveStart = T.contact - DRIVE_IMPACT;
  if (local >= driveStart && local < driveStart + DRIVE_LENGTH) return { clip: 'bat-drive', time: local - driveStart, ...at(home), rotationY: SIDE_ON };
  if ((outcome === 4 || outcome === 6) && local >= 5.4 && local < 7.4) return { clip: 'celebrate', ...at(home), rotationY: 0.4 };
  return { clip: 'bat-stance', ...at(home), rotationY: SIDE_ON };
}

export function keeperPose(t: number): CharacterPose {
  const { index, local } = ballAt(t);
  const outcome = outcomeOf(index);
  const p = at(KEEPER_SPOT);
  if (outcome === 0 && local >= 3.45 && local < 4.6) return { clip: 'keeper-catch', time: local - 3.45, ...p, rotationY: 0 };
  if (outcome !== 0 && outcome !== 6) {
    const f = fieldingOf(index);
    if (local >= f.catchAt - 0.3 && local < f.catchAt + 0.9) return { clip: 'keeper-catch', time: local - (f.catchAt - 0.3), ...p, rotationY: toward(KEEPER_SPOT, landingOf(index)) };
  }
  return { clip: 'keeper-crouch', ...p, rotationY: 0 };
}

export function umpirePose(): CharacterPose {
  return { clip: 'umpire-stand', fallback: 'field-ready', ...at(UMPIRE_SPOT), rotationY: Math.PI };
}

export function fielderPose(fielder: number, t: number): CharacterPose {
  const { index, local } = ballAt(t);
  const home = FIELDER_HOMES[fielder];
  const faceStriker = toward(home, STRIKER_END);
  if (chaserOf(index) !== fielder) return { clip: 'field-ready', ...at(home), rotationY: faceStriker };
  const l = landingOf(index);
  const f = fieldingOf(index);
  // Stop just short of the ball, on the side of the field it came from.
  const spot = { x: lerp(l.x, 0, 0.04), z: lerp(l.z, 0, 0.04) };
  if (local < T.contact + 0.1) return { clip: 'field-ready', ...at(home), rotationY: faceStriker };
  if (local < f.reach) {
    const u = ramp(local, T.contact + 0.1, f.reach);
    const k = smooth(u);
    const p = { x: lerp(home.x, spot.x, k), z: lerp(home.z, spot.z, k) };
    const speed = (Math.hypot(spot.x - home.x, spot.z - home.z) / BODY / (f.reach - T.contact - 0.1)) * 6 * u * (1 - u);
    return { clip: 'field-run', timeScale: Math.min(speed / FIELD_RUN_SPEED, MAX_RUN_SCALE), ...at(p), rotationY: toward(home, spot) };
  }
  if (local < f.reach + 0.9) return { clip: 'field-throw', time: local - f.reach, ...at(spot), rotationY: toward(spot, KEEPER_SPOT) };
  if (local < T.reset) return { clip: 'field-ready', ...at(spot), rotationY: toward(spot, STRIKER_END) };
  if (local < 11) {
    const k = ramp(local, T.reset, 11);
    const p = { x: lerp(spot.x, home.x, k), z: lerp(spot.z, home.z, k) };
    const speed = Math.hypot(home.x - spot.x, home.z - spot.z) / BODY / (11 - T.reset);
    // A long way back is a jog, not a walk at running pace.
    if (speed > 2.2) return { clip: 'field-run', timeScale: Math.min(speed / FIELD_RUN_SPEED, MAX_RUN_SCALE), ...at(p), rotationY: toward(spot, home) };
    return { clip: 'walk', fallback: 'field-run', timeScale: speed / WALK_CLIP_SPEED, ...at(p), rotationY: toward(spot, home) };
  }
  return { clip: 'field-ready', ...at(home), rotationY: faceStriker };
}
