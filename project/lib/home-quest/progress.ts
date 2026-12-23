/**
 * Guest progress for Home Quest, kept only in this browser (localStorage).
 * Nothing personal is stored: just which games were finished, best scores and zones visited.
 * No account is needed and nothing is sent to the server.
 */

import { GAMES, type GameId } from './games';
import type { ZoneId } from './zones';

/** Zone ids are locality slugs. */
const ZONE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const PROGRESS_KEY = 'aapnu.homeQuest.v1';

export type QuestProgress = {
  completed: Partial<Record<GameId, { at: string; best: number | null }>>;
  zonesVisited: ZoneId[];
  /** Listing ids whose details the visitor opened in the city (public ids only). */
  opened: number[];
  /** Listing ids found within a budget the visitor set. */
  budgetFound: number[];
  /** A 2 or 3 BHK matching the visitor's chosen preference was opened. */
  dreamFound: boolean;
  /** Listing ids whose inspection checklist the visitor completed. */
  checklists: number[];
  /** Badges already celebrated, so each unlock is announced once. */
  badgesSeen: string[];
};

export const EMPTY_PROGRESS: QuestProgress = { completed: {}, zonesVisited: [], opened: [], budgetFound: [], dreamFound: false, checklists: [], badgesSeen: [] };

/** Keeps stored lists small and well-formed. */
const ids = (value: unknown, max = 60): number[] =>
  Array.isArray(value) ? Array.from(new Set(value.filter((v): v is number => Number.isInteger(v) && v > 0))).slice(-max) : [];
const words = (value: unknown): string[] =>
  Array.isArray(value) ? Array.from(new Set(value.filter((v): v is string => typeof v === 'string' && ZONE_ID.test(v)))).slice(0, 40) : [];

export function parseProgress(raw: string | null): QuestProgress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const value = JSON.parse(raw) as Partial<QuestProgress>;
    const gameIds = new Set<string>(GAMES.map((game) => game.id));
    const completed: QuestProgress['completed'] = {};
    for (const [id, entry] of Object.entries(value.completed ?? {})) {
      if (gameIds.has(id) && entry && typeof entry.at === 'string') {
        completed[id as GameId] = { at: entry.at, best: typeof entry.best === 'number' ? entry.best : null };
      }
    }
    const zonesVisited = Array.isArray(value.zonesVisited)
      ? Array.from(new Set(value.zonesVisited.filter((id): id is ZoneId => typeof id === 'string' && ZONE_ID.test(id))))
      : [];
    return {
      completed,
      zonesVisited,
      opened: ids(value.opened),
      budgetFound: ids(value.budgetFound),
      dreamFound: value.dreamFound === true,
      checklists: ids(value.checklists),
      badgesSeen: words(value.badgesSeen),
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function withZoneVisited(progress: QuestProgress, zone: ZoneId): QuestProgress {
  if (progress.zonesVisited.includes(zone)) return progress;
  return { ...progress, zonesVisited: [...progress.zonesVisited, zone] };
}

const addIds = (list: number[], more: number[]) => Array.from(new Set([...list, ...more])).slice(-60);

export function withOpened(progress: QuestProgress, id: number): QuestProgress {
  return progress.opened.includes(id) ? progress : { ...progress, opened: addIds(progress.opened, [id]) };
}

export function withBudgetFound(progress: QuestProgress, found: number[]): QuestProgress {
  const next = addIds(progress.budgetFound, found);
  return next.length === progress.budgetFound.length ? progress : { ...progress, budgetFound: next };
}

export function withDreamFound(progress: QuestProgress): QuestProgress {
  return progress.dreamFound ? progress : { ...progress, dreamFound: true };
}

export function withChecklistDone(progress: QuestProgress, id: number): QuestProgress {
  return progress.checklists.includes(id) ? progress : { ...progress, checklists: addIds(progress.checklists, [id]) };
}

export function withBadgesSeen(progress: QuestProgress, badges: string[]): QuestProgress {
  const next = Array.from(new Set([...progress.badgesSeen, ...badges]));
  return next.length === progress.badgesSeen.length ? progress : { ...progress, badgesSeen: next };
}

export function withGameCompleted(progress: QuestProgress, game: GameId, score: number | null, now = new Date()): QuestProgress {
  const previous = progress.completed[game];
  const best = score === null ? previous?.best ?? null : Math.max(score, previous?.best ?? -Infinity);
  return { ...progress, completed: { ...progress.completed, [game]: { at: now.toISOString(), best } } };
}

/** Zones from `zoneIds` (the city's current zones) that this visitor has explored. */
export function visitedZoneCount(progress: QuestProgress, zoneIds: readonly ZoneId[]): number {
  return zoneIds.filter((id) => progress.zonesVisited.includes(id)).length;
}

/** 0–100: five games plus visiting every current zone, weighted equally per game and the zones as one more step. */
export function questPercent(progress: QuestProgress, zoneIds: readonly ZoneId[] = []): number {
  const steps = GAMES.length + 1;
  const zonesDone = zoneIds.length ? visitedZoneCount(progress, zoneIds) / zoneIds.length : 0;
  const done = Object.keys(progress.completed).length + zonesDone;
  return Math.round((done / steps) * 100);
}

export function questLevel(progress: QuestProgress): { level: number; title: string } {
  const games = Object.keys(progress.completed).length;
  if (games >= 5) return { level: 4, title: 'Home Quest Champion' };
  if (games >= 3) return { level: 3, title: 'Confident Buyer' };
  if (games >= 1 || progress.zonesVisited.length >= 3) return { level: 2, title: 'Explorer' };
  return { level: 1, title: 'Newcomer' };
}
