'use client';

import { ArrowRight, Home, KeyRound, Tag, X } from 'lucide-react';

export const WELCOME_KEY = 'aapnu.cityWelcome.v1';

/** True when this device has not seen the first-visit card yet. */
export function shouldWelcome(): boolean {
  try {
    return !localStorage.getItem(WELCOME_KEY);
  } catch {
    return false;
  }
}

/** Remember that the card was answered or closed, so it never shows again on this device. */
export function rememberWelcome() {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* storage blocked: the card may show again, which is harmless */
  }
}

/**
 * First-visit card over the city: "Looking to buy, rent or sell?". Buy and rent lead to homes
 * near the visitor (location is asked only if they tap "Use my location" next); sell opens a short
 * property form that needs no account. Shown once per device.
 */
export function WelcomeIntent({ onChoose, onSell, onClose }: { onChoose: (intent: 'sale' | 'rent') => void; onSell: () => void; onClose: () => void }) {
  return (
    <aside className="hq-zone-card hq-welcome-card" aria-labelledby="hq-welcome-title">
      <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close">
        <X aria-hidden="true" />
      </button>
      <p className="hq-eyebrow">Welcome to AAPNU HOMES</p>
      <h3 id="hq-welcome-title">Looking to buy, rent or sell?</h3>
      <div className="hq-welcome-options">
        <button type="button" onClick={() => onChoose('sale')}>
          <Home aria-hidden="true" />
          <span><strong>Buy a home</strong><small>Homes for sale near you</small></span>
          <ArrowRight aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onChoose('rent')}>
          <KeyRound aria-hidden="true" />
          <span><strong>Rent a home</strong><small>Homes to rent near you</small></span>
          <ArrowRight aria-hidden="true" />
        </button>
        <button type="button" onClick={onSell}>
          <Tag aria-hidden="true" />
          <span><strong>Sell or rent out my property</strong><small>Quick form, no account needed</small></span>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
