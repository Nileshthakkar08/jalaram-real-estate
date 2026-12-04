import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { OfflineRetry } from '@/components/site/offline-retry';

export const metadata = { title: 'You are offline | AAPNU HOMES', robots: { index: false } };

export default function OfflinePage() {
  return <main className="flex min-h-screen items-center justify-center bg-[#f7f6f1] px-6 py-12 text-center"><div className="max-w-md"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#07563b]/10 text-[#07563b]"><WifiOff className="h-7 w-7" /></div><p className="mt-6 text-xs font-bold tracking-[.18em] text-[#c5a45a]">AAPNU HOMES</p><h1 className="mt-2 font-serif text-3xl text-[#173c2f]">You’re offline right now</h1><p className="mt-3 text-sm leading-6 text-[#68776f]">Reconnect to browse current homes, prices and availability. We don’t show saved listings as live when you’re offline.</p><OfflineRetry /><p className="mt-4"><Link href="/" className="text-sm font-semibold text-[#07563b]">Go to AAPNU HOMES</Link></p></div></main>;
}
