'use client';

import { Building2, Lock } from 'lucide-react';
import { GAMES } from '@/lib/home-quest/games';
import { GAME_ICONS } from './game-icons';
import { questLevel, questPercent, visitedZoneCount } from '@/lib/home-quest/progress';
import { useQuestProgress } from '@/lib/home-quest/use-progress';
import type { ZoneId } from '@/lib/home-quest/zones';

/** `zoneIds`: the city's current zones (localities that have listings). */
export function QuestProgressPanel({ zoneIds = [] }: { zoneIds?: ZoneId[] }) {
  const { progress, ready } = useQuestProgress();
  const percent = questPercent(progress, zoneIds);
  const visited = visitedZoneCount(progress, zoneIds);
  const { level, title } = questLevel(progress);

  return (
    <section className="hq-progress" aria-labelledby="hq-progress-title">
      <div className="hq-progress-head">
        <div>
          <p className="hq-eyebrow">Your quest</p>
          <h2 id="hq-progress-title">Level {level} · {title}</h2>
        </div>
        <div className="hq-progress-ring" style={{ ['--p' as string]: ready ? percent : 0 }} aria-label={`${percent}% complete`} role="img">
          <span>{ready ? percent : 0}%</span>
        </div>
      </div>
      <div className="hq-progress-bar" aria-hidden="true"><span style={{ width: `${ready ? percent : 0}%` }} /></div>
      <ul className="hq-achievements">
        <li data-earned={zoneIds.length > 0 && visited === zoneIds.length}>
          <Building2 aria-hidden="true" />
          <span>
            <strong>City Explorer</strong>
            <small>{visited}/{zoneIds.length} zones</small>
          </span>
        </li>
        {GAMES.map((game) => {
          const earned = Boolean(progress.completed[game.id]);
          const Icon = earned ? GAME_ICONS[game.id] : Lock;
          return (
            <li key={game.id} data-earned={earned}>
              <Icon aria-hidden="true" />
              <span>
                <strong>{game.achievement}</strong>
                <small>{earned ? 'Earned' : game.title}</small>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="hq-progress-note">Progress is saved only in this browser. No sign-up needed.</p>
    </section>
  );
}
