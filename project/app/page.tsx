import { PublicLayout } from '@/components/site/public-layout';
import { FeaturedPropertyCarousel } from '@/components/site/featured-property-carousel';
import { PremiumServicesSection } from '@/components/site/premium-services-section';
import { EnquiryForm } from '@/components/site/enquiry-form';
import { HeroSearch } from '@/components/site/hero-search';
import { BUSINESS, businessJsonLd, publicSiteUrl } from '@/lib/business';
import { serverApi } from '@/lib/server-api';
import { ArrowRight, Compass, Handshake, KeyRound, MapPin, MessageCircle, ShieldCheck, CalendarDays, CheckCircle2 } from 'lucide-react';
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
  const [featured, localities, settings, premiumServices] = await Promise.all([
    serverApi.maybe(serverApi.properties('?featured=1&per_page=4')),
    serverApi.maybe(serverApi.localities()),
    serverApi.settings(),
    serverApi.maybe(serverApi.premiumServices()),
  ]);
  return {
    featured: featured?.data ?? [],
    localities: [...(localities ?? [])]
      .filter((locality) => (locality.listing_count ?? locality.properties_count ?? 0) > 0)
      .sort((a, b) => (b.listing_count ?? b.properties_count ?? 0) - (a.listing_count ?? a.properties_count ?? 0))
      .slice(0, 6),
    allLocalities: localities ?? [],
    settings,
    premiumServices,
  };
}

// Editorial architecture imagery for localities without a managed image in the API.
// The image is illustrative and does not claim to depict the exact locality.
const localityPhotography = [
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=85',
];

const steps = [
  { number: '01', title: 'Discover', description: 'Browse available homes and share what matters most to you.', icon: Compass },
  { number: '02', title: 'Connect', description: `A property advisor from ${BUSINESS.name} understands your requirements and coordinates with the owner.`, icon: MessageCircle },
  { number: '03', title: 'Visit', description: 'We arrange a convenient time and guide you through the site visit.', icon: CalendarDays },
  { number: '04', title: 'Close', description: 'Get steady support with discussions, negotiation and the next steps.', icon: Handshake },
];

export default async function HomePage() {
  const { featured, localities, allLocalities, settings, premiumServices } = await getHomepageData();
  return (
    <PublicLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify(businessJsonLd(settings, publicSiteUrl())).replace(/</g, '\\u003c'),
      }} />

      <section className="home-hero">
        <Image
          src="https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=2200"
          alt="Contemporary home surrounded by greenery"
          fill priority sizes="100vw" className="home-hero-image"
        />
        <div className="home-hero-shade" />
        <div className="container-mw container-px home-hero-content">
          <div className="home-hero-copy">
            <span className="home-eyebrow"><MapPin className="h-4 w-4" /> AHMEDABAD, GUJARAT</span>
            <h1>Find the right property.<br /><em>We’ll handle the rest.</em></h1>
            <p>Discover residential properties across Ahmedabad with personal assistance from {BUSINESS.name}.</p>
          </div>
          <HeroSearch localities={allLocalities} />
          <div className="home-hero-note"><ShieldCheck className="h-4 w-4" /> A local team by your side, from first enquiry to keys.</div>
        </div>
      </section>

      <section className="home-section container-mw container-px">
        <div className="home-section-head">
          <div><span className="home-kicker">SELECTED BY OUR TEAM</span><h2>Featured properties</h2><p>Explore current homes we can help you view.</p></div>
          <Link href="/buy?featured=1" className="home-text-link">Explore all properties <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <FeaturedPropertyCarousel properties={featured} />
      </section>

      <PremiumServicesSection catalog={premiumServices} />

      {localities.length > 0 && <section className="home-localities">
        <div className="container-mw container-px">
          <div className="home-section-head"><div><span className="home-kicker">FIND YOUR NEIGHBOURHOOD</span><h2>Explore Ahmedabad</h2><p>Start with an area that feels like home.</p></div><Link href="/properties" className="home-text-link">Browse properties <ArrowRight className="h-4 w-4" /></Link></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {localities.map((locality, index) => {
              const count = locality.listing_count ?? locality.properties_count ?? 0;
              const image = locality.image_url || localityPhotography[index % localityPhotography.length];
              return (
                <Link key={locality.id} href={`/areas/${locality.slug}`} className="locality-tile">
                  <Image src={image} alt="" aria-hidden fill sizes="(max-width: 768px) 100vw, 33vw" className="locality-image" />
                  <span className="locality-wash" />
                  <span className="locality-copy">
                    <span className="text-xs uppercase tracking-[.18em]">AHMEDABAD</span>
                    <strong>{locality.name}</strong>
                    <span>{count} {count === 1 ? 'property' : 'properties'} <ArrowRight className="inline h-4 w-4" /></span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>}

      <section className="home-section container-mw container-px">
        <div className="home-section-head home-centered"><div><span className="home-kicker">A CLEAR, PERSONAL PROCESS</span><h2>Property search, made simpler</h2><p>We bring the people and next steps together, so you can focus on choosing well.</p></div></div>
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ number, title, description, icon: Icon }) => <article className="process-step" key={number}><span className="process-number">{number}</span><Icon className="h-6 w-6 text-primary" strokeWidth={1.7} /><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="home-benefits">
        <div className="container-mw container-px benefits-layout">
          <div className="benefits-intro"><span className="home-kicker">LOCAL KNOWLEDGE. PERSONAL SERVICE.</span><h2>Here for every step of your move.</h2><p>{BUSINESS.name} is a managed real estate service. Your enquiry comes to our team, and we coordinate the property conversation from there.</p><Link href="/about" className="home-text-link">Get to know us <ArrowRight className="h-4 w-4" /></Link></div>
          <div className="benefit-list">
            {[['Personal property search', 'Recommendations shaped around your needs and budget.'], ['Property coordination', 'We speak with owners and help arrange the details.'], ['Managed site visits', 'We coordinate timings and stay available through your visit.'], ['Negotiation support', 'A dedicated point of contact as you discuss the way forward.']].map(([title, description]) => <div className="benefit-row" key={title}><CheckCircle2 className="h-5 w-5" /><div><h3>{title}</h3><p>{description}</p></div></div>)}
          </div>
        </div>
      </section>

      <section className="owner-cta container-mw container-px">
        <div className="owner-cta-copy"><span className="home-kicker">FOR PROPERTY OWNERS</span><h2>Let us help find the right people for your property.</h2><p>Share your property with our team. We’ll review the details, publish your listing and coordinate enquiries and visits.</p><Link href="/list-property" className="home-button home-button-light">List your property <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="owner-cta-mark"><KeyRound className="h-20 w-20" strokeWidth={1} /></div>
      </section>

      <section className="home-section container-mw container-px">
        <div className="requirement-panel">
          <div className="requirement-copy"><span className="home-kicker">A SEARCH THAT STARTS WITH YOU</span><h2>Tell us what you’re looking for.</h2><p>Share your requirements and a property advisor will get in touch to help shape your search.</p><Link href="/requirement" className="home-button home-button-green">Share your requirements <ArrowRight className="h-4 w-4" /></Link></div>
          <div className="requirement-form"><h3>Prefer a call back?</h3><p>Leave your details and we’ll be in touch.</p><EnquiryForm leadType="buy" compact submitLabel="Talk to a property advisor" /></div>
        </div>
      </section>
    </PublicLayout>
  );
}
