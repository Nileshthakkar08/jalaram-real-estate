/**
 * Exploration zones for the Home Quest city, built from the site's localities: only localities
 * that currently have published listings become zones, so the city shows exactly where homes are.
 *
 * Positions are a rough compass layout of Ahmedabad on a stylised board (Sabarmati running
 * north–south through the middle, x = east, z = south), NOT map coordinates, and no zone refers to
 * any specific building, society or listing. Descriptions are general and qualitative: no prices,
 * ratings or claims that would need a source.
 */

import { BOARD_HALF, ZONE_RADIUS, nearCompactLandmark, onLandmark, riverClearance } from '@/components/three/city/shared';

/** A zone is keyed by its locality slug. */
export type ZoneId = string;

export type ZoneCharacter = 'established' | 'growing' | 'suburban' | 'central' | 'industrial';

export type QuestZone = {
  id: ZoneId;
  name: string;
  side: 'East' | 'West' | 'Central' | 'Central-West' | 'North-West' | 'North' | 'South-West' | 'South' | 'South-East' | 'North-East';
  character: ZoneCharacter;
  summary: string;
  lookFor: string[];
  /** Position on the stylised city board (x = east, z = south). */
  position: [number, number];
  /** Relative building density and height on the board, 0–1. */
  density: number;
  height: number;
  /** Slug used by the site's existing locality pages and the listings API. */
  localitySlug: string;
  /** Published listings in the locality, as the localities API reports them. */
  listingCount: number;
  /** The locality's team-verified centre, used to place homes that have an approximate position. */
  centre?: { lat: number; lng: number } | null;
};

/** What the localities API gives us (only these fields are used). */
export type LocalityLike = {
  id?: number;
  slug: string;
  name: string;
  listing_count?: number | null;
  properties_count?: number | null;
  /** Approximate centre set by the team (see the localities API); null until verified. */
  centre?: { lat: number; lng: number } | null;
};

type Site = Pick<QuestZone, 'side' | 'character' | 'summary' | 'lookFor' | 'density' | 'height'> & {
  /** Where the area roughly lies on the board; the zone may be nudged to avoid overlaps. */
  home: [number, number];
};

const TIPS = {
  commute: 'Check the commute to work and school at peak hours',
  visit: 'Visit at different times of day',
  water: 'Ask about water supply, parking and maintenance',
  newer: 'Newer projects alongside open plots',
  amenities: 'Amenities still being added in parts',
};

/**
 * Known Ahmedabad areas. Positions are approximate and stylised; descriptions stay general.
 * A locality that is not listed here still gets a zone, with a neutral description.
 */
const SITES: Record<string, Site> = {
  navrangpura: {
    side: 'Central-West', character: 'central', home: [-1.6, 0.4], density: 0.95, height: 0.85,
    summary: 'A long-established, central part of the city west of the river, with offices, colleges and shopping close together.',
    lookFor: ['Older and newer buildings side by side', 'Short trips to the city centre', 'Busy roads at peak hours'],
  },
  naranpura: {
    side: 'Central-West', character: 'established', home: [-1.6, -2.0], density: 0.85, height: 0.6,
    summary: 'A settled residential area north of the centre, west of the river, with many housing societies.',
    lookFor: ['Mostly established societies', 'Local markets within reach', TIPS.commute],
  },
  vastrapur: {
    side: 'West', character: 'central', home: [-3.0, 0.9], density: 0.85, height: 0.75,
    summary: 'A busy western neighbourhood with apartments, shopping and a lake garden nearby.',
    lookFor: ['Apartments of different ages', 'Shops and restaurants close by', 'Traffic around commercial streets'],
  },
  bodakdev: {
    side: 'West', character: 'central', home: [-4.3, -0.5], density: 0.85, height: 0.95,
    summary: 'A western area near SG Highway, known for apartment towers, offices and restaurants.',
    lookFor: ['High-rise apartments', 'Close to SG Highway', TIPS.water],
  },
  thaltej: {
    side: 'West', character: 'growing', home: [-4.6, -2.6], density: 0.75, height: 0.9,
    summary: 'A western area along SG Highway with newer apartment towers and bungalow pockets.',
    lookFor: ['Mix of towers and bungalows', 'Highway connectivity', TIPS.commute],
  },
  'sg-highway': {
    side: 'West', character: 'growing', home: [-4.4, 1.8], density: 0.75, height: 1,
    summary: 'The corridor along Sarkhej–Gandhinagar Highway, lined with offices, malls and newer residential towers.',
    lookFor: ['Newer towers and offices', 'Fast road links north and south', 'Noise near the main road'],
  },
  satellite: {
    side: 'West', character: 'established', home: [-2.8, 3.2], density: 0.85, height: 0.7,
    summary: 'A well-known western neighbourhood with established societies, apartments and shopping streets.',
    lookFor: ['Established housing societies', 'Shops and schools nearby', TIPS.visit],
  },
  'prahlad-nagar': {
    side: 'West', character: 'central', home: [-4.6, 4.4], density: 0.8, height: 0.95,
    summary: 'A planned western area close to SG Highway, with apartment towers, offices and a garden.',
    lookFor: ['Apartment towers and offices', 'Wider internal roads', TIPS.water],
  },
  ambli: {
    side: 'West', character: 'suburban', home: [-6.6, 0.4], density: 0.55, height: 0.75,
    summary: 'A western area beyond SG Highway with bungalows, farmhouses and newer premium towers.',
    lookFor: ['Bungalows and low-density projects', 'Quieter streets', TIPS.commute],
  },
  bopal: {
    side: 'West', character: 'suburban', home: [-6.4, 2.8], density: 0.65, height: 0.65,
    summary: 'A western suburb that has grown into a self-contained residential area with its own shops, schools and cafés.',
    lookFor: ['Gated communities and bungalows', 'Wider roads in newer parts', 'Longer trips to the east of the city'],
  },
  'south-bopal': {
    side: 'West', character: 'growing', home: [-6.4, 5.4], density: 0.65, height: 0.7,
    summary: 'The southern part of Bopal, with many newer apartment and bungalow projects.',
    lookFor: [TIPS.newer, 'Schools and shops in the area', TIPS.amenities],
  },
  shela: {
    side: 'South-West', character: 'growing', home: [-8.0, 3.8], density: 0.55, height: 0.8,
    summary: 'A fast-growing area on the south-western edge, beyond Bopal, with many newer projects.',
    lookFor: [TIPS.newer, 'Longer trips to the city centre', TIPS.amenities],
  },
  'science-city': {
    side: 'North-West', character: 'growing', home: [-6.4, -3.6], density: 0.7, height: 1,
    summary: 'A newer residential belt in the north-west, named after the science park nearby, with many recent high-rise projects.',
    lookFor: ['Newer apartment towers', 'Access to SG Highway', TIPS.amenities],
  },
  sola: {
    side: 'North-West', character: 'growing', home: [-4.0, -4.6], density: 0.7, height: 0.8,
    summary: 'A north-western area near SG Highway with apartments, colleges and offices.',
    lookFor: ['Apartments of different ages', 'Highway connectivity', TIPS.commute],
  },
  ghatlodia: {
    side: 'North-West', character: 'established', home: [-2.4, -4.4], density: 0.85, height: 0.55,
    summary: 'A residential area in the north-west with many housing societies and local markets.',
    lookFor: ['Established societies', 'Local markets nearby', TIPS.visit],
  },
  chandlodiya: {
    side: 'North-West', character: 'established', home: [-1.6, -4.6], density: 0.75, height: 0.5,
    summary: 'A residential neighbourhood in the north-west with a mix of older societies and newer apartments.',
    lookFor: ['Range of home sizes', 'Local markets nearby', 'Check road access on your route'],
  },
  gota: {
    side: 'North-West', character: 'growing', home: [-3.4, -6.4], density: 0.6, height: 0.75,
    summary: 'A fast-developing area on the north-western edge, popular with families looking at newer apartments.',
    lookFor: ['Mix of towers and open plots', 'Highway connectivity', 'Check distance to schools and markets'],
  },
  chandkheda: {
    side: 'North', character: 'growing', home: [-0.6, -7.4], density: 0.65, height: 0.7,
    summary: 'A growing residential area in the north, towards Gandhinagar, with many newer apartments.',
    lookFor: [TIPS.newer, 'Road links towards Gandhinagar', TIPS.amenities],
  },
  motera: {
    side: 'North', character: 'growing', home: [2.6, -7.2], density: 0.6, height: 0.7,
    summary: 'A northern area near the river, with newer residential projects and the large stadium nearby.',
    lookFor: [TIPS.newer, 'Event-day traffic near the stadium', TIPS.commute],
  },
  sabarmati: {
    side: 'North', character: 'established', home: [3.0, -4.6], density: 0.75, height: 0.55,
    summary: 'A long-established area on the east bank in the north of the city.',
    lookFor: ['Older and newer homes', 'Railway and road links', TIPS.visit],
  },
  naroda: {
    side: 'North-East', character: 'industrial', home: [5.6, -4.8], density: 0.75, height: 0.5,
    summary: 'A north-eastern area with industrial estates and residential pockets around them.',
    lookFor: ['Homes close to industrial jobs', 'Budget-conscious options', 'Traffic from goods vehicles'],
  },
  nikol: {
    side: 'East', character: 'growing', home: [6.6, -1.2], density: 0.7, height: 0.6,
    summary: 'A growing eastern area with many newer apartment projects near the Ring Road.',
    lookFor: ['Newer mid-rise apartments', 'Ring Road access', TIPS.amenities],
  },
  odhav: {
    side: 'East', character: 'industrial', home: [4.6, -1.4], density: 0.8, height: 0.4,
    summary: 'An eastern area known for its industrial estates, with residential pockets for people working nearby.',
    lookFor: ['Homes close to industrial jobs', 'Budget-conscious options', 'Traffic from goods vehicles'],
  },
  vastral: {
    side: 'East', character: 'growing', home: [4.6, 2.6], density: 0.65, height: 0.6,
    summary: 'A growing residential area in the east near the Ring Road, with many newer apartment projects.',
    lookFor: ['Newer mid-rise apartments', 'Ring Road access', 'Neighbourhood amenities still filling in'],
  },
  maninagar: {
    side: 'South-East', character: 'established', home: [5.6, 7.0], density: 0.85, height: 0.55,
    summary: 'A long-established south-eastern neighbourhood near Kankaria Lake, with busy markets.',
    lookFor: ['Established societies and apartments', 'Markets and railway station nearby', TIPS.visit],
  },
  isanpur: {
    side: 'South', character: 'established', home: [2.4, 7.8], density: 0.8, height: 0.45,
    summary: 'A residential area in the south of the city with societies and local markets.',
    lookFor: ['Range of home sizes', 'Local markets nearby', TIPS.commute],
  },
  paldi: {
    side: 'Central-West', character: 'established', home: [-1.2, 3.0], density: 0.85, height: 0.6,
    summary: 'An established area just west of the river, close to the city centre.',
    lookFor: ['Older and newer buildings', 'Short trips to the centre', TIPS.visit],
  },
  vasna: {
    side: 'South-West', character: 'established', home: [-1.4, 5.8], density: 0.8, height: 0.5,
    summary: 'A residential area in the south-west, west of the river, with many housing societies.',
    lookFor: ['Established societies', 'Local markets nearby', TIPS.commute],
  },
  juhapura: {
    side: 'South-West', character: 'established', home: [-3.4, 6.8], density: 0.85, height: 0.45,
    summary: 'A large residential area in the south-west of the city.',
    lookFor: ['Range of home sizes', 'Local markets nearby', TIPS.visit],
  },
  sarkhej: {
    side: 'South-West', character: 'growing', home: [-5.8, 7.6], density: 0.6, height: 0.55,
    summary: 'A south-western area at the southern end of SG Highway, with newer projects and older village pockets.',
    lookFor: [TIPS.newer, 'Highway connectivity', TIPS.amenities],
  },
};

const NEUTRAL: Omit<Site, 'home'> = {
  side: 'Central',
  character: 'established',
  density: 0.7,
  height: 0.6,
  summary: '',
  lookFor: [TIPS.visit, TIPS.commute, TIPS.water],
};

export const CHARACTER_LABEL: Record<ZoneCharacter, string> = {
  established: 'Established neighbourhood',
  growing: 'Growing area',
  suburban: 'Suburban',
  central: 'Central',
  industrial: 'Industrial and residential',
};

/** Most zones the board can hold; extra localities (fewest listings) are left out. */
export const MAX_ZONES = 14;

const ZONE_GAP = ZONE_RADIUS * 2 + 0.2;
const LIMIT = BOARD_HALF - ZONE_RADIUS - 0.3;

/** True if a zone centred here stays on the board, out of the river and off the landmarks. */
function siteIsClear(x: number, z: number, placed: [number, number][]): boolean {
  if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return false;
  // Zone buildings stand within ZONE_RADIUS - 0.22 of the centre: keep them off river and promenade.
  if (riverClearance(x, z) < ZONE_RADIUS - 0.15) return false;
  for (const [px, pz] of placed) if (Math.hypot(x - px, z - pz) < ZONE_GAP) return false;
  if (onLandmark(x, z, ZONE_RADIUS * 0.5)) return false;
  if (nearCompactLandmark(x, z, ZONE_RADIUS + 0.05)) return false;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    if (onLandmark(x + Math.cos(a) * ZONE_RADIUS, z + Math.sin(a) * ZONE_RADIUS, 0.05)) return false;
  }
  return true;
}

/** Nearest clear spot to `home`, searching outwards in rings; null if the board is full. */
function nearestClear(home: [number, number], placed: [number, number][]): [number, number] | null {
  for (let r = 0; r <= 8; r += 0.3) {
    const steps = r === 0 ? 1 : Math.max(8, Math.round(r * 10));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const x = Math.round((home[0] + Math.cos(a) * r) * 100) / 100;
      const z = Math.round((home[1] + Math.sin(a) * r) * 100) / 100;
      if (siteIsClear(x, z, placed)) return [x, z];
    }
  }
  return null;
}

/** A stable spot for a locality we have no position for: a point on a ring, from its slug. */
function fallbackHome(slug: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) h = Math.imul(h ^ slug.charCodeAt(i), 16777619);
  const a = ((h >>> 0) % 360) * (Math.PI / 180);
  return [Math.cos(a) * 5.5, Math.sin(a) * 5.5];
}

const countOf = (l: LocalityLike) => Math.max(0, Number(l.listing_count ?? l.properties_count ?? 0) || 0);

/**
 * Zones for the localities that have published listings, most listings first. Deterministic: the
 * same localities always give the same city. Each zone sits near its area's rough position and is
 * moved to the nearest clear spot if it would overlap another zone, the river or a landmark.
 */
export function zonesFromLocalities(localities: readonly LocalityLike[] | null | undefined): QuestZone[] {
  const withHomes = (localities ?? [])
    .filter((l) => l && typeof l.slug === 'string' && l.slug && countOf(l) > 0)
    .filter((l, i, all) => all.findIndex((o) => o.slug === l.slug) === i)
    .sort((a, b) => countOf(b) - countOf(a) || Number(!SITES[a.slug]) - Number(!SITES[b.slug]) || a.name.localeCompare(b.name));

  const zones: QuestZone[] = [];
  const placed: [number, number][] = [];
  for (const locality of withHomes) {
    if (zones.length >= MAX_ZONES) break;
    const site = SITES[locality.slug];
    const position = nearestClear(site?.home ?? fallbackHome(locality.slug), placed);
    if (!position) continue;
    placed.push(position);
    const info = site ?? NEUTRAL;
    zones.push({
      id: locality.slug,
      name: locality.name,
      side: info.side,
      character: info.character,
      summary: info.summary || `A part of Ahmedabad where homes are currently listed with AAPNU HOMES.`,
      lookFor: info.lookFor,
      position,
      density: info.density,
      height: info.height,
      localitySlug: locality.slug,
      listingCount: countOf(locality),
      centre: locality.centre ?? null,
    });
  }
  return zones;
}

export function zoneById(zones: readonly QuestZone[], id: string | null | undefined): QuestZone | undefined {
  return id ? zones.find((zone) => zone.id === id) : undefined;
}

/** True for a known area, for tests and tools. */
export function hasSite(slug: string): boolean {
  return slug in SITES;
}
