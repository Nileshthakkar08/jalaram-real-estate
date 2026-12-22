'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TreeSpecies } from './layout';
import { useCityLayout } from './layout-context';
import { WORLD_HALF, seeded } from './shared';

/** Paints every vertex of a geometry with a colour, jittered per vertex for natural variation. */
function paint(geo: THREE.BufferGeometry, color: string, jitter = 0, seed = 1, alt?: { color: string; share: number }) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const rand = seeded(seed);
  const base = new THREE.Color(color);
  const other = alt ? new THREE.Color(alt.color) : null;
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    // One colour per triangle keeps leaves crisp.
    const c = other && rand() < alt!.share ? other.clone() : base.clone();
    const j = 1 + (rand() - 0.5) * jitter;
    c.multiplyScalar(j);
    for (let k = 0; k < 3 && i + k < count; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

function blob(radius: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 1) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  // Lumpy foliage: push vertices in and out a little.
  const pos = geo.getAttribute('position');
  const rand = seeded(Math.round((x + y + z) * 1000) + 5);
  for (let i = 0; i < pos.count; i++) {
    const f = 0.85 + rand() * 0.3;
    pos.setXYZ(i, pos.getX(i) * f * sx, pos.getY(i) * f * sy, pos.getZ(i) * f * sz);
  }
  geo.computeVertexNormals();
  return geo.translate(x, y, z);
}

function trunk(h: number, r: number, lean = 0) {
  return new THREE.CylinderGeometry(r * 0.7, r, h, 6).translate(lean, h / 2, 0);
}

function treeGeometry(species: TreeSpecies): THREE.BufferGeometry {
  const bark = '#5B4636';
  switch (species) {
    case 'neem': {
      const parts = [
        paint(trunk(0.06, 0.006), bark, 0.1, 1),
        paint(blob(0.04, 0, 0.085, 0, 1.2, 0.85, 1.2), '#3F6B34', 0.35, 2, { color: '#557F3D', share: 0.35 }),
        paint(blob(0.03, 0.025, 0.1, 0.01, 1, 0.9, 1), '#46733A', 0.35, 3, { color: '#2F5A2B', share: 0.3 }),
        paint(blob(0.028, -0.022, 0.098, -0.012, 1, 0.9, 1), '#3A6630', 0.35, 4),
        paint(blob(0.026, 0.004, 0.118, -0.02, 1, 0.8, 1), '#4F7D3E', 0.3, 5),
      ];
      return mergeGeometries(parts)!;
    }
    case 'gulmohar': {
      const parts = [
        paint(trunk(0.05, 0.0065), bark, 0.1, 6),
        paint(blob(0.05, 0, 0.07, 0, 1.45, 0.45, 1.45), '#D2522C', 0.3, 7, { color: '#4E7A39', share: 0.35 }),
        paint(blob(0.034, 0.03, 0.085, 0.015, 1.2, 0.5, 1.2), '#E0663A', 0.25, 8, { color: '#5C8740', share: 0.3 }),
      ];
      return mergeGeometries(parts)!;
    }
    case 'ashoka': {
      const parts = [
        paint(trunk(0.03, 0.004), bark, 0.1, 9),
        paint(blob(0.026, 0, 0.1, 0, 0.6, 3.0, 0.6), '#244F2A', 0.35, 10, { color: '#336135', share: 0.4 }),
      ];
      return mergeGeometries(parts)!;
    }
    case 'palm': {
      const parts = [paint(trunk(0.13, 0.0035, 0.004), '#7A6A55', 0.15, 11)];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const leaf = new THREE.ConeGeometry(0.008, 0.06, 4).rotateZ(-Math.PI / 2 - 0.5).translate(0.03, 0, 0).rotateY(a).translate(0.004, 0.13, 0);
        parts.push(paint(leaf, '#4D7A35', 0.3, 12 + i));
      }
      return mergeGeometries(parts)!;
    }
  }
}

const SPECIES: TreeSpecies[] = ['neem', 'gulmohar', 'ashoka', 'palm'];

function Trees({ lowPower }: { lowPower: boolean }) {
  const layout = useCityLayout();
  const groups = useMemo(() => {
    const trees = lowPower ? layout.trees.filter((_, i) => i % 2 === 0) : layout.trees;
    return SPECIES.map((species) => ({ species, items: trees.filter((t) => t.species === species) }));
  }, [layout, lowPower]);
  const geometries = useMemo(() => Object.fromEntries(SPECIES.map((s) => [s, treeGeometry(s)])) as Record<TreeSpecies, THREE.BufferGeometry>, []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true }), []);
  useEffect(() => () => {
    Object.values(geometries).forEach((g) => g.dispose());
    material.dispose();
  }, [geometries, material]);

  return (
    <>
      {groups.map(({ species, items }) => (
        <TreeSet key={species} geometry={geometries[species]} material={material} items={items} />
      ))}
    </>
  );
}

function TreeSet({ geometry, material, items }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: { x: number; z: number; s: number; tint: number }[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    items.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.tint * Math.PI * 2);
      const s = t.s * 1.9;
      m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(s, s * (0.9 + t.tint * 0.25), s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.setScalar(0.85 + t.tint * 0.25));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow receiveShadow />;
}

function groundTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7F8A57';
  ctx.fillRect(0, 0, size, size);
  const rand = seeded(42);
  // Patches of dry soil and greener grass, typical of Ahmedabad's open ground.
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand();
    const c = tone < 0.3 ? '150, 134, 96' : tone < 0.75 ? '92, 118, 62' : '116, 128, 78';
    g.addColorStop(0, `rgba(${c}, 0.35)`);
    g.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const image = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (rand() - 0.5) * 18;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(26, 26);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Parks() {
  const layout = useCityLayout();
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const benchRef = useRef<THREE.InstancedMesh>(null);
  const assets = useMemo(() => {
    const flower = new THREE.IcosahedronGeometry(0.009, 0);
    const bench = mergeGeometries([
      new THREE.BoxGeometry(0.03, 0.002, 0.008).translate(0, 0.007, 0),
      new THREE.BoxGeometry(0.03, 0.007, 0.002).translate(0, 0.011, -0.004),
      new THREE.BoxGeometry(0.002, 0.007, 0.006).translate(-0.013, 0.0035, 0),
      new THREE.BoxGeometry(0.002, 0.007, 0.006).translate(0.013, 0.0035, 0),
    ])!;
    return {
      flower,
      bench,
      lawn: new THREE.MeshStandardMaterial({ color: '#6E9A45', roughness: 0.95 }),
      path: new THREE.MeshStandardMaterial({ color: '#D9CBAE', roughness: 0.95 }),
      plaza: new THREE.MeshStandardMaterial({ color: '#E3DCCB', roughness: 0.8 }),
      flowerMat: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      benchMat: new THREE.MeshStandardMaterial({ color: '#6B4A32', roughness: 0.7 }),
      water: new THREE.MeshPhysicalMaterial({ color: '#5D8E95', roughness: 0.08, clearcoat: 0.6 }),
    };
  }, []);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    const flowers = flowerRef.current;
    if (flowers) {
      layout.flowers.forEach((f, i) => {
        m.makeTranslation(f.x, 0.012, f.z);
        flowers.setMatrixAt(i, m);
        flowers.setColorAt(i, color.set(f.color));
      });
      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
      flowers.computeBoundingSphere();
    }
    const benches = benchRef.current;
    if (benches) {
      const q = new THREE.Quaternion();
      layout.benches.forEach((b, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rot);
        m.compose(new THREE.Vector3(b.x, 0.008, b.z), q, new THREE.Vector3(1, 1, 1));
        benches.setMatrixAt(i, m);
      });
      benches.instanceMatrix.needsUpdate = true;
      benches.computeBoundingSphere();
    }
  }, [layout]);

  return (
    <group>
      {layout.parks.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position-y={0.004} receiveShadow material={assets.lawn}>
            <cylinderGeometry args={[p.r, p.r, 0.008, 48]} />
          </mesh>
          <mesh position-y={0.0085} rotation-x={-Math.PI / 2} receiveShadow material={assets.path}>
            <ringGeometry args={[p.r * 0.46, p.r * 0.58, 48]} />
          </mesh>
          {[0, Math.PI / 2].map((rot) => (
            <mesh key={rot} position-y={0.0086} rotation={[-Math.PI / 2, 0, rot]} receiveShadow material={assets.path}>
              <planeGeometry args={[p.r * 1.7, 0.05]} />
            </mesh>
          ))}
          <mesh position-y={0.0088} rotation-x={-Math.PI / 2} receiveShadow material={assets.plaza}>
            <circleGeometry args={[p.r * 0.16, 32]} />
          </mesh>
          {i === 1 && (
            <mesh position={[p.r * 0.25, 0.009, -p.r * 0.25]} rotation-x={-Math.PI / 2} material={assets.water}>
              <circleGeometry args={[p.r * 0.12, 32]} />
            </mesh>
          )}
        </group>
      ))}
      <instancedMesh ref={flowerRef} args={[assets.flower, assets.flowerMat, layout.flowers.length]} />
      <instancedMesh ref={benchRef} args={[assets.bench, assets.benchMat, layout.benches.length]} castShadow />
    </group>
  );
}

export function CityNature({ lowPower }: { lowPower: boolean }) {
  const ground = useMemo(() => groundTexture(), []);
  useEffect(() => () => ground.dispose(), [ground]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[WORLD_HALF * 2.4, WORLD_HALF * 2.4]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      <Parks />
      <Trees lowPower={lowPower} />
    </group>
  );
}
