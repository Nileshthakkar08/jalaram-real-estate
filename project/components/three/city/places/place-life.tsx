'use client';

/**
 * Mounts the character scene of the selected place, when it has one and the server has its files.
 * Each scene is its own code chunk, loaded the first time the place is opened; its models load
 * then too, and are freed when the visitor moves on.
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { CharacterBoundary } from '@/components/three/characters/character-boundary';
import { loadCharacterManifest, type CharacterManifest } from '@/components/three/characters/manifest';
import { placeCast, type LifePlace, type LifeProps } from './cast';

const StadiumLife = lazy(() => import('./stadium-life'));
const ManekChowkLife = lazy(() => import('./manek-chowk-life'));

/** The character manifest, fetched the first time `enabled` is true (null until then). */
export function useCharacterManifest(enabled: boolean): CharacterManifest | null {
  const [manifest, setManifest] = useState<CharacterManifest | null>(null);
  useEffect(() => {
    if (!enabled || manifest) return;
    let live = true;
    loadCharacterManifest().then((m) => live && setManifest(m));
    return () => {
      live = false;
    };
  }, [enabled, manifest]);
  return manifest;
}

export function PlaceLife({ place, ...props }: LifeProps & { place: LifePlace }) {
  if (!placeCast(props.manifest, place).any) return null;
  const View = place === 'motera-stadium' ? StadiumLife : ManekChowkLife;
  return (
    <CharacterBoundary key={place} name={place} onError={() => props.onShown(null)}>
      <Suspense fallback={null}>
        <View {...props} />
      </Suspense>
    </CharacterBoundary>
  );
}
