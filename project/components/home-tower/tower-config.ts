/**
 * Choose Your Floor: everything that is meant to be edited lives here.
 *
 * The tower and the rooms are a concept presentation, not a listed property: every type and
 * price below is an illustrative example and is labelled as such on the page.
 */

export type FloorInfo = {
  level: number;
  type: string;
  /** Indicative price, shown as written. */
  price: string;
  available: boolean;
};

/** One entry per residential level, top first. Levels with no entry show "Details on request". */
export const FLOOR_CONFIG: FloorInfo[] = [
  { level: 25, type: '4 BHK Penthouse', price: '₹1.8 Cr', available: true },
  { level: 24, type: '4 BHK Penthouse', price: '₹1.65 Cr', available: false },
  { level: 23, type: '3 BHK Signature', price: '₹1.2 Cr', available: true },
  { level: 22, type: '3 BHK Signature', price: '₹1.15 Cr', available: true },
  { level: 21, type: '3 BHK Signature', price: '₹1.1 Cr', available: true },
  { level: 20, type: '3 BHK Premium', price: '₹92 Lakh', available: true },
  { level: 19, type: '3 BHK Premium', price: '₹88 Lakh', available: true },
  { level: 18, type: '3 BHK Premium', price: '₹85 Lakh', available: true },
  { level: 17, type: '3 BHK Premium', price: '₹82 Lakh', available: false },
  { level: 16, type: '3 BHK Premium', price: '₹80 Lakh', available: true },
  { level: 15, type: '3 BHK', price: '₹74 Lakh', available: true },
  { level: 14, type: '3 BHK', price: '₹72 Lakh', available: true },
  { level: 13, type: '3 BHK', price: '₹70 Lakh', available: true },
  { level: 12, type: '3 BHK', price: '₹68 Lakh', available: false },
  { level: 11, type: '3 BHK', price: '₹66 Lakh', available: true },
  { level: 10, type: '2 BHK Premium', price: '₹58 Lakh', available: true },
  { level: 9, type: '2 BHK Premium', price: '₹56 Lakh', available: true },
  { level: 8, type: '2 BHK', price: '₹52 Lakh', available: true },
  { level: 7, type: '2 BHK', price: '₹50 Lakh', available: false },
  { level: 6, type: '2 BHK', price: '₹49 Lakh', available: true },
  { level: 5, type: '2 BHK', price: '₹48 Lakh', available: true },
];

/** Floor shown first. */
export const DEFAULT_LEVEL = 18;

/** The tower photograph and its floor outlines (see tools/mark-floors.html to re-mark them). */
export const TOWER_IMAGE = { src: '/photos/tower1.jpg', width: 1672, height: 941 };
export const FLOORS_URL = '/tower/floors.json';

/** Interior photographs, in the order the room buttons appear. `label` defaults to the file name. */
export type RoomPhoto = { src: string; label?: string };

export const ROOMS: RoomPhoto[] = [
  { src: '/photos/living.png' },
  { src: '/photos/dining.png' },
  { src: '/photos/kitchen.png' },
  { src: '/photos/bedroom.png' },
];

const ROOM_ORDER = [/living|lounge|drawing/, /bed/, /kitchen/, /dining/];
const PHOTO_EXT = /\.(png|jpe?g|webp|avif)$/i;

/**
 * Turn the file names found in a photo folder into room photos: images only, the tower photo
 * left out, ordered Living, Bedroom, Kitchen, Dining, then anything else alphabetically.
 * A name already taken (same room, another folder or extension) is kept once, first wins.
 */
export function orderRoomPhotos(files: { dir: string; name: string }[]): RoomPhoto[] {
  const seen = new Set<string>();
  const picked: { src: string; key: string; rank: number }[] = [];
  for (const { dir, name } of files) {
    if (!PHOTO_EXT.test(name) || name.startsWith('.')) continue;
    const key = name.replace(PHOTO_EXT, '').toLowerCase();
    if (/^tower/.test(key) || seen.has(key)) continue;
    seen.add(key);
    const rank = ROOM_ORDER.findIndex((re) => re.test(key));
    picked.push({ src: `${dir.replace(/\/$/, '')}/${name}`, key, rank: rank === -1 ? ROOM_ORDER.length : rank });
  }
  picked.sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key));
  return picked.map(({ src }) => ({ src }));
}

/** "living.png" → "Living Room", "master_bedroom.jpg" → "Master Bedroom". */
export function roomLabel(room: { src: string; label?: string }): string {
  if (room.label) return room.label;
  const base = room.src.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '');
  const words = base.split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const name = words.join(' ');
  return /^(Living|Dining|Drawing|Family|Powder|Puja|Store|Utility)$/.test(name) ? `${name} Room` : name;
}

export function floorInfo(level: number): FloorInfo {
  return FLOOR_CONFIG.find((f) => f.level === level) ?? { level, type: 'Details on request', price: 'On request', available: true };
}

/* ---------- floors.json ---------- */

export type FloorsFile = { image: [number, number]; firstLevel: number; lines: [number, number][][] };

/** A floor outline: the band between two consecutive marked lines, in original image pixels. */
export type FloorShape = { level: number; points: [number, number][]; cx: number; cy: number; height: number; right: number };

/** Turns floors.json into one closed outline per level (lines are marked top-down). */
export function floorShapes(file: FloorsFile): FloorShape[] {
  const shapes: FloorShape[] = [];
  const count = file.lines.length - 1;
  for (let i = 0; i < count; i++) {
    const top = file.lines[i];
    const bottom = file.lines[i + 1];
    if (!top?.length || !bottom?.length) continue;
    const points = [...top, ...[...bottom].reverse()] as [number, number][];
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    shapes.push({
      level: file.firstLevel + (count - 1 - i),
      points,
      cx: (Math.min(...xs) + Math.max(...xs)) / 2,
      cy: (minY + maxY) / 2,
      height: maxY - minY,
      right: Math.max(...xs),
    });
  }
  return shapes;
}

export function isFloorsFile(value: unknown): value is FloorsFile {
  const v = value as FloorsFile;
  return (
    !!v &&
    Array.isArray(v.image) &&
    v.image.length === 2 &&
    typeof v.firstLevel === 'number' &&
    Array.isArray(v.lines) &&
    v.lines.length >= 2 &&
    v.lines.every((line) => Array.isArray(line) && line.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))
  );
}
