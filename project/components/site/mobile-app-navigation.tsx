'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Home, Star, Clapperboard, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MobileAppNavigation() {
  const pathname = usePathname();
  const [clientReady, setClientReady] = useState(false);
  useEffect(() => {
    setClientReady(true);
  }, []);
  const items = [
    { href: '/', label: 'Browse', icon: Home, active: clientReady && (pathname === '/' || pathname === '/properties' || pathname.startsWith('/areas/')) },
    { href: '/featured', label: 'Featured', icon: Star, active: clientReady && pathname === '/featured' },
    { href: '/our-work', label: 'Our Work', icon: Clapperboard, active: clientReady && pathname.startsWith('/our-work') },
    { href: '/services', label: 'Services', icon: Sparkles, active: clientReady && pathname === '/services' },
  ];

  return (
    <nav aria-label="Primary mobile navigation" className="mobile-app-nav lg:hidden">
      {items.map(({ href, label, icon: Icon, active }) => (
        <Link key={label} href={href} aria-current={active ? 'page' : undefined} className={cn('mobile-app-nav-item', active && 'is-active')}>
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
