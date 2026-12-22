'use client';

import { useEffect, useMemo } from 'react';
import { CubeCamera, RoundedBox, useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { CEILING, type ApartmentDesign } from './plan';

export const MODEL_DIR = '/models/apartment';

export const MODEL_FILES = [
  'sofa_02', 'modern_coffee_table_01', 'modern_wooden_cabinet', 'potted_plant_02',
  'potted_plant_04', 'throw_pillows_01', 'modern_ceiling_lamp_01', 'mid_century_lounge_chair',
  'round_wooden_table_01', 'dining_chair_02', 'ceiling_fan', 'side_table_01', 'ottoman_01', 'outdoor_table_chair_set_01', 'planter_box_01',
] as const;

export type ModelName = (typeof MODEL_FILES)[number];

export const modelUrl = (name: ModelName) => `${MODEL_DIR}/${name}.glb`;

/**
 * A Poly Haven model, re-centred so its footprint is centred on `position` and its base sits
 * exactly at `position.y` (no floating, no sinking), whatever the file's own origin.
 */
export function Model({
  name,
  position,
  rotation = 0,
  scale = 1,
  hang = false,
}: {
  name: ModelName;
  position: [number, number, number];
  rotation?: number;
  scale?: number;
  /** Anchor by the top of the model instead of the base (ceiling fittings). */
  hang?: boolean;
}) {
  const { scene } = useGLTF(modelUrl(name), false, true);
  const object = useMemo(() => {
    const inner = scene.clone(true);
    inner.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    const box = new THREE.Box3().setFromObject(inner);
    const center = box.getCenter(new THREE.Vector3());
    inner.position.set(-center.x, hang ? -box.max.y : -box.min.y, -center.z);
    const outer = new THREE.Group();
    outer.add(inner);
    return outer;
  }, [scene, hang]);
  return <primitive object={object} position={position} rotation-y={rotation} scale={scale} />;
}

/** Drops the apartment models from the loader cache (GPU resources are disposed by the scene). */
export function clearApartmentModelCache() {
  for (const name of MODEL_FILES) useGLTF.clear(modelUrl(name));
}

/* ---------------------------------------------------------------- materials for built pieces */

export function useFurnitureMaterials() {
  const m = useMemo(
    () => ({
      walnut: new THREE.MeshStandardMaterial({ color: '#6B4A33', roughness: 0.5 }),
      oak: new THREE.MeshStandardMaterial({ color: '#B48D62', roughness: 0.55 }),
      linen: new THREE.MeshStandardMaterial({ color: '#EDE8DE', roughness: 0.95 }),
      duvet: new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 1 }),
      throw: new THREE.MeshStandardMaterial({ color: '#1E4D3B', roughness: 0.95 }),
      upholstery: new THREE.MeshStandardMaterial({ color: '#8C8476', roughness: 0.95 }),
      cabinetWhite: new THREE.MeshStandardMaterial({ color: '#F1EFEA', roughness: 0.35 }),
      cabinetGreen: new THREE.MeshStandardMaterial({ color: '#2F4D40', roughness: 0.4 }),
      quartz: new THREE.MeshStandardMaterial({ color: '#E9E6DF', roughness: 0.12, envMapIntensity: 1.2 }),
      steel: new THREE.MeshStandardMaterial({ color: '#C8CCCF', roughness: 0.22, metalness: 1 }),
      darkSteel: new THREE.MeshStandardMaterial({ color: '#3A3D40', roughness: 0.3, metalness: 0.9 }),
      blackGlass: new THREE.MeshStandardMaterial({ color: '#0E0F10', roughness: 0.05, metalness: 0.2, envMapIntensity: 1.5 }),
      screen: new THREE.MeshStandardMaterial({ color: '#08090B', roughness: 0.08, metalness: 0.3, envMapIntensity: 1.2 }),
      ceramic: new THREE.MeshStandardMaterial({ color: '#FAFAF8', roughness: 0.12, envMapIntensity: 1.1 }),
      mirror: new THREE.MeshStandardMaterial({ color: '#D9E2E6', roughness: 0.02, metalness: 1, envMapIntensity: 1.6 }),
      showerGlass: new THREE.MeshPhysicalMaterial({ color: '#DCEBEE', roughness: 0.03, transparent: true, opacity: 0.22, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
      chrome: new THREE.MeshStandardMaterial({ color: '#E1E4E6', roughness: 0.1, metalness: 1 }),
      brass: new THREE.MeshStandardMaterial({ color: '#C5A45A', roughness: 0.3, metalness: 0.9 }),
      rug: new THREE.MeshStandardMaterial({ color: '#C9BBA3', roughness: 1 }),
      rugBorder: new THREE.MeshStandardMaterial({ color: '#1F4A3A', roughness: 1 }),
      curtain: new THREE.MeshStandardMaterial({ color: '#E6DCCB', roughness: 1, side: THREE.DoubleSide }),
      sheer: new THREE.MeshStandardMaterial({ color: '#F6F2EA', roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      lampShade: new THREE.MeshStandardMaterial({ color: '#F2E6CF', roughness: 0.9, emissive: '#FFD9A0', emissiveIntensity: 0 }),
      downlight: new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFF1DC', emissiveIntensity: 0.4 }),
      ledStrip: new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFD9A6', emissiveIntensity: 0 }),
      fridge: new THREE.MeshStandardMaterial({ color: '#B9BEC2', roughness: 0.25, metalness: 0.85 }),
      art1: new THREE.MeshStandardMaterial({ color: '#C5A45A', roughness: 0.8 }),
      art2: new THREE.MeshStandardMaterial({ color: '#7E9A86', roughness: 0.8 }),
      book: new THREE.MeshStandardMaterial({ color: '#8C3B2E', roughness: 0.8 }),
      grass: new THREE.MeshStandardMaterial({ color: '#4F7A3A', roughness: 0.9 }),
      marbleTop: new THREE.MeshStandardMaterial({ color: '#F1EEE8', roughness: 0.1, envMapIntensity: 1.3 }),
    }),
    []
  );
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}

export type FurnitureMaterials = ReturnType<typeof useFurnitureMaterials>;

/** Woven fabric (Poly Haven normal and roughness maps) in two upholstery colours. */
function useFabric() {
  const [nor, rough] = useTexture(['/textures/apartment/fabric_pattern_07_nor.webp', '/textures/apartment/fabric_pattern_07_rough.webp']);
  const mats = useMemo(() => {
    const make = (color: string) => {
      const n = nor.clone();
      const r = rough.clone();
      for (const t of [n, r]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(3, 3);
        t.needsUpdate = true;
      }
      return new THREE.MeshStandardMaterial({ color, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: r, roughness: 1 });
    };
    return { oatmeal: make('#B9AE9C'), forest: make('#2F5245'), cushion: make('#D8CDB9') };
  }, [nor, rough]);
  useEffect(() => () => Object.values(mats).forEach((m) => {
    m.normalMap?.dispose();
    m.roughnessMap?.dispose();
    m.dispose();
  }), [mats]);
  return mats;
}

/** Contemporary sofa: low frame, deep seat cushions, loose back cushions, slim metal legs. */
function ModernSofa({ position, sectional, mats }: { position: [number, number, number]; sectional: boolean; mats: FurnitureMaterials }) {
  const fabric = useFabric();
  const body = sectional ? fabric.forest : fabric.oatmeal;
  const seats = 3;
  const width = 2.3;
  const depth = 0.95;
  const seatW = (width - 0.36) / seats;
  return (
    <group position={position}>
      {/* Base and arms */}
      <RoundedBox args={[width, 0.24, depth]} radius={0.05} smoothness={4} position={[0, 0.24, 0]} material={body} castShadow receiveShadow />
      <RoundedBox args={[width, 0.55, 0.2]} radius={0.07} smoothness={4} position={[0, 0.5, -depth / 2 + 0.1]} material={body} castShadow />
      {[-1, 1].map((side) => (
        <RoundedBox key={side} args={[0.18, 0.4, depth]} radius={0.07} smoothness={4} position={[side * (width / 2 - 0.09), 0.44, 0]} material={body} castShadow />
      ))}
      {/* Seat and back cushions */}
      {Array.from({ length: seats }, (_, i) => {
        const x = -width / 2 + 0.18 + seatW * (i + 0.5);
        return (
          <group key={i}>
            <RoundedBox args={[seatW - 0.015, 0.16, depth - 0.24]} radius={0.06} smoothness={5} position={[x, 0.44, 0.08]} material={body} castShadow receiveShadow />
            <RoundedBox args={[seatW - 0.03, 0.42, 0.18]} radius={0.08} smoothness={5} position={[x, 0.66, -depth / 2 + 0.26]} rotation-x={-0.14} material={body} castShadow />
          </group>
        );
      })}
      {/* Scatter cushions */}
      <RoundedBox args={[0.42, 0.38, 0.12]} radius={0.06} smoothness={5} position={[-width / 2 + 0.42, 0.68, -0.18]} rotation={[-0.2, 0.25, 0.05]} material={sectional ? fabric.cushion : mats.throw} castShadow />
      <RoundedBox args={[0.42, 0.38, 0.12]} radius={0.06} smoothness={5} position={[width / 2 - 0.42, 0.68, -0.18]} rotation={[-0.2, -0.25, -0.05]} material={sectional ? fabric.cushion : mats.throw} castShadow />
      {/* Chaise on the sectional */}
      {sectional && (
        <group position={[width / 2 - 0.45, 0, depth / 2 + 0.55]}>
          <RoundedBox args={[0.9, 0.24, 1.1]} radius={0.05} smoothness={4} position={[0, 0.24, 0]} material={body} castShadow receiveShadow />
          <RoundedBox args={[0.18, 0.4, 1.1]} radius={0.07} smoothness={4} position={[0.36, 0.44, 0]} material={body} castShadow />
          <RoundedBox args={[0.7, 0.16, 1.06]} radius={0.06} smoothness={5} position={[-0.08, 0.44, 0]} material={body} castShadow receiveShadow />
        </group>
      )}
      {/* Legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} material={mats.darkSteel} position={[sx * (width / 2 - 0.08), 0.06, sz * (depth / 2 - 0.08)]}>
          <cylinderGeometry args={[0.018, 0.012, 0.12, 10]} />
        </mesh>
      ))}
    </group>
  );
}

/** Round coffee table: marble top on a brushed brass pedestal. */
function MarbleTable({ position, mats }: { position: [number, number, number]; mats: FurnitureMaterials }) {
  return (
    <group position={position}>
      <mesh material={mats.marbleTop} position-y={0.4} castShadow receiveShadow>
        <cylinderGeometry args={[0.52, 0.52, 0.04, 48]} />
      </mesh>
      <mesh material={mats.brass} position-y={0.19} castShadow>
        <cylinderGeometry args={[0.1, 0.26, 0.38, 32]} />
      </mesh>
      <mesh material={mats.book} position={[0.12, 0.44, -0.08]} rotation-y={0.4} castShadow>
        <boxGeometry args={[0.24, 0.035, 0.3]} />
      </mesh>
      <mesh material={mats.ceramic} position={[-0.18, 0.47, 0.1]} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 0.1, 20]} />
      </mesh>
    </group>
  );
}

/** Canvas painting in the brand palette, so the walls never show an empty frame. */
function artTexture(seed: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EFE8DA';
  ctx.fillRect(0, 0, 256, 320);
  const palette = ['#063D2C', '#07563B', '#C5A45A', '#B8664A', '#D9CBB0', '#7E9A86'];
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = palette[Math.floor(r() * palette.length)];
    ctx.globalAlpha = 0.75 + r() * 0.25;
    ctx.beginPath();
    if (r() < 0.5) ctx.arc(40 + r() * 176, 40 + r() * 240, 20 + r() * 70, 0, Math.PI * 2);
    else ctx.rect(r() * 200, r() * 260, 40 + r() * 120, 20 + r() * 80);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Artwork({ position, rotation = 0, size = [0.8, 1.0], seed = 7, mats }: { position: [number, number, number]; rotation?: number; size?: [number, number]; seed?: number; mats: FurnitureMaterials }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: artTexture(seed), roughness: 0.9 }), [seed]);
  useEffect(() => () => {
    material.map?.dispose();
    material.dispose();
  }, [material]);
  return (
    <group position={position} rotation-y={rotation}>
      <mesh material={mats.darkSteel} castShadow><boxGeometry args={[size[0] + 0.06, size[1] + 0.06, 0.035]} /></mesh>
      <mesh material={mats.linen} position-z={0.018}><planeGeometry args={[size[0] - 0.01, size[1] - 0.01]} /></mesh>
      <mesh material={material} position-z={0.019}><planeGeometry args={[size[0] - 0.14, size[1] - 0.14]} /></mesh>
    </group>
  );
}

/** A box whose UVs are in metres, so tiled textures keep their real size on any panel. */
function MetricBox({ size, position, material }: { size: [number, number, number]; position: [number, number, number]; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const g = new THREE.BoxGeometry(...size);
    const uv = g.getAttribute('uv');
    const n = g.getAttribute('normal');
    const p = g.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(n.getX(i));
      const az = Math.abs(n.getZ(i));
      uv.setXY(i, ax > 0.5 ? p.getZ(i) : p.getX(i), ax > 0.5 || az > 0.5 ? p.getY(i) : p.getZ(i));
    }
    return g;
  }, [size]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} position={position} material={material} receiveShadow />;
}

/* ---------------------------------------------------------------- soft furnishings */

/** Pleated curtain: a plane with sine folds, hung from a rod. */
function Curtain({ width, height, position, rotation = 0, material }: { width: number; height: number; position: [number, number, number]; rotation?: number; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, Math.max(24, Math.round(width * 40)), 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / width) * Math.PI * width * 9) * 0.035);
    g.computeVertexNormals();
    return g.translate(0, -height / 2, 0);
  }, [width, height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} position={position} rotation-y={rotation} castShadow receiveShadow />;
}

function CurtainSet({ center, along, width, top, mats }: { center: [number, number, number]; along: 'x' | 'z'; width: number; top: number; mats: FurnitureMaterials }) {
  const rot = along === 'x' ? 0 : Math.PI / 2;
  const off = (d: number): [number, number, number] => (along === 'x' ? [center[0] + d, top, center[2]] : [center[0], top, center[2] + d]);
  const panel = 0.7;
  return (
    <group>
      <mesh material={mats.darkSteel} position={off(0)} rotation={[0, rot, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, width + 0.5, 10]} />
      </mesh>
      <Curtain width={panel} height={top - 0.05} position={off(-width / 2 - 0.05)} rotation={rot} material={mats.curtain} />
      <Curtain width={panel} height={top - 0.05} position={off(width / 2 + 0.05)} rotation={rot} material={mats.curtain} />
      <Curtain width={width * 0.95} height={top - 0.08} position={along === 'x' ? [center[0], top, center[2] + 0.06] : [center[0] + 0.06, top, center[2]]} rotation={rot} material={mats.sheer} />
    </group>
  );
}

/* ---------------------------------------------------------------- living & dining */

function Rug({ position, size, mats }: { position: [number, number, number]; size: [number, number]; mats: FurnitureMaterials }) {
  return (
    <group position={position}>
      <mesh material={mats.rugBorder} position-y={0.004} receiveShadow>
        <boxGeometry args={[size[0], 0.008, size[1]]} />
      </mesh>
      <mesh material={mats.rug} position-y={0.009} receiveShadow>
        <boxGeometry args={[size[0] - 0.16, 0.004, size[1] - 0.16]} />
      </mesh>
    </group>
  );
}

function Television({ position, rotation, mats }: { position: [number, number, number]; rotation: number; mats: FurnitureMaterials }) {
  return (
    <group position={position} rotation-y={rotation}>
      <RoundedBox args={[1.45, 0.84, 0.04]} radius={0.01} smoothness={2} material={mats.darkSteel} castShadow />
      <mesh material={mats.screen} position-z={0.021}>
        <planeGeometry args={[1.41, 0.8]} />
      </mesh>
    </group>
  );
}

function RecessedLights({ points, mats }: { points: [number, number][]; mats: FurnitureMaterials }) {
  return (
    <>
      {points.map(([x, z], i) => (
        <mesh key={i} material={mats.downlight} position={[x, CEILING - 0.004, z]} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.055, 24]} />
        </mesh>
      ))}
    </>
  );
}

function Living({ design, mats, ceiling }: { design: ApartmentDesign; mats: FurnitureMaterials; ceiling: boolean }) {
  return (
    <group>
      <Rug position={[-3.9, 0, -2.0]} size={[3.0, 2.2]} mats={mats} />
      {/* Media wall on the bedroom side; sofa faces it with its back to the balcony. */}
      <mesh material={mats.walnut} position={[-3.9, 1.45, 0.5 - 0.08 - 0.012]} receiveShadow>
        <boxGeometry args={[3.2, 2.9, 0.024]} />
      </mesh>
      <Model name="modern_wooden_cabinet" position={[-3.9, 0, 0.12]} rotation={Math.PI} />
      <Television position={[-3.9, 1.45, 0.38]} rotation={Math.PI} mats={mats} />
      {design.furniture.sofa === 'sofa_02' ? (
        <Model name="sofa_02" position={[-3.9, 0, -3.25]} />
      ) : (
        <ModernSofa position={[-3.9, 0, -3.3]} sectional={design.furniture.sofa === 'sectional'} mats={mats} />
      )}
      {design.furniture.coffeeTable === 'marble' ? (
        <MarbleTable position={[-3.9, 0.012, -1.75]} mats={mats} />
      ) : (
        <Model name="modern_coffee_table_01" position={[-3.9, 0.012, -1.8]} />
      )}
      <Model name={design.furniture.accentChair as 'mid_century_lounge_chair' | 'ottoman_01'} position={[-5.35, 0.012, -1.6]} rotation={Math.PI / 2 + 0.35} />
      <Model name="potted_plant_02" position={[-5.55, 0, -4.5]} />
      <Model name="potted_plant_04" position={[-2.2, 0.68, 0.18]} />
      <CurtainSet center={[-6 + 0.14, 0, -2.5]} along="z" width={3.0} top={2.75} mats={mats} />
      {/* Dining */}
      <Model name="round_wooden_table_01" position={[-0.65, 0, -3.25]} scale={0.86} />
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return <Model key={i} name="dining_chair_02" position={[-0.65 + Math.cos(a) * 0.78, 0, -3.25 + Math.sin(a) * 0.78]} rotation={-a - Math.PI / 2} />;
      })}
      {ceiling && <Model name="modern_ceiling_lamp_01" position={[-0.65, CEILING, -3.25]} hang />}
      <Artwork position={[0.9 - 0.02, 1.5, -4.6]} rotation={-Math.PI / 2} size={[0.6, 0.8]} seed={11} mats={mats} />
      {/* False-ceiling cove with a warm LED strip, plus downlights. */}
      {ceiling && (
        <mesh material={mats.ledStrip} position={[-3.9, CEILING - 0.06, -2.2]} rotation-x={Math.PI / 2}>
          <ringGeometry args={[1.55, 1.6, 4, 1]} />
        </mesh>
      )}
      {ceiling && <RecessedLights points={[[-5.2, -4.2], [-2.6, -4.2], [-5.2, -0.4], [-2.6, -0.4], [-0.65, -1.6], [0.3, -4.4]]} mats={mats} />}
    </group>
  );
}

/* ---------------------------------------------------------------- kitchen */

function Cabinet({ position, size, rotation = 0, mats, door = true, handle = 'bar', material }: { position: [number, number, number]; size: [number, number, number]; rotation?: number; mats: FurnitureMaterials; door?: boolean; handle?: 'bar' | 'none'; material?: THREE.Material }) {
  const [w, h, d] = size;
  const doors = Math.max(1, Math.round(w / 0.6));
  return (
    <group position={position} rotation-y={rotation}>
      <mesh material={mats.cabinetWhite} position-y={h / 2} castShadow receiveShadow>
        <boxGeometry args={[w, h, d - 0.02]} />
      </mesh>
      {door &&
        Array.from({ length: doors }, (_, i) => {
          const dw = w / doors;
          return (
            <group key={i} position={[-w / 2 + dw * (i + 0.5), h / 2, d / 2 - 0.01]}>
              <RoundedBox args={[dw - 0.008, h - 0.012, 0.02]} radius={0.004} smoothness={2} material={material ?? mats.cabinetGreen} castShadow />
              {handle === 'bar' && (
                <mesh material={mats.brass} position={[i % 2 === 0 ? dw / 2 - 0.06 : -dw / 2 + 0.06, h / 2 - 0.12 > 0 ? h * 0.32 : 0, 0.022]}>
                  <boxGeometry args={[0.012, Math.min(0.16, h * 0.4), 0.012]} />
                </mesh>
              )}
            </group>
          );
        })}
    </group>
  );
}

const SPLASH_NORTH: [number, number, number] = [4.6, 0.7, 0.01];
const SPLASH_EAST: [number, number, number] = [0.01, 0.7, 2.8];

function Kitchen({ mats, tiles, ceiling }: { mats: FurnitureMaterials; tiles: THREE.Material; ceiling: boolean }) {
  const north = -5 + 0.08; // inside face of the north wall
  const east = 6 - 0.08;
  const depth = 0.6;
  return (
    <group>
      {/* Base cabinets: along the north wall and down the east wall (L-shape). */}
      <Cabinet position={[2.75, 0.1, north + depth / 2]} size={[3.3, 0.76, depth]} mats={mats} />
      <Cabinet position={[east - depth / 2, 0.1, -3.4]} size={[2.6, 0.76, depth]} rotation={-Math.PI / 2} mats={mats} />
      {/* Plinth */}
      <mesh material={mats.darkSteel} position={[2.75, 0.05, north + depth / 2 - 0.03]}><boxGeometry args={[3.3, 0.1, depth - 0.08]} /></mesh>
      <mesh material={mats.darkSteel} position={[east - depth / 2 + 0.03, 0.05, -3.4]}><boxGeometry args={[depth - 0.08, 0.1, 2.6]} /></mesh>
      {/* Quartz counter */}
      <mesh material={mats.quartz} position={[3.4, 0.88, north + depth / 2 + 0.01]} castShadow receiveShadow><boxGeometry args={[4.6, 0.04, depth + 0.04]} /></mesh>
      <mesh material={mats.quartz} position={[east - depth / 2 - 0.01, 0.88, -3.3]} castShadow receiveShadow><boxGeometry args={[depth + 0.04, 0.04, 2.8]} /></mesh>
      {/* Tiled splashback */}
      <MetricBox size={SPLASH_NORTH} position={[3.4, 1.25, north + 0.006]} material={tiles} />
      <MetricBox size={SPLASH_EAST} position={[east - 0.006, 1.25, -3.3]} material={tiles} />
      {/* Sink under the window with a gooseneck tap */}
      <mesh material={mats.steel} position={[3.7, 0.86, north + 0.32]}><boxGeometry args={[0.78, 0.05, 0.46]} /></mesh>
      <mesh material={mats.darkSteel} position={[3.7, 0.885, north + 0.32]}><boxGeometry args={[0.7, 0.012, 0.38]} /></mesh>
      <group position={[3.7, 0.9, north + 0.08]}>
        <mesh material={mats.chrome} position-y={0.15}><cylinderGeometry args={[0.014, 0.018, 0.3, 12]} /></mesh>
        <mesh material={mats.chrome} position={[0, 0.3, 0.09]} rotation-x={Math.PI / 2}><torusGeometry args={[0.09, 0.012, 8, 20, Math.PI]} /></mesh>
      </group>
      {/* Glass hob and chimney */}
      <mesh material={mats.blackGlass} position={[1.95, 0.905, north + 0.32]}><boxGeometry args={[0.76, 0.012, 0.5]} /></mesh>
      {[[-0.18, -0.1], [0.18, -0.1], [-0.18, 0.12], [0.18, 0.12]].map(([dx, dz], i) => (
        <mesh key={i} material={mats.darkSteel} position={[1.95 + dx, 0.913, north + 0.32 + dz]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.06, 0.075, 28]} />
        </mesh>
      ))}
      <group position={[1.95, 1.62, north + 0.26]}>
        <mesh material={mats.steel} castShadow>
          <cylinderGeometry args={[0.32, 0.46, 0.18, 4, 1]} />
        </mesh>
        <mesh material={mats.steel} position-y={0.55}><boxGeometry args={[0.28, 0.95, 0.26]} /></mesh>
      </group>
      {/* Wall cabinets on either side of the window and chimney */}
      <Cabinet position={[1.35, 1.6, north + 0.18]} size={[0.6, 0.8, 0.35]} mats={mats} material={mats.cabinetWhite} />
      <Cabinet position={[2.9, 1.6, north + 0.18]} size={[0.6, 0.8, 0.35]} mats={mats} material={mats.cabinetWhite} />
      <Cabinet position={[east - 0.18, 1.6, -3.4]} size={[2.6, 0.8, 0.35]} rotation={-Math.PI / 2} mats={mats} material={mats.cabinetWhite} />
      {/* Refrigerator */}
      <group position={[east - 0.38, 0, -1.95]}>
        <RoundedBox args={[0.72, 1.85, 0.7]} radius={0.03} smoothness={3} position-y={0.925} material={mats.fridge} castShadow receiveShadow />
        <mesh material={mats.darkSteel} position={[-0.362, 1.15, 0]}><boxGeometry args={[0.004, 0.004, 0.68]} /></mesh>
        <mesh material={mats.chrome} position={[-0.38, 1.35, 0.2]}><boxGeometry args={[0.025, 0.5, 0.025]} /></mesh>
        <mesh material={mats.chrome} position={[-0.38, 0.75, 0.2]}><boxGeometry args={[0.025, 0.35, 0.025]} /></mesh>
      </group>
      <Model name="potted_plant_04" position={[5.4, 0.9, north + 0.3]} />
      {ceiling && <RecessedLights points={[[2.2, -3.6], [4.2, -3.6], [3.2, -2.3]]} mats={mats} />}
    </group>
  );
}

/* ---------------------------------------------------------------- bedroom */

function Bed({ variant, mats }: { variant: string; mats: FurnitureMaterials }) {
  const upholstered = variant === 'upholstered';
  const frame = upholstered ? mats.upholstery : mats.walnut;
  return (
    <group position={[-3.2, 0, 0.5 + 0.08]}>
      {/* Headboard against the wall */}
      <RoundedBox args={[2.1, upholstered ? 1.25 : 1.0, 0.1]} radius={0.04} smoothness={4} position={[0, upholstered ? 0.62 : 0.5, 0.05]} material={frame} castShadow />
      {upholstered &&
        [-0.7, 0, 0.7].map((x) => (
          <RoundedBox key={x} args={[0.66, 0.7, 0.06]} radius={0.03} smoothness={4} position={[x, 0.82, 0.12]} material={frame} castShadow />
        ))}
      {/* Base, mattress, duvet and pillows */}
      <RoundedBox args={[1.9, 0.3, 2.1]} radius={0.04} smoothness={3} position={[0, upholstered ? 0.2 : 0.16, 1.15]} material={frame} castShadow receiveShadow />
      <RoundedBox args={[1.82, 0.24, 2.0]} radius={0.08} smoothness={4} position={[0, 0.46, 1.14]} material={mats.linen} castShadow receiveShadow />
      <RoundedBox args={[1.9, 0.08, 1.45]} radius={0.04} smoothness={4} position={[0, 0.6, 1.45]} material={mats.duvet} castShadow receiveShadow />
      <RoundedBox args={[1.92, 0.085, 0.5]} radius={0.04} smoothness={4} position={[0, 0.61, 1.95]} material={mats.throw} castShadow />
      {[-0.45, 0.45].map((x) => (
        <RoundedBox key={x} args={[0.72, 0.16, 0.42]} radius={0.07} smoothness={4} position={[x, 0.66, 0.42]} rotation-x={-0.35} material={mats.duvet} castShadow />
      ))}
      <Model name="throw_pillows_01" position={[0, 0.58, 0.68]} scale={0.8} />
    </group>
  );
}

function Wardrobe({ mats }: { mats: FurnitureMaterials }) {
  const w = 2.4;
  const h = 2.4;
  const d = 0.6;
  return (
    <group position={[-4.45, 0, 5 - 0.08 - d / 2]} rotation-y={Math.PI}>
      <mesh material={mats.oak} position-y={h / 2} castShadow receiveShadow><boxGeometry args={[w, h, d]} /></mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[-w / 2 + (w / 4) * (i + 0.5), h / 2, d / 2]}>
          <RoundedBox args={[w / 4 - 0.01, h - 0.02, 0.02]} radius={0.004} smoothness={2} material={mats.oak} castShadow />
          <mesh material={mats.brass} position={[i % 2 === 0 ? w / 8 - 0.05 : -w / 8 + 0.05, 0, 0.02]}>
            <boxGeometry args={[0.014, 0.42, 0.014]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BedsideLamp({ position, mats }: { position: [number, number, number]; mats: FurnitureMaterials }) {
  return (
    <group position={position}>
      <mesh material={mats.brass} position-y={0.12}><cylinderGeometry args={[0.05, 0.07, 0.24, 18]} /></mesh>
      <mesh material={mats.lampShade} position-y={0.33} castShadow><cylinderGeometry args={[0.1, 0.14, 0.2, 24, 1, true]} /></mesh>
    </group>
  );
}

function Bedroom({ design, mats, ceiling }: { design: ApartmentDesign; mats: FurnitureMaterials; ceiling: boolean }) {
  return (
    <group>
      <Rug position={[-3.2, 0, 2.3]} size={[2.8, 2.2]} mats={mats} />
      <Bed variant={design.furniture.bed} mats={mats} />
      {[-4.65, -1.75].map((x) => (
        <group key={x}>
          <Model name="side_table_01" position={[x, 0, 0.85]} />
          <BedsideLamp position={[x, 0.55, 0.85]} mats={mats} />
        </group>
      ))}
      <Wardrobe mats={mats} />
      <Model name="ottoman_01" position={[-3.2, 0, 3.15]} scale={0.8} rotation={Math.PI / 2} />
      {ceiling && <Model name="ceiling_fan" position={[-3.2, CEILING, 2.4]} hang scale={0.95} />}
      <Artwork position={[-3.2, 1.75, 0.5 + 0.1]} size={[1.3, 0.62]} seed={29} mats={mats} />
      <Model name="potted_plant_02" position={[-0.4, 0, 4.4]} scale={0.8} />
      <CurtainSet center={[-6 + 0.14, 0, 2.75]} along="z" width={2.7} top={2.7} mats={mats} />
      {ceiling && <RecessedLights points={[[-5.2, 1.4], [-1.2, 1.4], [-5.2, 4.2], [-1.2, 4.2]]} mats={mats} />}
    </group>
  );
}

/* ---------------------------------------------------------------- bathroom */

function Bathroom({ mats, ceiling }: { mats: FurnitureMaterials; ceiling: boolean }) {
  const north = -1.5 + 0.08;
  const east = 6 - 0.08;
  return (
    <group>
      {/* Wall-hung vanity with a vessel basin and mirror */}
      <group position={[4.1, 0, north + 0.25]}>
        <RoundedBox args={[1.0, 0.42, 0.48]} radius={0.015} smoothness={3} position-y={0.62} material={mats.walnut} castShadow />
        <mesh material={mats.quartz} position-y={0.845}><boxGeometry args={[1.04, 0.03, 0.5]} /></mesh>
        <mesh material={mats.ceramic} position={[0, 0.9, 0.02]} castShadow>
          <cylinderGeometry args={[0.22, 0.16, 0.1, 32]} />
        </mesh>
        <mesh material={mats.darkSteel} position={[0, 0.951, 0.02]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.19, 32]} /></mesh>
        <group position={[0, 0.86, -0.18]}>
          <mesh material={mats.chrome} position-y={0.14}><cylinderGeometry args={[0.012, 0.016, 0.28, 12]} /></mesh>
          <mesh material={mats.chrome} position={[0, 0.27, 0.08]}><boxGeometry args={[0.024, 0.02, 0.16]} /></mesh>
        </group>
        {/* The mirror reflects the real room: one cube capture when the tour loads. */}
        <CubeCamera resolution={256} frames={1} position={[0, 1.65, 0.6]} near={0.05} far={20}>
          {(texture) => (
            <RoundedBox args={[0.9, 0.85, 0.02]} radius={0.01} smoothness={2} position={[0, 0, -0.83]}>
              <meshStandardMaterial envMap={texture} color="#E9EEF0" roughness={0.02} metalness={1} />
            </RoundedBox>
          )}
        </CubeCamera>
        <mesh material={mats.ledStrip} position={[0, 2.1, -0.22]}><boxGeometry args={[0.8, 0.02, 0.02]} /></mesh>
      </group>
      {/* Wall-hung toilet with concealed cistern panel */}
      <group position={[east - 0.04, 0, -0.75]} rotation-y={-Math.PI / 2}>
        <mesh material={mats.cabinetWhite} position={[0, 0.6, -0.04]}><boxGeometry args={[0.5, 1.2, 0.08]} /></mesh>
        <mesh material={mats.chrome} position={[0, 1.0, 0.002]}><boxGeometry args={[0.22, 0.14, 0.01]} /></mesh>
        <RoundedBox args={[0.38, 0.32, 0.55]} radius={0.12} smoothness={5} position={[0, 0.3, 0.27]} material={mats.ceramic} castShadow />
        <RoundedBox args={[0.38, 0.03, 0.52]} radius={0.012} smoothness={3} position={[0, 0.475, 0.28]} material={mats.ceramic} />
      </group>
      {/* Shower: glass partition, rain shower head, mixer and floor drain */}
      <mesh material={mats.showerGlass} position={[4.95, 1.05, 0.35]} renderOrder={3}>
        <boxGeometry args={[1.1, 2.1, 0.01]} />
      </mesh>
      <mesh material={mats.chrome} position={[4.95, 2.1, 0.35]}><boxGeometry args={[1.1, 0.02, 0.025]} /></mesh>
      <group position={[east - 0.02, 0, 1.0]}>
        <mesh material={mats.chrome} position={[-0.02, 1.4, 0]}><cylinderGeometry args={[0.012, 0.012, 1.2, 10]} /></mesh>
        <mesh material={mats.chrome} position={[-0.2, 2.02, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.01, 0.01, 0.38, 10]} /></mesh>
        <mesh material={mats.chrome} position={[-0.38, 1.99, 0]}><cylinderGeometry args={[0.13, 0.13, 0.015, 32]} /></mesh>
        <mesh material={mats.chrome} position={[-0.03, 1.05, 0]}><boxGeometry args={[0.05, 0.18, 0.1]} /></mesh>
      </group>
      <mesh material={mats.darkSteel} position={[5.4, 0.003, 1.0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.5, 0.06]} /></mesh>
      {/* Towel rail */}
      <mesh material={mats.chrome} position={[3.09, 1.2, 0.8]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.012, 0.012, 0.6, 10]} /></mesh>
      <RoundedBox args={[0.05, 0.6, 0.45]} radius={0.02} smoothness={3} position={[3.12, 1.0, 0.8]} material={mats.throw} />
      {ceiling && <RecessedLights points={[[4.1, -0.6], [5.0, 0.9]]} mats={mats} />}
    </group>
  );
}

/* ---------------------------------------------------------------- foyer & balcony */

function Foyer({ mats, ceiling }: { mats: FurnitureMaterials; ceiling: boolean }) {
  const east = 6 - 0.08;
  return (
    <group>
      <Cabinet position={[east - 0.2, 0.15, 3.0]} size={[1.6, 0.75, 0.4]} rotation={-Math.PI / 2} mats={mats} material={mats.oak} />
      <RoundedBox args={[0.02, 1.0, 0.7]} radius={0.01} smoothness={2} position={[east - 0.01, 1.6, 3.0]} material={mats.mirror} />
      <Model name="potted_plant_04" position={[east - 0.2, 0.9, 2.5]} />
      {ceiling && <RecessedLights points={[[4.5, 3.2], [2, 3.2], [2, 0]]} mats={mats} />}
    </group>
  );
}

function Balcony({ mats, ceiling }: { mats: FurnitureMaterials; ceiling: boolean }) {
  const z = -6.7 + 0.06;
  return (
    <group>
      {/* Frameless glass railing with a slim steel handrail */}
      <mesh material={mats.showerGlass} position={[-3.25, 0.55, z]} renderOrder={3}>
        <boxGeometry args={[5.5, 1.0, 0.015]} />
      </mesh>
      <mesh material={mats.steel} position={[-3.25, 1.07, z]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.022, 0.022, 5.5, 12]} />
      </mesh>
      <mesh material={mats.darkSteel} position={[-3.25, 0.03, z]}><boxGeometry args={[5.5, 0.06, 0.08]} /></mesh>
      <Model name="outdoor_table_chair_set_01" position={[-3.4, 0, -5.95]} rotation={Math.PI / 2} />
      <Model name="planter_box_01" position={[-1.2, 0, -6.4]} />
      <Model name="planter_box_01" position={[-5.3, 0, -6.4]} />
      <Model name="potted_plant_02" position={[-5.55, 0, -5.4]} scale={0.9} />
      {ceiling && <RecessedLights points={[[-2.2, -5.85], [-4.6, -5.85]]} mats={mats} />}
    </group>
  );
}

export function ApartmentFurniture({ design, mats, tiles, showCeiling }: { design: ApartmentDesign; mats: FurnitureMaterials; tiles: THREE.Material; showCeiling: boolean }) {
  useEffect(() => {
    // Warm glow for lamps, strips and downlights only at night.
    mats.lampShade.emissiveIntensity = design.night ? 1.6 : 0;
    mats.ledStrip.emissiveIntensity = design.night ? 3 : 0;
    mats.downlight.emissiveIntensity = design.night ? 4 : 0.4;
  }, [design.night, mats]);
  return (
    <group>
      <Living design={design} mats={mats} ceiling={showCeiling} />
      <Kitchen mats={mats} tiles={tiles} ceiling={showCeiling} />
      <Bedroom design={design} mats={mats} ceiling={showCeiling} />
      <Bathroom mats={mats} ceiling={showCeiling} />
      <Foyer mats={mats} ceiling={showCeiling} />
      <Balcony mats={mats} ceiling={showCeiling} />
    </group>
  );
}

for (const name of MODEL_FILES) useGLTF.preload(modelUrl(name), false, true);
