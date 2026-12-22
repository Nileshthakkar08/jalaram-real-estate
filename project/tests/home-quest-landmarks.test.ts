import { describe, expect, it } from 'vitest';
import { LANDMARKS } from '@/lib/home-quest/landmarks';
import { KANKARIA, PATANG, OLD_CITY, inOldCity, riverClearance, roadClearance, zoneClearance } from '@/components/three/city/shared';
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
    expect(LANDMARKS).toHaveLength(5);
    const intruders = cityLayout(ZONES).buildings.filter((b) => !b.zone && inOldCity(b.x, b.z));
    expect(intruders).toHaveLength(0);
  });
});
