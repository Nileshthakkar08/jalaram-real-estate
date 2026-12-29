'use client';

/**
 * Turning a loaded character file into something a scene can place: SkeletonUtils clones that
 * share geometry and materials, a scale that makes the model a given height on the board, seeded
 * clothing colour variation, and baked poses for instanced crowds.
 */

import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL_HEIGHT_METRES } from './manifest';

const heights = new WeakMap<GLTF, number>();

/** Height of the model in its own units, measured once in its rest pose. */
export function modelHeight(gltf: GLTF): number {
  let h = heights.get(gltf);
  if (h === undefined) {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const measured = box.max.y - box.min.y;
    h = Number.isFinite(measured) && measured > 0 ? measured : MODEL_HEIGHT_METRES;
    heights.set(gltf, h);
  }
  return h;
}

/** Materials whose names say they are clothing get a seeded colour variation. */
const CLOTHING = /shirt|top|kurta|kurti|kameez|saree|sari|dupatta|tshirt|t-shirt|cloth|jacket|vest|dress|fabric/i;

/**
 * Per-variant material copies, shared by every clone of the same variant. Owned by a place and
 * disposed with it (see `disposeVariants`).
 */
export type VariantCache = Map<string, THREE.Material>;

function varied(material: THREE.Material, variant: number, cache: VariantCache): THREE.Material {
  if (variant === 0 || !CLOTHING.test(material.name)) return material;
  const key = `${material.uuid}:${variant}`;
  let copy = cache.get(key);
  if (!copy) {
    copy = material.clone();
    const color = (copy as THREE.MeshStandardMaterial).color;
    if (color) {
      const hsl = { h: 0, s: 0, l: 0 };
      color.getHSL(hsl);
      // Golden-angle hue steps keep neighbouring variants clearly different but natural.
      color.setHSL((hsl.h + variant * 0.382) % 1, Math.min(0.75, hsl.s * 0.9 + 0.08), THREE.MathUtils.clamp(hsl.l + ((variant % 3) - 1) * 0.06, 0.18, 0.82));
    }
    cache.set(key, copy);
  }
  return copy;
}

export function disposeVariants(cache: VariantCache) {
  cache.forEach((material) => material.dispose());
  cache.clear();
}

/** Whether a model brings its own bat on a `BatProp` bone (the V2 cricket player does). */
export function carriesOwnBat(root: THREE.Object3D): boolean {
  return root.getObjectByName('BatProp') !== undefined;
}

export type CharacterInstance = {
  root: THREE.Group;
  /** World units per model unit. */
  scale: number;
  bones: { rightHand?: THREE.Bone; leftHand?: THREE.Bone; head?: THREE.Bone };
};

/**
 * A clone of the character, `height` board units tall, feet at the origin, facing +z. Geometry
 * and (unvaried) materials are shared with the loaded file.
 */
export function instantiateCharacter(gltf: GLTF, options: { height: number; castShadow: boolean; variant: number; variants: VariantCache }): CharacterInstance {
  const model = cloneSkinned(gltf.scene);
  const scale = options.height / modelHeight(gltf);
  const root = new THREE.Group();
  model.scale.multiplyScalar(scale);
  root.add(model);
  const bones: CharacterInstance['bones'] = {};
  model.traverse((object) => {
    if ((object as THREE.Bone).isBone) {
      if (/RightHand$/.test(object.name)) bones.rightHand = object as THREE.Bone;
      else if (/LeftHand$/.test(object.name)) bones.leftHand = object as THREE.Bone;
      else if (/Head$/.test(object.name)) bones.head = object as THREE.Bone;
    }
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = options.castShadow;
    mesh.receiveShadow = false;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((m) => varied(m, options.variant, options.variants))
      : varied(mesh.material, options.variant, options.variants);
  });
  return { root, scale, bones };
}

export type BakedPose = { geometry: THREE.BufferGeometry; materials: THREE.Material[] };

/**
 * The character frozen in one frame of `clip`, as plain (unskinned) geometry `height` units tall
 * with feet at the origin: the body of an instanced crowd. Materials are the file's own; callers
 * clone them before changing them.
 */
export function bakePose(gltf: GLTF, clip: THREE.AnimationClip | undefined, time: number, height: number): BakedPose {
  const model = cloneSkinned(gltf.scene);
  model.scale.multiplyScalar(height / modelHeight(gltf));
  // The pose must be read before the mixer stops: stopping restores the rest pose.
  const mixer = clip ? new THREE.AnimationMixer(model) : null;
  if (mixer && clip) {
    mixer.clipAction(clip).play();
    mixer.setTime(Math.min(time, clip.duration));
  }
  model.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const v = new THREE.Vector3();
  model.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const source = mesh.geometry;
    const position = source.getAttribute('position');
    if (!position) return;
    const baked = new THREE.BufferGeometry();
    const out = new Float32Array(position.count * 3);
    const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
    if (skinned) skinned.skeleton.update();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      if (skinned) skinned.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      out[i * 3] = v.x;
      out[i * 3 + 1] = v.y;
      out[i * 3 + 2] = v.z;
    }
    baked.setAttribute('position', new THREE.BufferAttribute(out, 3));
    const uv = source.getAttribute('uv');
    baked.setAttribute('uv', uv ? new THREE.BufferAttribute(Float32Array.from({ length: uv.count * 2 }, (_, k) => (k % 2 ? uv.getY(k >> 1) : uv.getX(k >> 1))), 2) : new THREE.BufferAttribute(new Float32Array(position.count * 2), 2));
    if (source.index) baked.setIndex(Array.from({ length: source.index.count }, (_, k) => source.index!.getX(k)));
    baked.computeVertexNormals();
    parts.push(baked);
    materials.push(mesh.material);
  });
  if (mixer) {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  }
  model.traverse((object) => (object as THREE.SkinnedMesh).isSkinnedMesh && (object as THREE.SkinnedMesh).skeleton.dispose());
  if (parts.length === 0) throw new Error('character has no meshes to bake');
  // mergeGeometries needs every part indexed or none.
  const mixed = parts.some((p) => p.index) && parts.some((p) => !p.index);
  const ready = mixed ? parts.map((p) => (p.index ? p.toNonIndexed() : p)) : parts;
  const geometry = mergeGeometries(ready, true);
  new Set([...parts, ...ready]).forEach((p) => p.dispose());
  if (!geometry) throw new Error('could not merge the baked character');
  // Feet on the ground.
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox!.min.y, 0);
  geometry.computeBoundingSphere();
  return { geometry, materials };
}
