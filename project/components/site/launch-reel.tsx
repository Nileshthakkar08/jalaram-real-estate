'use client';

/**
 * TEMPORARY launch reel for recording the launch video. Plays over the home page while the 3D city
 * loads underneath: a typed question, a countdown, a burst, then the overlay opens like an iris onto
 * the live city. To remove it after recording: delete this file and launch-reel.css, and the
 * <LaunchReel /> line in app/page.tsx, then launch-showcase.tsx and its block in city-explorer.tsx.
 *
 * When it ends, the city flies to one real published listing and points at "Book site visit"
 * (launch-showcase.tsx).
 *
 * Controls: Esc or the Skip button skips; R replays. URL options: ?count=10 (countdown seconds,
 * default 5), ?launch=0 (don't play), ?showcase=<listing id or slug> (which listing to show).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { markReelPlaying, requestShowcase } from './launch-showcase';
import './launch-reel.css';

const LINE_1 = 'Are you ready to explore homes';
const LINE_2 = 'in a way you’ve never seen?';
const TYPE_MS = 55;
const START_DELAY = 700;
const HOLD_AFTER_TYPE = 1100;
const BOOM_MS = 1900;
const REVEAL_MS = 1500;

type Phase = 'type' | 'count' | 'boom' | 'reveal' | 'done';

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function LaunchReel() {
  // Starts on the typing screen, so the overlay is in the server HTML and the page never flashes first.
  const [phase, setPhase] = useState<Phase>('type');
  const [typed, setTyped] = useState(0);
  const [count, setCount] = useState(5);
  const [total, setTotal] = useState(5);
  const [run, setRun] = useState(0);
  const [controls, setControls] = useState(false);
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  // Reel over: a moment on the whole city, then the city flies to a real listing (launch-showcase.tsx).
  const finish = () => {
    setPhase('done');
    requestShowcase(1600);
  };

  const play = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('launch') === '0') {
      setPhase('done');
      return;
    }
    markReelPlaying();
    const n = Math.min(60, Math.max(1, Number(params.get('count')) || 5));
    clear();
    setTotal(n);
    setCount(n);
    setTyped(0);
    setPhase('type');
    setRun((r) => r + 1);
    const chars = LINE_1.length + LINE_2.length;
    for (let i = 1; i <= chars; i++) at(START_DELAY + i * TYPE_MS + (i > LINE_1.length ? 260 : 0), () => setTyped(i));
    let t = START_DELAY + chars * TYPE_MS + 260 + HOLD_AFTER_TYPE;
    at(t, () => setPhase('count'));
    for (let k = 1; k < n; k++) at(t + k * 1000, () => setCount(n - k));
    t += n * 1000;
    at(t, () => setPhase('boom'));
    at(t + BOOM_MS, () => setPhase('reveal'));
    at(t + BOOM_MS + REVEAL_MS, finish);
  }, []);

  useEffect(() => {
    play();
    return clear;
  }, [play]);

  const skip = useCallback(() => {
    clear();
    setPhase('reveal');
    at(REVEAL_MS, finish);
  }, []);

  // Keys, and the page underneath stays still while the reel plays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'done') skip();
      if ((e.key === 'r' || e.key === 'R') && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) play();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, play, skip]);

  useEffect(() => {
    if (phase === 'done') return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    window.scrollTo({ top: 0 });
    return () => {
      html.style.overflow = prev;
    };
  }, [phase]);

  // The Skip button shows only while the mouse moves, so it stays out of the recording.
  useEffect(() => {
    if (phase === 'done') return;
    let hide = 0;
    const onMove = () => {
      setControls(true);
      window.clearTimeout(hide);
      hide = window.setTimeout(() => setControls(false), 1800);
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.clearTimeout(hide);
    };
  }, [phase]);

  const sparks = useMemo(() => {
    const rand = seeded(7 + run);
    return Array.from({ length: 56 }, () => ({
      angle: rand() * 360,
      distance: 28 + rand() * 44,
      size: 4 + rand() * 9,
      delay: rand() * 0.18,
      gold: rand() > 0.35,
    }));
  }, [run]);

  const lights = useMemo(() => {
    const rand = seeded(3);
    return Array.from({ length: 70 }, () => ({ x: rand() * 100, y: 55 + rand() * 45, s: 1 + rand() * 2.5, d: rand() * 4 }));
  }, []);

  if (phase === 'done') return null;

  const line1 = LINE_1.slice(0, Math.min(typed, LINE_1.length));
  const line2 = LINE_2.slice(0, Math.max(0, typed - LINE_1.length));
  const typingDone = typed >= LINE_1.length + LINE_2.length;
  const progress = phase === 'count' ? count / total : 0;

  return (
    <div className={`launch-reel lr-${phase}`} role="dialog" aria-modal="true" aria-label="AAPNU HOMES launch">
      <div className="lr-backdrop" aria-hidden="true">
        <div className="lr-glow lr-glow-a" />
        <div className="lr-glow lr-glow-b" />
        <div className="lr-lights">
          {lights.map((l, i) => (
            <span key={i} style={{ left: `${l.x}%`, top: `${l.y}%`, width: l.s, height: l.s, animationDelay: `${l.d}s` }} />
          ))}
        </div>
        <svg className="lr-skyline" viewBox="0 0 1200 160" preserveAspectRatio="none">
          <path d="M0 160V118h40V92h26v26h30V70h34v48h22V54h40v64h28V84h30v34h24V40h36v78h26V96h32v22h30V62h44v56h20V30h40v88h28V88h34v30h26V58h38v60h24V100h30v18h30V48h42v70h26V78h30v40h28V66h36v52h22V36h40v82h30V92h32v26h26V60h40v58h28V86h30v32h22V74h36v86z" />
        </svg>
      </div>

      {phase === 'type' && (
        <div className="lr-stage lr-type" key={`type-${run}`}>
          <p className="lr-kicker">
            <span className="lr-live"><i /> LIVE</span> AAPNU HOMES
          </p>
          <h1 className="lr-question">
            <span>{line1}</span>
            {typed < LINE_1.length && <b className="lr-caret" />}
            <br />
            <em>{line2}</em>
            {typed >= LINE_1.length && <b className="lr-caret" />}
          </h1>
          <p className={`lr-sub ${typingDone ? 'is-on' : ''}`}>Ahmedabad’s homes, in a living 3D city.</p>
        </div>
      )}

      {phase === 'count' && (
        <div className="lr-stage lr-count">
          <p className="lr-count-label">Launching in</p>
          <div className="lr-dial">
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle className="lr-dial-track" cx="100" cy="100" r="90" />
              <circle className="lr-dial-ring" cx="100" cy="100" r="90" style={{ strokeDashoffset: 565.5 * (1 - progress) }} />
            </svg>
            <span className="lr-number" key={count}>{count}</span>
          </div>
          <p className="lr-count-foot">Get ready, Ahmedabad</p>
        </div>
      )}

      {(phase === 'boom' || phase === 'reveal') && (
        <div className="lr-stage lr-boom" key={`boom-${run}`}>
          <div className="lr-flash" aria-hidden="true" />
          <div className="lr-rings" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="lr-sparks" aria-hidden="true">
            {sparks.map((s, i) => (
              <span
                key={i}
                className={s.gold ? 'is-gold' : 'is-green'}
                style={{ ['--a' as string]: `${s.angle}deg`, ['--d' as string]: `${s.distance}vmin`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
              />
            ))}
          </div>
          <div className="lr-welcome">
            <p>Welcome to</p>
            <h1>AAPNU HOMES</h1>
            <span>Explore Ahmedabad in 3D · Live now</span>
          </div>
        </div>
      )}

      <button type="button" className={`lr-skip ${controls ? 'is-on' : ''}`} onClick={skip}>
        Skip
      </button>
    </div>
  );
}
