'use client';

/**
 * The food and equipment on each cooking cart, moved by the station timelines in stations.ts:
 * the dosa tawa, batter and filling; the pav bhaji pan, bhaji, butter and pav; the sandwich board,
 * bread, layers and clamshell grill. Also steam and smoke, and the tool in the vendor's hand.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HeldProp, type HeldKind } from '@/components/three/characters/held-props';
import type { PlaceClock } from '@/components/three/characters/place-clock';
import { seeded } from '../../shared';
import { COUNTER_TOP } from './layout';
import { DOSA_MAX_RADIUS, dosaState, pavBhajiState, sandwichState, stationPlace, stationTime, type StationId, type Tool } from './stations';

const BATTER = new THREE.Color('#F2E6C8');
const GOLDEN = new THREE.Color('#C98A35');
const PAV_RAW = new THREE.Color('#EBCB92');
const PAV_TOAST = new THREE.Color('#BF7C3A');
const BREAD = new THREE.Color('#F1E0B8');
const BREAD_TOAST = new THREE.Color('#C48A45');

function useAssets<T extends Record<string, { dispose: () => void }>>(make: () => T): T {
  const assets = useMemo(make, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  return assets;
}

const metal = () => new THREE.MeshStandardMaterial({ color: '#2B2B2B', roughness: 0.4, metalness: 0.55 });
const steel = () => new THREE.MeshStandardMaterial({ color: '#C9CED3', roughness: 0.35, metalness: 0.7 });

/** Rising puffs of steam or smoke above `origin` while `active()` is true. */
export function Puffs({ origin, count, color, opacity, size, active, running }: { origin: [number, number, number]; count: number; color: string; opacity: number; size: number; active: () => boolean; running: boolean }) {
  const assets = useAssets(() => ({ geometry: new THREE.SphereGeometry(size, 6, 4), material: new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 }) }));
  const ref = useRef<THREE.InstancedMesh>(null);
  const phases = useMemo(() => {
    const rand = seeded(count * 7 + Math.round(origin[0] * 1000));
    return Array.from({ length: count }, () => ({ offset: rand(), drift: (rand() - 0.5) * 0.004 }));
  }, [count, origin]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const time = useRef(0);
  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const on = running && active();
    mesh.visible = on;
    if (!on) return;
    time.current += Math.min(delta, 0.1);
    phases.forEach((p, i) => {
      const k = (time.current * 0.45 + p.offset) % 1;
      const s = 0.6 + k * 1.2;
      m.makeScale(s, s, s).setPosition(origin[0] + p.drift + Math.sin(k * 7 + i) * 0.0015, origin[1] + k * 0.03, origin[2] + p.drift * 0.5);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    (mesh.material as THREE.MeshStandardMaterial).opacity = opacity;
  });
  return <instancedMesh ref={ref} args={[assets.geometry, assets.material, count]} frustumCulled={false} visible={false} />;
}

/** Every tool a vendor uses, in the hand; only the one the timeline names is visible. */
export function ToolInHand({ kinds, current }: { kinds: HeldKind[]; current: () => Tool }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const tool = current();
    kinds.forEach((k, i) => {
      const g = groups.current[i];
      if (g) g.visible = k === tool;
    });
  });
  return (
    <>
      {kinds.map((k, i) => (
        <group key={k} ref={(g) => void (groups.current[i] = g)} visible={false}>
          <HeldProp kind={k} />
        </group>
      ))}
    </>
  );
}

/** A steel plate with whatever is on it, slid across the counter at the hand-over. */
function usePlate() {
  return useAssets(() => ({ plate: new THREE.CylinderGeometry(0.0055, 0.0047, 0.0005, 18), plateMat: steel() }));
}

/* --------------------------------- Gotala dosa --------------------------------- */

export function DosaStation({ clock, running }: { clock: PlaceClock; running: boolean }) {
  const place = useMemo(() => stationPlace('dosa'), []);
  const a = useAssets(() => ({
    tawa: new THREE.BoxGeometry(0.036, 0.0016, 0.021),
    bowl: new THREE.CylinderGeometry(0.0042, 0.0034, 0.004, 14, 1, true),
    bowlBase: new THREE.CircleGeometry(0.0039, 14).rotateX(-Math.PI / 2),
    disc: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
    roll: new THREE.CylinderGeometry(0.0022, 0.0022, 0.017, 12).rotateZ(Math.PI / 2),
    dot: new THREE.SphereGeometry(0.0007, 6, 4),
    bit: new THREE.BoxGeometry(0.0011, 0.0006, 0.0011),
    metalMat: metal(),
    bowlMat: steel(),
    batterMat: new THREE.MeshStandardMaterial({ color: BATTER, roughness: 0.75 }),
    rollMat: new THREE.MeshStandardMaterial({ color: GOLDEN, roughness: 0.6 }),
    butterMat: new THREE.MeshStandardMaterial({ color: '#F6E27A', roughness: 0.4 }),
    bitMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
  }));
  const plate = usePlate();
  const tawaAt = { x: place.x - 0.005, y: COUNTER_TOP + 0.0008, z: place.z - 0.004 };
  const plateAt = { x: place.x + 0.013, y: COUNTER_TOP + 0.0003, z: place.z + 0.007 };
  const disc = useRef<THREE.Mesh>(null);
  const roll = useRef<THREE.Mesh>(null);
  const dots = useRef<THREE.InstancedMesh>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const plateRef = useRef<THREE.Group>(null);
  const layout = useMemo(() => {
    const rand = seeded(41);
    // Onion, capsicum, tomato, cheese: the gotala topping.
    const colors = ['#E9D8C4', '#4C8C3A', '#C8432C', '#F3D36B'];
    return {
      dots: Array.from({ length: 6 }, (_, i) => ({ a: (i / 6) * Math.PI * 2, r: 0.0055 })),
      bits: Array.from({ length: 30 }, () => ({ a: rand() * Math.PI * 2, r: Math.sqrt(rand()), color: colors[Math.floor(rand() * colors.length)], spin: rand() * 6 })),
    };
  }, []);
  useEffect(() => {
    const color = new THREE.Color();
    layout.bits.forEach((b, i) => bits.current?.setColorAt(i, color.set(b.color)));
    if (bits.current?.instanceColor) bits.current.instanceColor.needsUpdate = true;
  }, [layout]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const y = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = dosaState(stationTime('dosa', clock.t));
    const surface = tawaAt.y + 0.0009;
    if (disc.current) {
      disc.current.visible = s.radius > 0 && s.fold < 0.6;
      disc.current.scale.set(s.radius, 1, s.radius * (1 - s.fold * 0.7));
      (disc.current.material as THREE.MeshStandardMaterial).color.copy(BATTER).lerp(GOLDEN, s.brown);
    }
    if (roll.current) {
      const shown = s.fold >= 0.6 && !(s.plate && s.handOver >= 1);
      roll.current.visible = shown;
      const onPlate = s.lift;
      roll.current.position.set(
        THREE.MathUtils.lerp(tawaAt.x, plateAt.x, onPlate),
        THREE.MathUtils.lerp(surface + 0.0016, plateAt.y + 0.0026, onPlate) + Math.sin(onPlate * Math.PI) * 0.006,
        THREE.MathUtils.lerp(tawaAt.z, plateAt.z, onPlate) + s.handOver * 0.012
      );
      const g = 0.5 + s.fold * 0.5;
      roll.current.scale.set(g, 1, 1);
    }
    if (dots.current) {
      dots.current.visible = s.butter > 0.02;
      layout.dots.forEach((d, i) => {
        const k = Math.max(0.05, s.butter);
        p.set(tawaAt.x + Math.cos(d.a) * d.r, surface + 0.0003, tawaAt.z + Math.sin(d.a) * d.r * 0.9);
        dots.current!.setMatrixAt(i, m.compose(p, q.identity(), sc.set(k, k * 0.6, k)));
      });
      dots.current.instanceMatrix.needsUpdate = true;
    }
    if (bits.current) {
      bits.current.visible = s.filling > 0.02;
      const spread = s.filling * DOSA_MAX_RADIUS * 0.75;
      const jitter = s.chopping ? clock.t * 14 : 0;
      layout.bits.forEach((b, i) => {
        const r = b.r * spread * (s.chopping ? 0.92 + 0.08 * Math.sin(jitter + i) : 1);
        p.set(tawaAt.x + Math.cos(b.a) * r, surface + 0.0005, tawaAt.z + Math.sin(b.a) * r);
        bits.current!.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(y, b.spin + (s.chopping ? Math.floor(jitter) * 0.6 : 0)), sc.set(1, 1, 1)));
      });
      bits.current.instanceMatrix.needsUpdate = true;
    }
    if (plateRef.current) {
      plateRef.current.visible = s.plate && s.handOver < 1;
      plateRef.current.position.set(plateAt.x, plateAt.y, plateAt.z + s.handOver * 0.012);
    }
  });

  return (
    <group>
      <mesh geometry={a.tawa} material={a.metalMat} position={[tawaAt.x, tawaAt.y, tawaAt.z]} receiveShadow />
      <group position={[place.x + 0.019, COUNTER_TOP + 0.002, place.z - 0.008]}>
        <mesh geometry={a.bowl} material={a.bowlMat} />
        <mesh geometry={a.bowlBase} material={a.batterMat} position={[0, 0.0012, 0]} />
      </group>
      <mesh ref={disc} geometry={a.disc} material={a.batterMat} position={[tawaAt.x, tawaAt.y + 0.00085, tawaAt.z]} visible={false} />
      <mesh ref={roll} geometry={a.roll} material={a.rollMat} visible={false} castShadow />
      <instancedMesh ref={dots} args={[a.dot, a.butterMat, layout.dots.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={bits} args={[a.bit, a.bitMat, layout.bits.length]} visible={false} frustumCulled={false} />
      <group ref={plateRef} visible={false}>
        <mesh geometry={plate.plate} material={plate.plateMat} />
      </group>
      <Puffs origin={[tawaAt.x, tawaAt.y + 0.004, tawaAt.z]} count={4} color="#FFFFFF" opacity={0.35} size={0.0035} running={running} active={() => dosaState(stationTime('dosa', clock.t)).radius > 0} />
    </group>
  );
}

/* ---------------------------------- Pav bhaji ---------------------------------- */

export function PavBhajiStation({ clock, running }: { clock: PlaceClock; running: boolean }) {
  const place = useMemo(() => stationPlace('pav-bhaji'), []);
  const a = useAssets(() => ({
    pan: new THREE.CylinderGeometry(0.0135, 0.0125, 0.0016, 28),
    rim: new THREE.TorusGeometry(0.0132, 0.0005, 4, 32).rotateX(Math.PI / 2),
    mound: new THREE.SphereGeometry(0.0085, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    pav: new THREE.BoxGeometry(0.0042, 0.0022, 0.0042),
    butter: new THREE.BoxGeometry(0.0022, 0.0014, 0.0016),
    scoop: new THREE.SphereGeometry(0.003, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    metalMat: metal(),
    bhajiMat: new THREE.MeshStandardMaterial({ color: '#B5412A', roughness: 0.6 }),
    pavMat: new THREE.MeshStandardMaterial({ color: PAV_RAW, roughness: 0.7 }),
    butterMat: new THREE.MeshStandardMaterial({ color: '#F6E27A', roughness: 0.4 }),
  }));
  const plate = usePlate();
  const panAt = { x: place.x - 0.006, y: COUNTER_TOP + 0.0008, z: place.z - 0.004 };
  const plateAt = { x: place.x + 0.014, y: COUNTER_TOP + 0.0003, z: place.z + 0.007 };
  const mound = useRef<THREE.Mesh>(null);
  const butter = useRef<THREE.Mesh>(null);
  const pavs = useRef<(THREE.Mesh | null)[]>([]);
  const plateRef = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = pavBhajiState(stationTime('pav-bhaji', clock.t));
    if (mound.current) {
      mound.current.rotation.y = s.stir;
      const flat = 1 - s.mash * 0.45;
      mound.current.scale.set(1 + s.mash * 0.18, flat * 0.55, 1 + s.mash * 0.18);
    }
    if (butter.current) {
      butter.current.visible = s.butter > 0.02;
      butter.current.scale.setScalar(Math.max(0.05, s.butter));
    }
    pavs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.visible = s.pavBrown > 0 || s.plate;
      (mesh.material as THREE.MeshStandardMaterial).color.copy(PAV_RAW).lerp(PAV_TOAST, Math.min(1, s.pavBrown * 0.8 + (s.plate ? 0.8 : 0)));
      const onPlate = s.plate;
      const flipLift = Math.sin(s.flip * Math.PI) * 0.004;
      mesh.position.set(
        onPlate ? plateAt.x + 0.0028 : panAt.x + 0.0095,
        (onPlate ? plateAt.y + 0.0014 : panAt.y + 0.0019) + flipLift,
        (onPlate ? plateAt.z - 0.0022 + i * 0.0044 : panAt.z - 0.0028 + i * 0.0056) + (onPlate ? s.handOver * 0.012 : 0)
      );
      mesh.rotation.x = onPlate ? 0 : s.flip * Math.PI;
    });
    if (plateRef.current) {
      plateRef.current.visible = s.plate && s.handOver < 1;
      plateRef.current.position.set(plateAt.x, plateAt.y, plateAt.z + s.handOver * 0.012);
    }
    // The plated pav leave with the plate.
    if (s.handOver >= 1) pavs.current.forEach((mesh) => mesh && (mesh.visible = false));
  });
  return (
    <group>
      <group position={[panAt.x, panAt.y, panAt.z]}>
        <mesh geometry={a.pan} material={a.metalMat} receiveShadow />
        <mesh geometry={a.rim} material={a.metalMat} position={[0, 0.0008, 0]} />
        <mesh ref={mound} geometry={a.mound} material={a.bhajiMat} position={[-0.002, 0.0008, 0]} />
        <mesh ref={butter} geometry={a.butter} material={a.butterMat} position={[-0.002, 0.004, 0]} visible={false} />
      </group>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => void (pavs.current[i] = m)} geometry={a.pav} material={a.pavMat} visible={false} castShadow />
      ))}
      <group ref={plateRef} visible={false}>
        <mesh geometry={plate.plate} material={plate.plateMat} />
        <mesh geometry={a.scoop} material={a.bhajiMat} position={[-0.0022, 0.0003, 0]} scale={[1, 0.6, 1]} />
      </group>
      <Puffs origin={[panAt.x - 0.002, panAt.y + 0.005, panAt.z]} count={5} color="#FFFFFF" opacity={0.32} size={0.0038} running={running} active={() => true} />
    </group>
  );
}

/* ------------------------------- Ghughra sandwich ------------------------------- */

export function SandwichStation({ clock, running }: { clock: PlaceClock; running: boolean }) {
  const place = useMemo(() => stationPlace('sandwich'), []);
  const a = useAssets(() => ({
    board: new THREE.BoxGeometry(0.017, 0.0009, 0.013),
    slice: new THREE.BoxGeometry(0.0078, 0.0009, 0.0078),
    layer: new THREE.BoxGeometry(0.0072, 0.0005, 0.0072),
    grillBase: new THREE.BoxGeometry(0.012, 0.0022, 0.0105),
    grillLid: new THREE.BoxGeometry(0.012, 0.0016, 0.0105).translate(0, 0.0008, 0.00525),
    woodMat: new THREE.MeshStandardMaterial({ color: '#B58A5A', roughness: 0.8 }),
    breadMat: new THREE.MeshStandardMaterial({ color: BREAD, roughness: 0.8 }),
    topMat: new THREE.MeshStandardMaterial({ color: BREAD, roughness: 0.8 }),
    butterMat: new THREE.MeshStandardMaterial({ color: '#F3DC7A', roughness: 0.5 }),
    chutneyMat: new THREE.MeshStandardMaterial({ color: '#4E8A3A', roughness: 0.6 }),
    fillingMat: new THREE.MeshStandardMaterial({ color: '#D49A4A', roughness: 0.7 }),
    cheeseMat: new THREE.MeshStandardMaterial({ color: '#F6EBA6', roughness: 0.6 }),
    grillMat: metal(),
  }));
  const plate = usePlate();
  const boardAt = { x: place.x - 0.009, y: COUNTER_TOP + 0.00045, z: place.z - 0.003 };
  const grillAt = { x: place.x + 0.012, y: COUNTER_TOP + 0.0011, z: place.z - 0.004 };
  const plateAt = { x: place.x - 0.009, y: COUNTER_TOP + 0.0003, z: place.z + 0.008 };
  const sandwich = useRef<THREE.Group>(null);
  const halves = useRef<(THREE.Group | null)[]>([]);
  const layers = useRef<Record<string, THREE.Mesh | null>>({});
  const lid = useRef<THREE.Group>(null);
  const plateRef = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = sandwichState(stationTime('sandwich', clock.t));
    const L = layers.current;
    const show = (key: string, k: number) => {
      for (const half of [0, 1]) {
        const mesh = L[`${key}${half}`];
        if (!mesh) continue;
        mesh.visible = k > 0.02;
        mesh.scale.set(Math.max(0.05, k), 1, Math.max(0.05, k));
      }
    };
    show('butter', s.butter);
    show('chutney', s.chutney);
    show('filling', s.filling);
    show('cheese', s.cheese);
    for (const half of [0, 1]) {
      const top = L[`top${half}`];
      if (top) top.visible = s.closed;
    }
    // Both halves share the two bread materials, so one colour change toasts them all.
    for (const material of [a.breadMat, a.topMat]) material.color.copy(BREAD).lerp(BREAD_TOAST, s.toast);
    if (sandwich.current) {
      const g = s.inGrill;
      sandwich.current.visible = !s.plate || s.handOver < 1;
      sandwich.current.position.set(
        s.plate ? plateAt.x : THREE.MathUtils.lerp(boardAt.x, grillAt.x, g),
        s.plate ? plateAt.y + 0.0008 : THREE.MathUtils.lerp(boardAt.y + 0.0009, grillAt.y + 0.0011, g) + Math.sin(g * Math.PI) * 0.004,
        (s.plate ? plateAt.z : THREE.MathUtils.lerp(boardAt.z, grillAt.z, g)) + s.handOver * 0.012
      );
    }
    halves.current.forEach((h, i) => {
      if (h) h.position.x = (i === 0 ? -1 : 1) * s.cut * 0.0012;
    });
    if (lid.current) lid.current.rotation.x = -s.lidOpen * 1.15;
    if (plateRef.current) {
      plateRef.current.visible = s.plate && s.handOver < 1;
      plateRef.current.position.set(plateAt.x, plateAt.y, plateAt.z + s.handOver * 0.012);
    }
  });
  const layer = (key: string, material: THREE.Material, y: number) => <mesh key={key} ref={(m) => void (layers.current[key] = m)} geometry={a.layer} material={material} position={[0, y, 0]} visible={false} />;
  return (
    <group>
      <mesh geometry={a.board} material={a.woodMat} position={[boardAt.x, boardAt.y, boardAt.z]} receiveShadow />
      <group position={[grillAt.x, grillAt.y, grillAt.z]}>
        <mesh geometry={a.grillBase} material={a.grillMat} castShadow />
        {/* The lid hinges at the back edge (north, away from the customer). */}
        <group ref={lid} position={[0, 0.0011, -0.00525]}>
          <mesh geometry={a.grillLid} material={a.grillMat} />
        </group>
      </group>
      <group ref={sandwich}>
        {[0, 1].map((i) => (
          <group key={i} ref={(g) => void (halves.current[i] = g)}>
            {/* Each half of the (eventually cut) sandwich: bread, butter, chutney, filling, cheese, bread. */}
            <group scale={[0.5, 1, 1]} position={[(i === 0 ? -1 : 1) * 0.00195, 0, 0]}>
              <mesh geometry={a.slice} material={a.breadMat} />
              {layer(`butter${i}`, a.butterMat, 0.0006)}
              {layer(`chutney${i}`, a.chutneyMat, 0.0009)}
              {layer(`filling${i}`, a.fillingMat, 0.0013)}
              {layer(`cheese${i}`, a.cheeseMat, 0.0017)}
              <mesh ref={(m) => void (layers.current[`top${i}`] = m)} geometry={a.slice} material={a.topMat} position={[0, 0.0024, 0]} visible={false} />
            </group>
          </group>
        ))}
      </group>
      <group ref={plateRef} visible={false}>
        <mesh geometry={plate.plate} material={plate.plateMat} />
      </group>
      <Puffs origin={[grillAt.x, grillAt.y + 0.003, grillAt.z]} count={5} color="#D8D2C8" opacity={0.4} size={0.003} running={running} active={() => sandwichState(stationTime('sandwich', clock.t)).smoke} />
    </group>
  );
}

export const STATION_TOOLS: Record<StationId, HeldKind[]> = {
  dosa: ['ladle', 'butter', 'spoon', 'spatula'],
  'pav-bhaji': ['spatula', 'masher', 'butter'],
  sandwich: ['knife', 'grater'],
};

export function toolOf(id: StationId, t: number): Tool {
  const u = stationTime(id, t);
  return id === 'dosa' ? dosaState(u).tool : id === 'pav-bhaji' ? pavBhajiState(u).tool : sandwichState(u).tool;
}
