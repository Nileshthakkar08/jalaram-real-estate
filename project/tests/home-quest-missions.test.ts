import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, parseProgress, withBadgesSeen, withBudgetFound, withChecklistDone, withDreamFound, withGameCompleted, withOpened, withZoneVisited } from '@/lib/home-quest/progress';
import { badgeStates, missionStates, newlyUnlocked } from '@/lib/home-quest/missions';

describe('missions and badges', () => {
  it('starts with nothing done', () => {
    expect(missionStates(EMPTY_PROGRESS).every((m) => !m.done && m.current === 0)).toBe(true);
    expect(badgeStates(EMPTY_PROGRESS).every((b) => !b.unlocked)).toBe(true);
  });

  it('completes missions from real exploring and unlocks their badges once', () => {
    let p = EMPTY_PROGRESS;
    for (const z of ['gota', 'shela', 'bodakdev']) p = withZoneVisited(p, z);
    for (const id of [4, 5, 5, 6]) p = withOpened(p, id);
    p = withBudgetFound(p, [4, 5, 6]);
    p = withDreamFound(p);
    p = withChecklistDone(p, 4);
    const missions = Object.fromEntries(missionStates(p).map((m) => [m.mission.id, m.done]));
    expect(missions).toEqual({ 'locality-explorer': true, 'budget-master': true, 'dream-home-hunter': true, 'property-explorer': true, 'smart-buyer': true });
    const fresh = newlyUnlocked(p).map((b) => b.id);
    expect(fresh).toEqual(['city-explorer', 'locality-explorer', 'budget-master', 'home-hunter', 'smart-buyer', 'property-detective']);
    expect(newlyUnlocked(withBadgesSeen(p, fresh))).toEqual([]);
  });

  it('lets finished games unlock their badges', () => {
    const p = withGameCompleted(EMPTY_PROGRESS, 'dream-home-designer', null);
    expect(badgeStates(p).find((b) => b.badge.id === 'dream-home-designer')?.unlocked).toBe(true);
  });

  it('stores and reloads progress safely', () => {
    const p = withChecklistDone(withOpened(EMPTY_PROGRESS, 9), 9);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
    expect(parseProgress(JSON.stringify({ opened: [-1, 'x', 3], badgesSeen: ['ok', 7] }))).toMatchObject({ opened: [3], badgesSeen: ['ok'] });
  });
});
