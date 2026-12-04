import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { OurWorkPortfolio } from '@/components/site/our-work-portfolio';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = {
  title: 'Our Work · Property Photography and Video',
  description: `Explore property photography and video services from ${BUSINESS.name}.`,
  alternates: { canonical: '/our-work' },
};

export default function OurWorkPage() {
  const sampleVideoAvailable = existsSync(join(process.cwd(), 'public', 'videos', 'property-tour.mp4'));
  return <PublicLayout><OurWorkPortfolio sampleVideoAvailable={sampleVideoAvailable} /></PublicLayout>;
}
