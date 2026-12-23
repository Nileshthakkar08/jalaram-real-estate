import { PublicLayout } from '@/components/site/public-layout';
import { CompareHomes } from '@/components/site/compare-homes';

export const metadata = {
  title: 'Compare Homes',
  description: 'Compare up to three AAPNU HOMES listings side by side.',
  robots: { index: false, follow: true },
};

export default function ComparePage() {
  return (
    <PublicLayout>
      <section className="container-mw container-px min-h-[60vh] py-8 sm:py-12">
        <p className="home-kicker">SIDE BY SIDE</p>
        <h1 className="mt-2 font-serif text-3xl">Compare homes</h1>
        <p className="mt-2 mb-7 text-sm text-muted-foreground">Up to three listed homes, using only the details their listings confirm.</p>
        <CompareHomes />
      </section>
    </PublicLayout>
  );
}
