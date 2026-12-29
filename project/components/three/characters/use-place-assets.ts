'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { characterUrl, clipPackUrl, needsKtx2, type CharacterId, type CharacterManifest, type ClipPackId } from './manifest';
import { releaseGltfFiles, useGltfFiles } from './loader';
import { disposeVariants, type VariantCache } from './character';

export type PlaceAssets = {
  characters: Partial<Record<CharacterId, GLTF>>;
  clips: ReadonlyMap<string, THREE.AnimationClip>;
  variants: VariantCache;
};

/**
 * Loads the characters and clip packs one place needs (suspends until ready) and frees them
 * when the place closes. Call only with at least one file available.
 */
export function usePlaceAssets(manifest: CharacterManifest, characters: readonly CharacterId[], packs: readonly ClipPackId[]): PlaceAssets {
  const entries = useMemo(() => {
    const list: { kind: 'character' | 'pack'; id: string; url: string }[] = [];
    for (const id of characters) {
      const url = characterUrl(manifest, id);
      if (url) list.push({ kind: 'character', id, url });
    }
    for (const id of packs) {
      const url = clipPackUrl(manifest, id);
      if (url) list.push({ kind: 'pack', id, url });
    }
    return list;
  }, [manifest, characters, packs]);
  const urls = useMemo(() => entries.map((e) => e.url), [entries]);
  const gltfs = useGltfFiles(urls, needsKtx2(manifest, characters, packs));

  const assets = useMemo<PlaceAssets>(() => {
    const out: Partial<Record<CharacterId, GLTF>> = {};
    const clips = new Map<string, THREE.AnimationClip>();
    entries.forEach((entry, i) => {
      if (entry.kind === 'character') out[entry.id as CharacterId] = gltfs[i];
      else for (const clip of gltfs[i].animations) if (!clips.has(clip.name)) clips.set(clip.name, clip);
    });
    return { characters: out, clips, variants: new Map() };
  }, [entries, gltfs]);

  useEffect(
    () => () => {
      disposeVariants(assets.variants);
      releaseGltfFiles(urls, gltfs);
    },
    [assets, urls, gltfs]
  );
  return assets;
}
