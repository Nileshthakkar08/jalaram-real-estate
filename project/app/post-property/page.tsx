import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { ContentHero } from '@/components/site/content-page';
import { GuestListingForm } from '@/components/site/guest-listing-form';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = {
  title: 'Post Your Property — No Account Needed',
  description: `Sell or rent out your Ahmedabad property with ${BUSINESS.name}. Add the details and photos; our team verifies them and publishes your listing.`,
  alternates: { canonical: '/post-property' },
};

export default function PostPropertyPage() {
  return (
    <PublicLayout>
      <ContentHero
        eyebrow="Sell or rent out"
        title="Post your property"
        intro={`No account needed. Add the details and photos below. Our team calls you to verify them, then publishes your listing and handles every enquiry and visit for you.`}
      />
      <section className="py-10 lg:py-14">
        <div className="container-mw container-px max-w-5xl">
          <GuestListingForm />
        </div>
      </section>
    </PublicLayout>
  );
}
