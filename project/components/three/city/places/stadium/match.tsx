'use client';

/** The players: two batters, bowler, wicketkeeper, umpire and seven fielders, driven by timeline.ts. */

import { useMemo } from 'react';
import { AnimatedCharacter } from '@/components/three/characters/animated-character';
import { carriesOwnBat } from '@/components/three/characters/character';
import type { CharacterDriver } from '@/components/three/characters/choreography';
import { HeldProp } from '@/components/three/characters/held-props';
import type { CastBudget } from '@/components/three/characters/lod';
import type { CharacterId } from '@/components/three/characters/manifest';
import type { PlaceClock } from '@/components/three/characters/place-clock';
import type { PlaceAssets } from '@/components/three/characters/use-place-assets';
import { FIELDER_HOMES, PLAYER_HEIGHT, batterPose, bowlerPose, fielderPose, keeperPose, umpirePose } from './timeline';

type Role = { key: string; models: CharacterId[]; driver: CharacterDriver; bat?: boolean; variant: number };

/** In priority order: phones draw only the first few. */
function roster(): Role[] {
  const roles: Role[] = [
    { key: 'batter-a', models: ['cricket-batsman'], driver: (t) => batterPose('a', t), bat: true, variant: 0 },
    { key: 'bowler', models: ['cricket-bowler', 'cricket-fielder-a'], driver: bowlerPose, variant: 0 },
    { key: 'keeper', models: ['cricket-keeper'], driver: keeperPose, variant: 0 },
    { key: 'batter-b', models: ['cricket-batsman'], driver: (t) => batterPose('b', t), bat: true, variant: 1 },
  ];
  FIELDER_HOMES.forEach((_, i) => {
    const pair: CharacterId[] = i % 2 ? ['cricket-fielder-b', 'cricket-fielder-a'] : ['cricket-fielder-a', 'cricket-fielder-b'];
    roles.push({ key: `fielder-${i}`, models: pair, driver: (t) => fielderPose(i, t), variant: 0 });
  });
  roles.push({ key: 'umpire', models: ['cricket-umpire'], driver: umpirePose, variant: 0 });
  return roles;
}

export function Match({ assets, clock, budget }: { assets: PlaceAssets; clock: PlaceClock; budget: CastBudget }) {
  const cast = useMemo(() => {
    const out: (Role & { model: CharacterId })[] = [];
    for (const role of roster()) {
      const model = role.models.find((m) => assets.characters[m]);
      if (model) out.push({ ...role, model });
      if (out.length >= budget.hero) break;
    }
    return out;
  }, [assets, budget.hero]);

  return (
    <group>
      {cast.map((role, i) => (
        <AnimatedCharacter
          key={role.key}
          gltf={assets.characters[role.model]!}
          clips={assets.clips}
          driver={role.driver}
          clock={clock}
          height={PLAYER_HEIGHT}
          variant={role.variant}
          variants={assets.variants}
          castShadow={budget.heroShadows && i < 4}
          held={role.bat && !carriesOwnBat(assets.characters[role.model]!.scene) ? { rightHand: <HeldProp kind="bat" /> } : undefined}
        />
      ))}
    </group>
  );
}
