import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import catalog from '@/components/three/characters/catalog.json';
import { availableCharacters, characterUrl, clipPackUrl, needsKtx2, sanitizeManifest, EMPTY_MANIFEST, type CharacterId } from '@/components/three/characters/manifest';
import { CAST_BUDGETS, nearestFirst, qualityFor, splitByDistance } from '@/components/three/characters/lod';
import { alongLoop, alongPath, sequenceDuration, stepAt, stepStart } from '@/components/three/characters/choreography';
import { buildManifest, inspectGlb, parseGlb } from '@/scripts/character-assets.mjs';
import { MANEK_VENDORS, MANEK_VISITORS, PLACE_PACKS, STADIUM_PLAYERS, STADIUM_SPECTATORS, placeCast } from '@/components/three/city/places/cast';
import * as match from '@/components/three/city/places/stadium/timeline';
import { SEAT_ROWS, allSeats, bowlHeight, occupiedSeats } from '@/components/three/city/places/stadium/seating';
import * as manek from '@/components/three/city/places/manek/stations';
import { MANEK, manekStalls } from '@/components/three/city/places/manek/layout';
import { STADIUM } from '@/components/three/city/shared';
import { LANDMARKS } from '@/lib/home-quest/landmarks';
import * as THREE from 'three';
import { carriesOwnBat } from '@/components/three/characters/character';

/* ---------- a tiny GLB writer for the validator tests ---------- */
function glb(json: object): Uint8Array {
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const body = new TextEncoder().encode(text);
  const out = new Uint8Array(20 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, body.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(body, 20);
  return out;
}
const rigged = (triangles: number, extra: object = {}) =>
  glb({ asset: { version: '2.0' }, accessors: [{ count: triangles * 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 0 }] }], skins: [{ joints: [] }], ...extra });
const clipPack = (names: string[]) => glb({ asset: { version: '2.0' }, animations: names.map((name) => ({ name, channels: [], samplers: [] })) });

const allClips = new Set(catalog.clipPacks.flatMap((p) => p.clips));
const ALL_IDS = new Set(catalog.characters.map((c) => c.id));

describe('character catalog', () => {
  it('lists every character the place scenes use, with unique ids', () => {
    expect(ALL_IDS.size).toBe(catalog.characters.length);
    for (const id of [...STADIUM_PLAYERS, ...STADIUM_SPECTATORS, ...MANEK_VENDORS, ...MANEK_VISITORS]) expect(ALL_IDS.has(id)).toBe(true);
    for (const packs of Object.values(PLACE_PACKS)) for (const pack of packs) expect(catalog.clipPacks.some((p) => p.id === pack)).toBe(true);
  });

  it('names every clip the timelines ask for (so no clip silently never plays)', () => {
    const asked = new Set<string>();
    const add = (pose: { clip: string; fallback?: string }) => {
      asked.add(pose.clip);
      if (pose.fallback) asked.add(pose.fallback);
    };
    for (let t = 0; t < match.BALL_SECONDS * match.OUTCOMES.length; t += 0.05) {
      add(match.bowlerPose(t));
      add(match.batterPose('a', t));
      add(match.batterPose('b', t));
      add(match.keeperPose(t));
      add(match.umpirePose());
      match.FIELDER_HOMES.forEach((_, i) => add(match.fielderPose(i, t)));
      for (const id of ['dosa', 'pav-bhaji', 'sandwich'] as const) {
        add(manek.vendorPose(id, t));
        add(manek.customerPose(id, t));
      }
      const served = manek.serverPose(t);
      add(served);
      add(manek.servedDinerPose(t, served.served));
      add(manek.walkerPose(0, 4, t));
    }
    for (const steps of Object.values(manek.STATION_STEPS)) for (const s of steps) asked.add(s.clip);
    for (const clip of ['sit-idle', 'sit-clap', 'stand-cheer', 'stand-celebrate', 'stand-wave-flag', 'stand-talk', 'stand-idle']) asked.add(clip);
    const missing = Array.from(asked).filter((c) => !allClips.has(c));
    expect(missing).toEqual([]);
  });
});

describe('character manifest', () => {
  it('keeps only known, safe entries', () => {
    const m = sanitizeManifest({
      version: 1,
      characters: {
        'vendor-dosa': { file: 'vendor-dosa.glb', hash: 'abc1234567', bytes: 10, triangles: 5, tier: 'hero' },
        'cricket-batsman': { file: '../secret.glb', hash: 'abc1234567' },
        'not-a-character': { file: 'x.glb', hash: 'abc1234567' },
        'cricket-bowler': { file: 'clips/cricket.glb', hash: 'abc1234567' },
      },
      clipPacks: { cooking: { file: 'clips/cooking.glb', hash: 'ffff000011', clips: ['dosa-pour', 3] }, crowd: { file: 'crowd.glb', hash: 'ffff000011' } },
    });
    expect(Object.keys(m.characters)).toEqual(['vendor-dosa']);
    expect(Object.keys(m.clipPacks)).toEqual(['cooking']);
    expect(m.clipPacks.cooking!.clips).toEqual(['dosa-pour']);
    expect(characterUrl(m, 'vendor-dosa')).toBe('/models/characters/vendor-dosa.glb?v=abc1234567');
    expect(clipPackUrl(m, 'cooking')).toBe('/models/characters/clips/cooking.glb?v=ffff000011');
    expect(characterUrl(m, 'cricket-batsman')).toBeNull();
  });

  it('treats anything unexpected as "no characters"', () => {
    for (const raw of [null, 'x', 42, { version: 2, characters: {} }, {}]) expect(sanitizeManifest(raw)).toEqual(EMPTY_MANIFEST);
  });

  it('asks for the KTX2 transcoder only when a file has KTX2 textures', () => {
    const files: Record<string, Uint8Array> = {
      'vendor-dosa.glb': rigged(100, { extensionsUsed: ['KHR_texture_basisu'], extensionsRequired: ['KHR_texture_basisu'] }),
      'vendor-sandwich.glb': rigged(100),
    };
    const { manifest } = buildManifest(catalog, (f: string) => files[f] ?? null);
    const m = sanitizeManifest(JSON.parse(JSON.stringify(manifest)));
    expect(needsKtx2(m, ['vendor-sandwich'], [])).toBe(false);
    expect(needsKtx2(m, ['vendor-sandwich', 'vendor-dosa'], [])).toBe(true);
  });

  it('reports which wanted characters exist, in order', () => {
    const m = sanitizeManifest({ version: 1, characters: { 'walker-b': { file: 'walker-b.glb', hash: 'aaaaaa1111' }, 'walker-a': { file: 'walker-a.glb', hash: 'aaaaaa1111' } }, clipPacks: {} });
    expect(availableCharacters(m, ['walker-a', 'walker-c', 'walker-b'] as CharacterId[])).toEqual(['walker-a', 'walker-b']);
  });

  it('ships exactly the manifest the validator builds from the files on disk', async () => {
    const shipped = (await import('@/public/models/characters/manifest.json')).default;
    const { existsSync } = await import('node:fs');
    const dir = `${process.cwd()}/public/models/characters/`;
    const { manifest } = buildManifest(catalog, (file: string) => (existsSync(dir + file) ? new Uint8Array(readFileSync(dir + file)) : null));
    expect(sanitizeManifest(shipped)).toEqual(manifest);
  });

  it('ships the V2 batsman and the cricket clips the batter timeline plays', async () => {
    const shipped = sanitizeManifest((await import('@/public/models/characters/manifest.json')).default);
    expect(shipped.characters['cricket-batsman']?.triangles).toBeLessThanOrEqual(12000);
    for (const clip of ['bat-stance', 'bat-drive', 'bat-run', 'celebrate']) expect(shipped.clipPacks.cricket?.clips).toContain(clip);
  });
});

describe('asset validator (scripts/character-assets.mjs)', () => {
  it('reads the GLB header and counts triangles, skins and clips', () => {
    const info = inspectGlb(rigged(500, { animations: [{ name: 'walk' }], extensionsRequired: ['EXT_meshopt_compression'] }));
    expect(info).toMatchObject({ triangles: 500, skins: 1, animations: ['walk'], extensionsRequired: ['EXT_meshopt_compression'] });
    expect(parseGlb(rigged(1)).json.asset.version).toBe('2.0');
  });

  it('rejects files that are not GLB 2.0', () => {
    expect(() => parseGlb(new Uint8Array(10))).toThrow(/too short/);
    const bad = rigged(1);
    new DataView(bad.buffer).setUint32(0, 0, true);
    expect(() => parseGlb(bad)).toThrow(/magic/);
    const truncated = rigged(1).slice(0, 30);
    expect(() => parseGlb(truncated)).toThrow(/length/);
  });

  it('lists good files, rejects over-budget or unrigged ones, and skips missing ones', () => {
    const files: Record<string, Uint8Array> = {
      'vendor-dosa.glb': rigged(8000),
      'spectator-a.glb': rigged(5000), // crowd budget is 2000 triangles
      'walker-a.glb': glb({ asset: { version: '2.0' }, accessors: [{ count: 300 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }] }), // no skin
      'customer-a.glb': rigged(100, { extensionsRequired: ['KHR_unknown_thing'] }),
      'clips/cooking.glb': clipPack(['dosa-pour', 'dosa-spread']),
      'clips/crowd.glb': clipPack(['walk', 'moonwalk']),
    };
    const { manifest, report } = buildManifest(catalog, (f: string) => files[f] ?? null);
    const characters = manifest.characters as Record<string, { hash: string }>;
    expect(Object.keys(characters)).toEqual(['vendor-dosa']);
    expect(characters['vendor-dosa']).toMatchObject({ file: 'vendor-dosa.glb', triangles: 8000, tier: 'hero', ktx2: false });
    expect(characters['vendor-dosa'].hash).toMatch(/^[a-f0-9]{10}$/);
    expect(Object.keys(manifest.clipPacks)).toEqual(['cooking']);
    const status = Object.fromEntries(report.map((r: { id: string; status: string }) => [r.id, r.status]));
    expect(status).toMatchObject({ 'vendor-dosa': 'ok', 'spectator-a': 'rejected', 'walker-a': 'rejected', 'customer-a': 'rejected', 'clips/crowd': 'rejected', 'cricket-batsman': 'missing' });
    // What it writes is what the browser accepts.
    expect(sanitizeManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest);
  });
});

describe('detail budgets', () => {
  it('gives phones the least and desktops the most', () => {
    expect(qualityFor({ lowPower: true, degraded: false })).toBe('low');
    expect(qualityFor({ lowPower: false, degraded: false })).toBe('high');
    expect(qualityFor({ lowPower: false, degraded: true })).toBe('medium');
    const { low, medium, high } = CAST_BUDGETS;
    for (const key of ['hero', 'mid', 'far'] as const) {
      expect(low[key]).toBeLessThan(medium[key]);
      expect(medium[key]).toBeLessThan(high[key]);
    }
    expect(low.heroShadows || medium.heroShadows).toBe(false);
  });

  it('picks the nearest items and splits the rest off', () => {
    const items = [{ x: 5, z: 0 }, { x: 1, z: 0 }, { x: 3, z: 0 }, { x: 1, z: 0 }];
    expect(nearestFirst(items, { x: 0, z: 0 }, 2)).toEqual([items[1], items[3]]);
    const { near, rest } = splitByDistance(items, { x: 0, z: 0 }, 3);
    expect(near.length + rest.length).toBe(items.length);
    expect(rest).toEqual([items[0]]);
  });
});

describe('choreography helpers', () => {
  const steps = [
    { clip: 'a', duration: 1 },
    { clip: 'b', duration: 2 },
  ];
  it('finds the step at a time and loops', () => {
    expect(sequenceDuration(steps)).toBe(3);
    expect(stepAt(steps, 0.5)).toMatchObject({ index: 0, cycle: 0 });
    expect(stepAt(steps, 1.5)).toMatchObject({ index: 1, local: 0.5 });
    expect(stepAt(steps, 4.5)).toMatchObject({ index: 1, cycle: 1 });
    expect(stepStart(steps, 'b')).toBe(1);
    expect(() => stepAt([], 0)).toThrow();
  });
  it('walks along paths', () => {
    const path = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }];
    expect(alongPath(path, 0)).toMatchObject({ x: 0, z: 0 });
    expect(alongPath(path, 0.25)).toMatchObject({ x: 0.5, z: 0 });
    expect(alongPath(path, 1)).toMatchObject({ x: 1, z: 1 });
    expect(alongPath(path, 2)).toMatchObject({ x: 1, z: 1 });
    const square = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1 }];
    expect(alongLoop(square, 0.5)).toMatchObject({ x: 1, z: 1 });
    expect(alongLoop(square, 1.25)).toMatchObject({ x: 1, z: 0 });
  });
});

describe('stadium demo match', () => {
  const inField = (p: { x: number; z: number }, scale = 1) => (p.x / (match.FIELD.rx * scale)) ** 2 + (p.z / (match.FIELD.rz * scale)) ** 2;

  it('keeps every player on the field, all the time', () => {
    for (let t = 0; t < match.BALL_SECONDS * match.OUTCOMES.length; t += 0.1) {
      const poses = [match.bowlerPose(t), match.batterPose('a', t), match.batterPose('b', t), match.keeperPose(t), match.umpirePose(), ...match.FIELDER_HOMES.map((_, i) => match.fielderPose(i, t))];
      for (const p of poses) {
        expect(inField({ x: p.x!, z: p.z! })).toBeLessThan(1);
        expect(Number.isFinite(p.rotationY)).toBe(true);
      }
    }
  });

  it('sends fours to the rope, sixes into the stands and singles into the field', () => {
    match.OUTCOMES.forEach((o, i) => {
      const l = match.landingOf(i);
      if (o === 4) expect(inField(l)).toBeCloseTo(0.97 ** 2, 3);
      if (o === 6) expect(inField(l)).toBeCloseTo(1.14 ** 2, 3);
      if (o === 1 || o === 2) expect(inField(l)).toBeLessThan(0.9);
    });
  });

  it('hides the ball before release and after a six lands', () => {
    expect(match.ballPosition(1).visible).toBe(false);
    expect(match.ballPosition(match.T.release + 0.1).visible).toBe(true);
    const six = match.OUTCOMES.indexOf(6);
    expect(match.ballPosition(six * match.BALL_SECONDS + match.landingOf(six).arrive + 0.2).visible).toBe(false);
  });

  it('has the chasing fielder at the ball when they pick it up', () => {
    match.OUTCOMES.forEach((o, i) => {
      const f = match.chaserOf(i);
      if (o === 0 || o === 6) return expect(f).toBe(-1);
      const reach = match.fieldingOf(i).reach;
      const pose = match.fielderPose(f, i * match.BALL_SECONDS + reach + 0.05);
      const l = match.landingOf(i);
      expect(Math.hypot(pose.x! - l.x, pose.z! - l.z)).toBeLessThan(0.02);
    });
  });

  it('scores the outcomes in order and updates the board when each ball is done', () => {
    expect(match.scoreAt(0)).toEqual({ runs: 0, balls: 0, last: null });
    let runs = 0;
    match.OUTCOMES.forEach((o, i) => {
      expect(match.scoreAt(i * match.BALL_SECONDS + match.T.score - 0.01).runs).toBe(runs);
      runs += o;
      expect(match.scoreAt(i * match.BALL_SECONDS + match.T.score + 0.01)).toEqual({ runs, balls: i + 1, last: o });
    });
    expect(match.runsBefore(match.OUTCOMES.length * 2)).toBe(runs * 2);
    expect(match.oversText(8)).toBe('1.2');
  });

  it('swaps the batters after an odd run, and never leaves both at one end', () => {
    for (let i = 0; i < match.OUTCOMES.length * 2; i++) {
      const start = i * match.BALL_SECONDS + 0.1;
      const a = match.batterPose('a', start);
      const b = match.batterPose('b', start);
      expect(Math.sign(a.z!)).not.toBe(Math.sign(b.z!));
      const aStrikes = a.z! < 0;
      expect(aStrikes).toBe(match.swapsBefore(i) % 2 === 0);
    }
    const single = match.OUTCOMES.indexOf(1);
    const end = single * match.BALL_SECONDS + match.T.runStart + match.T.runLength + 0.1;
    expect(Math.sign(match.batterPose('a', end).z!)).toBe(-Math.sign(match.batterPose('a', single * match.BALL_SECONDS).z!));
  });

  it('gets the crowd on its feet for boundaries only', () => {
    match.OUTCOMES.forEach((o, i) => {
      const at = i * match.BALL_SECONDS + match.landingOf(i).arrive + 0.5;
      const e = match.excitement(at);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1);
      if (o === 4 || o === 6) expect(e).toBeGreaterThan(0.6);
      else expect(e).toBeLessThan(0.55);
    });
  });
});

describe('V2 cricket player at the stadium', () => {
  const batting = (t: number) => match.batterPose('a', t);

  it('keeps V2 proportions (bounds 1.856 m: 1.82 m stature, soles, hair), enlarged so players read from the stadium view', () => {
    expect((2 * match.STUMPS_Z) / match.METRE).toBeCloseTo(20.12, 6);
    expect(match.BODY).toBeCloseTo(match.METRE * match.PLAYER_SCALE, 9);
    expect(match.PLAYER_SCALE).toBeGreaterThan(1);
    expect(match.PLAYER_HEIGHT / match.BODY).toBeCloseTo(1.856, 3);
  });

  it('puts the striker at the popping crease, in front of the stumps, side-on to the bowler', () => {
    const p = batting(0.5);
    expect(p.clip).toBe('bat-stance');
    expect(Math.abs(p.z! - (-match.STUMPS_Z + 1.22 * match.METRE))).toBeLessThan(0.3 * match.METRE);
    // V2 bats with the bowler off its left shoulder (model +x), so +x must point down the pitch (+z).
    const ry = p.rotationY!;
    expect(Math.cos(ry)).toBeCloseTo(0, 6);
    expect(-Math.sin(ry)).toBeCloseTo(1, 6);
  });

  it('times the V2 drive so the bat meets the ball at contact', () => {
    const p = batting(match.T.contact);
    expect(p.clip).toBe('bat-drive');
    expect(p.time).toBeCloseTo(match.DRIVE_IMPACT, 6);
    const before = batting(match.T.contact - match.DRIVE_IMPACT + 0.01);
    expect(before.clip).toBe('bat-drive');
    expect(before.time!).toBeLessThan(0.02);
  });

  it('plays the run clip at the speed the batter covers the ground (no foot sliding)', () => {
    const single = match.OUTCOMES.indexOf(1);
    const base = single * match.BALL_SECONDS + match.T.runStart;
    for (const k of [0.15, 0.3, 0.5, 0.7, 0.85]) {
      const t = base + k * match.T.runLength;
      const a = batting(t - 0.005);
      const b = batting(t + 0.005);
      const p = batting(t);
      expect(p.clip).toBe('bat-run');
      const speed = Math.hypot(b.x! - a.x!, b.z! - a.z!) / 0.01 / match.BODY;
      expect(p.timeScale! * match.RUN_CLIP_SPEED).toBeCloseTo(speed, 1);
    }
  });

  it('keeps every run between wickets inside one ball', () => {
    expect(match.T.runStart + 2 * match.T.runLength).toBeLessThan(match.BALL_SECONDS);
  });

  it('recognises a model that carries its own bat (no second bat is added)', () => {
    const own = new THREE.Group();
    own.add(Object.assign(new THREE.Bone(), { name: 'BatProp' }));
    expect(carriesOwnBat(own)).toBe(true);
    expect(carriesOwnBat(new THREE.Group())).toBe(false);
  });
});

describe('V2 fielding side at the stadium', () => {
  const speedOf = (pose: (t: number) => { x?: number; z?: number }, t: number) => {
    const a = pose(t - 0.005);
    const b = pose(t + 0.005);
    return Math.hypot(b.x! - a.x!, b.z! - a.z!) / 0.01 / match.BODY;
  };

  it('times the delivery so the arm comes over at the ball release', () => {
    const p = match.bowlerPose(match.T.release);
    expect(p.clip).toBe('bowl-delivery');
    expect(p.time).toBeCloseTo(match.DELIVERY_RELEASE, 6);
  });

  it('plays the run-up at the speed the bowler covers the ground', () => {
    for (const t of [0.6, 1.2, 1.8]) {
      const p = match.bowlerPose(t);
      expect(p.clip).toBe('bowl-runup');
      expect(p.timeScale! * match.RUNUP_CLIP_SPEED).toBeCloseTo(speedOf(match.bowlerPose, t), 1);
    }
  });

  it('walks the bowler back at the walk clip speed', () => {
    const t = 8.4;
    const p = match.bowlerPose(t);
    expect(p.clip).toBe('walk');
    expect(p.timeScale! * match.WALK_CLIP_SPEED).toBeCloseTo(speedOf(match.bowlerPose, t), 1);
  });

  it('runs the chasing fielder at the speed of the run clip', () => {
    match.OUTCOMES.forEach((o, i) => {
      const f = match.chaserOf(i);
      if (f < 0) return;
      const start = i * match.BALL_SECONDS + match.T.contact + 0.1;
      const reach = i * match.BALL_SECONDS + match.fieldingOf(i).reach;
      const t = (start + reach) / 2;
      const p = match.fielderPose(f, t);
      expect(p.clip).toBe('field-run');
      expect(p.timeScale! * match.FIELD_RUN_SPEED).toBeCloseTo(Math.min(speedOf((x) => match.fielderPose(f, x), t), match.FIELD_RUN_SPEED * match.MAX_RUN_SCALE), 1);
    });
  });

  it('has the keeper take a dot ball at hand height', () => {
    const dot = match.OUTCOMES.indexOf(0);
    const l = match.landingOf(dot);
    expect(l.y - match.groundY(l.x, l.z)).toBeGreaterThan(0.8 * match.BODY);
  });

  it('keeps the umpire clear of the bowler', () => {
    for (let t = 0; t < match.BALL_SECONDS; t += 0.05) {
      const b = match.bowlerPose(t);
      const u = match.umpirePose();
      expect(Math.hypot(b.x! - u.x!, b.z! - u.z!)).toBeGreaterThan(0.7 * match.BODY);
    }
  });
});

describe('stadium seating', () => {
  it('fills the visible lower tier, clear of the pitch and the roof, facing the middle', () => {
    const seats = allSeats();
    expect(seats.length).toBeGreaterThan(CAST_BUDGETS.high.far + CAST_BUDGETS.high.mid);
    for (const s of seats) {
      const r = Math.hypot(s.x / STADIUM.rx, s.z / STADIUM.rz);
      expect(r).toBeGreaterThanOrEqual(SEAT_ROWS.first - 1e-9);
      expect(r).toBeLessThan(0.8);
      expect(s.y).toBeCloseTo(bowlHeight(r), 6);
      // Facing the centre: the heading points back towards the origin.
      expect(Math.sin(s.rotationY) * -s.x + Math.cos(s.rotationY) * -s.z).toBeGreaterThan(0);
    }
  });
  it('picks the same occupied seats every visit', () => {
    expect(occupiedSeats(50)).toEqual(occupiedSeats(50));
    expect(new Set(occupiedSeats(200).map((s) => `${s.row}:${s.angle}`)).size).toBe(200);
  });
});

describe('Manek Chowk cooking', () => {
  const sample = (fn: (t: number) => unknown, length: number) => Array.from({ length: Math.ceil(length / 0.05) }, (_, i) => ({ t: i * 0.05, s: fn(i * 0.05) }));

  it('runs each dish in the real order of preparation', () => {
    expect(manek.DOSA_STEPS.map((s) => s.clip)).toEqual(['dosa-pour', 'dosa-spread', 'dosa-butter', 'dosa-filling', 'dosa-chop', 'dosa-fold', 'dosa-lift', 'plate-up', 'hand-over', 'cook-idle']);
    expect(manek.PAV_BHAJI_STEPS.map((s) => s.clip)).toEqual(['bhaji-stir', 'bhaji-mash', 'bhaji-butter', 'pav-toast', 'plate-up', 'hand-over', 'cook-idle']);
    expect(manek.SANDWICH_STEPS.map((s) => s.clip)).toEqual(['sandwich-butter', 'sandwich-chutney', 'sandwich-layer', 'sandwich-cheese', 'sandwich-grill', 'sandwich-cut', 'plate-up', 'hand-over', 'cook-idle']);
  });

  it('spreads the dosa with the ladle, adds filling only after butter, folds only after chopping', () => {
    const L = sequenceDuration(manek.DOSA_STEPS);
    const states = sample(manek.dosaState, L);
    const at = (clip: string) => stepStart(manek.DOSA_STEPS, clip);
    let last = 0;
    for (const { t, s } of states as { t: number; s: manek.DosaState }[]) {
      if (t >= at('dosa-spread') && t < at('dosa-butter')) {
        expect(s.tool).toBe('ladle');
        expect(s.radius).toBeGreaterThanOrEqual(last - 1e-9);
        last = s.radius;
      }
      if (t < at('dosa-filling')) expect(s.filling).toBe(0);
      if (t < at('dosa-fold')) expect(s.fold).toBe(0);
      if (s.chopping) expect(s.tool).toBe('spatula');
      if (s.lift > 0) expect(s.fold).toBe(1);
      if (s.plate) expect(t).toBeGreaterThanOrEqual(at('plate-up'));
      expect(s.radius).toBeLessThanOrEqual(manek.DOSA_MAX_RADIUS + 1e-9);
    }
    expect(manek.dosaState(at('dosa-butter') - 0.01).radius).toBeCloseTo(manek.DOSA_MAX_RADIUS, 4);
  });

  it('toasts the pav after the butter, flipping it once', () => {
    const at = (clip: string) => stepStart(manek.PAV_BHAJI_STEPS, clip);
    expect(manek.pavBhajiState(at('pav-toast') - 0.01).pavBrown).toBe(0);
    expect(manek.pavBhajiState(at('pav-toast') + 0.1).flip).toBe(0);
    expect(manek.pavBhajiState(at('plate-up') - 0.01).flip).toBe(1);
    expect(manek.pavBhajiState(at('bhaji-mash') + 0.5).tool).toBe('masher');
  });

  it('grills the sandwich with the lid shut, smoking only then', () => {
    const L = sequenceDuration(manek.SANDWICH_STEPS);
    const at = (clip: string) => stepStart(manek.SANDWICH_STEPS, clip);
    for (const { t, s } of sample(manek.sandwichState, L) as { t: number; s: manek.SandwichState }[]) {
      if (s.smoke) expect(s.lidOpen).toBeLessThan(0.05);
      if (s.inGrill > 0) expect(s.closed).toBe(true);
      if (t < at('sandwich-cheese')) expect(s.cheese).toBe(0);
      if (s.cut > 0) expect(t).toBeGreaterThanOrEqual(at('sandwich-cut'));
    }
    expect(manek.sandwichState(at('sandwich-grill') + 2).smoke).toBe(true);
  });

  it('puts vendors behind their carts and everyone inside the square', () => {
    const inside = (p: { x?: number; z?: number }) => Math.abs(p.x! - MANEK.x) < MANEK.w / 2 && Math.abs(p.z! - MANEK.z) < MANEK.d / 2;
    for (const id of ['dosa', 'pav-bhaji', 'sandwich'] as const) {
      const stall = manekStalls()[manek.STATION_STALLS[id]];
      expect(stall.rot).toBe(0);
      const v = manek.vendorPose(id, 1);
      expect(v.z!).toBeLessThan(stall.z);
      for (let t = 0; t < 80; t += 0.25) {
        expect(inside(manek.customerPose(id, t))).toBe(true);
        expect(inside(manek.serverPose(t))).toBe(true);
        expect(inside(manek.walkerPose(3, 8, t))).toBe(true);
      }
    }
    for (const s of manek.stools()) expect(inside(s)).toBe(true);
    for (const p of manek.stallCrowd(2)) expect(inside(p)).toBe(true);
  });

  it('hands the plate to the customer at the hand-over and puts it on the table while they eat', () => {
    const win = manek.handOverWindow('dosa');
    const t0 = -manek.STATION_OFFSET.dosa;
    expect(manek.customerPose('dosa', t0 + win.start - 0.1).holdingPlate).toBe(false);
    expect(manek.customerPose('dosa', t0 + win.end + 0.5)).toMatchObject({ holdingPlate: true, clip: 'walk-carry' });
    expect(manek.customerPose('dosa', t0 + win.end + 5)).toMatchObject({ holdingPlate: false, plateOnTable: true, clip: 'sit-eat' });
  });
});

describe('place casts', () => {
  it('shows nothing new without files', () => {
    expect(placeCast(EMPTY_MANIFEST, 'motera-stadium').any).toBe(false);
    expect(placeCast(EMPTY_MANIFEST, 'manek-chowk').any).toBe(false);
  });
  it('needs the clip pack as well as the models', () => {
    const models = sanitizeManifest({ version: 1, characters: { 'cricket-batsman': { file: 'cricket-batsman.glb', hash: 'aaaaaa1111' } }, clipPacks: {} });
    expect(placeCast(models, 'motera-stadium').any).toBe(false);
    const both = sanitizeManifest({ ...models, clipPacks: { cricket: { file: 'clips/cricket.glb', hash: 'aaaaaa1111', clips: ['bat-stance'] } } });
    expect(placeCast(both, 'motera-stadium')).toMatchObject({ any: true, players: ['cricket-batsman'], packs: ['cricket'] });
  });
  it('gives close-ups only to the two places with characters', () => {
    expect(LANDMARKS.filter((l) => l.vantage).map((l) => l.id).sort()).toEqual(['manek-chowk', 'motera-stadium']);
  });
});

describe('Manek Chowk cast', () => {
  const manifest = JSON.parse(readFileSync(join(process.cwd(), 'public/models/characters/manifest.json'), 'utf8'));
  it('ships every cook, customer and walker, and the cooking and dining clips', () => {
    for (const id of [...MANEK_VENDORS, ...MANEK_VISITORS]) expect(manifest.characters[id], id).toBeDefined();
    expect(manifest.clipPacks.cooking).toBeDefined();
    expect(manifest.clipPacks.dining).toBeDefined();
    const cast = placeCast(sanitizeManifest(manifest), 'manek-chowk');
    expect(cast.vendors).toEqual(MANEK_VENDORS);
    expect(cast.visitors).toEqual(MANEK_VISITORS);
  });
  it('stands each cook just behind the cart (back edge at z - 0.014), within reach of the tawa', () => {
    for (const id of ['dosa', 'pav-bhaji', 'sandwich'] as const) {
      const p = manek.stationPlace(id);
      const gap = p.z - 0.014 - p.vendor.z;
      // Half a body's depth (0.003 at VENDOR_HEIGHT) to about a forearm (0.008).
      expect(gap).toBeGreaterThan(0.003);
      expect(gap).toBeLessThan(0.008);
    }
  });
});
