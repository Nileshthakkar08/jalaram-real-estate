'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { ZoneId } from '@/lib/home-quest/zones';
import { FACADE_STYLE, createFacadeMaterial, withStyleAttribute } from './facade-material';
import type { Building } from './layout';
import { useCityLayout } from './layout-context';
import { BOARD_HALF } from './shared';

type Props = {
  lowPower: boolean;
  /** Pointer handlers; left out when the city is only the view from a window. */
  onSelect?: (id: ZoneId) => void;
  onHover?: (id: ZoneId | null) => void;
  /** Lit windows after dark. */
  night?: boolean;
  /** Listing slots (`zone:index`) taken by a listed property; those buildings are not drawn. */
  hiddenSlots?: ReadonlySet<string>;
};

const NO_SLOTS: ReadonlySet<string> = new Set();
const isHidden = (b: Building, hidden: ReadonlySet<string>) => b.slot !== undefined && hidden.has(`${b.zone}:${b.slot}`);

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function compose(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, sz: number) {
  tmpQ.setFromAxisAngle(UP, rot);
  tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(sx, sy, sz));
  mesh.setMatrixAt(i, tmpM);
}

/** Rotates a local (lx, lz) offset by the building's rotation and adds its position. */
function place(b: Building, lx: number, lz: number): [number, number] {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  return [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
}

function useDisposables<T extends { dispose: () => void }>(list: T[]) {
  useEffect(() => () => list.forEach((item) => item.dispose()), [list]);
}

export function CityBuildings({ lowPower, onSelect, onHover, night = false, hiddenSlots = NO_SLOTS }: Props) {
  const layout = useCityLayout();
  const buildings = layout.buildings;
  const mainRef = useRef<THREE.InstancedMesh>(null);

  const { geometry, material } = useMemo(() => {
    const styles = new Float32Array(buildings.length * 4);
    buildings.forEach((b, i) => {
      styles.set([FACADE_STYLE[b.style], b.floorH, b.bayW, b.seed], i * 4);
    });
    const geo = withStyleAttribute(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), styles);
    return { geometry: geo, material: createFacadeMaterial() };
  }, [buildings]);
  useDisposables(useMemo(() => [geometry, material], [geometry, material]));
  useEffect(() => {
    material.userData.night.value = night ? 1 : 0;
  }, [material, night]);

  useLayoutEffect(() => {
    const mesh = mainRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    buildings.forEach((b, i) => {
      // A hidden building collapses to nothing; a listed property stands on its plot instead.
      const k = isHidden(b, hiddenSlots) ? 0 : 1;
      compose(mesh, i, b.x, 0, b.z, b.rot, b.w * k, b.h * k, b.d * k);
      mesh.setColorAt(i, color.set(b.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [buildings, hiddenSlots]);

  /* ---------- details: balconies, railings, roof tanks, stair cabins, pitched roofs ---------- */
  const details = useMemo(() => {
    const slabs: { x: number; y: number; z: number; rot: number; w: number }[] = [];
    const tanks: { x: number; y: number; z: number }[] = [];
    const cabins: { x: number; y: number; z: number; rot: number; w: number }[] = [];
    const roofs: { x: number; y: number; z: number; rot: number; w: number; d: number }[] = [];
    let seed = 1;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const b of buildings) {
      const onBoard = Math.max(Math.abs(b.x), Math.abs(b.z)) < BOARD_HALF + 0.5;
      if (!onBoard || isHidden(b, hiddenSlots)) continue;
      const floors = Math.round((b.h - 0.012) / b.floorH);
      if (b.style === 'residential' && floors >= 3) {
        // Cantilevered balconies on the two long faces, every floor above the stilts.
        for (let f = 1; f < floors; f++) {
          for (const side of [-1, 1]) {
            const [x, z] = place(b, 0, side * (b.d / 2 + 0.009));
            slabs.push({ x, y: f * b.floorH, z, rot: b.rot, w: b.w * 0.72 });
          }
        }
      }
      if (b.style === 'residential' || b.style === 'mall' || (b.style === 'shop' && rnd() < 0.5)) {
        const count = b.style === 'shop' ? 1 : 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < count; k++) {
          const [x, z] = place(b, (k - (count - 1) / 2) * 0.035, -b.d * 0.25);
          tanks.push({ x, y: b.h, z });
        }
        if (b.style !== 'shop') {
          const [x, z] = place(b, b.w * 0.2, b.d * 0.12);
          cabins.push({ x, y: b.h, z, rot: b.rot, w: Math.min(0.07, b.w * 0.35) });
        }
      }
      if (b.kind === 'bungalow' && rnd() < 0.45) {
        roofs.push({ x: b.x, y: b.h, z: b.z, rot: b.rot, w: b.w * 1.08, d: b.d * 1.1 });
      }
    }
    return { slabs: lowPower ? slabs.filter((_, i) => i % 2 === 0) : slabs, tanks, cabins, roofs };
  }, [buildings, lowPower, hiddenSlots]);

  const detailGeo = useMemo(() => {
    const slab = new THREE.BoxGeometry(1, 0.0045, 0.018).translate(0, 0.00225, 0);
    const rail = new THREE.BoxGeometry(1, 0.016, 0.0015).translate(0, 0.0125, 0.0085);
    const tank = new THREE.CylinderGeometry(0.011, 0.011, 0.022, 10).translate(0, 0.011, 0);
    const cabin = new THREE.BoxGeometry(1, 0.045, 0.05).translate(0, 0.0225, 0);
    // Pitched roof: a triangular prism with a slight overhang.
    const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 0.38)]);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
    return { slab, rail, tank, cabin, roof };
  }, []);
  const detailMat = useMemo(
    () => ({
      slab: new THREE.MeshStandardMaterial({ color: '#ECEAE4', roughness: 0.7 }),
      rail: new THREE.MeshPhysicalMaterial({ color: '#BFD3DC', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }),
      tank: new THREE.MeshStandardMaterial({ color: '#1E2124', roughness: 0.55 }),
      cabin: new THREE.MeshStandardMaterial({ color: '#E4E0D6', roughness: 0.8 }),
      roof: new THREE.MeshStandardMaterial({ color: '#A4513A', roughness: 0.75 }),
    }),
    []
  );
  useDisposables(useMemo(() => [...Object.values(detailGeo), ...Object.values(detailMat)], [detailGeo, detailMat]));

  const slabRef = useRef<THREE.InstancedMesh>(null);
  const railRef = useRef<THREE.InstancedMesh>(null);
  const tankRef = useRef<THREE.InstancedMesh>(null);
  const cabinRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const { slabs, tanks, cabins, roofs } = details;
    slabs.forEach((s, i) => {
      if (slabRef.current) compose(slabRef.current, i, s.x, s.y, s.z, s.rot, s.w, 1, 1);
      // Railings face outwards: flip on the far side by rotating 180°.
      if (railRef.current) {
        const b = s;
        compose(railRef.current, i, b.x, b.y, b.z, b.rot + (i % 2 === 0 ? Math.PI : 0), b.w, 1, 1);
      }
    });
    tanks.forEach((t, i) => tankRef.current && compose(tankRef.current, i, t.x, t.y, t.z, 0, 1, 1, 1));
    cabins.forEach((c, i) => cabinRef.current && compose(cabinRef.current, i, c.x, c.y, c.z, c.rot, c.w, 1, 1));
    roofs.forEach((r, i) => roofRef.current && compose(roofRef.current, i, r.x, r.y, r.z, r.rot, r.w, r.w * 0.9, r.d));
    for (const ref of [slabRef, railRef, tankRef, cabinRef, roofRef]) {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        ref.current.computeBoundingSphere();
      }
    }
  }, [details]);

  const zoneAt = (event: ThreeEvent<PointerEvent | MouseEvent>) => (event.instanceId === undefined ? null : buildings[event.instanceId]?.zone ?? null);

  return (
    <group>
      <instancedMesh
        ref={mainRef}
        args={[geometry, material, buildings.length]}
        castShadow
        receiveShadow
        {...(onSelect && onHover
          ? {
              onPointerMove: (e: ThreeEvent<PointerEvent>) => {
                const zone = zoneAt(e);
                if (!zone) return;
                e.stopPropagation();
                onHover(zone);
                document.body.style.cursor = 'pointer';
              },
              onPointerOut: () => {
                onHover(null);
                document.body.style.cursor = '';
              },
              onClick: (e: ThreeEvent<MouseEvent>) => {
                const zone = zoneAt(e);
                if (!zone) return;
                e.stopPropagation();
                onSelect(zone);
              },
            }
          : {})}
      />
      <instancedMesh ref={slabRef} args={[detailGeo.slab, detailMat.slab, details.slabs.length]} castShadow={!lowPower} receiveShadow />
      {!lowPower && <instancedMesh ref={railRef} args={[detailGeo.rail, detailMat.rail, details.slabs.length]} />}
      <instancedMesh ref={tankRef} args={[detailGeo.tank, detailMat.tank, details.tanks.length]} castShadow />
      <instancedMesh ref={cabinRef} args={[detailGeo.cabin, detailMat.cabin, details.cabins.length]} castShadow receiveShadow />
      <instancedMesh ref={roofRef} args={[detailGeo.roof, detailMat.roof, details.roofs.length]} castShadow receiveShadow />
    </group>
  );
}
