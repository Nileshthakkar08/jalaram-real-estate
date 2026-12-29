'use client';

/**
 * Famous Ahmedabad places in the miniature city: the walled Old City with its pols, Teen Darwaza,
 * Bhadra Fort and Jama Masjid; the Manek Chowk night food market; Patang Hotel's revolving top;
 * Atal Bridge's kite-coloured roof; Kankaria Lake with its island garden and toy train; and kites
 * over the riverfront; the cricket stadium at Motera; Sindhu Bhavan Road's café boulevard; and tower
 * clusters labelled by area. Stylised and procedural (no downloaded models); everything is disposed.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';
import { FACADE_STYLE, createFacadeMaterial, withStyleAttribute } from './facade-material';
import { MANEK, manekStalls, manekTables } from './places/manek/layout';
import type { CastShown } from './places/cast';
import { ATAL_Z, KANKARIA, OLD_CITY, PATANG, SINDHU, SKYLINES, STADIUM, inOldCity, riverX, seeded } from './shared';

type Props = {
  selected: LandmarkId | null;
  animate: boolean;
  lowPower: boolean;
  onSelect: (id: LandmarkId) => void;
  /** Animated characters on show at a place: its stylised figures step aside for them. */
  castShown?: CastShown | null;
};

/* ---------- fixed spots inside the old city ---------- */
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

const STEAM_PER_CHEF = 3;

function ManekChowk({ selected, animate, lowPower, onSelect, hideCooks = false, hideCrowd = false }: { selected: boolean; animate: boolean; lowPower: boolean; onSelect: (id: LandmarkId) => void; hideCooks?: boolean; hideCrowd?: boolean }) {
  const data = useMemo(() => {
    const rand = seeded(77);
    // Food stalls line the edges of the square, facing in.
    const stalls = manekStalls().map((s) => ({ x: s.x, z: s.z, rot: s.rot, color: CANOPY_COLORS[s.palette % CANOPY_COLORS.length] }));
    const hw = MANEK.w / 2 - 0.04;
    const hd = MANEK.d / 2 - 0.04;
    const tables = manekTables();
    // Chefs behind the first stalls on the two long sides, cooking on a tawa (gotala dosa, ghughra
    // sandwich…); diners at the tables. Both move only when the city animates.
    const chefs: { x: number; z: number; rot: number; tawaX: number; tawaZ: number; phase: number }[] = [];
    for (const s of stalls.slice(0, lowPower ? 3 : 6)) {
      chefs.push({
        x: s.x - Math.sin(s.rot) * 0.032,
        z: s.z - Math.cos(s.rot) * 0.032,
        rot: s.rot,
        tawaX: s.x,
        tawaZ: s.z,
        phase: rand() * Math.PI * 2,
      });
    }
    const diners: { x: number; z: number; color: string; phase: number }[] = [];
    for (const t of tables) {
      for (const side of lowPower ? [-1] : [-1, 1]) {
        diners.push({ x: t.x + side * 0.024, z: t.z, color: PEOPLE_COLORS[Math.floor(rand() * PEOPLE_COLORS.length)], phase: rand() * Math.PI * 2 });
      }
    }
    const people: { x: number; z: number; color: string }[] = [];
    const count = lowPower ? 16 : 40;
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
    return { stalls, tables, people, bulbs, chefs, diners };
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
      hat: new THREE.CylinderGeometry(0.0065, 0.0048, 0.013, 8).translate(0, 0.04, 0),
      tawa: new THREE.CylinderGeometry(0.014, 0.014, 0.002, 12).translate(0, 0.028, 0),
      puff: new THREE.SphereGeometry(0.008, 6, 4),
      plazaMat: new THREE.MeshStandardMaterial({ color: '#B7A68A', roughness: 0.95 }),
      cartMat: new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.6 }),
      canopyMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
      tableMat: new THREE.MeshStandardMaterial({ color: '#8C5A3B', roughness: 0.7 }),
      personMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
      bulbMat: new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFC861', emissiveIntensity: 1.6 }),
      chefMat: new THREE.MeshStandardMaterial({ color: '#FAFAF7', roughness: 0.7 }),
      tawaMat: new THREE.MeshStandardMaterial({ color: '#2B2B2B', roughness: 0.4, metalness: 0.5 }),
      steamMat: new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, depthWrite: false, roughness: 1 }),
    }),
    []
  );
  useDispose(useMemo(() => Object.values(assets), [assets]));

  const cartRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const tableRef = useRef<THREE.InstancedMesh>(null);
  const personRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const chefRef = useRef<THREE.InstancedMesh>(null);
  const hatRef = useRef<THREE.InstancedMesh>(null);
  const tawaRef = useRef<THREE.InstancedMesh>(null);
  const steamRef = useRef<THREE.InstancedMesh>(null);
  const dinerRef = useRef<THREE.InstancedMesh>(null);

  // Pose chefs, diners and steam for time t (seconds); t = 0 is the still pose used without motion.
  const pose = useCallback((t: number) => {
    data.chefs.forEach((c, i) => {
      const bob = t ? Math.sin(t * 6 + c.phase) * 0.002 : 0;
      const turn = t ? Math.sin(t * 2.2 + c.phase) * 0.25 : 0;
      // Chefs are drawn a little larger than the crowd so they read as the cooks behind the carts.
      tmpM.compose(tmpP.set(c.x, 0.013 + bob, c.z), tmpQ.setFromEuler(tmpE.set(0, c.rot + turn, 0)), tmpS.set(1.35, 1.35, 1.35));
      chefRef.current?.setMatrixAt(i, tmpM);
      hatRef.current?.setMatrixAt(i, tmpM);
      for (let k = 0; k < STEAM_PER_CHEF; k++) {
        const rise = t ? ((t * 0.35 + k / STEAM_PER_CHEF + c.phase) % 1) : 0;
        const size = t ? 1 - rise * 0.7 : 0.0001;
        steamRef.current?.setMatrixAt(i * STEAM_PER_CHEF + k, tmpM.compose(tmpP.set(c.tawaX + Math.sin(rise * 9 + k) * 0.006, 0.045 + rise * 0.05, c.tawaZ), tmpQ.identity(), tmpS.set(size, size, size)));
      }
    });
    data.diners.forEach((d, i) => {
      const bob = t ? Math.max(0, Math.sin(t * 3 + d.phase)) * 0.0015 : 0;
      dinerRef.current?.setMatrixAt(i, tmpM.makeTranslation(d.x, 0.013 + bob, d.z));
    });
    for (const mesh of [chefRef.current, hatRef.current, steamRef.current, dinerRef.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
  }, [data]);
  const moving = animate && !lowPower;
  useEffect(() => {
    if (!moving) pose(0);
  }, [moving, pose]);
  useFrame(({ clock }) => {
    if (moving) pose(clock.elapsedTime || 0.001);
  });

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
    data.chefs.forEach((c, i) => tawaRef.current?.setMatrixAt(i, tmpM.compose(tmpP.set(c.tawaX, 0.013, c.tawaZ), tmpQ.identity(), tmpS.set(1, 1, 1))));
    data.diners.forEach((d, i) => dinerRef.current?.setColorAt(i, color.set(d.color)));
    pose(0);
    for (const mesh of [cartRef.current, canopyRef.current, tableRef.current, personRef.current, bulbRef.current, chefRef.current, hatRef.current, tawaRef.current, steamRef.current, dinerRef.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [data, pose]);

  const food = LANDMARKS.find((l) => l.id === 'manek-chowk')!.foods ?? [];
  const handlers = clickable('manek-chowk', onSelect);
  return (
    <group {...handlers}>
      <mesh geometry={assets.plaza} material={assets.plazaMat} position={[MANEK.x, 0.009, MANEK.z]} receiveShadow />
      <instancedMesh ref={cartRef} args={[assets.cart, assets.cartMat, data.stalls.length]} castShadow />
      <instancedMesh ref={canopyRef} args={[assets.canopy, assets.canopyMat, data.stalls.length]} castShadow />
      <instancedMesh ref={tableRef} args={[assets.table, assets.tableMat, data.tables.length]} />
      <instancedMesh ref={personRef} args={[assets.person, assets.personMat, data.people.length]} castShadow visible={!hideCrowd} />
      <instancedMesh ref={bulbRef} args={[assets.bulb, assets.bulbMat, data.bulbs.length]} />
      <instancedMesh ref={chefRef} args={[assets.person, assets.chefMat, data.chefs.length]} castShadow visible={!hideCooks} />
      <instancedMesh ref={hatRef} args={[assets.hat, assets.chefMat, data.chefs.length]} visible={!hideCooks} />
      <instancedMesh ref={tawaRef} args={[assets.tawa, assets.tawaMat, data.chefs.length]} visible={!hideCooks} />
      <instancedMesh ref={steamRef} args={[assets.puff, assets.steamMat, data.chefs.length * STEAM_PER_CHEF]} visible={moving && !hideCooks} frustumCulled={false} />
      <instancedMesh ref={dinerRef} args={[assets.person, assets.personMat, data.diners.length]} castShadow visible={!hideCrowd} />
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

/* ------------------------------- Motera stadium ------------------------------- */

function MoteraStadium({ onSelect }: { onSelect: (id: LandmarkId) => void }) {
  const assets = useMemo(() => {
    // Seating bowl: a lathe profile rising from the pitch edge to the outer wall (unit circle, then
    // scaled to the stadium's oval).
    const profile = [
      new THREE.Vector2(0.62, 0.004),
      new THREE.Vector2(0.64, 0.02),
      new THREE.Vector2(0.84, 0.1),
      new THREE.Vector2(0.97, 0.13),
      new THREE.Vector2(1, 0.13),
      new THREE.Vector2(1, 0.004),
    ];
    const mast = new THREE.CylinderGeometry(0.006, 0.008, 0.26, 6).translate(0, 0.13, 0);
    return {
      ground: new THREE.CircleGeometry(1.06, 48).rotateX(-Math.PI / 2).translate(0, 0.004, 0),
      bowl: new THREE.LatheGeometry(profile, 56),
      roof: new THREE.RingGeometry(0.8, 1.01, 56).rotateX(-Math.PI / 2).translate(0, 0.142, 0),
      pitch: new THREE.CircleGeometry(0.62, 48).rotateX(-Math.PI / 2).translate(0, 0.006, 0),
      strip: new THREE.BoxGeometry(0.05, 0.002, 0.16).translate(0, 0.008, 0),
      mast,
      lamp: new THREE.BoxGeometry(0.045, 0.02, 0.012).translate(0, 0.27, 0),
      paving: new THREE.MeshStandardMaterial({ color: '#CFCAC0', roughness: 0.9 }),
      seats: new THREE.MeshStandardMaterial({ color: '#3D6FB0', roughness: 0.7, side: THREE.DoubleSide }),
      roofMat: new THREE.MeshStandardMaterial({ color: '#F2F0EA', roughness: 0.45, side: THREE.DoubleSide }),
      grass: new THREE.MeshStandardMaterial({ color: '#4E9A3F', roughness: 0.95 }),
      clay: new THREE.MeshStandardMaterial({ color: '#D8BF93', roughness: 0.9 }),
      steel: new THREE.MeshStandardMaterial({ color: '#8A8F94', roughness: 0.5, metalness: 0.4 }),
      light: new THREE.MeshStandardMaterial({ color: '#FFF6D8', emissive: '#FFE9A8', emissiveIntensity: 1.8 }),
    };
  }, []);
  useDispose(useMemo(() => Object.values(assets), [assets]));
  // Floodlight masts stand just outside the bowl on the diagonals, leaning their lamps inwards.
  const masts = [45, 135, 225, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return { x: Math.cos(a) * (STADIUM.rx + 0.05), z: Math.sin(a) * (STADIUM.rz + 0.05), rot: -a + Math.PI / 2 };
  });
  return (
    <group position={[STADIUM.x, 0, STADIUM.z]} {...clickable('motera-stadium', onSelect)}>
      <group scale={[STADIUM.rx, 1, STADIUM.rz]}>
        <mesh geometry={assets.ground} material={assets.paving} receiveShadow />
        <mesh geometry={assets.pitch} material={assets.grass} receiveShadow />
        <mesh geometry={assets.bowl} material={assets.seats} castShadow receiveShadow />
        <mesh geometry={assets.roof} material={assets.roofMat} castShadow />
      </group>
      <mesh geometry={assets.strip} material={assets.clay} />
      {masts.map((m, i) => (
        <group key={i} position={[m.x, 0, m.z]} rotation-y={m.rot}>
          <mesh geometry={assets.mast} material={assets.steel} castShadow />
          <mesh geometry={assets.lamp} material={assets.light} />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------- Tower clusters ------------------------------- */

const TOWER_GLASS = ['#7FA6C2', '#8FB3C9', '#6E93B0', '#A7BFCF', '#5F8AA8'];

/** Writes one instance per item: position, y rotation, scale and (optional) colour. */
function fillInstances(
  mesh: THREE.InstancedMesh | null,
  items: { x: number; y?: number; z: number; rot?: number; sx?: number; sy?: number; sz?: number; color?: string }[]
) {
  if (!mesh) return;
  const color = new THREE.Color();
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, tmpM.compose(tmpP.set(it.x, it.y ?? 0, it.z), tmpQ.setFromEuler(tmpE.set(0, it.rot ?? 0, 0)), tmpS.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1)));
    if (it.color) mesh.setColorAt(i, color.set(it.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Picks a landmark from a click on one of several instanced meshes that share a group. */
function clickableInstances(ids: LandmarkId[], idOf: (mesh: THREE.Object3D, instance: number) => LandmarkId | undefined, onSelect: (id: LandmarkId) => void) {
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
      const id = e.instanceId === undefined ? undefined : idOf(e.object, e.instanceId);
      if (id && ids.includes(id)) onSelect(id);
    },
  };
}

function Skylines({ onSelect }: { onSelect: (id: LandmarkId) => void }) {
  const data = useMemo(() => {
    const towers: { id: LandmarkId; x: number; z: number; sx: number; sy: number; sz: number; color: string }[] = [];
    const crowns: { id: LandmarkId; x: number; y: number; z: number }[] = [];
    const plazas: { id: LandmarkId; x: number; z: number; sx: number; sz: number }[] = [];
    SKYLINES.forEach((site, n) => {
      const rand = seeded(9100 + n * 17);
      plazas.push({ id: site.id, x: site.x, z: site.z, sx: site.r, sz: site.r });
      // 4 towers round the centre plus a taller one with a crown, all within the reserved disc.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + rand() * 0.6;
        const d = site.r * (0.45 + rand() * 0.2);
        const w = 0.07 + rand() * 0.03;
        towers.push({ id: site.id, x: site.x + Math.cos(a) * d, z: site.z + Math.sin(a) * d, sx: w, sy: 0.45 + rand() * 0.25, sz: w, color: TOWER_GLASS[(i + n) % TOWER_GLASS.length] });
      }
      const h = 0.8 + rand() * 0.12;
      towers.push({ id: site.id, x: site.x, z: site.z, sx: 0.09, sy: h, sz: 0.09, color: TOWER_GLASS[(n + 4) % TOWER_GLASS.length] });
      crowns.push({ id: site.id, x: site.x, y: h, z: site.z });
    });
    return { towers, crowns, plazas };
  }, []);
  const assets = useMemo(
    () => ({
      tower: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      crown: new THREE.CylinderGeometry(0.018, 0.04, 0.08, 4).rotateY(Math.PI / 4).translate(0, 0.04, 0),
      plaza: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2).translate(0, 0.005, 0),
      plazaMat: new THREE.MeshStandardMaterial({ color: '#CFCAC0', roughness: 0.9 }),
      crownMat: new THREE.MeshStandardMaterial({ color: '#E9E4D8', roughness: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0.35, emissive: '#1F4560', emissiveIntensity: 0.12 }),
    }),
    []
  );
  useDispose(useMemo(() => Object.values(assets), [assets]));
  const towerRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const plazaRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    fillInstances(towerRef.current, data.towers);
    fillInstances(crownRef.current, data.crowns);
    fillInstances(plazaRef.current, data.plazas.map((p) => ({ ...p, sy: 1 })));
  }, [data]);
  const handlers = clickableInstances(
    SKYLINES.map((s) => s.id),
    (mesh, i) => (mesh === towerRef.current ? data.towers[i]?.id : mesh === crownRef.current ? data.crowns[i]?.id : data.plazas[i]?.id),
    onSelect
  );
  return (
    <group {...handlers}>
      <instancedMesh ref={plazaRef} args={[assets.plaza, assets.plazaMat, data.plazas.length]} receiveShadow />
      <instancedMesh ref={towerRef} args={[assets.tower, assets.glass, data.towers.length]} castShadow receiveShadow />
      <instancedMesh ref={crownRef} args={[assets.crown, assets.crownMat, data.crowns.length]} castShadow />
    </group>
  );
}

/* ----------------------------- Sindhu Bhavan Road ----------------------------- */

const AWNING_COLORS = ['#7A4E2D', '#2F6F5A', '#C2185B', '#F2B134', '#3F6FB5', '#D9774E'];

function SindhuBhavanRoad({ lowPower, onSelect }: { lowPower: boolean; onSelect: (id: LandmarkId) => void }) {
  const data = useMemo(() => {
    const perSide = lowPower ? 3 : 5;
    const half = SINDHU.len / 2;
    const cafes: { x: number; z: number; rot: number; color: string }[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        const x = -half + 0.05 + (i / (perSide - 1)) * (SINDHU.len - 0.1);
        cafes.push({ x, z: side * 0.1, rot: side > 0 ? Math.PI : 0, color: AWNING_COLORS[(i * 2 + (side > 0 ? 1 : 0)) % AWNING_COLORS.length] });
      }
    }
    const lamps: { x: number; z: number }[] = [];
    for (let i = 0; i <= 6; i++) lamps.push({ x: -half + (i / 6) * SINDHU.len, z: i % 2 ? 0.045 : -0.045 });
    return { cafes, lamps };
  }, [lowPower]);
  const assets = useMemo(
    () => ({
      road: new THREE.BoxGeometry(SINDHU.len, 0.003, 0.06).translate(0, 0.0045, 0),
      walk: new THREE.BoxGeometry(SINDHU.len, 0.004, 0.2).translate(0, 0.003, 0),
      // Café: walls with a lit window on the street side, one geometry per material.
      cafe: new THREE.BoxGeometry(0.075, 0.045, 0.05).translate(0, 0.0225, 0),
      window: new THREE.BoxGeometry(0.06, 0.022, 0.002).translate(0, 0.018, 0.026),
      awning: new THREE.BoxGeometry(0.078, 0.004, 0.02).translate(0, 0.036, 0.034),
      pole: new THREE.CylinderGeometry(0.0018, 0.0018, 0.05, 5).translate(0, 0.025, 0),
      bulb: new THREE.SphereGeometry(0.006, 8, 6).translate(0, 0.052, 0),
      asphalt: new THREE.MeshStandardMaterial({ color: '#3B3E42', roughness: 0.9 }),
      paving: new THREE.MeshStandardMaterial({ color: '#D6CFC2', roughness: 0.9 }),
      wall: new THREE.MeshStandardMaterial({ color: '#F1ECE2', roughness: 0.7 }),
      glow: new THREE.MeshStandardMaterial({ color: '#FFE3A6', emissive: '#FFC861', emissiveIntensity: 1.2 }),
      awningMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
      steel: new THREE.MeshStandardMaterial({ color: '#5E6266', roughness: 0.6 }),
    }),
    []
  );
  useDispose(useMemo(() => Object.values(assets), [assets]));
  const cafeRef = useRef<THREE.InstancedMesh>(null);
  const windowRef = useRef<THREE.InstancedMesh>(null);
  const awningRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    fillInstances(cafeRef.current, data.cafes.map(({ x, z, rot }) => ({ x, z, rot })));
    fillInstances(windowRef.current, data.cafes.map(({ x, z, rot }) => ({ x, z, rot })));
    fillInstances(awningRef.current, data.cafes);
    fillInstances(poleRef.current, data.lamps);
    fillInstances(bulbRef.current, data.lamps);
  }, [data]);
  const n = data.cafes.length;
  return (
    <group position={[SINDHU.x, 0, SINDHU.z]} {...clickable('sindhu-bhavan-road', onSelect)}>
      <mesh geometry={assets.walk} material={assets.paving} receiveShadow />
      <mesh geometry={assets.road} material={assets.asphalt} receiveShadow />
      <instancedMesh key={`c${n}`} ref={cafeRef} args={[assets.cafe, assets.wall, n]} castShadow receiveShadow />
      <instancedMesh key={`w${n}`} ref={windowRef} args={[assets.window, assets.glow, n]} />
      <instancedMesh key={`a${n}`} ref={awningRef} args={[assets.awning, assets.awningMat, n]} castShadow />
      <instancedMesh ref={poleRef} args={[assets.pole, assets.steel, data.lamps.length]} />
      <instancedMesh ref={bulbRef} args={[assets.bulb, assets.glow, data.lamps.length]} />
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

export function CityLandmarks({ selected, animate, lowPower, onSelect, castShown }: Props) {
  const manekCast = castShown?.place === 'manek-chowk' ? castShown : null;
  useEffect(() => () => void (document.body.style.cursor = ''), []);
  return (
    <group>
      <OldCity onSelect={onSelect} />
      <ManekChowk selected={selected === 'manek-chowk'} animate={animate} lowPower={lowPower} onSelect={onSelect} hideCooks={manekCast?.vendors} hideCrowd={manekCast?.visitors} />
      <PatangHotel animate={animate} onSelect={onSelect} />
      <AtalBridge onSelect={onSelect} />
      <Kankaria animate={animate} onSelect={onSelect} />
      <MoteraStadium onSelect={onSelect} />
      <Skylines onSelect={onSelect} />
      <SindhuBhavanRoad lowPower={lowPower} onSelect={onSelect} />
      <Kites animate={animate} lowPower={lowPower} />
      <LandmarkLabels selected={selected} onSelect={onSelect} />
    </group>
  );
}
