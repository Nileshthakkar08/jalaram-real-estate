'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Sparkles,
} from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { api, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type ServiceType =
  | 'featured'
  | 'media'
  | 'verification'
  | 'priority_marketing';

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

type Catalog = {
  data: CatalogItem[];
  configured_types: string[];
} | null;

const services: {
  type: ServiceType;
  title: string;
  description: string;
  cta: string;
  fallbackPrice: string;
  fallbackUnit: string;
  fallbackInclusions: string[];
  fallbackDestination: string;
  eyebrow: string;
  visualLabel: string;
  image: string;
  imageAlt: string;
}[] = [
  {
    type: 'featured',
    title: 'Featured Property Promotion',
    description:
      'Give your property greater visibility and put it in front of more potential buyers and tenants.',
    cta: 'Promote My Property',
    fallbackPrice: '2000',
    fallbackUnit: 'day',
    fallbackInclusions: [
      'Featured placement in property discovery',
      'Promotion duration selected per property',
    ],
    fallbackDestination: '/contact?service=featured',
    eyebrow: 'GET MORE VISIBILITY',
    visualLabel: '01 / FEATURED',
    image: '/images/services/ahmedabad-residence-exterior.jpg',
    imageAlt: 'Modern Ahmedabad residence with a landscaped frontage',
  },
  {
    type: 'media',
    title: 'Professional Photography & Video',
    description:
      'Showcase your property through professional photography and short-form videos made for digital platforms.',
    cta: 'Book Photography & Video',
    fallbackPrice: '3000',
    fallbackUnit: 'flat',
    fallbackInclusions: [
      'Professional property photography',
      'Instagram and Facebook Reels',
      'YouTube Shorts and AAPNU HOMES coverage',
    ],
    fallbackDestination: '/contact?service=media',
    eyebrow: 'MAKE A GREAT FIRST IMPRESSION',
    visualLabel: '02 / PROPERTY MEDIA',
    image: '/images/services/contemporary-villa-exterior.jpg',
    imageAlt: 'Contemporary villa exterior photographed at dusk',
  },
  {
    type: 'verification',
    title: 'Property Verification Coordination',
    description:
      'Get assistance coordinating property-document verification and related checks.',
    cta: 'Request Assistance',
    fallbackPrice: '',
    fallbackUnit: 'flat',
    fallbackInclusions: [
      'Coordination support for property-document checks',
      'Assistance with required information',
    ],
    fallbackDestination: '/contact?service=verification',
    eyebrow: 'BETTER PREPARED',
    visualLabel: '03 / DOCUMENT SUPPORT',
    image: '/images/services/ahmedabad-residence-exterior.jpg',
    imageAlt: 'Modern Ahmedabad residence with a landscaped frontage',
  },
  {
    type: 'priority_marketing',
    title: 'Priority Marketing',
    description:
      'Give your property additional promotional attention through AAPNU HOMES marketing services.',
    cta: 'Explore Marketing Packages',
    fallbackPrice: '',
    fallbackUnit: 'flat',
    fallbackInclusions: [
      'Additional promotional attention',
      'Marketing support from our team',
    ],
    fallbackDestination: '/contact?service=priority_marketing',
    eyebrow: 'MORE MARKETING SUPPORT',
    visualLabel: '04 / PRIORITY',
    image: '/images/services/contemporary-villa-exterior.jpg',
    imageAlt: 'Contemporary villa exterior photographed at dusk',
  },
];

function priceLabel(
  type: ServiceType,
  price: string | null,
  unit: string,
  isIndicative: boolean
): string {
  if (!price || Number(price) <= 0) {
    return type === 'priority_marketing'
      ? 'Custom package'
      : 'Contact us for pricing';
  }

  const unitLabel =
    type === 'featured' && unit === 'day'
      ? ' / property / day'
      : type === 'media'
        ? ' / property'
        : unit === 'day'
          ? ' / day'
          : ' / package';

  return `${isIndicative ? 'Indicative · ' : ''}${formatMoney(price)}${unitLabel}`;
}

export function PremiumServicesSection({
  catalog,
  propertyTourVideoAvailable = false,
}: {
  catalog: Catalog;
  propertyTourVideoAvailable?: boolean;
}) {
  const [selectedService, setSelectedService] = useState<{
    id: number | null;
    type: ServiceType;
    name: string;
    description: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const submissionTokenRef = useRef<string | null>(null);
  const enquiryFormRef = useRef<HTMLDivElement>(null);
  const serviceGridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('service');
    if (!requested) return;
    const item = catalog?.data.find((candidate) => candidate.service_type === requested || candidate.key === requested);
    const fallback = services.find((candidate) => candidate.type === (item?.service_type ?? requested));
    if (!fallback) return;
    setSelectedService({
      id: item?.id ?? null,
      type: fallback.type,
      name: item?.name || fallback.title,
      description: item?.description || fallback.description,
    });
  }, [catalog]);

  useEffect(() => {
    if (!selectedService) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    enquiryFormRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [selectedService]);

  async function submitEnquiry(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedService || submittingRef.current) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const digits = String(formData.get('customer_phone') ?? '').replace(/\D/g, '');
      await api.post('/premium-service-requests', {
        service_type: selectedService.type,
        premium_service_id: selectedService.id ?? undefined,
        submission_token: submissionTokenRef.current ?? (submissionTokenRef.current = crypto.randomUUID()),
        customer_name: String(formData.get('customer_name') ?? ''),
        customer_phone: digits,
        property_location: String(formData.get('property_location') ?? ''),
        customer_message: String(formData.get('customer_message') ?? ''),
        consent_contact: formData.get('consent_contact') === 'on',
      });
      setSuccessMessage(
        'Thank you for contacting AAPNU HOMES. Our team has received your service request and will contact you shortly.'
      );
      form.reset();
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function selectServiceEnquiry(service: (typeof services)[number], item: CatalogItem | undefined): void {
    setSelectedService({
      id: item?.id ?? null,
      type: service.type,
      name: item?.name || service.title,
      description: item?.description || service.description,
    });
    setSubmitError(null);
    setSuccessMessage(null);
    submissionTokenRef.current = null;
  }

  const configuredTypes = new Set(
    catalog?.configured_types ?? []
  );

  type ServiceCard = { fallback: (typeof services)[number]; item: CatalogItem | undefined; order: number };
  const cards: ServiceCard[] = services
    .flatMap<ServiceCard>((fallback) => {
      const matchingItems = (catalog?.data ?? []).filter((item) => item.service_type === fallback.type);

      // Preserve the existing catalogue behaviour:
      // hide a configured service when it has no active catalogue item.
      if (
        catalog &&
        !matchingItems.length &&
        configuredTypes.has(fallback.type)
      ) {
        return [];
      }

      if (matchingItems.length) {
        return matchingItems.map((item) => ({ fallback, item, order: item.display_order }));
      }

      return [{
          fallback,
          item: undefined,
          order: services.indexOf(fallback) + 1,
        }];
    })
    .sort((a, b) => a.order - b.order);

  return (
    <section
      className="home-premium-services premium-owner-services"
      id="services"
      aria-labelledby="premium-services-title"
    >
      <div className="container-mw container-px">
        <div className="premium-owner-header">
          <div className="premium-owner-header-copy">
            <span className="premium-owner-kicker">
              <Sparkles size={15} aria-hidden="true" />
              AAPNU HOMES <span>/</span> OWNER SERVICES
            </span>

            <h2 id="premium-services-title">
              Make your property
              <br />
              <em>stand out.</em>
            </h2>

            <p>
              We don&apos;t just list your property. We help you market it
              better. A great property deserves the presentation, visibility
              and support it needs.
            </p>
          </div>

          <div className="premium-owner-header-note">
            <span className="premium-owner-header-count">
              01 <i>—</i> 04
            </span>
            <p>
              SERVICES DESIGNED
              <br />
              FOR PROPERTY OWNERS
            </p>
            <span className="premium-owner-header-line" />
          </div>
        </div>

        {cards.length > 0 ? (
          <div ref={serviceGridRef} className="premium-owner-grid">
            {cards.map(({ fallback, item }, index) => {
              const price = item
                ? item.price
                : fallback.fallbackPrice || null;

              const pricingUnit =
                item?.pricing_unit ?? fallback.fallbackUnit;

              const inclusions =
                item?.inclusions ?? fallback.fallbackInclusions;

              const isIndicative = !item && !!price;

              return (
                <article
                  key={fallback.type}
                  className={`premium-owner-card premium-owner-card-${fallback.type}`}
                  style={{
                    animationDelay: `${index * 100}ms`,
                  }}
                >
                  <div
                    className={`premium-owner-card-image${fallback.type === 'media' && propertyTourVideoAvailable ? ' premium-owner-has-video' : ''}`}
                  >
                    {fallback.type === 'media' && propertyTourVideoAvailable ? (
                      <video
                        className="premium-owner-video-element"
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="auto"
                        disablePictureInPicture
                        poster={fallback.image}
                        aria-label="Sample AAPNU HOMES property tour"
                      >
                        <source src="/videos/property-tour.mp4" type="video/mp4" />
                        Your browser does not support embedded videos.
                      </video>
                    ) : (
                      <Image
                        src={fallback.image}
                        alt={fallback.imageAlt}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 25vw"
                        className="premium-owner-image-element"
                      />
                    )}
                    <div className="premium-owner-image-overlay" />

                    <span className="premium-owner-image-label">
                      {fallback.visualLabel}
                    </span>
                    {fallback.type === 'featured' && (
                      <span className="premium-owner-image-badge">
                        <BadgeCheck size={13} aria-hidden="true" />
                        FEATURED PLACEMENT
                      </span>
                    )}
                  </div>

                  <div className="premium-owner-card-body">
                    <span className="premium-owner-eyebrow">
                      {fallback.eyebrow}
                    </span>

                    <h3>{item?.name || fallback.title}</h3>

                    <p className="premium-owner-description">
                      {item?.description || fallback.description}
                    </p>

                    <div className="premium-owner-price">
                      <span>SERVICE PRICE</span>
                      <strong>
                        {priceLabel(
                          fallback.type,
                          price,
                          pricingUnit,
                          isIndicative
                        )}
                      </strong>
                    </div>

                    {!!inclusions?.length && (
                      <ul className="premium-owner-inclusions">
                        {inclusions.slice(0, 3).map((inclusion) => (
                          <li key={inclusion}>
                            <span className="premium-owner-check">
                              <Check size={12} aria-hidden="true" />
                            </span>
                            <span>{inclusion}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {fallback.type === 'verification' && (
                      <p className="premium-owner-disclaimer">
                        Coordination assistance only; not legal
                        certification or a guarantee.
                      </p>
                    )}

                    <button
                      type="button"
                      className="premium-owner-link"
                      onClick={() => selectServiceEnquiry(fallback, item)}
                    >
                      <span>{fallback.cta}</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="premium-service-unavailable">
            <p>
              Our owner services are being updated. Contact the
              AAPNU HOMES team to discuss marketing support for
              your property.
            </p>

            <Link href="/contact">
              Contact our team
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        )}

        <div className="premium-owner-footer">
          <span />
          <p>
            OPTIONAL SERVICES <i>·</i> CLEAR PRICING <i>·</i> PERSONAL SUPPORT
          </p>
          <span />
        </div>
      </div>

      {selectedService && (
        <div
          id="owner-service-enquiry"
          ref={enquiryFormRef}
          className="premium-owner-form-panel"
          aria-labelledby="owner-service-enquiry-title"
        >
          <div className="premium-owner-form-heading">
            <div>
              <span className="premium-owner-dialog-kicker">AAPNU HOMES · OWNER SERVICES</span>
              <h3 id="owner-service-enquiry-title">Talk to Our Team</h3>
              <p>Tell us a little about your property and the service you need. Our team will contact you to discuss the next steps.</p>
            </div>
            <button
              type="button"
              className="premium-owner-form-change"
              disabled={submitting}
              onClick={() => {
                setSelectedService(null);
                setSubmitError(null);
                setSuccessMessage(null);
                submissionTokenRef.current = null;
                window.requestAnimationFrame(() => {
                  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                  serviceGridRef.current?.scrollIntoView({
                    behavior: reducedMotion ? 'auto' : 'smooth',
                    block: 'start',
                  });
                });
              }}
            >
              Choose another service
            </button>
          </div>

          {successMessage ? (
            <div className="premium-owner-form-success" role="status">
              <span><Check size={18} aria-hidden="true" /></span>
              <p>{successMessage}</p>
            </div>
          ) : (
            <form className="premium-owner-enquiry-form" onSubmit={submitEnquiry}>
              {submitError && <p className="premium-owner-form-error" role="alert">{submitError}</p>}
              <input type="hidden" name="service_type" value={selectedService.type} />
              <label className="premium-owner-form-field">
                <span>Selected service</span>
                <Input value={selectedService.name} readOnly aria-readonly="true" />
              </label>
              <label className="premium-owner-form-field">
                <span>Service details</span>
                <Textarea value={selectedService.description} readOnly aria-readonly="true" rows={2} />
              </label>
              <div className="premium-owner-form-grid">
                <label className="premium-owner-form-field">
                  <span>Full name <i>*</i></span>
                  <Input name="customer_name" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your name" />
                </label>
                <label className="premium-owner-form-field">
                  <span>Phone number <i>*</i></span>
                  <Input name="customer_phone" type="tel" autoComplete="tel" inputMode="tel" pattern="[+0-9() -]{10,20}" minLength={10} maxLength={20} required placeholder="+91 98765 43210" />
                </label>
              </div>
              <label className="premium-owner-form-field">
                <span>Property / locality <i>*</i></span>
                <Input name="property_location" autoComplete="address-level2" minLength={2} maxLength={180} required placeholder="Property address or area" />
              </label>
              <label className="premium-owner-form-field">
                <span>How can we help? <i>*</i></span>
                <Textarea name="customer_message" rows={3} minLength={2} maxLength={3000} required placeholder="Share any details our team should know." />
              </label>
              <label className="premium-owner-consent">
                <input type="checkbox" name="consent_contact" required />
                <span>AAPNU HOMES may contact me about this service enquiry. See our <Link href="/privacy-policy" target="_blank">privacy notice</Link>.</span>
              </label>
              <Button type="submit" className="premium-owner-submit" disabled={submitting}>
                {submitting ? 'Sending enquiry…' : 'Submit Enquiry'}
                {!submitting && <ArrowRight size={17} aria-hidden="true" />}
              </Button>
              <p className="premium-owner-form-footnote">No online payment is taken. Our team will confirm scope, pricing and next steps with you.</p>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
