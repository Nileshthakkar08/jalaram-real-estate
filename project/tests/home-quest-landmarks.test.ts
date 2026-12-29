import { describe, expect, it } from 'vitest';
import { LANDMARKS, landmarkById } from '@/lib/home-quest/landmarks';
import { BOARD_HALF, KANKARIA, PATANG, OLD_CITY, SINDHU, SKYLINES, STADIUM, seeded, inOldCity, riverClearance, roadClearance, zoneClearance } from '@/components/three/city/shared';
import { cityLayout } from '@/components/three/city/layout';
import { zonesFromLocalities } from '@/lib/home-quest/zones';

// A busy city: every area we know of has listings (the board holds as many as fit).
const KNOWN = ['navrangpura', 'naranpura', 'vastrapur', 'bodakdev', 'thaltej', 'sg-highway', 'satellite', 'prahlad-nagar', 'ambli', 'bopal', 'south-bopal', 'shela', 'science-city', 'sola', 'ghatlodia', 'chandlodiya', 'gota', 'chandkheda', 'motera', 'sabarmati', 'naroda', 'nikol', 'odhav', 'vastral', 'maninagar', 'isanpur', 'paldi', 'vasna', 'juhapura', 'sarkhej'];
const ZONES = zonesFromLocalities(KNOWN.map((slug, i) => ({ slug, name: slug, listing_count: 40 - i })));

describe('landmark ground', () => {
  it('keeps Kankaria and Patang clear of roads, the river and zones', () => {
    for (const { x, z, r } of [{ x: KANKARIA.x, z: KANKARIA.z, r: KANKARIA.park }, PATANG]) {
      expect(roadClearance(x, z)).toBeGreaterThan(r);
      expect(riverClearance(x, z)).toBeGreaterThan(r);
      expect(zoneClearance(x, z, ZONES)).toBeGreaterThan(r);
    }
  });

  it('keeps the old city between the river road and the street, outside every zone', () => {
    for (let z = OLD_CITY.zMin; z <= OLD_CITY.zMax; z += 0.1) {
      for (let x = 0; x < 3; x += 0.05) {
        if (!inOldCity(x, z)) continue;
        expect(zoneClearance(x, z, ZONES)).toBeGreaterThan(0);
        expect(roadClearance(x, z)).toBeGreaterThan(0);
      }
    }
  });

  it('places every landmark label and leaves no filler building inside the old city', () => {
    expect(LANDMARKS).toHaveLength(10);
    const intruders = cityLayout(ZONES).buildings.filter((b) => !b.zone && inOldCity(b.x, b.z));
    expect(intruders).toHaveLength(0);
  });
});

describe('new landmarks', () => {
  it('lists the new landmarks with researched names', () => {
    expect(landmarkById('motera-stadium')?.name).toBe('Narendra Modi Stadium');
    expect(landmarkById('sindhu-bhavan-road')?.cafes?.map((c) => c.name)).toEqual([
      'Starbucks',
      'Tea Post',
      'Coffee By Di Bella',
      'Grace Coffee Co.',
      'Coffee Carnival',
      'Mocha',
    ]);
    const foods = landmarkById('manek-chowk')?.foods?.map((f) => f.name) ?? [];
    expect(foods).toContain('Gotala dosa');
    expect(foods).toContain('Ghughra sandwich');
    for (const id of ['towers-prahlad-nagar', 'towers-science-city-road', 'towers-vaishnodevi-circle'] as const) {
      expect(landmarkById(id)).not.toBeNull();
    }
  });

  it('never names a developer project', () => {
    for (const l of LANDMARKS) expect(JSON.stringify(l)).not.toMatch(/titanium|shaligram|capital|adani|shantigram|city square/i);
  });

  it('has unique ids and positions on the board', () => {
    expect(new Set(LANDMARKS.map((l) => l.id)).size).toBe(LANDMARKS.length);
    for (const l of LANDMARKS) {
      expect(Math.abs(l.position[0])).toBeLessThan(BOARD_HALF - 0.3);
      expect(Math.abs(l.position[1])).toBeLessThan(BOARD_HALF - 0.3);
    }
  });
});

describe('new landmark ground', () => {
  const GROUND = [
    { id: 'motera-stadium', x: STADIUM.x, z: STADIUM.z, r: Math.max(STADIUM.rx, STADIUM.rz) },
    { id: 'sindhu-bhavan-road', x: SINDHU.x, z: SINDHU.z, r: SINDHU.r },
    ...SKYLINES,
  ];

  it('keeps the stadium, Sindhu Bhavan Road and skylines clear of roads, the river and zones', () => {
    for (const { x, z, r } of GROUND) {
      expect(roadClearance(x, z)).toBeGreaterThan(r);
      expect(riverClearance(x, z)).toBeGreaterThan(r);
      expect(zoneClearance(x, z, ZONES)).toBeGreaterThan(r);
    }
  });

  it('puts each new landmark label inside its reserved ground', () => {
    for (const { id, x, z } of GROUND) expect(landmarkById(id as never)?.position).toEqual([x, z]);
  });

  it('stays clear of zones on many different boards without moving areas much further', () => {
    const rand = seeded(5);
    const homes = Object.fromEntries(KNOWN.map((slug) => [slug, zonesFromLocalities([{ slug, name: slug, listing_count: 1 }])[0].position]));
    let sum = 0;
    let count = 0;
    let dropped = 0;
    for (let t = 0; t < 300; t++) {
      const pick = [...KNOWN].sort(() => rand() - 0.5).slice(0, 14).map((slug, i) => ({ slug, name: slug, listing_count: 20 - i }));
      const zones = zonesFromLocalities(pick);
      dropped += 14 - zones.length;
      for (const { x, z, r } of GROUND) expect(zoneClearance(x, z, zones)).toBeGreaterThan(r);
      for (const zone of zones) {
        const [hx, hz] = homes[zone.id];
        sum += Math.hypot(zone.position[0] - hx, zone.position[1] - hz);
        count++;
      }
    }
    // Before these landmarks: mean 0.767, 3 dropped on the same 300 boards.
    expect(sum / count).toBeLessThanOrEqual(0.82);
    expect(dropped).toBeLessThanOrEqual(6);
  });
});
