import type { Metadata } from 'next';
import { PublicLayout } from '@/components/site/public-layout';
import { AccountHub } from '@/components/site/account-hub';

export const metadata: Metadata = { title: 'Account', robots: { index: false, follow: false } };

export default function AccountPage() {
  return <PublicLayout><div className="container-mw container-px py-8 sm:py-12"><AccountHub /></div></PublicLayout>;
}
