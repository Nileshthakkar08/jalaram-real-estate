'use client';

import { ArrowRight, Home, KeyRound, Tag } from 'lucide-react';
import { CityCard } from './city-card';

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
 * near the visitor (location is asked only if they tap "Use my location" next); sell opens the full
 * listing form (/post-property), which needs no account. Shown once per device.
 */
export function WelcomeIntent({ onChoose, onSell, onClose }: { onChoose: (intent: 'sale' | 'rent') => void; onSell: () => void; onClose: () => void }) {
  return (
    <CityCard
      className="hq-welcome-card"
      aria-labelledby="hq-welcome-title"
      eyebrow="Welcome to AAPNU HOMES"
      title="Looking to buy, rent or sell?"
      titleId="hq-welcome-title"
      onClose={onClose}
    >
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
          <span><strong>Sell or rent out my property</strong><small>Add full details and photos, no account needed</small></span>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </CityCard>
  );
}
