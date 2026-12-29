/**
 * Which places have character scenes, which characters and clip packs each uses, and whether the
 * server has enough of them to show anything. A place with no usable cast looks exactly as before.
 */

import type { LandmarkId } from '@/lib/home-quest/landmarks';
import { availableCharacters, type CharacterId, type CharacterManifest, type ClipPackId } from '@/components/three/characters/manifest';

export type LifePlace = 'motera-stadium' | 'manek-chowk';

export const STADIUM_PLAYERS: CharacterId[] = ['cricket-batsman', 'cricket-bowler', 'cricket-keeper', 'cricket-fielder-a', 'cricket-fielder-b', 'cricket-umpire'];
export const STADIUM_SPECTATORS: CharacterId[] = ['spectator-a', 'spectator-b', 'spectator-c', 'spectator-d'];
export const MANEK_VENDORS: CharacterId[] = ['vendor-dosa', 'vendor-pav-bhaji', 'vendor-sandwich', 'food-server'];
export const MANEK_VISITORS: CharacterId[] = ['customer-a', 'customer-b', 'customer-c', 'customer-d', 'walker-a', 'walker-b', 'walker-c', 'walker-d'];

export const PLACE_PACKS: Record<LifePlace, ClipPackId[]> = {
  'motera-stadium': ['cricket', 'crowd'],
  'manek-chowk': ['cooking', 'dining', 'crowd'],
};

export function isLifePlace(id: LandmarkId | null): id is LifePlace {
  return id === 'motera-stadium' || id === 'manek-chowk';
}

/** What a place can show with the files on the server. */
export function placeCast(manifest: CharacterManifest, id: LifePlace) {
  const packs = PLACE_PACKS[id].filter((p) => manifest.clipPacks[p] !== undefined);
  if (id === 'motera-stadium') {
    const players = manifest.clipPacks.cricket ? availableCharacters(manifest, STADIUM_PLAYERS) : [];
    const spectators = manifest.clipPacks.crowd ? availableCharacters(manifest, STADIUM_SPECTATORS) : [];
    return { packs, players, spectators, vendors: [] as CharacterId[], visitors: [] as CharacterId[], any: players.length > 0 || spectators.length > 0 };
  }
  const vendors = manifest.clipPacks.cooking ? availableCharacters(manifest, MANEK_VENDORS) : [];
  const visitors = manifest.clipPacks.dining || manifest.clipPacks.crowd ? availableCharacters(manifest, MANEK_VISITORS) : [];
  return { packs, players: [] as CharacterId[], spectators: [] as CharacterId[], vendors, visitors, any: vendors.length > 0 || visitors.length > 0 };
}

/** What the stylised figures of a place should hide while its characters are on show. */
export type CastShown = { place: LifePlace; vendors: boolean; visitors: boolean };

/** Props every place scene receives. */
export type LifeProps = {
  manifest: CharacterManifest;
  /** The city animates (false with reduced motion: characters hold a still pose). */
  running: boolean;
  quality: import('@/components/three/characters/lod').Quality;
  /** Reports what the scene shows once its characters are on screen (null when it closes). */
  onShown: (shown: CastShown | null) => void;
};
