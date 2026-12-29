'use client';

/**
 * The crowd on the lower tier. The section nearest the camera gets rigged spectators (mid tier)
 * that sit, clap, stand, cheer and wave flags with the match; everyone else is the instanced far
 * tier, a seated pose that bounces with the crowd's excitement, with flags waving above it.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AnimatedCharacter } from '@/components/three/characters/animated-character';
import { BakedCrowd } from '@/components/three/characters/baked-crowd';
import type { CharacterPose } from '@/components/three/characters/choreography';
import { HeldProp } from '@/components/three/characters/held-props';
import { splitByDistance, type CastBudget } from '@/components/three/characters/lod';
import type { CharacterId } from '@/components/three/characters/manifest';
import type { PlaceClock } from '@/components/three/characters/place-clock';
import type { PlaceAssets } from '@/components/three/characters/use-place-assets';
import { STADIUM, seeded } from '../../shared';
import { SPECTATOR_HEIGHT, occupiedSeats, type Seat } from './seating';
import { ballAt, celebrationAt, excitement, outcomeOf, T } from './timeline';
import { STADIUM_SPECTATORS } from '../cast';

const CHEERS = ['stand-cheer', 'stand-celebrate', 'stand-wave-flag'];
const TINTS = ['#FFFFFF', '#F4ECE4', '#E8EEF6', '#F6F0DC', '#EDE4F2'];
const FLAG_COLORS = ['#1F4E9C', '#F28C28', '#F2C230', '#FFFFFF', '#2FA37A'];

function spectatorPose(seat: Seat, index: number, t: number, matchOn: boolean): CharacterPose {
  const pace = 0.9 + (index % 5) * 0.05;
  if (!matchOn) return { clip: index % 4 === 0 ? 'sit-clap' : 'sit-idle', fallback: 'sit-idle', x: seat.x, y: seat.y, z: seat.z, rotationY: seat.rotationY, timeScale: pace };
  const e = excitement(t);
  const { index: ball, local } = ballAt(t + (index % 7) * 0.05);
  let clip = 'sit-idle';
  if (e > 0.55) clip = CHEERS[index % CHEERS.length];
  else if (outcomeOf(ball) > 0 && local > T.contact && local < T.contact + 2.2 && index % 3 !== 0) clip = 'sit-clap';
  return { clip, fallback: 'sit-idle', x: seat.x, y: seat.y, z: seat.z, rotationY: seat.rotationY, timeScale: pace };
}

/** Pennants above some of the far crowd, their cloth waving in the vertex shader. */
function Flags({ seats, running }: { seats: readonly Seat[]; running: boolean }) {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const assets = useMemo(() => {
    const cloth = new THREE.PlaneGeometry(0.008, 0.005, 6, 1).translate(0.004, 0.0105, 0);
    const pole = new THREE.CylinderGeometry(0.0002, 0.0002, 0.013, 4).translate(0, 0.0065, 0);
    const clothMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide });
    clothMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float flagK = position.x / 0.008;
          #ifdef USE_INSTANCING
          float flagPhase = instanceMatrix[3].x * 300.0 + instanceMatrix[3].z * 170.0;
          #else
          float flagPhase = 0.0;
          #endif
          transformed.z += sin(uTime * 7.0 + flagK * 5.0 + flagPhase) * 0.0012 * flagK;`
        );
    };
    clothMat.customProgramCacheKey = () => 'stadium-flag-v1';
    return { cloth, pole, clothMat, poleMat: new THREE.MeshStandardMaterial({ color: '#9A8A70', roughness: 0.8 }) };
  }, [uniforms]);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const cloth = useRef<THREE.InstancedMesh>(null);
  const pole = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    const rand = seeded(5);
    seats.forEach((s, i) => {
      m.compose(new THREE.Vector3(s.x, s.y + SPECTATOR_HEIGHT * 0.55, s.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rotationY + Math.PI / 2), new THREE.Vector3(1, 1, 1));
      cloth.current?.setMatrixAt(i, m);
      pole.current?.setMatrixAt(i, m);
      cloth.current?.setColorAt(i, color.set(FLAG_COLORS[Math.floor(rand() * FLAG_COLORS.length)]));
    });
    for (const mesh of [cloth.current, pole.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [seats]);
  useFrame((_, delta) => {
    if (running) uniforms.uTime.value += Math.min(delta, 0.1);
  });
  if (!seats.length) return null;
  return (
    <group>
      <instancedMesh ref={cloth} args={[assets.cloth, assets.clothMat, seats.length]} />
      <instancedMesh ref={pole} args={[assets.pole, assets.poleMat, seats.length]} />
    </group>
  );
}

export function Spectators({ assets, clock, budget, matchOn }: { assets: PlaceAssets; clock: PlaceClock; budget: CastBudget; matchOn: boolean }) {
  const camera = useThree((state) => state.camera);
  const models = useMemo(() => STADIUM_SPECTATORS.filter((id) => assets.characters[id]) as CharacterId[], [assets]);
  const hasSeated = assets.clips.has('sit-idle');

  const layout = useMemo(() => {
    const seats = occupiedSeats(budget.mid + budget.far);
    // The section facing the camera as the visitor arrives gets the detailed spectators.
    const dx = camera.position.x - STADIUM.x;
    const dz = camera.position.z - STADIUM.z;
    const len = Math.hypot(dx, dz) || 1;
    const from = { x: (dx / len) * 0.6, z: (dz / len) * 0.6 };
    const { near, rest } = splitByDistance(seats, from, budget.mid);
    const variants = models.slice(0, 3);
    const far = variants.map((id, v) => ({ id, seats: rest.filter((_, i) => i % variants.length === v) }));
    const flags = rest.filter((_, i) => i % 17 === 3);
    return { near, far, flags };
    // Chosen once per visit: re-picking as the camera moves would make people pop in and out.
  }, [budget.mid, budget.far, models]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!models.length || !hasSeated) return null;
  const excite = () => (matchOn ? excitement(clock.t) : 0);
  return (
    <group>
      {layout.near.map((seat, i) => (
        <AnimatedCharacter
          key={`${seat.row}-${seat.angle}`}
          gltf={assets.characters[models[i % models.length]]!}
          clips={assets.clips}
          driver={(t) => spectatorPose(seat, i, t, matchOn)}
          clock={clock}
          height={SPECTATOR_HEIGHT}
          variant={1 + (i % 4)}
          variants={assets.variants}
          updateEvery={budget.midUpdateEvery}
          held={i % 3 === 2 ? { rightHand: <HeldProp kind="flag" /> } : undefined}
        />
      ))}
      {layout.far.map((group, v) => (
        <BakedCrowd
          key={group.id}
          gltf={assets.characters[group.id]!}
          clip={assets.clips.get('sit-idle')}
          clipTime={0.4 + v * 0.3}
          height={SPECTATOR_HEIGHT}
          placements={group.seats}
          seed={31 + v}
          running={clock.running}
          excitement={excite}
          tints={TINTS}
        />
      ))}
      <Flags seats={layout.flags} running={clock.running} />
    </group>
  );
}

/** Confetti over the stand where a four or six lands. */
export function Celebration({ clock, running, lowPower }: { clock: PlaceClock; running: boolean; lowPower: boolean }) {
  const count = lowPower ? 40 : 110;
  const assets = useMemo(
    () => ({ geometry: new THREE.PlaneGeometry(0.0022, 0.0014), material: new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false }) }),
    []
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const bits = useMemo(() => {
    const rand = seeded(19);
    return Array.from({ length: count }, () => ({ vx: (rand() - 0.5) * 0.05, vy: 0.04 + rand() * 0.05, vz: (rand() - 0.5) * 0.05, spin: rand() * 8, color: FLAG_COLORS[Math.floor(rand() * FLAG_COLORS.length)] }));
  }, [count]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const color = new THREE.Color();
    bits.forEach((b, i) => ref.current?.setColorAt(i, color.set(b.color)));
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [bits]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const c = celebrationAt(clock.t);
    mesh.visible = running && c.active;
    if (!mesh.visible) return;
    // Burst from the stand behind where the ball went.
    const a = Math.atan2(c.z / STADIUM.rz, c.x / STADIUM.rx);
    const ox = Math.cos(a) * STADIUM.rx * 0.74;
    const oz = Math.sin(a) * STADIUM.rz * 0.74;
    bits.forEach((b, i) => {
      const t = c.age;
      p.set(ox + b.vx * t, 0.1 + b.vy * t - 0.035 * t * t, oz + b.vz * t);
      mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(b.spin * t, b.spin * 0.7 * t, 0)), s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[assets.geometry, assets.material, count]} frustumCulled={false} visible={false} />;
}
