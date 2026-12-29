/**
 * Which character models and clip packs are on the server. The list comes from
 * public/models/characters/manifest.json, written by `npm run assets:characters` after it has
 * validated each file against catalog.json. Nothing here touches three.js, so it is safe to import
 * anywhere and easy to test.
 */

import catalog from './catalog.json';

export type CharacterId =
  | 'cricket-batsman'
  | 'cricket-bowler'
  | 'cricket-keeper'
  | 'cricket-fielder-a'
  | 'cricket-fielder-b'
  | 'cricket-umpire'
  | 'vendor-dosa'
  | 'vendor-pav-bhaji'
  | 'vendor-sandwich'
  | 'food-server'
  | 'customer-a'
  | 'customer-b'
  | 'customer-c'
  | 'customer-d'
  | 'spectator-a'
  | 'spectator-b'
  | 'spectator-c'
  | 'spectator-d'
  | 'walker-a'
  | 'walker-b'
  | 'walker-c'
  | 'walker-d';

export type ClipPackId = 'cricket' | 'crowd' | 'cooking' | 'dining';

export type CharacterTier = 'hero' | 'crowd';

export type CharacterManifest = {
  version: 1;
  characters: Partial<Record<CharacterId, { file: string; hash: string; bytes: number; triangles: number; tier: CharacterTier; ktx2: boolean }>>;
  clipPacks: Partial<Record<ClipPackId, { file: string; hash: string; bytes: number; clips: string[]; ktx2: boolean }>>;
};

export const CHARACTER_CATALOG = catalog;

/** Height of a catalog model in its own units (metres), used when its bounds cannot be measured. */
export const MODEL_HEIGHT_METRES = catalog.heightMetres;

export const EMPTY_MANIFEST: CharacterManifest = { version: 1, characters: {}, clipPacks: {} };

const BASE = '/models/characters/';
const SAFE_FILE = /^(clips\/)?[a-z0-9-]+\.glb$/;
const SAFE_HASH = /^[a-f0-9]{6,40}$/;

const CHARACTER_IDS = new Set<string>(catalog.characters.map((c) => c.id));
const PACK_IDS = new Set<string>(catalog.clipPacks.map((p) => p.id));

/**
 * Keeps only well-formed entries for known ids, so a damaged or hand-edited manifest can never make
 * the browser request an unexpected path.
 */
export function sanitizeManifest(raw: unknown): CharacterManifest {
  if (!raw || typeof raw !== 'object') return EMPTY_MANIFEST;
  const value = raw as { version?: unknown; characters?: unknown; clipPacks?: unknown };
  if (value.version !== 1) return EMPTY_MANIFEST;
  const out: CharacterManifest = { version: 1, characters: {}, clipPacks: {} };
  if (value.characters && typeof value.characters === 'object') {
    for (const [id, entry] of Object.entries(value.characters as Record<string, unknown>)) {
      const e = entry as Record<string, unknown> | null;
      if (!CHARACTER_IDS.has(id) || !e || typeof e.file !== 'string' || typeof e.hash !== 'string') continue;
      if (!SAFE_FILE.test(e.file) || e.file.startsWith('clips/') || !SAFE_HASH.test(e.hash)) continue;
      const tier: CharacterTier = e.tier === 'crowd' ? 'crowd' : 'hero';
      out.characters[id as CharacterId] = { file: e.file, hash: e.hash, bytes: Number(e.bytes) || 0, triangles: Number(e.triangles) || 0, tier, ktx2: e.ktx2 === true };
    }
  }
  if (value.clipPacks && typeof value.clipPacks === 'object') {
    for (const [id, entry] of Object.entries(value.clipPacks as Record<string, unknown>)) {
      const e = entry as Record<string, unknown> | null;
      if (!PACK_IDS.has(id) || !e || typeof e.file !== 'string' || typeof e.hash !== 'string') continue;
      if (!SAFE_FILE.test(e.file) || !e.file.startsWith('clips/') || !SAFE_HASH.test(e.hash)) continue;
      const clips = Array.isArray(e.clips) ? e.clips.filter((c): c is string => typeof c === 'string') : [];
      out.clipPacks[id as ClipPackId] = { file: e.file, hash: e.hash, bytes: Number(e.bytes) || 0, clips, ktx2: e.ktx2 === true };
    }
  }
  return out;
}

export function characterUrl(manifest: CharacterManifest, id: CharacterId): string | null {
  const entry = manifest.characters[id];
  return entry ? `${BASE}${entry.file}?v=${entry.hash}` : null;
}

export function clipPackUrl(manifest: CharacterManifest, id: ClipPackId): string | null {
  const entry = manifest.clipPacks[id];
  return entry ? `${BASE}${entry.file}?v=${entry.hash}` : null;
}

/** Whether any of these files has KTX2 textures (the transcoder is then set up; it is costly to start). */
export function needsKtx2(manifest: CharacterManifest, characters: readonly CharacterId[], packs: readonly ClipPackId[]): boolean {
  return characters.some((id) => manifest.characters[id]?.ktx2) || packs.some((id) => manifest.clipPacks[id]?.ktx2);
}

/** The ids from `wanted` that are on the server, in the order asked for. */
export function availableCharacters(manifest: CharacterManifest, wanted: readonly CharacterId[]): CharacterId[] {
  return wanted.filter((id) => manifest.characters[id] !== undefined);
}

export function hasClip(manifest: CharacterManifest, pack: ClipPackId, clip: string): boolean {
  return manifest.clipPacks[pack]?.clips.includes(clip) ?? false;
}

let pending: Promise<CharacterManifest> | null = null;

/** Fetches the manifest once per page; any failure means "no characters" and the city is unchanged. */
export function loadCharacterManifest(): Promise<CharacterManifest> {
  if (!pending) {
    pending = fetch(`${BASE}manifest.json`, { cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .then(sanitizeManifest)
      .catch(() => EMPTY_MANIFEST);
  }
  return pending;
}
