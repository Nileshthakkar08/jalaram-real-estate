'use client';

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** How often labels are re-checked while the camera moves (ms). */
const INTERVAL = 200;
/** Extra space kept between two visible labels (px). */
const GAP = 3;

type Box = { left: number; top: number; right: number; bottom: number };

const overlaps = (a: Box, b: Box) =>
  a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP;

/** Higher wins: the selected label, then areas with more homes, then landmarks. */
function priority(label: Element): number {
  const inner = label.firstElementChild as HTMLElement | null;
  if (!inner) return 0;
  if (inner.dataset.selected === 'true') return 1e6;
  if (inner.classList.contains('hq-city-label')) return 1000 + Number(inner.dataset.weight ?? 0);
  return 500;
}

/**
 * Hides area and landmark labels that would overlap a more important one, in screen space.
 * Works on the DOM the labels already render (drei Html), on a short timer and only after the
 * camera moved: no React state, no per-frame layout reads.
 */
export function LabelDeclutter() {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const last = useRef({ time: 0, key: '' });

  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    if (now - last.current.time < INTERVAL) return;
    const e = camera.matrixWorld.elements;
    const { width, height } = gl.domElement;
    const key = `${e[12].toFixed(3)},${e[13].toFixed(3)},${e[14].toFixed(3)},${e[8].toFixed(3)},${e[10].toFixed(3)},${width}x${height}`;
    const root = gl.domElement.parentElement?.parentElement;
    const labels = root ? Array.from(root.querySelectorAll<HTMLElement>('.hq-city-label-wrap')) : [];
    // Re-check when the camera moved, the size changed or labels came and went.
    const signature = `${key}|${labels.length}|${labels.map((l) => (l.firstElementChild as HTMLElement | null)?.dataset.selected ?? '').join('')}`;
    if (signature === last.current.key) return;
    last.current = { time: now, key: signature };

    const kept: Box[] = [];
    labels
      .map((el) => ({ el, rank: priority(el), box: el.getBoundingClientRect() }))
      .sort((a, b) => b.rank - a.rank)
      .forEach(({ el, box }) => {
        const visible = box.width > 0 && !kept.some((k) => overlaps(k, box));
        if (visible) kept.push(box);
        el.toggleAttribute('data-declutter-hidden', !visible && box.width > 0);
      });
  });

  return null;
}
