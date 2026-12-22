import { Calculator, Compass, Paintbrush, SearchCheck, Timer, type LucideIcon } from 'lucide-react';
import type { GameId } from '@/lib/home-quest/games';

export const GAME_ICONS: Record<GameId, LucideIcon> = {
  'dream-home-designer': Paintbrush,
  'ahmedabad-treasure-hunt': Compass,
  'property-detective': SearchCheck,
  'budget-master': Calculator,
  'home-challenge': Timer,
};
