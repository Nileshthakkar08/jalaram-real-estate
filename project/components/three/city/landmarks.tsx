'use client';

/**
 * Famous Ahmedabad places in the miniature city: the walled Old City with its pols, Teen Darwaza,
 * Bhadra Fort and Jama Masjid; the Manek Chowk night food market; Patang Hotel's revolving top;
 * Atal Bridge's kite-coloured roof; Kankaria Lake with its island garden and toy train; and kites
 * over the riverfront. Stylised and procedural (no downloaded models); everything is disposed.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';
import { FACADE_STYLE, createFacadeMaterial, withStyleAttribute } from './facade-material';
import { ATAL_Z, KANKARIA, OLD_CITY, PATANG, inOldCity, riverX, seeded } from './shared';

type Props = {
  selected: LandmarkId | null;
  animate: boolean;
  lowPower: boolean;
  onSelect: (id: LandmarkId) => void;
};

/* ---------- fixed spots inside the old city ---------- */
const MANEK = { x: 2.18, z: 0.5, w: 0.44, d: 0.36 };
const DARWAZA = { x: 2.15, z: -0.95 };
const BHADRA = { x: 2.08, z: -1.38 };
const MASJID = { x: 2.2, z: -0.32 };

const POL_COLORS = ['#3F6FB5', '#5FA8C8', '#E8C25A', '#E59A8C', '#F3EEDF', '#9FC59A', '#D9774E', '#F2DFA7', '#B9A3D8', '#F3EEDF'];
const KITE_COLORS = ['#E2574C', '#F2B134', '#3F6FB5', '#2FA37A', '#E77FB0', '#7B4FB5', '#F27B2E'];
const CANOPY_COLORS = ['#D93A2B', '#F2B134', '#2F6FB5', '#F27B2E', '#2FA37A', '#C2185B'];
const PEOPLE_COLORS = ['#D93A2B', '#F2B134', '#2F6FB5', '#FFFFFF', '#2FA37A', '#C2185B', '#6B4A2B', '#F27B2E'];

/** Old-city ground the pol houses may use: off the lanes and the named places. */
function freeForPols(x: number, z: number) {
  if (!inOldCity(x, z, -0.05)) return false;
  if (Math.abs(x - MANEK.x) < MANEK.w / 2 + 0.05 && Math.abs(z - MANEK.z) < MANEK.d / 2 + 0.05) return false;
  if (Math.abs(x - DARWAZA.x) < 0.24 && Math.abs(z - DARWAZA.z) < 0.1) return false;
  if (Math.abs(x - BHADRA.x) < 0.24 && Math.abs(z - BHADRA.z) < 0.17) return false;
  if (Math.abs(x - MASJID.x) < 0.25 && Math.abs(z - MASJID.z) < 0.22) return false;
  // The main bazaar street runs north–south through the gate and the square.
  if (Math.abs(x - DARWAZA.x) < 0.035) return false;
  return true;
}

type Box = { x: number; z: number; w: number; d: number; h: number; color: string };

function polHouses(): Box[] {
  const rand = seeded(1411);
  const out: Box[] = [];
  const step = 0.088;
  for (let z = OLD_CITY.zMin; z < OLD_CITY.zMax; z += step) {
    const row = Math.round((z - OLD_CITY.zMin) / step);
    if (row % 4 === 3) continue; // a lane every few rows
    for (let x = 1; x < OLD_CITY.xMax; x += step) {
      if (!freeForPols(x, z) || rand() < 0.06) continue;
      const floors = 2 + Math.floor(rand() * 3);
      out.push({
        x: x + (rand() - 0.5) * 0.01,
        z: z + (rand() - 0.5) * 0.01,
        w: step * (0.82 + rand() * 0.14),
        d: step * (0.82 + rand() * 0.14),
        h: floors * 0.05 + 0.01,
        color: POL_COLORS[Math.floor(rand() * POL_COLORS.length)],
      });
    }
  }
  return out;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

function useDispose(list: { dispose: () => void }[]) {
  useEffect(() => () => list.forEach((item) => item.dispose()), [list]);
}

function clickable(id: LandmarkId, onSelect: (id: LandmarkId) => void) {
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = '';
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(id);
    },
  };
}

/* ---------------------------------- Old City ---------------------------------- */

function OldCity({ onSelect }: { onSelect: (id: LandmarkId) => void }) {
  const houses = useMemo(polHouses, []);
  const ref = useRef<THREE.InstancedMesh>(null);

  const assets = useMemo(() => {
    const styles = new Float32Array(houses.length * 4);
    houses.forEach((h, i) => styles.set([FACADE_STYLE.bungalow, 0.05, 0.03, i * 1.37], i * 4));
    // Teen Darwaza: a sandstone gate with three arches.
    const gateShape = new THREE.Shape();
    gateShape.moveTo(-0.17, 0);
    gateShape.lineTo(0.17, 0);
    gateShape.lineTo(0.17, 0.15);
    gateShape.lineTo(-0.17, 0.15);
    gateShape.closePath();
    for (const cx of [-0.1, 0, 0.1]) {
      const hole = new THREE.Path();
      hole.moveTo(cx - 0.032, 0);
      hole.lineTo(cx + 0.032, 0);
      hole.lineTo(cx + 0.032, 0.075);
      hole.absarc(cx, 0.075, 0.032, 0, Math.PI, false);
      hole.lineTo(cx - 0.032, 0);
      gateShape.holes.push(hole);
    }
    const gate = new THREE.ExtrudeGeometry(gateShape, { depth: 0.07, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.035);
    // Crenellations along a wall top.
    const merlons = (w: number, d: number, y: number) =>
      mergeGeometries(
        Array.from({ length: Math.floor(w / 0.03) }, (_, i) => new THREE.BoxGeometry(0.014, 0.014, d).translate(-w / 2 + 0.015 + i * 0.03, y + 0.007, 0))
      )!;
    const fort = mergeGeometries([
      new THREE.BoxGeometry(0.36, 0.11, 0.2).translate(0, 0.055, 0),
      merlons(0.36, 0.2, 0.11),
      new THREE.CylinderGeometry(0.03, 0.034, 0.2, 12).translate(-0.17, 0.1, 0.09),
      new THREE.CylinderGeometry(0.03, 0.034, 0.2, 12).translate(0.17, 0.1, 0.09),
      // Clock tower over the gate
      new THREE.BoxGeometry(0.06, 0.24, 0.06).translate(0, 0.12, 0.08),
      new THREE.ConeGeometry(0.05, 0.05, 4).rotateY(Math.PI / 4).translate(0, 0.265, 0.08),
    ])!;
    const masjidStone = mergeGeometries([
      // Prayer hall on the west side of the courtyard, with three domes.
      new THREE.BoxGeometry(0.12, 0.1, 0.36).translate(-0.11, 0.05, 0),
      ...[-0.11, 0, 0.11].map((z, i) =>
        new THREE.SphereGeometry(i === 1 ? 0.05 : 0.038, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.11, 0.1, z)
      ),
      // Two minarets at the main arch, shortened as they are today.
      new THREE.CylinderGeometry(0.014, 0.018, 0.2, 10).translate(-0.04, 0.1, -0.07),
      new THREE.CylinderGeometry(0.014, 0.018, 0.2, 10).translate(-0.04, 0.1, 0.07),
      // Courtyard wall
      new THREE.BoxGeometry(0.3, 0.035, 0.012).translate(0.03, 0.0175, -0.19),
      new THREE.BoxGeometry(0.3, 0.035, 0.012).translate(0.03, 0.0175, 0.19),
      new THREE.BoxGeometry(0.012, 0.035, 0.38).translate(0.18, 0.0175, 0),
    ])!;
    const courtyard = new THREE.BoxGeometry(0.34, 0.004, 0.38).translate(0.03, 0.002, 0);
    const ground = (() => {
      // Paved old-city ground following the river bank.
      const shape = new THREE.Shape();
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const z = OLD_CITY.zMin + ((OLD_CITY.zMax - OLD_CITY.zMin) * i) / steps;
        const x = riverX(z) + OLD_CITY.bank;
        if (i === 0) shape.moveTo(x, z);
        else shape.lineTo(x, z);
      }
      shape.lineTo(OLD_CITY.xMax, OLD_CITY.zMax);
      shape.lineTo(OLD_CITY.xMax, OLD_CITY.zMin);
      shape.closePath();
      return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2).translate(0, 0.009, 0);
    })();
    return {
      houseGeo: withStyleAttribute(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), styles),
      facade: createFacadeMaterial(),
      gate,
      fort,
      masjidStone,
      courtyard,
      ground,
      sandstone: new THREE.MeshStandardMaterial({ color: '#C99A62', roughness: 0.85 }),
      fortStone: new THREE.MeshStandardMaterial({ color: '#B98B5A', roughness: 0.9 }),
      masjidMat: new THREE.MeshStandardMaterial({ color: '#D8B98A', roughness: 0.8 }),
      marble: new THREE.MeshStandardMaterial({ color: '#EFE9DC', roughness: 0.6 }),
      groundMat: new THREE.MeshStandardMaterial({ color: '#C8B9A0', roughness: 0.95, side: THREE.DoubleSide }),
    };
  }, [houses]);
  useDispose(useMemo(() => Object.values(assets), [assets]));

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const color = new THREE.Color();
    houses.forEach((h, i) => {
      tmpM.compose(tmpP.set(h.x, 0.009, h.z), tmpQ.identity(), tmpS.set(h.w, h.h, h.d));
      mesh.setMatrixAt(i, tmpM);
      mesh.setColorAt(i, color.set(h.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [houses]);

  const old = clickable('old-city', onSelect);
  return (
    <group>
      <mesh geometry={assets.ground} material={assets.groundMat} receiveShadow />
      <instancedMesh ref={ref} args={[assets.houseGeo, assets.facade, houses.length]} castShadow receiveShadow {...old} />
      <mesh geometry={assets.gate} material={assets.sandstone} position={[DARWAZA.x, 0.009, DARWAZA.z]} castShadow receiveShadow {...old} />
      <mesh geometry={assets.fort} material={assets.fortStone} position={[BHADRA.x, 0.009, BHADRA.z]} castShadow receiveShadow {...old} />
      <group position={[MASJID.x, 0.009, MASJID.z]} {...old}>
        <mesh geometry={assets.courtyard} material={assets.marble} receiveShadow />
        <mesh geometry={assets.masjidStone} material={assets.masjidMat} castShadow receiveShadow />
      </group>
    </group>
  );
}

/* --------------------------------- Manek Chowk --------------------------------- */

function ManekChowk({ selected, lowPower, onSelect }: { selected: boolean; lowPower: boolean; onSelect: (id: LandmarkId) => void }) {
  const data = useMemo(() => {
    const rand = seeded(77);
    // Food stalls line the edges of the square, facing in.
    const stalls: { x: number; z: number; rot: number; color: string }[] = [];
    const hw = MANEK.w / 2 - 0.04;
    const hd = MANEK.d / 2 - 0.04;
    for (let i = 0; i < 5; i++) {
      const x = MANEK.x - hw + (i / 4) * hw * 2;
      stalls.push({ x, z: MANEK.z - hd, rot: 0, color: CANOPY_COLORS[i % CANOPY_COLORS.length] });
      stalls.push({ x, z: MANEK.z + hd, rot: Math.PI, color: CANOPY_COLORS[(i + 3) % CANOPY_COLORS.length] });
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        stalls.push({ x: MANEK.x + side * hw, z: MANEK.z - hd * 0.45 + i * hd * 0.9, rot: side * Math.PI / 2, color: CANOPY_COLORS[(i + side + 6) % CANOPY_COLORS.length] });
      }
    }
    const tables: { x: number; z: number }[] = [];
    for (let i = 0; i < 9; i++) tables.push({ x: MANEK.x - 0.1 + (i % 3) * 0.1, z: MANEK.z - 0.07 + Math.floor(i / 3) * 0.07 });
    const people: { x: number; z: number; color: string }[] = [];
    const count = lowPower ? 24 : 60;
    for (let i = 0; i < count; i++) {
      people.push({
        x: MANEK.x + (rand() - 0.5) * (MANEK.w - 0.08),
        z: MANEK.z + (rand() - 0.5) * (MANEK.d - 0.08),
        color: PEOPLE_COLORS[Math.floor(rand() * PEOPLE_COLORS.length)],
      });
    }
    // Strings of warm bulbs criss-crossing the square.
    const bulbs: [number, number, number][] = [];
    for (const [ax, az, bx, bz] of [
      [-1, -1, 1, 1],
      [-1, 1, 1, -1],
      [-1, 0, 1, 0],
    ]) {
      for (let k = 0; k <= 14; k++) {
        const t = k / 14;
        const sag = Math.sin(t * Math.PI) * 0.025;
        bulbs.push([MANEK.x + (ax + (bx - ax) * t) * hw, 0.095 - sag, MANEK.z + (az + (bz - az) * t) * hd]);
      }
    }
    return { stalls, tables, people, bulbs };
  }, [lowPower]);

  const assets = useMemo(
    () => ({
      plaza: new THREE.BoxGeometry(MANEK.w, 0.004, MANEK.d).translate(0, 0.002, 0),
      cart: new THREE.BoxGeometry(0.05, 0.026, 0.028).translate(0, 0.013, 0),
      canopy: mergeGeometries([
        new THREE.BoxGeometry(0.07, 0.005, 0.05).translate(0, 0.062, 0.006),
        new THREE.CylinderGeometry(0.0018, 0.0018, 0.06, 5).translate(-0.03, 0.03, 0.03),
        new THREE.CylinderGeometry(0.0018, 0.0018, 0.06, 5).translate(0.03, 0.03, 0.03),
      ])!,
      table: new THREE.CylinderGeometry(0.014, 0.014, 0.016, 10).translate(0, 0.008, 0),
      person: new THREE.CapsuleGeometry(0.0065, 0.02, 3, 6).translate(0, 0.017, 0),
      bulb: new THREE.SphereGeometry(0.0045, 6, 4),
      plazaMat: new THREE.MeshStandardMaterial({ color: '#B7A68A', roughness: 0.95 }),
      cartMat: new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.6 }),
      canopyMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
      tableMat: new THREE.MeshStandardMaterial({ color: '#8C5A3B', roughness: 0.7 }),
      personMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
      bulbMat: new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFC861', emissiveIntensity: 1.6 }),
    }),
    []
  );
  useDispose(useMemo(() => Object.values(assets), [assets]));

  const cartRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const tableRef = useRef<THREE.InstancedMesh>(null);
  const personRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const color = new THREE.Color();
    data.stalls.forEach((s, i) => {
      tmpM.compose(tmpP.set(s.x, 0.013, s.z), tmpQ.setFromEuler(tmpE.set(0, s.rot, 0)), tmpS.set(1, 1, 1));
      cartRef.current?.setMatrixAt(i, tmpM);
      canopyRef.current?.setMatrixAt(i, tmpM);
      canopyRef.current?.setColorAt(i, color.set(s.color));
    });
    data.tables.forEach((t, i) => tableRef.current?.setMatrixAt(i, tmpM.makeTranslation(t.x, 0.013, t.z)));
    data.people.forEach((p, i) => {
      personRef.current?.setMatrixAt(i, tmpM.makeTranslation(p.x, 0.013, p.z));
      personRef.current?.setColorAt(i, color.set(p.color));
    });
    data.bulbs.forEach((b, i) => bulbRef.current?.setMatrixAt(i, tmpM.makeTranslation(b[0], b[1], b[2])));
    for (const mesh of [cartRef.current, canopyRef.current, tableRef.current, personRef.current, bulbRef.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [data]);

  const food = LANDMARKS.find((l) => l.id === 'manek-chowk')!.foods ?? [];
  const handlers = clickable('manek-chowk', onSelect);
  return (
    <group {...handlers}>
      <mesh geometry={assets.plaza} material={assets.plazaMat} position={[MANEK.x, 0.009, MANEK.z]} receiveShadow />
      <instancedMesh ref={cartRef} args={[assets.cart, assets.cartMat, data.stalls.length]} castShadow />
      <instancedMesh ref={canopyRef} args={[assets.canopy, assets.canopyMat, data.stalls.length]} castShadow />
      <instancedMesh ref={tableRef} args={[assets.table, assets.tableMat, data.tables.length]} />
      <instancedMesh ref={personRef} args={[assets.person, assets.personMat, data.people.length]} castShadow />
      <instancedMesh ref={bulbRef} args={[assets.bulb, assets.bulbMat, data.bulbs.length]} />
      {/* Food tags over the stalls once the visitor opens Manek Chowk. */}
      {selected &&
        data.stalls.slice(0, food.length).map((s, i) => (
          <Html key={food[i].name} position={[s.x, 0.12 + (i % 2) * 0.05, s.z]} center zIndexRange={[7, 0]} className="hq-food-tag-wrap">
            <span className="hq-food-tag">
              <span aria-hidden="true">{food[i].emoji}</span> {food[i].name}
            </span>
          </Html>
        ))}
    </group>
  );
}

/* --------------------------------- Patang Hotel --------------------------------- */

function PatangHotel({ animate, onSelect }: { animate: boolean; onSelect: (id: LandmarkId) => void }) {
  const drum = useRef<THREE.Group>(null);
  const assets = useMemo(() => {
    const kite = new THREE.Shape([new THREE.Vector2(0, 0.05), new THREE.Vector2(0.035, 0), new THREE.Vector2(0, -0.05), new THREE.Vector2(-0.035, 0)]);
    return {
      podium: new THREE.BoxGeometry(0.3, 0.1, 0.2).translate(0, 0.05, 0.02),
      shaft: new THREE.CylinderGeometry(0.05, 0.06, 0.86, 20).translate(0, 0.43, 0),
      drum: new THREE.CylinderGeometry(0.135, 0.12, 0.06, 32).translate(0, 0.03, 0),
      glass: new THREE.CylinderGeometry(0.137, 0.137, 0.028, 32, 1, true).translate(0, 0.03, 0),
      cap: new THREE.CylinderGeometry(0.1, 0.135, 0.03, 32).translate(0, 0.075, 0),
      kite: new THREE.ShapeGeometry(kite),
      white: new THREE.MeshStandardMaterial({ color: '#ECE8DE', roughness: 0.55 }),
      concrete: new THREE.MeshStandardMaterial({ color: '#D9D4C8', roughness: 0.7 }),
      glassMat: new THREE.MeshPhysicalMaterial({ color: '#7FB2CF', roughness: 0.05, metalness: 0.3, emissive: '#2B5F7F', emissiveIntensity: 0.25 }),
      kiteMat: new THREE.MeshStandardMaterial({ color: '#E2574C', side: THREE.DoubleSide, roughness: 0.6 }),
    };
  }, []);
  useDispose(useMemo(() => Object.values(assets), [assets]));
  useFrame((_, delta) => {
    if (animate && drum.current) drum.current.rotation.y += delta * 0.25;
  });
  return (
    <group position={[PATANG.x, 0.01, PATANG.z]} {...clickable('patang-hotel', onSelect)}>
      <mesh geometry={assets.podium} material={assets.white} castShadow receiveShadow />
      <mesh geometry={assets.shaft} material={assets.concrete} castShadow receiveShadow />
      <group ref={drum} position-y={0.86}>
        <mesh geometry={assets.drum} material={assets.white} castShadow />
        <mesh geometry={assets.glass} material={assets.glassMat} />
        <mesh geometry={assets.cap} material={assets.white} castShadow />
        <mesh geometry={assets.kite} material={assets.kiteMat} position={[0, 0.15, 0]} />
      </group>
    </group>
  );
}

/* ---------------------------------- Atal Bridge ---------------------------------- */

function AtalBridge({ onSelect }: { onSelect: (id: LandmarkId) => void }) {
  const assets = useMemo(() => {
    const cx = riverX(ATAL_Z);
    const half = 0.86;
    const N = 18;
    const frames: THREE.BufferGeometry[] = [];
    const panels: THREE.BufferGeometry[] = [];
    const colors = ['#E2574C', '#F2B134', '#2F6FB5', '#2FA37A', '#F27B2E', '#C2185B'];
    // The roof rises and falls along the span like a kite's tail.
    const roofY = (t: number) => 0.13 + Math.sin(t * Math.PI) * 0.05 + Math.sin(t * Math.PI * 4) * 0.012;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = cx - half + t * half * 2;
      const y = roofY(t);
      for (const side of [-1, 1]) frames.push(new THREE.BoxGeometry(0.006, y - 0.06, 0.006).translate(x, 0.06 + (y - 0.06) / 2, side * 0.05));
      frames.push(new THREE.BoxGeometry(0.006, 0.006, 0.106).translate(x, y, 0));
      if (i < N) {
        const t2 = (i + 1) / N;
        const y2 = roofY(t2);
        const dx = (half * 2) / N;
        const len = Math.hypot(dx, y2 - y);
        const panel = new THREE.BoxGeometry(len, 0.004, 0.11)
          .rotateZ(Math.atan2(y2 - y, dx))
          .translate(x + dx / 2, (y + y2) / 2 + 0.004, 0);
        const color = new THREE.Color(colors[i % colors.length]);
        const count = panel.attributes.position.count;
        const arr = new Float32Array(count * 3);
        for (let k = 0; k < count; k++) arr.set([color.r, color.g, color.b], k * 3);
        panel.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        panels.push(panel);
      }
    }
    const deck = mergeGeometries([
      new THREE.BoxGeometry(half * 2 + 0.04, 0.016, 0.1).translate(cx, 0.06, 0),
      new THREE.BoxGeometry(half * 2, 0.02, 0.004).translate(cx, 0.078, 0.048),
      new THREE.BoxGeometry(half * 2, 0.02, 0.004).translate(cx, 0.078, -0.048),
      ...[-0.3, 0, 0.3].map((o) => new THREE.CylinderGeometry(0.018, 0.022, 0.06, 10).translate(cx + o, 0.03, 0)),
    ])!;
    return {
      deck,
      frames: mergeGeometries(frames)!,
      panels: mergeGeometries(panels)!,
      deckMat: new THREE.MeshStandardMaterial({ color: '#D8D3C7', roughness: 0.6 }),
      steel: new THREE.MeshStandardMaterial({ color: '#E9ECEF', metalness: 0.6, roughness: 0.3 }),
      fabric: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }),
    };
  }, []);
  useDispose(useMemo(() => Object.values(assets), [assets]));
  return (
    <group position={[0, 0, ATAL_Z]} {...clickable('atal-bridge', onSelect)}>
      <mesh geometry={assets.deck} material={assets.deckMat} castShadow receiveShadow />
      <mesh geometry={assets.frames} material={assets.steel} castShadow />
      <mesh geometry={assets.panels} material={assets.fabric} castShadow />
    </group>
  );
}

/* --------------------------------- Kankaria Lake --------------------------------- */

function Kankaria({ animate, onSelect }: { animate: boolean; onSelect: (id: LandmarkId) => void }) {
  const train = useRef<THREE.Group>(null);
  const assets = useMemo(
    () => ({
      lawn: new THREE.CircleGeometry(KANKARIA.park, 64).rotateX(-Math.PI / 2).translate(0, 0.006, 0),
      promenade: new THREE.RingGeometry(KANKARIA.lake, KANKARIA.lake + 0.07, 34).rotateX(-Math.PI / 2).translate(0, 0.008, 0),
      track: new THREE.RingGeometry(KANKARIA.lake + 0.105, KANKARIA.lake + 0.115, 64).rotateX(-Math.PI / 2).translate(0, 0.009, 0),
      // 34-sided, like the real lake.
      water: new THREE.CircleGeometry(KANKARIA.lake, 34).rotateX(-Math.PI / 2).translate(0, 0.01, 0),
      island: new THREE.CylinderGeometry(0.1, 0.11, 0.014, 34).translate(0, 0.012, 0),
      causeway: new THREE.BoxGeometry(0.035, 0.01, KANKARIA.lake - 0.1).translate(0, 0.014, 0.1 + (KANKARIA.lake - 0.1) / 2),
      pavilion: mergeGeometries([
        new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12).translate(0, 0.039, 0),
        new THREE.SphereGeometry(0.032, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.059, 0),
      ])!,
      car: new THREE.BoxGeometry(0.04, 0.022, 0.024).translate(0, 0.02, 0),
      lawnMat: new THREE.MeshStandardMaterial({ color: '#79A651', roughness: 0.95 }),
      stone: new THREE.MeshStandardMaterial({ color: '#D9CFBC', roughness: 0.85 }),
      rail: new THREE.MeshStandardMaterial({ color: '#6E6458', roughness: 0.7 }),
      waterMat: new THREE.MeshStandardMaterial({ color: '#3F8696', roughness: 0.12, metalness: 0.2 }),
      islandMat: new THREE.MeshStandardMaterial({ color: '#6E9C48', roughness: 0.95 }),
      white: new THREE.MeshStandardMaterial({ color: '#F4F0E6', roughness: 0.5 }),
      red: new THREE.MeshStandardMaterial({ color: '#D93A2B', roughness: 0.5 }),
      yellow: new THREE.MeshStandardMaterial({ color: '#F2B134', roughness: 0.5 }),
    }),
    []
  );
  useDispose(useMemo(() => Object.values(assets), [assets]));
  useFrame((_, delta) => {
    if (animate && train.current) train.current.rotation.y -= delta * 0.18;
  });
  const r = KANKARIA.lake + 0.11;
  return (
    <group position={[KANKARIA.x, 0, KANKARIA.z]} {...clickable('kankaria-lake', onSelect)}>
      <mesh geometry={assets.lawn} material={assets.lawnMat} receiveShadow />
      <mesh geometry={assets.promenade} material={assets.stone} receiveShadow />
      <mesh geometry={assets.track} material={assets.rail} />
      <mesh geometry={assets.water} material={assets.waterMat} />
      <mesh geometry={assets.causeway} material={assets.stone} receiveShadow />
      <mesh geometry={assets.island} material={assets.islandMat} receiveShadow />
      <mesh geometry={assets.pavilion} material={assets.white} castShadow />
      {/* Toy train running round the lake. */}
      <group ref={train}>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = i * 0.11;
          return (
            <mesh
              key={i}
              geometry={assets.car}
              material={i === 0 ? assets.red : i % 2 ? assets.yellow : assets.red}
              position={[Math.cos(a) * r, 0, Math.sin(a) * r]}
              rotation-y={-a - Math.PI / 2}
              castShadow
            />
          );
        })}
      </group>
    </group>
  );
}

/* ------------------------------------- Kites ------------------------------------- */

function Kites({ animate, lowPower }: { animate: boolean; lowPower: boolean }) {
  const kites = useMemo(() => {
    const rand = seeded(1401);
    const count = lowPower ? 8 : 18;
    return Array.from({ length: count }, (_, i) => {
      // Flown from old-city rooftops and both riverfronts.
      const z = OLD_CITY.zMin + rand() * (OLD_CITY.zMax - OLD_CITY.zMin + 1.2);
      const x = i % 3 === 0 ? riverX(z) - 0.6 - rand() * 0.4 : riverX(z) + 1.0 + rand() * 0.9;
      return { ax: x, az: z, h: 0.9 + rand() * 0.9, dx: (rand() - 0.5) * 0.6, dz: -0.3 - rand() * 0.4, phase: rand() * 6, color: KITE_COLORS[i % KITE_COLORS.length] };
    });
  }, [lowPower]);
  const assets = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0.06), new THREE.Vector2(0.045, 0), new THREE.Vector2(0, -0.07), new THREE.Vector2(-0.045, 0)]);
    const strings = new THREE.BufferGeometry();
    strings.setAttribute('position', new THREE.BufferAttribute(new Float32Array(kites.length * 6), 3));
    return {
      kite: new THREE.ShapeGeometry(shape),
      mat: new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.6 }),
      strings,
      line: new THREE.LineBasicMaterial({ color: '#F4F0E6', transparent: true, opacity: 0.5 }),
    };
  }, [kites]);
  useDispose(useMemo(() => Object.values(assets), [assets]));
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const color = new THREE.Color();
    kites.forEach((k, i) => mesh.setColorAt(i, color.set(k.color)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [kites]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = animate ? clock.elapsedTime : 0;
    const pos = assets.strings.attributes.position as THREE.BufferAttribute;
    kites.forEach((k, i) => {
      const x = k.ax + k.dx + Math.sin(t * 0.7 + k.phase) * 0.06;
      const y = k.h + Math.sin(t * 1.1 + k.phase) * 0.05;
      const z = k.az + k.dz + Math.cos(t * 0.6 + k.phase) * 0.05;
      tmpQ.setFromEuler(tmpE.set(-0.5, k.phase, Math.sin(t * 1.6 + k.phase) * 0.35));
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(1, 1, 1));
      mesh.setMatrixAt(i, tmpM);
      pos.setXYZ(i * 2, k.ax, 0.15, k.az);
      pos.setXYZ(i * 2 + 1, x, y - 0.06, z);
    });
    mesh.instanceMatrix.needsUpdate = true;
    pos.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={ref} args={[assets.kite, assets.mat, kites.length]} frustumCulled={false} />
      <lineSegments geometry={assets.strings} material={assets.line} frustumCulled={false} />
    </group>
  );
}

/* ------------------------------------- Labels ------------------------------------- */

function LandmarkLabels({ selected, onSelect }: { selected: LandmarkId | null; onSelect: (id: LandmarkId) => void }) {
  return (
    <>
      {LANDMARKS.map((l) => (
        <Html key={l.id} position={[l.position[0], l.labelY, l.position[1]]} center zIndexRange={[5, 0]} className="hq-city-label-wrap">
          <button
            type="button"
            className="hq-landmark-label"
            data-selected={selected === l.id}
            tabIndex={-1}
            onClick={() => onSelect(l.id)}
          >
            <span aria-hidden="true">{l.emoji}</span>
            <span className="hq-landmark-name">{l.name}</span>
          </button>
        </Html>
      ))}
    </>
  );
}

export function CityLandmarks({ selected, animate, lowPower, onSelect }: Props) {
  useEffect(() => () => void (document.body.style.cursor = ''), []);
  return (
    <group>
      <OldCity onSelect={onSelect} />
      <ManekChowk selected={selected === 'manek-chowk'} lowPower={lowPower} onSelect={onSelect} />
      <PatangHotel animate={animate} onSelect={onSelect} />
      <AtalBridge onSelect={onSelect} />
      <Kankaria animate={animate} onSelect={onSelect} />
      <Kites animate={animate} lowPower={lowPower} />
      <LandmarkLabels selected={selected} onSelect={onSelect} />
    </group>
  );
}
