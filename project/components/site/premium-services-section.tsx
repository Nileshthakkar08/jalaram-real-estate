import Link from 'next/link';
import { ArrowRight, BadgeCheck, Camera, FileCheck2, Megaphone, Sparkles } from 'lucide-react';
import { formatMoney } from '@/lib/format';

type ServiceType = 'featured' | 'media' | 'verification' | 'priority_marketing';
type CatalogItem = {
  id: number;
  key: string;
  name: string;
  service_type: ServiceType;
  description: string | null;
  inclusions: string[] | null;
  price: string | null;
  pricing_unit: string;
  display_order: number;
  cta_destination: string | null;
};
type Catalog = { data: CatalogItem[]; configured_types: string[] } | null;

const services: {
  type: ServiceType;
  title: string;
  description: string;
  cta: string;
  fallbackPrice: string;
  fallbackUnit: string;
  fallbackInclusions: string[];
  fallbackDestination: string;
  Icon: typeof Sparkles;
}[] = [
  {
    type: 'featured',
    title: 'Featured Property Promotion',
    description: 'Get enhanced visibility for your property and attract more potential buyers and tenants.',
    cta: 'Explore Promotion',
    fallbackPrice: '2000',
    fallbackUnit: 'day',
    fallbackInclusions: ['Featured placement in property discovery', 'Promotion duration selected per property'],
    fallbackDestination: '/contact?service=featured',
    Icon: BadgeCheck,
  },
  {
    type: 'media',
    title: 'Professional Photography & Video',
    description: 'Professional property photography and video presentation, including Instagram Reels, Facebook Reels and YouTube Shorts.',
    cta: 'Book Photography & Video',
    fallbackPrice: '3000',
    fallbackUnit: 'flat',
    fallbackInclusions: ['Professional property photography', 'Short-form video presentation for social channels'],
    fallbackDestination: '/contact?service=media',
    Icon: Camera,
  },
  {
    type: 'verification',
    title: 'Property Verification Coordination',
    description: 'Get assistance coordinating property-document verification and related checks.',
    cta: 'Request Verification Assistance',
    fallbackPrice: '',
    fallbackUnit: 'flat',
    fallbackInclusions: ['Coordination support for property-document checks'],
    fallbackDestination: '/contact?service=verification',
    Icon: FileCheck2,
  },
  {
    type: 'priority_marketing',
    title: 'Priority Marketing',
    description: 'Give your property additional promotional attention through AAPNU HOMES marketing services.',
    cta: 'Explore Marketing Packages',
    fallbackPrice: '',
    fallbackUnit: 'flat',
    fallbackInclusions: ['Additional promotional attention through AAPNU HOMES'],
    fallbackDestination: '/contact?service=priority_marketing',
    Icon: Megaphone,
  },
];

function priceLabel(type: ServiceType, price: string | null, unit: string, isIndicative: boolean): string {
  if (!price || Number(price) <= 0) {
    if (type === 'verification') return 'Contact us for pricing';
    if (type === 'priority_marketing') return 'Custom package';
    return 'Contact us for pricing';
  }

  const unitLabel = type === 'featured' && unit === 'day'
    ? ' / property / day'
    : type === 'media'
      ? ' / property'
      : unit === 'day'
        ? ' / day'
        : ' / package';

  return `${isIndicative ? 'Indicative · ' : ''}${formatMoney(price)}${unitLabel}`;
}

export function PremiumServicesSection({ catalog }: { catalog: Catalog }) {
  const activeByType = new Map<ServiceType, CatalogItem>();
  for (const item of catalog?.data ?? []) {
    if (!activeByType.has(item.service_type)) activeByType.set(item.service_type, item);
  }
  const configuredTypes = new Set(catalog?.configured_types ?? []);

  const cards = services.flatMap((fallback) => {
    const item = activeByType.get(fallback.type);
    if (catalog && !item && configuredTypes.has(fallback.type)) return [];

    return [{
      fallback,
      item,
      order: item?.display_order ?? services.indexOf(fallback) + 1,
    }];
  }).sort((a, b) => a.order - b.order);

  return (
    <section className="home-premium-services" aria-labelledby="premium-services-title">
      <div className="container-mw container-px">
        <div className="home-section-head">
          <div>
            <span className="home-kicker">YOUR PROPERTY. YOUR PLACE. · OWNER SERVICES</span>
            <h2 id="premium-services-title">Premium Services for Your Property</h2>
            <p>Give your property the attention it deserves with professional presentation, better visibility and dedicated marketing support from AAPNU HOMES.</p>
          </div>
          <Sparkles aria-hidden="true" className="hidden h-10 w-10 text-accent sm:block" strokeWidth={1.3} />
        </div>

        {cards.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(({ fallback, item }) => {
              const Icon = fallback.Icon;
              const price = item ? item.price : fallback.fallbackPrice || null;
              const pricingUnit = item?.pricing_unit ?? fallback.fallbackUnit;
              const inclusions = item?.inclusions ?? fallback.fallbackInclusions;
              const destination = item?.cta_destination ?? (catalog ? '/contact?service='+fallback.type : fallback.fallbackDestination);
              const isIndicative = !item && !!price;

              return (
                <article className="premium-service-card" key={fallback.type}>
                  <div className="premium-service-icon"><Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} /></div>
                  <p className="premium-service-eyebrow">AAPNU HOMES · OWNER SERVICE</p>
                  <h3>{item?.name || fallback.title}</h3>
                  <p className="premium-service-description">{item?.description || fallback.description}</p>
                  <p className="premium-service-price" aria-label={price ? `Price ${priceLabel(fallback.type, price, pricingUnit, isIndicative)}` : priceLabel(fallback.type, null, pricingUnit, false)}>
                    {priceLabel(fallback.type, price, pricingUnit, isIndicative)}
                  </p>
                  {!!inclusions?.length && <ul className="premium-service-inclusions">{inclusions.slice(0, 3).map((inclusion) => <li key={inclusion}><span aria-hidden="true">✓</span>{inclusion}</li>)}</ul>}
                  {fallback.type === 'verification' && <p className="premium-service-note">Coordination assistance only; this is not legal certification or a guarantee.</p>}
                  <Link href={destination} className="premium-service-link">
                    {fallback.cta}<ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="premium-service-unavailable"><p>Our owner services are being updated. Contact the AAPNU HOMES team to discuss marketing support for your property.</p><Link href="/contact">Contact our team <ArrowRight className="h-4 w-4" /></Link></div>
        )}
      </div>
    </section>
  );
}
