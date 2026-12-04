import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { ListingBrowser } from '@/components/site/listing-browser';
import { LoadingState } from '@/components/shared/states';
import { serverApi } from '@/lib/server-api';
import { listingApiQuery } from '@/lib/listing-query';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = {
  title: 'Featured Properties',
  description: `Explore properties receiving featured promotion from ${BUSINESS.name}. Owners can enquire about paid placement through our services catalogue.`,
  alternates: { canonical: '/featured' },
};

const query = listingApiQuery('all', new URLSearchParams('featured=1'));

export default async function FeaturedPropertiesPage() {
  const [result, localities] = await Promise.all([
    serverApi.maybe(serverApi.properties(`?${query}`)),
    serverApi.maybe(serverApi.localities()),
  ]);

  return <PublicLayout>
    <Suspense fallback={<LoadingState label="Loading featured properties" />}>
      <ListingBrowser listingType="all" fixedFeatured initial={{ query, result }} localities={localities ?? undefined} title="Available properties" subtitle="" />
    </Suspense>
  </PublicLayout>;
}
