'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard, Html } from '@react-three/drei';
import * as THREE from 'three';
import type { QuestZone, ZoneId } from '@/lib/home-quest/zones';
import { CITY, ZONE_RADIUS } from './shared';
import { useCityLayout } from './layout-context';

type ZoneProps = {
  zone: QuestZone;
  assets: ZoneAssets;
  selected: boolean;
  hovered: boolean;
  visited: boolean;
  /** Published listings in this zone; zones with listings glow gold and carry a count badge. */
  listings: number;
  animate: boolean;
  onSelect: (id: ZoneId) => void;
  onHover: (id: ZoneId | null) => void;
};

export type ZoneAssets = ReturnType<typeof createZoneAssets>;

/** Shared geometry and materials for all zones (created once, disposed by the scene). */
export function createZoneAssets() {
  // Fade texture for the boundary wall: solid at the ground, transparent at the top.
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  const fade = new THREE.CanvasTexture(canvas);

  // Classic map-pin profile: a point at the bottom, straight sides tangent to a round head.
  const r = 0.1;
  const cy = 0.17;
  const start = Math.acos(r / cy) - Math.PI / 2; // where the straight side meets the head
  const profile: THREE.Vector2[] = [new THREE.Vector2(0.0001, 0)];
  for (let i = 0; i <= 20; i++) {
    const a = start + (i / 20) * (Math.PI / 2 - start);
    profile.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r), cy + Math.sin(a) * r));
  }
  const pin = new THREE.LatheGeometry(profile, 40);

  return {
    fade,
    ground: new THREE.CylinderGeometry(ZONE_RADIUS, ZONE_RADIUS + 0.03, 0.014, 72).translate(0, 0.007, 0),
    edge: new THREE.TorusGeometry(ZONE_RADIUS, 0.012, 8, 96).rotateX(Math.PI / 2),
    wall: new THREE.CylinderGeometry(ZONE_RADIUS, ZONE_RADIUS, 0.32, 72, 1, true).translate(0, 0.16, 0),
    pin,
    stem: new THREE.CylinderGeometry(0.006, 0.006, 1, 8).translate(0, 0.5, 0),
    halo: new THREE.RingGeometry(0.06, 0.1, 40).rotateX(-Math.PI / 2),
    dot: new THREE.CircleGeometry(0.045, 32),
    groundMat: new THREE.MeshStandardMaterial({ color: '#7A7D7E', roughness: 0.92 }),
    edgeMat: new THREE.MeshStandardMaterial({ color: '#D7D1C2', roughness: 0.6 }),
    edgeSelected: new THREE.MeshStandardMaterial({ color: CITY.gold, emissive: CITY.gold, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 }),
    edgeVisited: new THREE.MeshStandardMaterial({ color: '#3E8E64', roughness: 0.5 }),
    wallMat: new THREE.MeshBasicMaterial({ color: CITY.gold, alphaMap: fade, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
    pinGreen: new THREE.MeshPhysicalMaterial({ color: CITY.green, roughness: 0.2, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1 }),
    pinGold: new THREE.MeshPhysicalMaterial({ color: CITY.gold, roughness: 0.2, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.08, emissive: CITY.gold, emissiveIntensity: 0.15 }),
    stemMat: new THREE.MeshStandardMaterial({ color: '#E8DFC8', roughness: 0.4, metalness: 0.3 }),
    haloMat: new THREE.MeshBasicMaterial({ color: CITY.gold, transparent: true, opacity: 0.8, depthWrite: false }),
    // Ground glow for zones with listings: a wide ring that pulses outward from the zone edge.
    pulse: new THREE.RingGeometry(ZONE_RADIUS - 0.04, ZONE_RADIUS + 0.05, 96).rotateX(-Math.PI / 2),
    pulseMat: new THREE.MeshBasicMaterial({ color: '#F2B134', transparent: true, opacity: 0.7, depthWrite: false }),
    edgeListings: new THREE.MeshStandardMaterial({ color: '#F2B134', emissive: '#F2B134', emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.35 }),
    dotMat: new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
  };
}

export function disposeZoneAssets(assets: ZoneAssets) {
  Object.values(assets).forEach((value) => (value as { dispose?: () => void }).dispose?.());
}

export function CityZone({ zone, assets, selected, hovered, visited, listings, animate, onSelect, onHover }: ZoneProps) {
  const pulseRef = useRef<THREE.Mesh>(null);
  // Own copy of the pulse material, so each zone's pulse fades on its own beat.
  const pulseMat = useMemo(() => assets.pulseMat.clone(), [assets]);
  useEffect(() => () => pulseMat.dispose(), [pulseMat]);
  const pinRef = useRef<THREE.Group>(null);
  const wallRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const layout = useCityLayout();
  const top = useMemo(() => {
    const heights = layout.buildings.filter((b) => b.zone === zone.id).map((b) => b.h);
    return Math.max(0.4, ...heights) + 0.22;
  }, [layout, zone.id]);

  useEffect(() => () => void (document.body.style.cursor = ''), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (pinRef.current) {
      pinRef.current.position.y = top + (animate ? Math.sin(t * 1.8 + zone.position[0]) * 0.025 : 0);
      if (animate && selected) pinRef.current.rotation.y = t * 1.2;
    }
    if (wallRef.current) {
      const s = animate ? 0.9 + Math.sin(t * 2.4) * 0.1 : 1;
      wallRef.current.scale.set(1, s, 1);
    }
    if (pulseRef.current) {
      const k = animate ? (t * 0.45 + zone.position[0] * 0.1) % 1 : 0.3;
      pulseRef.current.scale.setScalar(1 + k * 0.35);
      (pulseRef.current.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
    }
    if (haloRef.current) {
      const k = animate ? (t * 0.8) % 1 : 0.5;
      haloRef.current.scale.setScalar(1 + k * 2.2);
      (haloRef.current.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
  });

  const over = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(zone.id);
    document.body.style.cursor = 'pointer';
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = '';
  };
  const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(zone.id);
  };

  const lit = selected || hovered;
  const edge = selected ? assets.edgeSelected : listings > 0 ? assets.edgeListings : visited ? assets.edgeVisited : assets.edgeMat;
  const pinMat = selected || hovered || listings > 0 ? assets.pinGold : assets.pinGreen;

  return (
    <group position={[zone.position[0], 0, zone.position[1]]}>
      <mesh geometry={assets.ground} material={assets.groundMat} receiveShadow onPointerOver={over} onPointerOut={out} onClick={click} />
      <mesh geometry={assets.edge} material={edge} position-y={0.014} />
      {listings > 0 && (
        <mesh ref={pulseRef} geometry={assets.pulse} material={pulseMat} position-y={0.02} renderOrder={2} />
      )}
      {lit && <mesh ref={wallRef} geometry={assets.wall} material={assets.wallMat} renderOrder={2} />}

      {/* Pin anchored to the zone's central plaza by a slim stem. */}
      <mesh geometry={assets.stem} material={assets.stemMat} position-y={0.014} scale={[1, top - 0.014, 1]} />
      {selected && <mesh ref={haloRef} geometry={assets.halo} material={assets.haloMat} position-y={0.02} />}
      <group ref={pinRef} position-y={top}>
        <mesh geometry={assets.pin} material={pinMat} castShadow onPointerOver={over} onPointerOut={out} onClick={click} scale={1.15} />
        <Billboard position={[0, 0.195, 0]}>
          <mesh geometry={assets.dot} material={assets.dotMat} position-z={0.105} />
        </Billboard>
        <Html position={[0, 0.42, 0]} center zIndexRange={[5, 0]} className="hq-city-label-wrap">
          <button
            type="button"
            className="hq-city-label"
            data-selected={selected}
            data-visited={visited}
            data-weight={listings}
            tabIndex={-1}
            onClick={() => onSelect(zone.id)}
            onPointerEnter={() => onHover(zone.id)}
            onPointerLeave={() => onHover(null)}
          >
            {zone.name}
            {listings > 0 && <span className="hq-city-label-count">{listings} {listings === 1 ? 'home' : 'homes'}</span>}
          </button>
        </Html>
      </group>
    </group>
  );
}
