/**
 * Sample apartment plan (illustrative, not a listed property). 1 unit = 1 metre, floor at y = 0.
 * Footprint x ∈ [-6, 6], z ∈ [-5, 5] (north = -z), with a balcony north of the living room.
 */

export const CEILING = 2.9;
export const WALL = 0.16; // full interior wall thickness (each room builds half)
export const EYE = 1.55;

export type RoomId = 'living' | 'kitchen' | 'bedroom' | 'bathroom' | 'balcony' | 'foyer' | 'corridor';

export type Rect = { x0: number; x1: number; z0: number; z1: number };

export type RoomDef = {
  id: RoomId;
  label: string;
  rect: Rect;
  /** Which floor finish this room starts with. */
  floor: FloorId;
  /** Customisable: listed in the room switcher with a camera station. */
  tour: boolean;
  outdoor?: boolean;
  features: string[];
};

export type Opening = {
  /** The wall line: either a constant x (running along z) or a constant z (running along x). */
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  bottom: number;
  top: number;
  kind: 'open' | 'door' | 'window' | 'slider' | 'entrance';
};

export const ROOMS: RoomDef[] = [
  {
    id: 'living',
    label: 'Living & dining',
    rect: { x0: -6, x1: 1, z0: -5, z1: 0.5 },
    floor: 'marble',
    tour: true,
    features: ['West-facing window for evening light', 'Sliding glass door to the balcony', 'Open to the kitchen'],
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    rect: { x0: 1, x1: 6, z0: -5, z1: -1.5 },
    floor: 'marble',
    tour: true,
    features: ['L-shaped modular counter', 'Hob with chimney over it', 'Window over the sink'],
  },
  {
    id: 'bedroom',
    label: 'Master bedroom',
    rect: { x0: -6, x1: 1, z0: 0.5, z1: 5 },
    floor: 'laminate',
    tour: true,
    features: ['Space for a queen bed and wardrobe', 'Ceiling fan and warm lighting', 'Large window with curtains'],
  },
  {
    id: 'bathroom',
    label: 'Bathroom',
    rect: { x0: 3, x1: 6, z0: -1.5, z1: 1.5 },
    floor: 'bathTiles',
    tour: true,
    features: ['Glass-partitioned shower', 'Wall-hung toilet and vanity', 'High window for ventilation'],
  },
  {
    id: 'balcony',
    label: 'Balcony',
    rect: { x0: -6, x1: -0.5, z0: -6.7, z1: -5 },
    floor: 'deck',
    tour: true,
    outdoor: true,
    features: ['Glass railing', 'Room for plants and a small table', 'City view'],
  },
  { id: 'corridor', label: 'Passage', rect: { x0: 1, x1: 3, z0: -1.5, z1: 1.5 }, floor: 'marble', tour: false, features: [] },
  { id: 'foyer', label: 'Entrance foyer', rect: { x0: 1, x1: 6, z0: 1.5, z1: 5 }, floor: 'marble', tour: false, features: [] },
];

export const OPENINGS: Opening[] = [
  // Interior
  { axis: 'x', at: 1, from: -4.3, to: -2.1, bottom: 0, top: 2.3, kind: 'open' }, // living ↔ kitchen
  { axis: 'x', at: 1, from: -1.5, to: 0.5, bottom: 0, top: CEILING, kind: 'open' }, // living ↔ passage
  { axis: 'z', at: -1.5, from: 1, to: 3, bottom: 0, top: 2.3, kind: 'open' }, // kitchen ↔ passage
  { axis: 'x', at: 3, from: -0.95, to: -0.1, bottom: 0, top: 2.1, kind: 'door' }, // passage ↔ bathroom
  { axis: 'z', at: 1.5, from: 1, to: 3, bottom: 0, top: CEILING, kind: 'open' }, // passage ↔ foyer
  { axis: 'x', at: 1, from: 2.1, to: 3.05, bottom: 0, top: 2.1, kind: 'door' }, // foyer ↔ bedroom
  // Exterior
  { axis: 'z', at: -5, from: -5.3, to: -1.2, bottom: 0, top: 2.45, kind: 'slider' }, // balcony door
  { axis: 'z', at: -5, from: 2.6, to: 4.8, bottom: 1.05, top: 2.25, kind: 'window' }, // kitchen
  { axis: 'x', at: -6, from: -4.0, to: -1.0, bottom: 0.45, top: 2.5, kind: 'window' }, // living
  { axis: 'x', at: -6, from: 1.4, to: 4.1, bottom: 0.6, top: 2.45, kind: 'window' }, // bedroom
  { axis: 'x', at: 6, from: -0.6, to: 0.6, bottom: 1.6, top: 2.2, kind: 'window' }, // bathroom
  { axis: 'z', at: 5, from: 4.3, to: 5.3, bottom: 0, top: 2.15, kind: 'entrance' },
];

/** The apartment's outer boundary, for exterior wall faces. */
export const FOOTPRINT: Rect = { x0: -6, x1: 6, z0: -5, z1: 5 };

export type FloorId = 'marble' | 'herringbone' | 'laminate' | 'tiles' | 'bathTiles' | 'deck';

export const FLOOR_OPTIONS: { id: FloorId; label: string; texture: string; tile: number; tint?: string; roughness: number }[] = [
  { id: 'marble', label: 'Italian marble', texture: 'marble_01', tile: 2.4, roughness: 0.14 },
  { id: 'herringbone', label: 'Herringbone oak', texture: 'herringbone_parquet', tile: 1.6, roughness: 0.45 },
  { id: 'laminate', label: 'Light laminate', texture: 'laminate_floor_02', tile: 2.0, roughness: 0.5 },
  { id: 'tiles', label: 'Vitrified tiles', texture: 'large_floor_tiles_02', tile: 2.4, roughness: 0.3 },
  { id: 'bathTiles', label: 'Anti-skid tiles', texture: 'large_floor_tiles_02', tile: 1.2, tint: '#d9d4cb', roughness: 0.55 },
  { id: 'deck', label: 'Outdoor deck', texture: 'wood_floor_deck', tile: 1.8, roughness: 0.7 },
];

/** Floors a visitor can pick for each room (bathroom and balcony keep practical finishes). */
export const FLOOR_CHOICES: Record<RoomId, FloorId[]> = {
  living: ['marble', 'herringbone', 'laminate', 'tiles'],
  bedroom: ['laminate', 'herringbone', 'marble', 'tiles'],
  kitchen: ['tiles', 'marble', 'laminate'],
  bathroom: ['bathTiles'],
  balcony: ['deck', 'tiles'],
  corridor: ['marble'],
  foyer: ['marble'],
};

export const WALL_PAINTS = [
  { id: 'ivory', label: 'Warm ivory', color: '#EEE7D9' },
  { id: 'white', label: 'Soft white', color: '#F4F2ED' },
  { id: 'sage', label: 'Sage green', color: '#B9C3AA' },
  { id: 'blush', label: 'Terracotta blush', color: '#DDB8A3' },
  { id: 'grey', label: 'Pebble grey', color: '#CDD1D2' },
  { id: 'forest', label: 'Forest green', color: '#2F4D40' },
  { id: 'sand', label: 'Sandstone', color: '#E2D0AE' },
] as const;

export type PaintId = (typeof WALL_PAINTS)[number]['id'];

export const FURNITURE_CHOICES = {
  sofa: [
    { id: 'modern', label: 'Modern 3-seater' },
    { id: 'sectional', label: 'L-shaped sectional' },
    { id: 'sofa_02', label: 'Classic leather' },
  ],
  coffeeTable: [
    { id: 'marble', label: 'Round marble' },
    { id: 'modern_coffee_table_01', label: 'Concrete & oak' },
  ],
  accentChair: [
    { id: 'mid_century_lounge_chair', label: 'Lounge chair' },
    { id: 'ottoman_01', label: 'Ottoman' },
  ],
  bed: [
    { id: 'upholstered', label: 'Upholstered bed' },
    { id: 'wooden', label: 'Wooden platform bed' },
  ],
} as const;

export type FurnitureSlot = keyof typeof FURNITURE_CHOICES;

export type ApartmentDesign = {
  paint: Record<RoomId, PaintId>;
  floor: Record<RoomId, FloorId>;
  furniture: { [K in FurnitureSlot]: (typeof FURNITURE_CHOICES)[K][number]['id'] };
  night: boolean;
};

export function defaultDesign(): ApartmentDesign {
  return {
    paint: { living: 'ivory', kitchen: 'white', bedroom: 'sage', bathroom: 'white', balcony: 'white', corridor: 'ivory', foyer: 'ivory' },
    floor: Object.fromEntries(ROOMS.map((room) => [room.id, room.floor])) as Record<RoomId, FloorId>,
    furniture: { sofa: 'modern', coffeeTable: 'marble', accentChair: 'mid_century_lounge_chair', bed: 'upholstered' },
    night: false,
  };
}

export type Station = { position: [number, number, number]; look: [number, number, number] };

/** Where the camera stands in each room, and what it looks at. */
export const STATIONS: Record<RoomId | 'overview', Station> = {
  overview: { position: [9.5, 14, 12.5], look: [-0.6, 0, -0.6] },
  living: { position: [0.3, EYE, 0.0], look: [-4.6, 0.9, -3.4] },
  kitchen: { position: [0.35, 1.62, -2.7], look: [4.4, 1.0, -4.0] },
  bedroom: { position: [0.3, EYE, 4.4], look: [-4.2, 0.8, 1.8] },
  bathroom: { position: [3.45, 1.62, 1.2], look: [5.0, 1.0, -1.1] },
  balcony: { position: [-1.6, 1.5, -5.4], look: [-3.6, 1.0, -10] },
  corridor: { position: [2, EYE, 1], look: [2, 1.2, -3] },
  foyer: { position: [4.8, EYE, 4.6], look: [-2, 1.2, -2] },
};

export function roomArea(rect: Rect): { m2: number; sqft: number; w: number; d: number } {
  const w = rect.x1 - rect.x0;
  const d = rect.z1 - rect.z0;
  const m2 = w * d;
  return { m2, sqft: Math.round(m2 * 10.764), w, d };
}

export function roomAt(x: number, z: number): RoomId | null {
  for (const room of ROOMS) {
    const r = room.rect;
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return room.id;
  }
  return null;
}
