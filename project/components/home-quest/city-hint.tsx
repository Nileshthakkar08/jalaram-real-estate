'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const HINT_KEY = 'aapnu.cityHint.v1';
const SHOW_MS = 7000;

const TEXT = {
  touch: 'Drag to explore · Pinch to zoom · Tap a home to discover',
  'touch-page': 'Swipe sideways to turn · Pinch to zoom · Tap a home to discover',
  mouse: 'Drag to explore · Scroll to zoom · Click a home to discover',
  'mouse-page': 'Drag to explore · Ctrl + scroll to zoom · Click a home to discover',
  map: 'Tap an area on the map to explore it',
} as const;

/**
 * A small, dismissible hint on how to move around the city. Shown briefly on the first visit;
 * once dismissed (or timed out) it is remembered on this device.
 */
export function CityHint({ mode }: { mode: keyof typeof TEXT }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
    } catch {
      /* storage blocked: show it, just not remembered */
    }
    setShow(true);
  }, []);

  useEffect(() => {
    if (!show || mode === 'map') return;
    const t = window.setTimeout(() => dismiss(), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [show, mode]);

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* ignore */
    }
  }

  if (!show) return null;
  return (
    <p className="hq-stage-hint hq-hint-pill" role="note">
      <span>{TEXT[mode]}</span>
      <button type="button" onClick={dismiss} aria-label="Dismiss hint"><X aria-hidden="true" /></button>
    </p>
  );
}
