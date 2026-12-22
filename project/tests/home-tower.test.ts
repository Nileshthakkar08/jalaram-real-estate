import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOOR_CONFIG, floorInfo, floorShapes, isFloorsFile, roomLabel } from '@/components/home-tower/tower-config';

const floors = JSON.parse(readFileSync(join(__dirname, '../public/tower/floors.json'), 'utf8'));

describe('floors.json', () => {
  it('has the required structure and matches the tower photograph', () => {
    expect(isFloorsFile(floors)).toBe(true);
    expect(floors.image).toEqual([1672, 941]);
  });

  it('gives one floor per pair of consecutive lines, numbered from firstLevel at the bottom', () => {
    const shapes = floorShapes(floors);
    expect(shapes).toHaveLength(floors.lines.length - 1);
    expect(shapes[shapes.length - 1].level).toBe(floors.firstLevel);
    expect(shapes[0].level).toBe(floors.firstLevel + shapes.length - 1);
    // Top floor is drawn above the lowest one.
    expect(shapes[0].cy).toBeLessThan(shapes[shapes.length - 1].cy);
  });

  it('has an apartment type and price configured for every marked floor', () => {
    for (const shape of floorShapes(floors)) {
      expect(FLOOR_CONFIG.some((f) => f.level === shape.level)).toBe(true);
    }
  });
});

describe('floor helpers', () => {
  it('builds a closed outline from the top line and the reversed bottom line', () => {
    const [shape] = floorShapes({ image: [100, 100], firstLevel: 3, lines: [[[0, 10], [100, 10]], [[0, 20], [100, 22]]] });
    expect(shape.level).toBe(3);
    expect(shape.points).toEqual([[0, 10], [100, 10], [100, 22], [0, 20]]);
    expect(shape.height).toBe(12);
  });

  it('rejects malformed files', () => {
    expect(isFloorsFile({ image: [1, 1], firstLevel: 1, lines: [[[0, 0]]] })).toBe(false);
    expect(isFloorsFile({ lines: [] })).toBe(false);
  });

  it('labels rooms from file names and falls back for unknown floors', () => {
    expect(roomLabel({ src: '/photos/living.png' })).toBe('Living Room');
    expect(roomLabel({ src: '/photos/master_bedroom.jpg' })).toBe('Master Bedroom');
    expect(roomLabel({ src: '/photos/kitchen.png', label: 'Modular Kitchen' })).toBe('Modular Kitchen');
    expect(floorInfo(99).price).toBe('On request');
  });
});

describe('orderRoomPhotos', () => {
  it('keeps images only, drops the tower, orders living, bedroom, kitchen, dining, then others', async () => {
    const { orderRoomPhotos } = await import('../components/home-tower/tower-config');
    const out = orderRoomPhotos([
      { dir: '/photos', name: 'tower.png' },
      { dir: '/photos', name: 'dining.png' },
      { dir: '/photos', name: 'notes.txt' },
      { dir: '/photos', name: 'balcony.jpg' },
      { dir: '/photos', name: 'kitchen.png' },
      { dir: '/photos', name: 'bedroom.png' },
      { dir: '/photos', name: 'living.png' },
    ]);
    expect(out.map((r) => r.src)).toEqual([
      '/photos/living.png',
      '/photos/bedroom.png',
      '/photos/kitchen.png',
      '/photos/dining.png',
      '/photos/balcony.jpg',
    ]);
  });

  it('prefers the rooms folder when the same room is in both', async () => {
    const { orderRoomPhotos } = await import('../components/home-tower/tower-config');
    const out = orderRoomPhotos([
      { dir: '/photos/rooms', name: 'Living.webp' },
      { dir: '/photos', name: 'living.png' },
    ]);
    expect(out).toEqual([{ src: '/photos/rooms/Living.webp' }]);
  });
});
