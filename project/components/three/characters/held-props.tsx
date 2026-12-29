'use client';

/**
 * Small hand-held props (bat, flag, ladle, spatula, plate…), sized in board units. Each is built
 * along +y from the grip, the direction a Mixamo-style hand bone's fingers point; `GRIPS` turns
 * it into the hand. Tune GRIPS once against the final rig if a prop sits wrongly in the hand.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

export type HeldKind = 'bat' | 'flag' | 'ladle' | 'spatula' | 'masher' | 'knife' | 'grater' | 'butter' | 'spoon' | 'plate';

/** Offset (board units) and rotation (radians) of each prop in the hand bone's space. */
export const GRIPS: Record<HeldKind, { position: [number, number, number]; rotation: [number, number, number] }> = {
  bat: { position: [0, 0.0012, 0.0006], rotation: [Math.PI / 2, 0, 0] },
  flag: { position: [0, 0.001, 0.0006], rotation: [Math.PI / 2, 0, 0] },
  ladle: { position: [0, 0.001, 0.0004], rotation: [Math.PI / 2, 0, 0] },
  spatula: { position: [0, 0.001, 0.0004], rotation: [Math.PI / 2, 0, 0] },
  masher: { position: [0, 0.001, 0.0004], rotation: [Math.PI / 2, 0, 0] },
  knife: { position: [0, 0.001, 0.0004], rotation: [Math.PI / 2, 0, 0] },
  grater: { position: [0, 0.001, 0.0005], rotation: [Math.PI / 2, 0, 0] },
  butter: { position: [0, 0.0012, 0.0006], rotation: [0, 0, 0] },
  spoon: { position: [0, 0.001, 0.0004], rotation: [Math.PI / 2, 0, 0] },
  // Flat on the palm: the plate's axis along the hand's -x, which is the palm normal of the V2 rig's hands.
  plate: { position: [-0.0004, 0.0016, 0.0002], rotation: [0, 0, Math.PI / 2] },
};

const steel = () => new THREE.MeshStandardMaterial({ color: '#C9CED3', roughness: 0.35, metalness: 0.7 });
const wood = () => new THREE.MeshStandardMaterial({ color: '#B88A55', roughness: 0.7 });

function build(kind: HeldKind): { parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] } {
  switch (kind) {
    case 'bat': {
      // Willow blade with a dark rubber grip: about 0.85 m at the players' scale.
      const blade = new THREE.BoxGeometry(0.0013, 0.0068, 0.0006).translate(0, 0.0058, 0);
      const handle = new THREE.CylinderGeometry(0.00028, 0.00028, 0.0028, 6).translate(0, 0.001, 0);
      return { parts: [{ geometry: blade, material: new THREE.MeshStandardMaterial({ color: '#E8D3A2', roughness: 0.6 }) }, { geometry: handle, material: new THREE.MeshStandardMaterial({ color: '#1E2B3A', roughness: 0.8 }) }] };
    }
    case 'flag': {
      const pole = new THREE.CylinderGeometry(0.00012, 0.00012, 0.009, 4).translate(0, 0.0045, 0);
      const cloth = new THREE.PlaneGeometry(0.0055, 0.0035).translate(0.00275, 0.0072, 0);
      return { parts: [{ geometry: pole, material: wood() }, { geometry: cloth, material: new THREE.MeshStandardMaterial({ color: '#F28C28', roughness: 0.8, side: THREE.DoubleSide }) }] };
    }
    case 'ladle': {
      const handle = new THREE.CylinderGeometry(0.00012, 0.00012, 0.006, 5).translate(0, 0.003, 0);
      const cup = new THREE.SphereGeometry(0.0011, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, 0.0062, 0);
      return { parts: [{ geometry: handle, material: steel() }, { geometry: cup, material: steel() }] };
    }
    case 'spatula':
    case 'masher': {
      const handle = new THREE.CylinderGeometry(0.00014, 0.00014, 0.005, 5).translate(0, 0.0025, 0);
      const head = kind === 'spatula' ? new THREE.BoxGeometry(0.0022, 0.0018, 0.00012).translate(0, 0.0058, 0) : new THREE.TorusGeometry(0.0008, 0.00012, 4, 10).rotateX(Math.PI / 2).translate(0, 0.0052, 0);
      return { parts: [{ geometry: handle, material: wood() }, { geometry: head, material: steel() }] };
    }
    case 'knife': {
      const handle = new THREE.BoxGeometry(0.0004, 0.0018, 0.0003).translate(0, 0.0009, 0);
      const blade = new THREE.BoxGeometry(0.0006, 0.0028, 0.00006).translate(0, 0.0032, 0);
      return { parts: [{ geometry: handle, material: new THREE.MeshStandardMaterial({ color: '#2B2B2B', roughness: 0.7 }) }, { geometry: blade, material: steel() }] };
    }
    case 'grater': {
      const body = new THREE.BoxGeometry(0.0016, 0.0032, 0.0003).translate(0, 0.002, 0);
      return { parts: [{ geometry: body, material: steel() }] };
    }
    case 'spoon': {
      const handle = new THREE.CylinderGeometry(0.0001, 0.0001, 0.0045, 5).translate(0, 0.00225, 0);
      const bowl = new THREE.SphereGeometry(0.0007, 6, 4).scale(1, 1.3, 0.4).translate(0, 0.0048, 0);
      return { parts: [{ geometry: handle, material: steel() }, { geometry: bowl, material: steel() }] };
    }
    case 'butter':
      return { parts: [{ geometry: new THREE.BoxGeometry(0.0012, 0.0008, 0.0008), material: new THREE.MeshStandardMaterial({ color: '#F6E27A', roughness: 0.5 }) }] };
    case 'plate': {
      const plate = new THREE.CylinderGeometry(0.0045, 0.0038, 0.0004, 16);
      return { parts: [{ geometry: plate, material: steel() }] };
    }
  }
}

export function HeldProp({ kind }: { kind: HeldKind }) {
  const built = useMemo(() => build(kind), [kind]);
  useEffect(
    () => () =>
      built.parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      }),
    [built]
  );
  const grip = GRIPS[kind];
  return (
    <group position={grip.position} rotation={grip.rotation}>
      {built.parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  );
}
