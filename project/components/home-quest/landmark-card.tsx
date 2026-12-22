'use client';

import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { landmarkById, type LandmarkId } from '@/lib/home-quest/landmarks';

/** A famous place picked in the city: what it is, what to see and, for Manek Chowk, what to eat. */
export function LandmarkCard({ id, onClose }: { id: LandmarkId; onClose: () => void }) {
  const landmark = landmarkById(id);
  if (!landmark) return null;
  return (
    <aside className="hq-zone-card hq-landmark-card" aria-live="polite" aria-label={`${landmark.name} details`}>
      <button type="button" className="hq-zone-close" onClick={onClose} aria-label={`Close ${landmark.name}`}>
        <X aria-hidden="true" />
      </button>
      <p className="hq-eyebrow">{landmark.kicker}</p>
      <h3>
        <span aria-hidden="true">{landmark.emoji}</span> {landmark.name}
      </h3>
      <p className="hq-zone-summary">{landmark.summary}</p>

      {landmark.foods && (
        <>
          <p className="hq-zone-label hq-landmark-label-heading">Street food to try</p>
          <ul className="hq-food-grid">
            {landmark.foods.map((food) => (
              <li key={food.name}>
                <span aria-hidden="true">{food.emoji}</span>
                {food.name}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="hq-zone-label hq-landmark-label-heading hq-landmark-highlights-heading">Don’t miss</p>
      <ul className="hq-landmark-highlights">
        {landmark.highlights.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <div className="hq-zone-actions">
        <Link href="/properties" className="hq-btn hq-btn-primary">
          Find a home in Ahmedabad <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
