import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock, Award, Gamepad2, Home, MapPinned, Trophy } from 'lucide-react';
import { PublicLayout } from '@/components/site/public-layout';
import { CityExplorer } from '@/components/home-quest/city-explorer';
import { QuestProgressPanel } from '@/components/home-quest/quest-progress';
import { GAME_ICONS } from '@/components/home-quest/game-icons';
import './home-quest.css';
import { GAMES } from '@/lib/home-quest/games';
import { BUSINESS } from '@/lib/business';
import { serverApi } from '@/lib/server-api';
import { zonesFromLocalities } from '@/lib/home-quest/zones';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Home Quest: Explore Ahmedabad and Play Home-Buying Games',
  description:
    'Explore a miniature 3D Ahmedabad, learn what to check before buying a flat, plan your budget and design your dream room. Free to play, no sign-up.',
  alternates: { canonical: '/home-quest' },
  openGraph: {
    title: `AAPNU HOME QUEST | ${BUSINESS.name}`,
    description: 'Discover. Play. Find Your Home. Explore Ahmedabad’s areas and play five short home-buying games.',
    type: 'website',
  },
};

const steps = [
  { icon: MapPinned, title: 'Explore the city', text: 'Turn the miniature Ahmedabad and open each area to see what it is like to live there.' },
  { icon: Gamepad2, title: 'Play short games', text: 'Five games, one to six minutes each, about choosing, inspecting and paying for a home.' },
  { icon: Trophy, title: 'Earn achievements', text: 'Each finished game unlocks a badge. Your progress stays in this browser.' },
  { icon: Home, title: 'Find your match', text: 'Tell us what you are looking for and see homes from our approved listings.' },
];

export default async function HomeQuestPage() {
  // Localities with published listings become the city's areas.
  const localities = (await serverApi.maybe(serverApi.localities()))?.map(({ slug, name, listing_count, properties_count }) => ({ slug, name, listing_count, properties_count })) ?? null;
  const zoneIds = zonesFromLocalities(localities).map((zone) => zone.id);
  return (
    <PublicLayout>
      <div className="home-quest">
        <header className="hq-hero">
          <div className="container-mw container-px">
            <p className="hq-kicker"><span aria-hidden="true">◆</span> AAPNU HOME QUEST</p>
            <h1>Discover. Play. <em>Find Your Home.</em></h1>
            <p className="hq-hero-intro">
              Explore a miniature Ahmedabad, play five short games about buying a home, and finish with a list of homes that
              fit what you are looking for. Free, no sign-up.
            </p>
          </div>
        </header>

        <section className="hq-city-section" aria-label="Explore a miniature Ahmedabad">
          <div className="container-mw container-px hq-city-grid">
            <CityExplorer localities={localities} />
            <QuestProgressPanel zoneIds={zoneIds} />
          </div>
        </section>

        <section className="hq-games-section" aria-labelledby="hq-games-title">
          <div className="container-mw container-px">
            <div className="hq-section-head">
              <p className="hq-eyebrow">Five games</p>
              <h2 id="hq-games-title">Pick a challenge</h2>
              <p>Each game teaches one part of buying a home. Play them in any order.</p>
            </div>
            <ol className="hq-games">
              {GAMES.map((game, index) => {
                const Icon = GAME_ICONS[game.id];
                return (
                  <li key={game.id} className="hq-game-card">
                    <div className="hq-game-top">
                      <span className="hq-game-icon"><Icon aria-hidden="true" /></span>
                      <span className="hq-game-num">0{index + 1}</span>
                    </div>
                    <p className="hq-game-skill">{game.skill}</p>
                    <h3>{game.title}</h3>
                    <p className="hq-game-pitch">{game.pitch}</p>
                    <div className="hq-game-meta">
                      <span><Clock aria-hidden="true" /> {game.minutes} min</span>
                      <span><Award aria-hidden="true" /> {game.achievement}</span>
                    </div>
                    <span className="hq-game-cta" aria-disabled="true">Coming in the full build</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section className="hq-steps-section" aria-labelledby="hq-steps-title">
          <div className="container-mw container-px">
            <div className="hq-section-head">
              <p className="hq-eyebrow">How it works</p>
              <h2 id="hq-steps-title">From playing to finding a home</h2>
            </div>
            <ol className="hq-steps">
              {steps.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="hq-cta-section">
          <div className="container-mw container-px">
            <div className="hq-cta">
              <div>
                <h2>Already know what you want?</h2>
                <p>Browse homes our team has reviewed, or tell us your requirement and we will call you back.</p>
              </div>
              <div className="hq-cta-actions">
                <Link href="/buy" className="hq-btn hq-btn-gold">Explore properties <ArrowRight aria-hidden="true" /></Link>
                <Link href="/requirement" className="hq-btn hq-btn-outline-light">Share your requirement</Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
