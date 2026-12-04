'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Phone, LogIn, UserPlus, LayoutDashboard, LogOut, ChevronDown, MapPin, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import { callLink } from '@/lib/business';
import { homeFor } from '@/lib/auth-context';
import { usePublicSettings } from '@/lib/settings-context';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const navLinks = [
  { href: '/buy', label: 'Buy' },
  { href: '/rent', label: 'Rent' },
  { href: '/sell-property', label: 'Sell' },
  { href: '/#services', label: 'Services' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, loading: authLoading, signOut } = useAuth();
  const [clientReady, setClientReady] = useState(false);
  const settings = usePublicSettings();
  const phoneHref = callLink(settings);

  useEffect(() => setClientReady(true), []);

  // Auth can resolve before a selectively-hydrated Navbar is attached. Keep the server
  // and first browser render identical, then reveal the correct account actions after mount.
  const visibleUser = clientReady && !authLoading ? user : null;

  const isActive = (href: string) =>
    clientReady && (pathname === href || pathname.startsWith(href + '/'));

  const dashboardLink = homeFor(visibleUser);
  const profileLink = visibleUser?.role === 'owner' ? '/dashboard/profile' : '/team/profile';

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-card/90 backdrop-blur-md">
      <div className="container-mw container-px flex h-14 items-center justify-between gap-2 lg:h-20">
        {/* Logo */}
        <Link href="/" className="flex shrink-0 items-center" aria-label="AAPNU HOMES home">
          <Image src="/images/brand/aapnu-homes-logo.webp" alt="AAPNU HOMES — Your Property. Your Place." width={210} height={64} priority className="h-auto w-[108px] sm:w-[142px] lg:w-[178px]" />
        </Link>

        <div className="flex items-center gap-1 lg:hidden">
          <Link href="/buy" className="inline-flex min-h-10 items-center gap-1 rounded-full px-2 text-xs font-semibold text-primary" aria-label="Explore homes in Ahmedabad">
            <MapPin className="h-4 w-4 text-accent" /> Ahmedabad
          </Link>
          <Link href="/account" className="inline-flex h-10 w-10 items-center justify-center rounded-full text-primary" aria-label={visibleUser ? 'Open your account' : 'Sign in or open your account'}>
            <UserRound className="h-5 w-5" />
          </Link>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-0 lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'relative px-2.5 py-2 text-sm font-medium transition-colors hover:text-primary xl:px-3.5',
              isActive(link.href) ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              {link.label}
              {isActive(link.href) && (
                <span className="absolute bottom-0 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-accent" />
              )}
            </Link>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2 xl:gap-3 lg:flex">
          {phoneHref && (
            <a
              href={phoneHref}
              className="flex items-center gap-1.5 text-sm font-medium text-primary transition-opacity hover:opacity-80"
            >
              <Phone className="h-4 w-4 text-accent" />
              {settings.business_phone}
            </a>
          )}
          {visibleUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2" aria-label="Account menu">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {visibleUser.name.charAt(0).toUpperCase()}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium">{visibleUser.name}</p>
                  <p className="text-xs text-muted-foreground">{visibleUser.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href={dashboardLink} className="flex items-center gap-2">
                    <LayoutDashboard className="h-4 w-4" /> Dashboard
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={profileLink} className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4" /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/saved" className="flex items-center gap-2">
                    <UserRound className="h-4 w-4" /> Saved homes
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()} className="flex items-center gap-2 text-destructive">
                  <LogOut className="h-4 w-4" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="gap-1.5">
                <Link href="/login"><LogIn className="h-4 w-4" /> Sign In</Link>
              </Button>
              <Button asChild size="sm" className="gap-1.5 bg-primary">
                <Link href="/list-property"><UserPlus className="h-4 w-4" /> List Property</Link>
              </Button>
            </>
          )}
        </div>

      </div>
    </header>
  );
}
