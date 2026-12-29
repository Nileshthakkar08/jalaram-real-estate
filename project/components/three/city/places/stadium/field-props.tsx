'use client';

/** Stumps at both ends, the ball, floodlight glow and the scoreboard. Positions are relative to the stadium centre. */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlaceClock } from '@/components/three/characters/place-clock';
import { STADIUM } from '../../shared';
import { BALL_R, PLAYER_SCALE, STUMPS_Z, ballPosition, oversText, scoreAt, type Outcome } from './timeline';

export function Stumps() {
  const assets = useMemo(
    () => ({
      stump: new THREE.CylinderGeometry(0.00018, 0.00018, 0.0042, 5).translate(0, 0.0021, 0),
      bail: new THREE.BoxGeometry(0.0016, 0.0002, 0.0002),
      wood: new THREE.MeshStandardMaterial({ color: '#E9DDBE', roughness: 0.6 }),
    }),
    []
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  return (
    <group>
      {[-STUMPS_Z, STUMPS_Z].map((z) => (
        <group key={z} position={[0.003, 0.009, z]} scale={PLAYER_SCALE}>
          {[-0.0006, 0, 0.0006].map((x) => (
            <mesh key={x} geometry={assets.stump} material={assets.wood} position={[x, 0, 0]} />
          ))}
          <mesh geometry={assets.bail} material={assets.wood} position={[0, 0.0043, 0]} />
        </group>
      ))}
    </group>
  );
}

export function Ball({ clock }: { clock: PlaceClock }) {
  const ref = useRef<THREE.Mesh>(null);
  const assets = useMemo(() => ({ geometry: new THREE.SphereGeometry(BALL_R, 10, 8), material: new THREE.MeshStandardMaterial({ color: '#F4F1E8', roughness: 0.5 }) }), []);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const b = ballPosition(clock.t);
    mesh.visible = b.visible;
    mesh.position.set(b.x, b.y, b.z);
  });
  return <mesh ref={ref} geometry={assets.geometry} material={assets.material} castShadow />;
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,246,216,1)');
  g.addColorStop(0.35, 'rgba(255,233,168,0.45)');
  g.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft glow around the four floodlight heads (the masts themselves are in MoteraStadium). */
export function FloodlightGlow() {
  const assets = useMemo(() => {
    const map = glowTexture();
    return { map, material: new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }) };
  }, []);
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const lamps = [45, 135, 225, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [Math.cos(a) * (STADIUM.rx + 0.05), 0.27, Math.sin(a) * (STADIUM.rz + 0.05)] as [number, number, number];
  });
  return (
    <group>
      {lamps.map((p, i) => (
        <sprite key={i} position={p} scale={[0.04, 0.04, 1]} material={assets.material} />
      ))}
    </group>
  );
}

const LAST_BALL: Record<Outcome, string> = { 0: 'DOT BALL', 1: '1 RUN', 2: '2 RUNS', 4: 'FOUR!', 6: 'SIX!' };

function drawScoreboard(ctx: CanvasRenderingContext2D, runs: number, balls: number, last: Outcome | null) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = '#0E2136';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#F2B134';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.fillStyle = '#9FB7CF';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND vs AUS WORLD CUP FINAL', w / 2, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 76px system-ui, sans-serif';
  ctx.fillText(`${runs}`, w / 2, 120);
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.fillStyle = '#D7E3EE';
  ctx.fillText(`RUNS · OVERS ${oversText(balls)}`, w / 2, 160);
  ctx.fillStyle = last === 4 || last === 6 ? '#F2B134' : '#9FB7CF';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText(last === null ? 'FIRST BALL' : `LAST: ${LAST_BALL[last]}`, w / 2, 202);
}

/**
 * The big screen on the rim: a generic demo score (no teams, players or league marks), redrawn
 * only when a ball is complete.
 */
export function Scoreboard({ clock }: { clock: PlaceClock }) {
  const assets = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 224;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return {
      canvas,
      texture,
      screen: new THREE.PlaneGeometry(0.16, 0.07),
      frame: new THREE.BoxGeometry(0.168, 0.078, 0.004).translate(0, 0, -0.0025),
      leg: new THREE.BoxGeometry(0.006, 0.06, 0.004).translate(0, -0.065, -0.0025),
      screenMat: new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
      frameMat: new THREE.MeshStandardMaterial({ color: '#2B3440', roughness: 0.6, metalness: 0.3 }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const value of Object.values(assets)) if (!(value instanceof HTMLCanvasElement)) value.dispose();
    },
    [assets]
  );
  const shown = useRef(-1);
  useFrame(() => {
    const score = scoreAt(clock.t);
    if (score.balls === shown.current) return;
    shown.current = score.balls;
    drawScoreboard(assets.canvas.getContext('2d')!, score.runs, score.balls, score.last);
    assets.texture.needsUpdate = true;
  });
  // On the north rim (clear of the 225° floodlight), turned to face the middle and the usual
  // view from the south-east.
  const a = (252 * Math.PI) / 180;
  const x = Math.cos(a) * STADIUM.rx * 0.96;
  const z = Math.sin(a) * STADIUM.rz * 0.96;
  return (
    <group position={[x, 0.2, z]} rotation-y={Math.atan2(-x, -z)}>
      <mesh geometry={assets.frame} material={assets.frameMat} castShadow />
      <mesh geometry={assets.screen} material={assets.screenMat} />
      <mesh geometry={assets.leg} material={assets.frameMat} position={[-0.05, 0, 0]} />
      <mesh geometry={assets.leg} material={assets.frameMat} position={[0.05, 0, 0]} />
    </group>
  );
}
