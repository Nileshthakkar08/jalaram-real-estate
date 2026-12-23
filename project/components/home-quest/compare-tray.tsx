'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Scale, X } from 'lucide-react';
import { COMPARE_EVENT, clearCompare, readCompare } from '@/lib/compare';

/** A small pill while homes are picked for comparison; opens the compare page at two or more. */
export function CompareTray({ className = 'hq-compare-tray' }: { className?: string }) {
  const pathname = usePathname();
  const [slugs, setSlugs] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setSlugs(readCompare());
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(COMPARE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  if (slugs.length === 0 || pathname === '/compare') return null;
  return (
    <div className={className} role="status">
      <Scale aria-hidden="true" />
      {slugs.length >= 2 ? (
        <Link href="/compare">Compare {slugs.length} homes</Link>
      ) : (
        <span>1 home picked · add one more to compare</span>
      )}
      <button type="button" onClick={clearCompare} aria-label="Clear compare list"><X aria-hidden="true" /></button>
    </div>
  );
}
