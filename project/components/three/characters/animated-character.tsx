'use client';

/**
 * One rigged character driven by a scene timeline. Each frame the scene's `driver` says which clip
 * to play (and optionally at what time), where the character stands and which way it faces; this
 * component crossfades between clips, throttles its mixer for mid-tier characters, and holds a
 * still pose when motion is off. Props such as a ladle or a bat are attached to hand bones with
 * `held`.
 */

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { instantiateCharacter, type VariantCache } from './character';
import type { PlaceClock } from './place-clock';
import type { CharacterDriver } from './choreography';

export type { CharacterDriver, CharacterPose } from './choreography';

type Held = { rightHand?: ReactNode; leftHand?: ReactNode };

type Props = {
  gltf: GLTF;
  clips: ReadonlyMap<string, THREE.AnimationClip>;
  driver: CharacterDriver;
  clock: PlaceClock;
  /** Board units, feet to head. */
  height: number;
  variant?: number;
  variants: VariantCache;
  castShadow?: boolean;
  /** Advance the mixer every n frames (mid-tier characters use 2 or 3). */
  updateEvery?: number;
  /** Props in the hands, in board units; the hand bone's +y points along the fingers. */
  held?: Held;
};

const FADE = 0.25;

/** Puts children on a bone, undoing the bone's world scale so they can be sized in board units. */
function OnBone({ bone, children }: { bone: THREE.Bone; children: ReactNode }) {
  const holder = useMemo(() => new THREE.Group(), []);
  useEffect(() => {
    bone.updateWorldMatrix(true, false);
    const s = new THREE.Vector3();
    bone.getWorldScale(s);
    holder.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1));
    bone.add(holder);
    return () => void bone.remove(holder);
  }, [bone, holder]);
  return createPortal(children, holder);
}

export function AnimatedCharacter({ gltf, clips, driver, clock, height, variant = 0, variants, castShadow = false, updateEvery = 1, held }: Props) {
  const instance = useMemo(() => instantiateCharacter(gltf, { height, castShadow, variant, variants }), [gltf, height, castShadow, variant, variants]);
  const mixer = useMemo(() => new THREE.AnimationMixer(instance.root), [instance]);
  const current = useRef<{ name: string; action: THREE.AnimationAction } | null>(null);
  const frame = useRef(Math.floor(Math.random() * 3));
  const pending = useRef(0);
  const posed = useRef(false);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(instance.root);
      // Each clone has its own skeleton, and three.js gives every skeleton a bone texture on the
      // GPU: free it, or each visit to a place would leave them behind.
      instance.root.traverse((object) => (object as THREE.SkinnedMesh).isSkinnedMesh && (object as THREE.SkinnedMesh).skeleton.dispose());
    },
    [mixer, instance]
  );

  useFrame((_, delta) => {
    const pose = driver(clock.t);
    const root = instance.root;
    root.position.set(pose.x ?? 0, pose.y ?? 0, pose.z ?? 0);
    root.rotation.y = pose.rotationY ?? 0;
    if (!clock.running && posed.current) return;

    const name = clips.has(pose.clip) ? pose.clip : pose.fallback && clips.has(pose.fallback) ? pose.fallback : null;
    const clip = name ? clips.get(name) : undefined;
    if (clip && name && current.current?.name !== name) {
      const action = mixer.clipAction(clip);
      action.reset().setEffectiveWeight(1).play();
      if (current.current && clock.running) action.crossFadeFrom(current.current.action, FADE, false);
      else if (current.current) current.current.action.stop();
      current.current = { name, action };
    }
    const active = current.current?.action;
    if (active) {
      if (pose.time !== undefined) {
        // Driven by the timeline: hold the clip at the scene's time.
        active.timeScale = 0;
        active.time = ((pose.time % active.getClip().duration) + active.getClip().duration) % active.getClip().duration;
      } else {
        active.timeScale = pose.timeScale ?? 1;
      }
    }
    pending.current += delta;
    frame.current++;
    if (!clock.running) {
      mixer.update(0);
      posed.current = true;
      pending.current = 0;
      return;
    }
    posed.current = false;
    if (frame.current % updateEvery !== 0) return;
    // A long gap (tab in the background) must not fast-forward fades.
    mixer.update(Math.min(pending.current, 0.1));
    pending.current = 0;
  });

  const { rightHand, leftHand } = instance.bones;
  return (
    <primitive object={instance.root}>
      {held?.rightHand && rightHand && <OnBone bone={rightHand}>{held.rightHand}</OnBone>}
      {held?.leftHand && leftHand && <OnBone bone={leftHand}>{held.leftHand}</OnBone>}
    </primitive>
  );
}
