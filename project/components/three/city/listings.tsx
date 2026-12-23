'use client';

/**
 * Listed properties drawn as distinct buildings on the plots reserved for them in each zone:
 * apartments as towers, villas and houses as bungalows, commercial listings as glass blocks and
 * plots as a fenced site. Each one carries a gold crown and a marker; the selected zone shows
 * price tags. Positions are illustrative (somewhere in the locality's zone), never the address.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { listingLabel } from '@/lib/home-quest/discovery';
import { listingShape, type ListingShape, type PlacedListing } from '@/lib/home-quest/listings';
import type { ZoneId } from '@/lib/home-quest/zones';
import { CITY } from './shared';
import { FACADE_STYLE, createFacadeMaterial, withStyleAttribute } from './facade-material';
import { FLOOR_H } from './layout';

type Props = {
  listings: PlacedListing[];
  selectedZone: ZoneId | null;
  selectedListing: number | null;
  animate: boolean;
  onSelect: (listing: PlacedListing) => void;
  /** A filter is active: the listings passed in are the matches, so label them even from afar when few. */
  filtering?: boolean;
};

/** Camera distance below which every listing shows its price label (with hysteresis). */
const NEAR_IN = 8.5;
const NEAR_OUT = 10;
/** With a filter on, label every match from any distance when there are at most this many. */
const FEW_MATCHES = 8;

/** True while the camera is close enough to read individual price labels. */
function useNear() {
  const [near, setNear] = useState(false);
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const camera = useThree((state) => state.camera);
  const nearRef = useRef(false);
  useFrame(() => {
    if (!controls) return;
    const d = camera.position.distanceTo(controls.target);
    const next = nearRef.current ? d < NEAR_OUT : d < NEAR_IN;
    if (next !== nearRef.current) {
      nearRef.current = next;
      setNear(next);
    }
  });
  return near;
}

type Body = { w: number; d: number; h: number; style: keyof typeof FACADE_STYLE; color: string; floorH: number; bayW: number };

/** Size and facade of each shape; plots have no building. */
const BODY: Record<Exclude<ListingShape, 'plot'>, Body> = {
  tower: { w: 0.19, d: 0.16, h: 15 * FLOOR_H + 0.012, style: 'residential', color: '#F4EFE4', floorH: FLOOR_H, bayW: 0.046 },
  house: { w: 0.2, d: 0.17, h: 2 * FLOOR_H + 0.012, style: 'bungalow', color: '#F1E7D6', floorH: FLOOR_H, bayW: 0.045 },
  commercial: { w: 0.22, d: 0.18, h: 7 * FLOOR_H * 0.9 + 0.012, style: 'glass', color: '#86A6BC', floorH: FLOOR_H * 0.9, bayW: 0.028 },
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

function heightOf(listing: PlacedListing) {
  const shape = listingShape(listing.property.property_type);
  return shape === 'plot' ? 0.04 : BODY[shape].h;
}

export function CityListings({ listings, selectedZone, selectedListing, animate, onSelect, filtering = false }: Props) {
  const near = useNear();
  // Stagger labels within a zone (west to east) so neighbouring tags do not sit on top of each other.
  const tagLift = useMemo(() => {
    const lift = new Map<number, number>();
    const byZone = new Map<string, PlacedListing[]>();
    for (const l of listings) byZone.set(l.zone, [...(byZone.get(l.zone) ?? []), l]);
    byZone.forEach((list) => [...list].sort((a, b) => a.x - b.x || a.z - b.z).forEach((l, i) => lift.set(l.property.id, (i % 3) * 0.13)));
    return lift;
  }, [listings]);
  const showTag = (l: PlacedListing) =>
    l.property.id === selectedListing || l.zone === selectedZone || near || (filtering && listings.length <= FEW_MATCHES);
  const buildings = useMemo(() => listings.filter((l) => listingShape(l.property.property_type) !== 'plot'), [listings]);
  const plots = useMemo(() => listings.filter((l) => listingShape(l.property.property_type) === 'plot'), [listings]);

  const assets = useMemo(() => {
    // Vertical fade for the light beam: bright at the base, gone at the top.
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 64);
    const fade = new THREE.CanvasTexture(canvas);
    const styles = new Float32Array(Math.max(1, buildings.length) * 4);
    buildings.forEach((l, i) => {
      const body = BODY[listingShape(l.property.property_type) as Exclude<ListingShape, 'plot'>];
      styles.set([FACADE_STYLE[body.style], body.floorH, body.bayW, (l.property.id % 97) + 3], i * 4);
    });
    return {
      body: withStyleAttribute(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), styles),
      facade: createFacadeMaterial(),
      crown: new THREE.BoxGeometry(1, 0.014, 1).translate(0, 0.007, 0),
      roof: new THREE.ConeGeometry(0.15, 0.07, 4, 1).rotateY(Math.PI / 4).translate(0, 0.035, 0),
      marker: new THREE.OctahedronGeometry(0.065, 0).scale(1, 1.4, 1),
      pad: new THREE.BoxGeometry(0.3, 0.003, 0.3).translate(0, 0.0015, 0),
      beam: new THREE.CylinderGeometry(0.15, 0.15, 2.6, 32, 1, true).translate(0, 1.3, 0),
      fade,
      beamMat: new THREE.MeshBasicMaterial({ color: '#F6D27A', alphaMap: fade, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
      padMat: new THREE.MeshStandardMaterial({ color: CITY.gold, emissive: CITY.gold, emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.3 }),
      ring: new THREE.RingGeometry(0.15, 0.175, 48).rotateX(-Math.PI / 2),
      fence: new THREE.BoxGeometry(0.26, 0.03, 0.26).translate(0, 0.015, 0),
      ground: new THREE.BoxGeometry(0.25, 0.004, 0.25).translate(0, 0.002, 0),
      post: new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6).translate(0, 0.06, 0),
      board: new THREE.BoxGeometry(0.09, 0.05, 0.006),
      gold: new THREE.MeshStandardMaterial({ color: CITY.gold, emissive: CITY.gold, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.3 }),
      goldBright: new THREE.MeshStandardMaterial({ color: '#F6D27A', emissive: '#F2B134', emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.25 }),
      roofMat: new THREE.MeshStandardMaterial({ color: '#A4513A', roughness: 0.75 }),
      ringMat: new THREE.MeshBasicMaterial({ color: CITY.gold, transparent: true, opacity: 0.85, depthWrite: false }),
      fenceMat: new THREE.MeshStandardMaterial({ color: '#F2B134', roughness: 0.6, wireframe: true }),
      soil: new THREE.MeshStandardMaterial({ color: '#B49A72', roughness: 1 }),
      white: new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 }),
    };
  }, [buildings]);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);

  const bodyRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = bodyRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    buildings.forEach((l, i) => {
      const body = BODY[listingShape(l.property.property_type) as Exclude<ListingShape, 'plot'>];
      tmpM.compose(tmpP.set(l.x, 0.012, l.z), tmpQ.identity(), tmpS.set(body.w, body.h, body.d));
      mesh.setMatrixAt(i, tmpM);
      mesh.setColorAt(i, color.set(body.color));
    });
    mesh.count = buildings.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [buildings]);

  // Markers bob gently; the selected listing's ring pulses.
  const markers = useRef<(THREE.Object3D | null)[]>([]);
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    markers.current.forEach((m, i) => {
      if (!m) return;
      m.position.y = m.userData.baseY + (animate ? Math.sin(t * 2 + i) * 0.025 : 0);
      if (animate) m.rotation.y = t * 1.4 + i;
    });
    if (ringRef.current) {
      const k = animate ? (t * 0.7) % 1 : 0.4;
      ringRef.current.scale.setScalar(1 + k * 1.6);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
  });

  const pointer = (listing: PlacedListing) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = '';
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(listing);
    },
  });

  const selected = listings.find((l) => l.property.id === selectedListing) ?? null;

  return (
    <group>
      {buildings.length > 0 && (
        <instancedMesh
          ref={bodyRef}
          args={[assets.body, assets.facade, buildings.length]}
          castShadow
          receiveShadow
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = '';
          }}
          onClick={(e) => {
            if (e.instanceId === undefined || !buildings[e.instanceId]) return;
            e.stopPropagation();
            onSelect(buildings[e.instanceId]);
          }}
        />
      )}

      {buildings.map((l) => {
        const shape = listingShape(l.property.property_type) as Exclude<ListingShape, 'plot'>;
        const body = BODY[shape];
        const top = 0.012 + body.h;
        return (
          <group key={`b-${l.property.id}`} position={[l.x, 0, l.z]}>
            {/* Gold crown band, or a pitched roof on houses. */}
            {shape === 'house' ? (
              <mesh geometry={assets.roof} material={assets.roofMat} position-y={top} scale={[body.w / 0.2, 1, body.d / 0.2]} castShadow />
            ) : (
              <mesh geometry={assets.crown} material={assets.gold} position-y={top - 0.014} scale={[body.w + 0.008, 1, body.d + 0.008]} />
            )}
          </group>
        );
      })}

      {plots.map((l) => (
        <group key={`p-${l.property.id}`} position={[l.x, 0.012, l.z]} {...pointer(l)}>
          <mesh geometry={assets.ground} material={assets.soil} receiveShadow />
          <mesh geometry={assets.fence} material={assets.fenceMat} />
          <mesh geometry={assets.post} material={assets.white} position={[-0.08, 0, 0.1]} />
          <mesh geometry={assets.board} material={assets.gold} position={[-0.08, 0.1, 0.1]} />
        </group>
      ))}

      {/* A floating gold marker above every listing: easy to spot and to tap. */}
      {listings.map((l, i) => {
        const baseY = 0.012 + heightOf(l) + 0.16;
        return (
          <mesh
            key={`m-${l.property.id}`}
            ref={(m) => {
              markers.current[i] = m;
              if (m) m.userData.baseY = baseY;
            }}
            geometry={assets.marker}
            material={l.property.id === selectedListing ? assets.goldBright : assets.gold}
            position={[l.x, baseY, l.z]}
            scale={l.property.id === selectedListing ? 1.35 : 1}
            {...pointer(l)}
          />
        );
      })}

      {/* Gold plot pad and a soft light beam: listed properties stand out from the rest of the city. */}
      {listings.map((l) => (
        <group key={`g-${l.property.id}`} position={[l.x, 0.012, l.z]}>
          <mesh geometry={assets.pad} material={assets.padMat} receiveShadow />
          {l.property.id !== selectedListing && <mesh geometry={assets.beam} material={assets.beamMat} renderOrder={3} />}
        </group>
      ))}

      {selected && <mesh ref={ringRef} geometry={assets.ring} material={assets.ringMat} position={[selected.x, 0.02, selected.z]} />}

      {/* Price labels: the zone being explored, every home when the camera is close, and the matches
          of a filter when there are only a few. Zone labels carry the counts from afar. */}
      {listings.filter(showTag).map((l) => (
        <Html
          key={`t-${l.property.id}`}
          position={[l.x, 0.012 + heightOf(l) + 0.3 + (tagLift.get(l.property.id) ?? 0), l.z]}
          center
          zIndexRange={[l.property.id === selectedListing ? 8 : 6, 0]}
          className="hq-listing-tag-wrap"
        >
          <button
            type="button"
            className="hq-listing-tag"
            data-selected={l.property.id === selectedListing}
            tabIndex={-1}
            onClick={() => onSelect(l)}
          >
            <span className="hq-listing-tag-dot" aria-hidden="true" />
            {listingLabel(l.property)}
          </button>
        </Html>
      ))}
    </group>
  );
}
