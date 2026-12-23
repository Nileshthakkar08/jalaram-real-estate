/**
 * Today's Home Quest: five short missions and seven badges, all earned by genuinely exploring
 * real listings (opening details, setting a budget, checking a home), never by fake engagement.
 * Pure functions over the guest progress kept in this browser.
 */

import type { QuestProgress } from './progress';

export type MissionId = 'locality-explorer' | 'budget-master' | 'dream-home-hunter' | 'property-explorer' | 'smart-buyer';

export type Mission = {
  id: MissionId;
  title: string;
  description: string;
  target: number;
  badge: BadgeId;
  current: (p: QuestProgress) => number;
};

export const MISSIONS: Mission[] = [
  {
    id: 'locality-explorer',
    title: 'Locality Explorer',
    description: 'Explore three different Ahmedabad areas in the city.',
    target: 3,
    badge: 'locality-explorer',
    current: (p) => p.zonesVisited.length,
  },
  {
    id: 'budget-master',
    title: 'Budget Master',
    description: 'Set a budget and find three homes within it.',
    target: 3,
    badge: 'budget-master',
    current: (p) => p.budgetFound.length,
  },
  {
    id: 'dream-home-hunter',
    title: 'Dream Home Hunter',
    description: 'Choose 2 or 3 BHK and open a home that matches.',
    target: 1,
    badge: 'home-hunter',
    current: (p) => (p.dreamFound ? 1 : 0),
  },
  {
    id: 'property-explorer',
    title: 'Property Explorer',
    description: 'Open the details of three listed homes.',
    target: 3,
    badge: 'property-detective',
    current: (p) => p.opened.length,
  },
  {
    id: 'smart-buyer',
    title: 'Smart Buyer',
    description: 'Open a home and tick off its inspection checklist.',
    target: 1,
    badge: 'smart-buyer',
    current: (p) => p.checklists.length,
  },
];

export type BadgeId =
  | 'city-explorer'
  | 'locality-explorer'
  | 'budget-master'
  | 'home-hunter'
  | 'smart-buyer'
  | 'dream-home-designer'
  | 'property-detective';

export type Badge = {
  id: BadgeId;
  title: string;
  description: string;
  /** How it is unlocked, in plain words. */
  condition: string;
  emoji: string;
  target: number;
  current: (p: QuestProgress) => number;
};

const missionProgress = (id: MissionId) => (p: QuestProgress) => {
  const m = MISSIONS.find((x) => x.id === id)!;
  return Math.min(m.target, m.current(p));
};

export const BADGES: Badge[] = [
  {
    id: 'city-explorer',
    title: 'City Explorer',
    description: 'You stepped into the miniature Ahmedabad.',
    condition: 'Open any area in the 3D city.',
    emoji: '🏙️',
    target: 1,
    current: (p) => Math.min(1, p.zonesVisited.length),
  },
  {
    id: 'locality-explorer',
    title: 'Locality Explorer',
    description: 'You compared neighbourhoods before choosing.',
    condition: 'Explore three different areas.',
    emoji: '🧭',
    target: 3,
    current: missionProgress('locality-explorer'),
  },
  {
    id: 'budget-master',
    title: 'Budget Master',
    description: 'You searched with a clear budget in mind.',
    condition: 'Find three homes within your budget, or finish the Budget Master game.',
    emoji: '💰',
    target: 3,
    current: (p) => (p.completed['budget-master'] ? 3 : missionProgress('budget-master')(p)),
  },
  {
    id: 'home-hunter',
    title: 'Home Hunter',
    description: 'You found a home that fits what you want.',
    condition: 'Open a 2 or 3 BHK that matches your chosen size.',
    emoji: '🏡',
    target: 1,
    current: missionProgress('dream-home-hunter'),
  },
  {
    id: 'smart-buyer',
    title: 'Smart Buyer',
    description: 'You know what to check before you buy.',
    condition: "Complete a home's inspection checklist.",
    emoji: '✅',
    target: 1,
    current: missionProgress('smart-buyer'),
  },
  {
    id: 'dream-home-designer',
    title: 'Dream Home Designer',
    description: 'You designed a room of your own.',
    condition: 'Finish the Build Your Dream Home game.',
    emoji: '🎨',
    target: 1,
    current: (p) => (p.completed['dream-home-designer'] ? 1 : 0),
  },
  {
    id: 'property-detective',
    title: 'Property Detective',
    description: 'You look closely before deciding.',
    condition: 'Open three listed homes, or finish the Property Detective game.',
    emoji: '🔍',
    target: 3,
    current: (p) => (p.completed['property-detective'] ? 3 : missionProgress('property-explorer')(p)),
  },
];

export type MissionState = { mission: Mission; current: number; done: boolean };
export type BadgeState = { badge: Badge; current: number; unlocked: boolean };

export function missionStates(p: QuestProgress): MissionState[] {
  return MISSIONS.map((mission) => {
    const current = Math.min(mission.target, mission.current(p));
    return { mission, current, done: current >= mission.target };
  });
}

export function badgeStates(p: QuestProgress): BadgeState[] {
  return BADGES.map((badge) => {
    const current = Math.min(badge.target, badge.current(p));
    return { badge, current, unlocked: current >= badge.target };
  });
}

/** Badges unlocked but not yet celebrated. */
export function newlyUnlocked(p: QuestProgress): Badge[] {
  return badgeStates(p)
    .filter((s) => s.unlocked && !p.badgesSeen.includes(s.badge.id))
    .map((s) => s.badge);
}

/** Inspection checklist for the Smart Buyer mission: general, true for any home. */
export const INSPECTION_CHECKLIST = [
  'Check water pressure and supply timings',
  'Look for damp patches or cracks on walls and ceilings',
  'Test switches, sockets and the electrical board',
  'Confirm parking, lift and maintenance arrangements',
  'Ask for the property documents to verify with a professional',
] as const;
