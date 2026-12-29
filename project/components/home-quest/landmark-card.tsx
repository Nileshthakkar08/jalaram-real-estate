'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { landmarkById, type LandmarkId } from '@/lib/home-quest/landmarks';
import { CityCard } from './city-card';

/** A famous place picked in the city: what it is, what to see and, for Manek Chowk, what to eat. */
export function LandmarkCard({ id, onClose }: { id: LandmarkId; onClose: () => void }) {
  const landmark = landmarkById(id);
  if (!landmark) return null;
  return (
    <CityCard
      className="hq-landmark-card"
      aria-live="polite"
      aria-label={`${landmark.name} details`}
      eyebrow={landmark.kicker}
      title={<><span aria-hidden="true">{landmark.emoji}</span> {landmark.name}</>}
      onClose={onClose}
      closeLabel={`Close ${landmark.name}`}
      footer={
        <Link href="/properties" className="hq-btn hq-btn-primary">
          Find a home in Ahmedabad <ArrowRight aria-hidden="true" />
        </Link>
      }
    >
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

      {landmark.cafes?.length ? (
        <>
          <p className="hq-zone-label hq-landmark-label-heading">Cafés to try</p>
          <ul className="hq-food-grid">
            {landmark.cafes.map((cafe) => (
              <li key={cafe.name}>
                <span aria-hidden="true">☕</span>
                {cafe.name}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="hq-zone-label hq-landmark-label-heading hq-landmark-highlights-heading">Don’t miss</p>
      <ul className="hq-landmark-highlights">
        {landmark.highlights.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

    </CityCard>
  );
}
