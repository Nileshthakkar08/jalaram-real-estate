import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, parseProgress, questLevel, questPercent, withGameCompleted, withZoneVisited } from '@/lib/home-quest/progress';

describe('home quest progress', () => {
  it('ignores bad or unknown stored data', () => {
    expect(parseProgress(null)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('{not json')).toEqual(EMPTY_PROGRESS);
    const parsed = parseProgress(JSON.stringify({
      completed: { 'budget-master': { at: '2026-01-01T00:00:00.000Z', best: 3 }, 'made-up': { at: 'x' } },
      zonesVisited: ['bopal', 'bopal', 'Not a slug!', 42],
    }));
    expect(Object.keys(parsed.completed)).toEqual(['budget-master']);
    expect(parsed.zonesVisited).toEqual(['bopal']);
  });

  it('records zones once and keeps the best score', () => {
    let p = withZoneVisited(EMPTY_PROGRESS, 'gota');
    expect(withZoneVisited(p, 'gota')).toBe(p);
    p = withGameCompleted(p, 'home-challenge', 7);
    p = withGameCompleted(p, 'home-challenge', 4);
    expect(p.completed['home-challenge']?.best).toBe(7);
  });

  it('computes percent and level', () => {
    expect(questPercent(EMPTY_PROGRESS)).toBe(0);
    expect(questLevel(EMPTY_PROGRESS).level).toBe(1);
    const p = withGameCompleted(EMPTY_PROGRESS, 'budget-master', null);
    expect(questPercent(p)).toBe(17);
    expect(questLevel(p).level).toBe(2);
    // Zones count against the city's current zones only.
    const explored = withZoneVisited(withZoneVisited(EMPTY_PROGRESS, 'gota'), 'vastral');
    expect(questPercent(explored, ['gota', 'shela'])).toBe(8);
    expect(questPercent(explored, [])).toBe(0);
  });
});
