import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PublicLayout } from '@/components/site/public-layout';
import { EnquiryForm } from '@/components/site/enquiry-form';
import { FeaturedPropertyCarousel } from '@/components/site/featured-property-carousel';
import { PremiumServicesSection } from '@/components/site/premium-services-section';
import { BUSINESS, businessJsonLd, publicSiteUrl } from '@/lib/business';
import { serverApi } from '@/lib/server-api';
import { HomeSearchSection } from '@/components/site/home-search-section';
import { MobileHomeExplore } from '@/components/site/mobile-home-explore';
import { ScrollReveal } from '@/components/site/scroll-reveal';
import { HomeCityHero } from '@/components/home-quest/home-city-hero';
import { LaunchReel } from '@/components/site/launch-reel';
import { TowerExperience } from '@/components/home-tower/tower-experience';
import { findRoomPhotos } from '@/components/home-tower/room-photos.server';
import { listingApiQuery } from '@/lib/listing-query';
import { PROPERTY_TYPES } from '@/lib/format';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  Handshake,
  KeyRound,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  title: `${BUSINESS.name} | Find the right property in Ahmedabad`,
  description: `Discover residential properties across Ahmedabad with personal assistance from ${BUSINESS.name}. We coordinate enquiries, site visits and negotiations.`,
};

async function getHomepageData() {
  const exploreQuery = listingApiQuery('all', new URLSearchParams());
  const featuredQuery = listingApiQuery('all', new URLSearchParams('featured=1'));
  const [explore, featured, localities, settings, premiumServices] = await Promise.all([
    serverApi.maybe(serverApi.properties(`?${exploreQuery}`)),
    serverApi.maybe(serverApi.properties(`?${featuredQuery}`)),
    serverApi.maybe(serverApi.localities()),
    serverApi.settings(),
    serverApi.maybe(serverApi.premiumServices()),
  ]);

  return {
    explore,
    exploreQuery,
    featured: featured?.data ?? [],
    premiumServices,
    localities: [...(localities ?? [])]
      .filter(
        (locality) =>
          (locality.listing_count ?? locality.properties_count ?? 0) > 0
      )
      .sort(
        (a, b) =>
          (b.listing_count ?? b.properties_count ?? 0) -
          (a.listing_count ?? a.properties_count ?? 0)
      )
      .slice(0, 6),
    allLocalities: localities ?? [],
    settings,
  };
}

// Illustrative architectural imagery for localities without a managed image.
const localityPhotography = [
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=85',
];

const steps = [
  {
    number: '01',
    title: 'Discover',
    description: 'Browse available homes and share what matters most to you.',
    icon: Compass,
  },
  {
    number: '02',
    title: 'Connect',
    description: `A property advisor from ${BUSINESS.name} understands your requirements and coordinates with the owner.`,
    icon: MessageCircle,
  },
  {
    number: '03',
    title: 'Visit',
    description: 'We arrange a convenient time and guide you through the site visit.',
    icon: CalendarDays,
  },
  {
    number: '04',
    title: 'Close',
    description: 'Get steady support with discussions, negotiation and the next steps.',
    icon: Handshake,
  },
];

const benefits = [
  {
    title: 'Personal property search',
    description: 'Recommendations shaped around your needs and budget.',
  },
  {
    title: 'Property coordination',
    description: 'We speak with owners and help arrange the details.',
  },
  {
    title: 'Managed site visits',
    description: 'We coordinate timings and stay available through your visit.',
  },
  {
    title: 'Negotiation support',
    description: 'A dedicated point of contact as you discuss the way forward.',
  },
];

export default async function HomePage() {
  const roomPhotos = findRoomPhotos();
  const propertyTourVideoAvailable = existsSync(join(process.cwd(), 'public', 'videos', 'property-tour.mp4'));
  const {
    explore,
    exploreQuery,
    featured,
    localities,
    allLocalities,
    settings,
    premiumServices,
  } = await getHomepageData();
  // The 3D city needs only these fields; localities with listings become its areas.
  const cityLocalities = allLocalities.map(({ id, slug, name, listing_count, properties_count, centre }) => ({ id, slug, name, listing_count, properties_count, centre: centre ?? null }));

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            businessJsonLd(settings, publicSiteUrl())
          ).replace(/</g, '\\u003c'),
        }}
      />

      {/* Phones and tablets have their own h1 in the listings feed. */}
      <h1 className="sr-only desktop-home-heading">{BUSINESS.name}: explore Ahmedabad in 3D and find the right property, area by area</h1>

      {/* TEMPORARY launch reel for the launch video: remove this line and components/site/launch-reel.* after recording. */}
      <LaunchReel />

      {/* Opening screen on every device: the full 3D city, which the visitor can minimize. */}
      <HomeCityHero localities={cityLocalities} />

      {/* Phones and tablets: the city, then the listings feed with its own search. */}
      <MobileHomeExplore initial={explore ?? null} initialQuery={exploreQuery} localities={allLocalities} />

      {/* Desktop: tower, search and the rest of the homepage. */}
      <div className="desktop-home-content">
      {/* Choose Your Floor: interactive tower directly below the city. */}
      <TowerExperience rooms={roomPhotos} />

      {/* Property search: the existing search form, on its own without a photographic hero. */}
      <HomeSearchSection localities={allLocalities} />

      <ScrollReveal variant="up">
        <section className="home-section home-desktop-featured container-mw container-px" aria-labelledby="homepage-featured-title">
          <div className="home-section-head">
            <div>
              <span className="home-kicker">HANDPICKED BY AAPNU HOMES</span>
              <h2 id="homepage-featured-title">Find a place worth calling home.</h2>
              <p>Selected listings from AAPNU HOMES, with verified details and real photographs.</p>
            </div>
            <Link href="/featured" className="home-text-link">View all properties <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <FeaturedPropertyCarousel properties={featured} />
        </section>
      </ScrollReveal>

      {/* LOCALITIES */}
      {localities.length > 0 && (
          <ScrollReveal variant="up">
        <section className="home-localities">
          <div className="container-mw container-px">
            <div className="home-section-head">
              <div>
                <span className="home-kicker">FIND YOUR NEIGHBOURHOOD</span>
                <h2>Explore Ahmedabad.</h2>
                <p>Start with an area that feels like home.</p>
              </div>

              <Link href="/properties" className="home-text-link">
                Browse properties
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {localities.map((locality, index) => {

                const count =
                  locality.listing_count ?? locality.properties_count ?? 0;

                const image =
                  locality.image_url ||
                  localityPhotography[index % localityPhotography.length];

                return (
                    <ScrollReveal
    key={locality.id}
    variant="up"
    delay={index * 100}
  >

                  <Link
                    key={locality.id}
                    href={`/areas/${locality.slug}`}
                    className="locality-tile"
                  >
                    <Image
                      src={image}
                      alt=""
                      aria-hidden
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="locality-image"
                    />

                    <span className="locality-wash" />

                    <span className="locality-copy">
                      <span>AHMEDABAD</span>
                      <strong>{locality.name}</strong>
                      <span>
                        {count} {count === 1 ? 'property' : 'properties'}
                        <ArrowRight className="inline h-4 w-4" />
                      </span>
                    </span>
                  </Link>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>
        </ScrollReveal>
      )}

      <PremiumServicesSection catalog={premiumServices} propertyTourVideoAvailable={propertyTourVideoAvailable} />


      {/* WHY AAPNU */}
      <section className="home-benefits">
        <div className="container-mw container-px benefits-layout">
        <ScrollReveal variant="left">
          <div className="benefits-intro">
            <span className="home-kicker">
              WHY CHOOSE AAPNU HOMES
            </span>

            <h2>Here for every step of your move.</h2>

            <p>
              {BUSINESS.name} is a managed real estate service. Your enquiry
              comes to our team, and we coordinate the property conversation
              from there.
            </p>

            <Link href="/about" className="home-text-link">
              Get to know us
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </ScrollReveal>
        <ScrollReveal variant="right" delay={150}>

          <div className="benefit-list">
            {benefits.map(({ title, description }) => (
              <div className="benefit-row" key={title}>
                <CheckCircle2 className="h-5 w-5" />
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </div>
            ))}
          </div>
        </ScrollReveal>
        </div>
      </section>


      <ScrollReveal variant="up">
        <section className="home-section home-desktop-property-types" aria-labelledby="property-types-title">
          <div className="container-mw container-px">
            <div className="home-section-head">
              <div>
                <span className="home-kicker">FIND THE RIGHT FIT</span>
                <h2 id="property-types-title">Explore Properties by Type</h2>
                <p>Browse homes and land by the property type you have in mind.</p>
              </div>
              <Link href="/properties" className="home-text-link">All properties <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="property-type-discovery-grid">
              {PROPERTY_TYPES.map((type, index) => {
                const property = explore?.data.find((item) => item.property_type === type.value);
                const image = property?.cover_image?.url || (index % 2 === 0 ? '/images/services/ahmedabad-residence-exterior.jpg' : '/images/services/contemporary-villa-exterior.jpg');
                const descriptions: Record<string, string> = {
                  apartment: 'Comfortable city living, with the right layout for your next move.',
                  independent_house: 'More room to make a home your own.',
                  villa: 'Discover spacious homes with a little more privacy.',
                  plot: 'Explore land for your future plans.',
                };
                return <Link key={type.value} href={`/properties?type=${type.value}`} className="property-type-discovery-card">
                  <Image src={image} alt={property ? `${type.label} property in Ahmedabad` : ''} aria-hidden={!property} fill sizes="(max-width: 1200px) 50vw, 25vw" />
                  <span className="property-type-discovery-shade" />
                  <span className="property-type-discovery-copy"><small>EXPLORE BY TYPE</small><strong>{type.value === 'plot' ? 'Plots & Land' : type.label.endsWith('House') ? 'Independent Houses' : `${type.label}s`}</strong><span>{descriptions[type.value]}</span><i>Explore homes <ArrowRight aria-hidden="true" /></i></span>
                </Link>;
              })}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* HOW IT WORKS */}
      <ScrollReveal variant="up">

      <section className="home-section">
        <div className="container-mw container-px">
              <ScrollReveal variant="up">
          <div className="home-section-head home-centered">
            <div>
              <span className="home-kicker">A CLEAR, PERSONAL PROCESS</span>
              <h2>Property search, made simpler.</h2>
              <p>
                We bring the people and next steps together, so you can focus
                on choosing well.
              </p>
            </div>
          </div>
          </ScrollReveal>

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ number, title, description, icon: Icon }, index) => (
               <ScrollReveal
            key={number}
            variant="up"
            delay={index * 130}
          >
              <article className="process-step" key={number}>
                <span className="process-number">{number}</span>
                <Icon
                  className="h-6 w-6 text-primary"
                  strokeWidth={1.7}
                />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
</ScrollReveal>
      {/* PROPERTY OWNER CTA */}
    <ScrollReveal variant="scale">
      <section className="owner-cta container-mw container-px">
        <div className="owner-cta-copy">
          <span className="home-kicker">FOR PROPERTY OWNERS</span>

          <h2>
            Let us help find the right people for your property.
          </h2>

          <p>
            Share your property with our team. We’ll review the details,
            publish your listing and coordinate enquiries and visits.
          </p>

          <Link
            href="/post-property"
            className="home-button home-button-light"
          >
            List your property
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="owner-cta-mark">
          <KeyRound className="h-20 w-20" strokeWidth={1} />
        </div>
      </section>
</ScrollReveal>
      {/* REQUIREMENT FORM */}
      <ScrollReveal variant="up">
      <section className="home-section container-mw container-px">
        <div className="requirement-panel">
        <ScrollReveal variant="left">
          <div className="requirement-copy">
            <span className="home-kicker">A SEARCH THAT STARTS WITH YOU</span>

            <h2>Tell us what you’re looking for.</h2>

            <p>
              Share your requirements and a property advisor will get in touch
              to help shape your search.
            </p>

            <Link
              href="/requirement"
              className="home-button home-button-green"
            >
              Share your requirements
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </ScrollReveal>
        <ScrollReveal variant="right" delay={150}>
          <div className="requirement-form">
            <h3>Prefer a call back?</h3>
            <p>Leave your details and we’ll be in touch.</p>

            <EnquiryForm
              leadType="buy"
              compact
              submitLabel="Talk to a property advisor"
            />
          </div>
        </ScrollReveal>
        </div>
      </section>
      </ScrollReveal>
      </div>
    </PublicLayout>
  );
}
