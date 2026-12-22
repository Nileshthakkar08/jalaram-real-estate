'use client';

/**
 * Everything static in the city apart from the interactive zones: ground and parks, roads and
 * the river, buildings, plots and traffic. Each layer is instanced and disposes what it creates.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ZoneId } from '@/lib/home-quest/zones';
import { CityBuildings } from './buildings';
import { CityNature } from './nature';
import { CityRoads } from './roads';
import { CityTraffic } from './traffic';
import { useCityLayout } from './layout-context';

/** Paved plots and pocket gardens under the buildings. */
function Plots() {
  const plots = useCityLayout().plots;
  const pavingRef = useRef<THREE.InstancedMesh>(null);
  const gardenRef = useRef<THREE.InstancedMesh>(null);
  const assets = useMemo(
    () => ({
      geo: new THREE.BoxGeometry(1, 0.006, 1).translate(0, 0.003, 0),
      paving: new THREE.MeshStandardMaterial({ color: '#D3CDC0', roughness: 0.9 }),
      garden: new THREE.MeshStandardMaterial({ color: '#76A04B', roughness: 0.95 }),
    }),
    []
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const paving = useMemo(() => plots.filter((p) => p.kind === 'paving'), [plots]);
  const gardens = useMemo(() => plots.filter((p) => p.kind === 'garden'), [plots]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (const [ref, list] of [[pavingRef, paving], [gardenRef, gardens]] as const) {
      const mesh = ref.current;
      if (!mesh) continue;
      list.forEach((p, i) => {
        // Sits on top of the zone ground (1.4 cm) when inside a zone, on open ground otherwise.
        m.compose(new THREE.Vector3(p.x, 0.012, p.z), new THREE.Quaternion(), new THREE.Vector3(p.w, 1, p.d));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [paving, gardens]);

  return (
    <>
      <instancedMesh ref={pavingRef} args={[assets.geo, assets.paving, paving.length]} receiveShadow />
      <instancedMesh ref={gardenRef} args={[assets.geo, assets.garden, gardens.length]} receiveShadow />
    </>
  );
}

export function CityBoard({
  animate,
  lowPower,
  onSelect,
  onHover,
  hiddenSlots,
}: {
  animate: boolean;
  lowPower: boolean;
  onSelect: (id: ZoneId) => void;
  onHover: (id: ZoneId | null) => void;
  hiddenSlots?: ReadonlySet<string>;
}) {
  return (
    <group>
      <CityNature lowPower={lowPower} />
      <CityRoads lowPower={lowPower} />
      <Plots />
      <CityBuildings lowPower={lowPower} onSelect={onSelect} onHover={onHover} hiddenSlots={hiddenSlots} />
      <CityTraffic animate={animate} lowPower={lowPower} />
    </group>
  );
}
