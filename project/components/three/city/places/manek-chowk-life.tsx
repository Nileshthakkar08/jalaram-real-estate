'use client';

/**
 * Manek Chowk brought to life while the visitor looks at it: cooks making gotala dosa, pav bhaji
 * and ghughra sandwiches, a server carrying plates, customers ordering, walking, sitting and
 * eating, and people strolling the aisle. Loaded on demand and only when the server has the
 * character files; the stylised figures of the square are hidden only once these are on screen.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AnimatedCharacter } from '@/components/three/characters/animated-character';
import { BakedCrowd } from '@/components/three/characters/baked-crowd';
import { HeldProp } from '@/components/three/characters/held-props';
import { CAST_BUDGETS } from '@/components/three/characters/lod';
import type { CharacterId } from '@/components/three/characters/manifest';
import { usePlaceClock, type PlaceClock } from '@/components/three/characters/place-clock';
import { usePlaceAssets, type PlaceAssets } from '@/components/three/characters/use-place-assets';
import { placeCast, type LifeProps } from './cast';
import { MANEK_GROUND } from './manek/layout';
import { DosaStation, PavBhajiStation, STATION_TOOLS, SandwichStation, ToolInHand, toolOf } from './manek/station-props';
import {
  CUSTOMER_STOOLS,
  SERVED_STOOL,
  VENDOR_HEIGHT,
  VISITOR_HEIGHT,
  customerPose,
  servedDinerPose,
  serverPose,
  stallCrowd,
  stools,
  vendorPose,
  walkerPose,
  type StationId,
} from './manek/stations';

const VENDOR_OF: Record<StationId, CharacterId> = { dosa: 'vendor-dosa', 'pav-bhaji': 'vendor-pav-bhaji', sandwich: 'vendor-sandwich' };
const STATION_VIEW: Record<StationId, typeof DosaStation> = { dosa: DosaStation, 'pav-bhaji': PavBhajiStation, sandwich: SandwichStation };
const CUSTOMERS: Record<StationId, CharacterId> = { dosa: 'customer-a', 'pav-bhaji': 'customer-b', sandwich: 'customer-c' };
const WALKERS: CharacterId[] = ['walker-a', 'walker-b', 'walker-c', 'walker-d'];

/** Stools beside the tables, and plates on the tables in front of anyone eating. */
function Seating({ clock, plates }: { clock: PlaceClock; plates: { stool: number; on: (t: number) => boolean }[] }) {
  const assets = useMemo(
    () => ({
      stool: new THREE.CylinderGeometry(0.0042, 0.0038, 0.011, 10).translate(0, 0.0055, 0),
      plate: new THREE.CylinderGeometry(0.0045, 0.0038, 0.0005, 16),
      wood: new THREE.MeshStandardMaterial({ color: '#7A4E2D', roughness: 0.7 }),
      steel: new THREE.MeshStandardMaterial({ color: '#C9CED3', roughness: 0.35, metalness: 0.7 }),
      food: new THREE.MeshStandardMaterial({ color: '#C98A35', roughness: 0.6 }),
      bite: new THREE.SphereGeometry(0.002, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    }),
    []
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const seats = useMemo(() => stools(), []);
  const plateRefs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => plates.forEach((p, i) => plateRefs.current[i] && (plateRefs.current[i]!.visible = p.on(clock.t))));
  return (
    <group>
      {seats.map((s, i) => (
        <mesh key={i} geometry={assets.stool} material={assets.wood} position={[s.x, MANEK_GROUND, s.z]} />
      ))}
      {plates.map((p, i) => {
        const s = seats[p.stool];
        // On the table's edge, in front of the stool.
        const x = s.table.x + (s.x - s.table.x) * 0.45;
        return (
          <group key={i} ref={(g) => void (plateRefs.current[i] = g)} position={[x, MANEK_GROUND + 0.0163, s.table.z]} visible={false}>
            <mesh geometry={assets.plate} material={assets.steel} />
            <mesh geometry={assets.bite} material={assets.food} position={[0, 0.0003, 0]} scale={[1, 0.5, 1]} />
          </group>
        );
      })}
    </group>
  );
}

function Vendors({ assets, clock, running, castShadow }: { assets: PlaceAssets; clock: PlaceClock; running: boolean; castShadow: boolean }) {
  const stations = (Object.keys(VENDOR_OF) as StationId[]).filter((id) => assets.characters[VENDOR_OF[id]]);
  return (
    <group>
      {stations.map((id) => {
        const View = STATION_VIEW[id];
        return (
          <group key={id}>
            <View clock={clock} running={running} />
            <AnimatedCharacter
              gltf={assets.characters[VENDOR_OF[id]]!}
              clips={assets.clips}
              driver={(t) => vendorPose(id, t)}
              clock={clock}
              height={VENDOR_HEIGHT}
              variants={assets.variants}
              castShadow={castShadow}
              held={{ rightHand: <ToolInHand kinds={STATION_TOOLS[id]} current={() => toolOf(id, clock.t)} /> }}
            />
          </group>
        );
      })}
    </group>
  );
}

/** A plate shown in the hands only while `holding()` says so. */
function PlateInHands({ holding }: { holding: () => boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = holding();
  });
  return (
    <group ref={ref} visible={false}>
      <HeldProp kind="plate" />
    </group>
  );
}

export default function ManekChowkLife({ manifest, running, quality, onShown }: LifeProps) {
  const cast = useMemo(() => placeCast(manifest, 'manek-chowk'), [manifest]);
  const characters = useMemo(() => [...cast.vendors, ...cast.visitors], [cast]);
  const assets = usePlaceAssets(manifest, characters, cast.packs);
  const clock = usePlaceClock(running);
  const budget = CAST_BUDGETS[quality];

  const has = (id: CharacterId) => assets.characters[id] !== undefined;
  const vendors = (Object.values(VENDOR_OF) as CharacterId[]).some(has);
  const walkers = WALKERS.filter(has);
  const visitors = cast.visitors.length > 0;

  useEffect(() => {
    onShown({ place: 'manek-chowk', vendors, visitors });
    return () => onShown(null);
  }, [onShown, vendors, visitors]);

  // Hero budget: vendors first, then the server, the customers and the seated diner.
  const heroes = useMemo(() => {
    let left = budget.hero - (Object.values(VENDOR_OF) as CharacterId[]).filter(has).length;
    const take = (ok: boolean) => ok && left-- > 0;
    return {
      server: take(has('food-server') && assets.clips.has('walk-carry')),
      customers: (Object.keys(CUSTOMERS) as StationId[]).filter((id) => take(has(CUSTOMERS[id]))),
      diner: take(has('customer-d')),
    };
  }, [assets, budget.hero]); // eslint-disable-line react-hooks/exhaustive-deps

  const plates = useMemo(() => {
    const list: { stool: number; on: (t: number) => boolean }[] = heroes.customers.map((id) => ({ stool: CUSTOMER_STOOLS[id], on: (t: number) => customerPose(id, t).plateOnTable }));
    if (heroes.server && heroes.diner) list.push({ stool: SERVED_STOOL, on: (t: number) => serverPose(t).served === 1 });
    return list;
  }, [heroes]);

  const crowd = useMemo(() => stallCrowd(quality === 'low' ? 1 : 2), [quality]);
  const walkerCount = walkers.length ? Math.min(budget.mid, quality === 'low' ? 4 : 10) : 0;
  const crowdClip = assets.clips.get('stand-talk') ?? assets.clips.get('stand-idle');

  return (
    <group>
      {vendors && <Vendors assets={assets} clock={clock} running={running} castShadow={budget.heroShadows} />}
      {visitors && <Seating clock={clock} plates={plates} />}
      {heroes.server && (
        <AnimatedCharacter
          gltf={assets.characters['food-server']!}
          clips={assets.clips}
          driver={serverPose}
          clock={clock}
          height={VISITOR_HEIGHT}
          variants={assets.variants}
          castShadow={budget.heroShadows}
          held={{ rightHand: <PlateInHands holding={() => serverPose(clock.t).holdingPlate} /> }}
        />
      )}
      {heroes.customers.map((id, i) => (
        <AnimatedCharacter
          key={id}
          gltf={assets.characters[CUSTOMERS[id]]!}
          clips={assets.clips}
          driver={(t) => customerPose(id, t)}
          clock={clock}
          height={VISITOR_HEIGHT}
          variant={i}
          variants={assets.variants}
          held={{ rightHand: <PlateInHands holding={() => customerPose(id, clock.t).holdingPlate} /> }}
        />
      ))}
      {heroes.diner && (
        <AnimatedCharacter
          gltf={assets.characters['customer-d']!}
          clips={assets.clips}
          driver={(t) => servedDinerPose(t, heroes.server ? serverPose(t).served : 1)}
          clock={clock}
          height={VISITOR_HEIGHT}
          variants={assets.variants}
        />
      )}
      {Array.from({ length: walkerCount }, (_, i) => (
        <AnimatedCharacter
          key={`walker-${i}`}
          gltf={assets.characters[walkers[i % walkers.length]]!}
          clips={assets.clips}
          driver={(t) => walkerPose(i, walkerCount, t)}
          clock={clock}
          height={VISITOR_HEIGHT}
          variant={1 + i}
          variants={assets.variants}
          updateEvery={budget.midUpdateEvery}
        />
      ))}
      {walkers.length > 0 && crowdClip && (
        <BakedCrowd
          gltf={assets.characters[walkers[0]]!}
          clip={crowdClip}
          clipTime={0.6}
          height={VISITOR_HEIGHT}
          placements={crowd}
          seed={73}
          running={clock.running}
          tints={['#FFFFFF', '#F4ECE4', '#E8EEF6', '#F6F0DC']}
        />
      )}
    </group>
  );
}
