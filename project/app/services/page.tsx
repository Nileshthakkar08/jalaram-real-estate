import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { PremiumServicesSection } from '@/components/site/premium-services-section';
import { serverApi } from '@/lib/server-api';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = {
  title: 'Property Marketing Services',
  description: `Explore property photography, featured promotion and owner support services from ${BUSINESS.name}.`,
  alternates: { canonical: '/services' },
};

export default async function ServicesPage() {
  const catalog = await serverApi.maybe(serverApi.premiumServices());
  const propertyTourVideoAvailable = existsSync(join(process.cwd(), 'public', 'videos', 'property-tour.mp4'));

  return <PublicLayout><PremiumServicesSection catalog={catalog} propertyTourVideoAvailable={propertyTourVideoAvailable} /></PublicLayout>;
}
