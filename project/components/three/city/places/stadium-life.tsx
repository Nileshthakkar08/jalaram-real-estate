'use client';

/**
 * Narendra Modi Stadium brought to life while the visitor looks at it: a generic demonstration
 * match, the crowd, a demo scoreboard, floodlight glow and boundary celebrations. Loaded on demand
 * (its own chunk) and only when the server has the character files; otherwise the stadium is
 * unchanged.
 */

import { useEffect, useMemo } from 'react';
import { CAST_BUDGETS } from '@/components/three/characters/lod';
import { usePlaceClock } from '@/components/three/characters/place-clock';
import { usePlaceAssets } from '@/components/three/characters/use-place-assets';
import { STADIUM } from '../shared';
import { placeCast, type LifeProps } from './cast';
import { Ball, FloodlightGlow, Scoreboard, Stumps } from './stadium/field-props';
import { Match } from './stadium/match';
import { Celebration, Spectators } from './stadium/spectators';

export default function StadiumLife({ manifest, running, quality, onShown }: LifeProps) {
  const cast = useMemo(() => placeCast(manifest, 'motera-stadium'), [manifest]);
  const characters = useMemo(() => [...cast.players, ...cast.spectators], [cast]);
  const assets = usePlaceAssets(manifest, characters, cast.packs);
  const clock = usePlaceClock(running);
  const budget = CAST_BUDGETS[quality];

  useEffect(() => {
    onShown({ place: 'motera-stadium', vendors: false, visitors: false });
    return () => onShown(null);
  }, [onShown]);

  const players = cast.players.length > 0;
  return (
    <group position={[STADIUM.x, 0, STADIUM.z]}>
      <FloodlightGlow />
      {players && (
        <>
          <Scoreboard clock={clock} />
          <Stumps />
          <Ball clock={clock} />
          <Match assets={assets} clock={clock} budget={budget} />
        </>
      )}
      {cast.spectators.length > 0 && (
        <>
          <Spectators assets={assets} clock={clock} budget={budget} matchOn={players} />
          <Celebration clock={clock} running={running && players} lowPower={quality === 'low'} />
        </>
      )}
    </group>
  );
}
