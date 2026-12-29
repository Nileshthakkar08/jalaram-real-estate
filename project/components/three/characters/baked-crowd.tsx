'use client';

/**
 * The far tier: hundreds of people as one instanced mesh per body variant. Each body is a pose
 * baked from a real character and clip (see `bakePose`); a vertex shader adds the motion (a bounce
 * and sway that grows with the crowd's excitement), each person with their own phase and pace.
 * No skeletons, no mixers, one draw call per variant and material.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bakePose } from './character';
import { seeded } from '../city/shared';

export type CrowdPlacement = { x: number; y: number; z: number; rotationY: number };

type Props = {
  gltf: GLTF;
  clip?: THREE.AnimationClip;
  /** Seconds into `clip` to bake. */
  clipTime?: number;
  height: number;
  placements: readonly CrowdPlacement[];
  seed: number;
  running: boolean;
  /** 0 calm … 1 on their feet; read every frame. */
  excitement?: () => number;
  /** Slight per-person tints so a section of one variant does not look cloned. */
  tints?: readonly string[];
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function crowdMaterial(source: THREE.Material, uniforms: Record<string, THREE.IUniform>, height: number) {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uExcite = uniforms.uExcite;
    shader.uniforms.uHeight = { value: height };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aPhase;\nattribute float aPace;\nuniform float uTime;\nuniform float uExcite;\nuniform float uHeight;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float crowdH = clamp(position.y / uHeight, 0.0, 1.0);
        float crowdBeat = sin(uTime * aPace + aPhase);
        // Upper body sways more than the feet; a lively crowd also bounces.
        transformed.x += uHeight * (0.012 + 0.02 * uExcite) * crowdBeat * crowdH * crowdH;
        transformed.y += uHeight * 0.05 * uExcite * max(crowdBeat, 0.0) * crowdH;`
      );
  };
  material.customProgramCacheKey = () => 'baked-crowd-v1';
  return material;
}

export function BakedCrowd({ gltf, clip, clipTime = 0, height, placements, seed, running, excitement, tints }: Props) {
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uExcite: { value: 0 } }), []);
  const baked = useMemo(() => {
    const pose = bakePose(gltf, clip, clipTime, height);
    const rand = seeded(seed);
    const phase = new Float32Array(placements.length);
    const pace = new Float32Array(placements.length);
    for (let i = 0; i < placements.length; i++) {
      phase[i] = rand() * Math.PI * 2;
      pace[i] = 3.5 + rand() * 2.5;
    }
    pose.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    pose.geometry.setAttribute('aPace', new THREE.InstancedBufferAttribute(pace, 1));
    return { geometry: pose.geometry, materials: pose.materials.map((m) => crowdMaterial(m, uniforms, height)) };
  }, [gltf, clip, clipTime, height, placements.length, seed, uniforms]);
  useEffect(
    () => () => {
      baked.geometry.dispose();
      baked.materials.forEach((m) => m.dispose());
    },
    [baked]
  );

  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const rand = seeded(seed + 1);
    const color = new THREE.Color();
    placements.forEach((p, i) => {
      mesh.setMatrixAt(i, tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ.setFromAxisAngle(UP, p.rotationY), ONE));
      if (tints?.length) mesh.setColorAt(i, color.set(tints[Math.floor(rand() * tints.length)]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements, seed, tints, baked]);

  useFrame((_, delta) => {
    if (!running) return;
    uniforms.uTime.value += Math.min(delta, 0.1);
    const target = excitement ? excitement() : 0;
    uniforms.uExcite.value += (target - uniforms.uExcite.value) * Math.min(1, delta * 4);
  });

  if (placements.length === 0) return null;
  return <instancedMesh key={baked.geometry.uuid} ref={ref} args={[baked.geometry, baked.materials, placements.length]} />;
}
