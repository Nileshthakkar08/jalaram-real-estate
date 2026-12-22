export type GameId = 'dream-home-designer' | 'ahmedabad-treasure-hunt' | 'property-detective' | 'budget-master' | 'home-challenge';

export type QuestGame = {
  id: GameId;
  title: string;
  pitch: string;
  minutes: number;
  achievement: string;
  /** Which kind of skill the game builds, shown as a small tag. */
  skill: 'Design' | 'Localities' | 'Inspection' | 'Budget' | 'Speed';
};

export const GAMES: QuestGame[] = [
  {
    id: 'dream-home-designer',
    title: 'Build Your Dream Home',
    pitch: 'Pick walls, floors, furniture and light for a room, and see it come together in 3D.',
    minutes: 4,
    achievement: 'Dream Home Designer',
    skill: 'Design',
  },
  {
    id: 'ahmedabad-treasure-hunt',
    title: 'Ahmedabad Treasure Hunt',
    pitch: 'Follow clues across the city and find the area that fits each family’s brief.',
    minutes: 5,
    achievement: 'Locality Explorer',
    skill: 'Localities',
  },
  {
    id: 'property-detective',
    title: 'Property Detective',
    pitch: 'Walk through a flat, spot what to check before you buy, and keep the checklist.',
    minutes: 6,
    achievement: 'Smart Property Buyer',
    skill: 'Inspection',
  },
  {
    id: 'budget-master',
    title: 'Budget Master',
    pitch: 'See where the money goes when you buy a home, beyond the price on the listing.',
    minutes: 3,
    achievement: 'Smart Budget Planner',
    skill: 'Budget',
  },
  {
    id: 'home-challenge',
    title: '60-Second Home Challenge',
    pitch: 'Look around a sample flat against the clock and answer as many questions as you can.',
    minutes: 1,
    achievement: 'Home Explorer',
    skill: 'Speed',
  },
];

export function gamePath(id: GameId): string {
  return `/home-quest/${id}`;
}
