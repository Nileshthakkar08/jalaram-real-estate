'use client';

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Developer readout for tuning character budgets: frames per second, draw calls, triangles,
 * geometries and textures in GPU memory. Shown only with ?perf=1 in the address.
 */
export function PerfOverlay() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const el = useMemo(() => (typeof document === 'undefined' ? null : document.createElement('div')), []);
  useEffect(() => {
    if (!el) return;
    el.setAttribute('aria-hidden', 'true');
    el.className = 'hq-perf';
    Object.assign(el.style, { position: 'absolute', left: '8px', bottom: '8px', zIndex: '20', padding: '4px 8px', font: '11px/1.4 ui-monospace, monospace', color: '#fff', background: 'rgba(0,0,0,0.6)', borderRadius: '4px', pointerEvents: 'none', whiteSpace: 'pre' });
    gl.domElement.parentElement?.appendChild(el);
    // Count every render pass of a frame (shadow maps, the scene), not just the last one.
    gl.info.autoReset = false;
    // For inspecting the scene from the browser console while tuning.
    (window as unknown as { __hqCity?: unknown }).__hqCity = { gl, scene };
    return () => {
      delete (window as unknown as { __hqCity?: unknown }).__hqCity;
      el.remove();
      gl.info.autoReset = true;
    };
  }, [el, gl, scene]);
  const stats = useMemo(() => ({ frames: 0, since: 0 }), []);
  useFrame(({ clock }) => {
    stats.frames++;
    const now = clock.elapsedTime;
    if (now - stats.since < 0.5 || !el) {
      gl.info.reset();
      return;
    }
    const fps = stats.frames / (now - stats.since);
    stats.frames = 0;
    stats.since = now;
    const { render, memory } = gl.info;
    el.textContent = `${fps.toFixed(0)} fps · ${render.calls} calls · ${(render.triangles / 1000).toFixed(0)}k tris\n${memory.geometries} geometries · ${memory.textures} textures`;
    el.dataset.calls = String(render.calls);
    el.dataset.textures = String(memory.textures);
    el.dataset.geometries = String(memory.geometries);
    gl.info.reset();
  });
  return null;
}
