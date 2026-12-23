'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Lock, Share2, Trophy, X } from 'lucide-react';
import type { QuestProgress } from '@/lib/home-quest/progress';
import { badgeStates, missionStates, type Badge } from '@/lib/home-quest/missions';
import { absoluteUrl, makeShareCard, shareDiscovery } from '@/lib/share';

async function shareBadge(badge: Badge): Promise<string | null> {
  const url = absoluteUrl('/home-quest');
  const card = 'share' in navigator ? await makeShareCard({ kicker: 'Badge unlocked', title: badge.title, lines: [badge.description, "Today's Home Quest on Aapnu Homes"], emoji: badge.emoji, url }) : null;
  const result = await shareDiscovery({ title: `${badge.title} badge`, text: `I unlocked the ${badge.title} badge exploring homes in Ahmedabad on Aapnu Homes.`, url }, card);
  return result === 'copied' ? 'Link copied' : result === 'failed' ? 'Sharing is not available here' : null;
}

/** The button that opens Today's Home Quest, with missions done out of five. */
export function QuestButton({ progress, onOpen }: { progress: QuestProgress; onOpen: () => void }) {
  const states = missionStates(progress);
  const done = states.filter((s) => s.done).length;
  return (
    <button type="button" className="hq-quest-btn" onClick={onOpen} aria-label={`Today's Home Quest, ${done} of ${states.length} missions done`}>
      <Trophy aria-hidden="true" />
      <span className="hq-quest-btn-text">Today&apos;s Home Quest</span>
      <span className="hq-quest-btn-count">{done}/{states.length}</span>
    </button>
  );
}

/**
 * Today's Home Quest: five missions and seven badges, earned by exploring real listings.
 * Progress stays in this browser; nothing is sent anywhere and no sign-in is needed.
 */
export function QuestSheet({ progress, onClose }: { progress: QuestProgress; onClose: () => void }) {
  const missions = missionStates(progress);
  const badges = badgeStates(progress);
  const [notice, setNotice] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  return (
    <section className="hq-zone-card hq-quest-sheet" role="dialog" aria-modal="false" aria-labelledby="hq-quest-title">
      <div className="hq-quest-head">
        <div>
          <p className="hq-eyebrow">Explore, learn, decide</p>
          <h3 id="hq-quest-title">Today&apos;s Home Quest</h3>
        </div>
        <button ref={closeRef} type="button" className="hq-zone-close" onClick={onClose} aria-label="Close Today's Home Quest">
          <X aria-hidden="true" />
        </button>
      </div>

      <ol className="hq-missions">
        {missions.map(({ mission, current, done }) => (
          <li key={mission.id} data-done={done}>
            <span className="hq-mission-icon" aria-hidden="true">{done ? <Check /> : current}</span>
            <span className="hq-mission-body">
              <strong>{mission.title}</strong>
              <small>{mission.description}</small>
              <span className="hq-mission-bar" role="progressbar" aria-valuemin={0} aria-valuemax={mission.target} aria-valuenow={current} aria-label={`${mission.title} progress`}>
                <span style={{ width: `${(current / mission.target) * 100}%` }} />
              </span>
            </span>
            <span className="hq-mission-count">{current}/{mission.target}</span>
          </li>
        ))}
      </ol>

      <p className="hq-zone-label hq-sheet-label">Badges</p>
      <ul className="hq-badges">
        {badges.map(({ badge, current, unlocked }) => (
          <li key={badge.id} data-unlocked={unlocked}>
            <span className="hq-badge-emoji" aria-hidden="true">{unlocked ? badge.emoji : <Lock />}</span>
            <strong>{badge.title}</strong>
            <small>{unlocked ? badge.description : badge.condition}</small>
            {unlocked ? (
              <button type="button" onClick={async () => setNotice(await shareBadge(badge))} aria-label={`Share the ${badge.title} badge`}>
                <Share2 aria-hidden="true" /> Share
              </button>
            ) : (
              <span className="hq-badge-progress">{current}/{badge.target}</span>
            )}
          </li>
        ))}
      </ul>
      {notice && <p className="hq-sheet-notice" role="status">{notice}</p>}
      <p className="hq-quest-note">Progress is kept on this device only. No sign-in needed.</p>
    </section>
  );
}

/** A short celebration when a badge unlocks. Calm, dismissible, and still with reduced motion. */
export function BadgeToast({ badges, onDone, onOpen }: { badges: Badge[]; onDone: () => void; onOpen: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 5200);
    return () => window.clearTimeout(t);
  }, [onDone]);
  const first = badges[0];
  if (!first) return null;
  return (
    <div className="hq-badge-toast" role="status">
      <span className="hq-badge-toast-emoji" aria-hidden="true">{first.emoji}</span>
      <button type="button" className="hq-badge-toast-body" onClick={onOpen}>
        <small>{badges.length > 1 ? `${badges.length} badges unlocked` : 'Badge unlocked'}</small>
        <strong>{badges.length > 1 ? badges.map((b) => b.title).join(', ') : first.title}</strong>
      </button>
      <button type="button" className="hq-badge-toast-close" onClick={onDone} aria-label="Dismiss"><X aria-hidden="true" /></button>
    </div>
  );
}
