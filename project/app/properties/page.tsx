import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { ListingBrowser } from '@/components/site/listing-browser';
import { LoadingState } from '@/components/shared/states';
import { serverApi } from '@/lib/server-api';
import { listingApiQuery, searchParamsSource } from '@/lib/listing-query';
import { BUSINESS } from '@/lib/business';

interface PageProps {
  searchParams: Record<string, string | string[] | undefined>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const source = searchParamsSource(searchParams);
  const pageNo = Number(source.get('page') ?? 1) || 1;
  // Filtered views of this page duplicate the clean search URLs (/2-bhk-flats-for-sale-in-...),
  // so only the unfiltered list is indexed.
  const filtered = ['locality', 'bhk', 'type', 'min_price', 'max_price', 'furnishing', 'featured', 'q', 'sort'].some((k) => source.get(k));
  return {
    title: 'Properties for Sale and Rent in Ahmedabad',
    description: `Explore residential properties for sale and rent across Ahmedabad with personal assistance from ${BUSINESS.name}.`,
    alternates: { canonical: pageNo > 1 && !filtered ? `/properties?page=${pageNo}` : '/properties' },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function AllPropertiesPage({ searchParams }: PageProps) {
  // Render the first page of results on the server so listings are in the crawlable HTML.
  const query = listingApiQuery('all', searchParamsSource(searchParams));
  const [result, localities] = await Promise.all([
    serverApi.maybe(serverApi.properties(`?${query}`)),
    serverApi.maybe(serverApi.localities()),
  ]);

  return (
    <PublicLayout>
      <Suspense fallback={<LoadingState label="Loading properties" />}>
        <ListingBrowser
          listingType="all"
          initial={{ query, result }}
          localities={localities ?? undefined}
          title="Properties for Sale and Rent in Ahmedabad"
          subtitle={`Browse homes for sale and rent with personal assistance from ${BUSINESS.name}.`}
        />
      </Suspense>
    </PublicLayout>
  );
}
