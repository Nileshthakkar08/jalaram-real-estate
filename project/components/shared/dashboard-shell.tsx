'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { LogOut, Menu, ExternalLink, ChevronRight, MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AuthGuard } from '@/components/site/auth-guard';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Permission, UserRole } from '@/lib/types';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  permission?: Permission;
  roles?: UserRole[];
}

interface DashboardShellProps {
  title: string;
  nav: NavItem[];
  roles: UserRole[];
  children: ReactNode;
  headerExtra?: ReactNode;
}

/** Shared authenticated layout for the owner, team and admin portals. */
export function DashboardShell({ title, nav, roles, children, headerExtra }: DashboardShellProps) {
  return (
    <AuthGuard roles={roles}>
      <ShellInner title={title} nav={nav} headerExtra={headerExtra}>{children}</ShellInner>
    </AuthGuard>
  );
}

function ShellInner({ title, nav, children, headerExtra }: Omit<DashboardShellProps, 'roles'>) {
  const pathname = usePathname();
  const { user, signOut, can } = useAuth();
  const [open, setOpen] = useState(false);

  const items = nav.filter((item) => (!item.permission || can(item.permission)) && (!item.roles || (user && item.roles.includes(user.role))));
  const isActive = (item: NavItem) => item.exact
    ? pathname === item.href || (item.href === '/dashboard/properties' && pathname.startsWith('/dashboard/properties/') && !pathname.startsWith('/dashboard/properties/new'))
    : pathname === item.href || pathname.startsWith(item.href + '/');
  const currentItem = [...items].reverse().find(isActive);
  const mobilePrimary = user?.role === 'owner'
    ? ['Overview', 'My Listings', 'Add Listing', 'Owner Services', 'Profile']
        .map((label) => items.find((item) => item.label === label))
        .filter((item): item is NavItem => !!item)
    : [
        items.find((item) => item.exact && (item.href === '/team' || item.href === '/admin')),
        items.find((item) => item.label === 'Listing Review') ?? items.find((item) => item.label === 'Properties') ?? items.find((item) => item.label === 'Leads'),
        items.find((item) => item.label === 'Leads'),
        items.find((item) => item.label === 'Site Visits'),
      ].filter((item, index, all): item is NavItem => !!item && all.indexOf(item) === index).slice(0, 4);

  const NavLinks = () => (
    <nav className="flex flex-col gap-1" aria-label={`${title} navigation`}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpen(false)}
          aria-current={isActive(item) ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            isActive(item) ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <item.icon className={cn('h-4 w-4', isActive(item) ? 'text-accent' : '')} />
          {item.label}
        </Link>
      ))}
    </nav>
  );

  const Brand = () => (
    <Link href="/" className="flex items-center" aria-label="AAPNU HOMES home">
      <div className="rounded-md bg-[#fcf9eb] p-1">
        <Image src="/images/brand/aapnu-homes-logo.webp" alt="AAPNU HOMES — Your Property. Your Place." width={210} height={64} className="h-auto w-[158px]" />
      </div>
    </Link>
  );

  const Footer = () => (
    <div className="space-y-2 border-t border-border pt-4">
      <div className="px-3">
        <p className="truncate text-sm font-medium">{user?.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
      </div>
      {user?.role !== 'owner' && (
        <div className="flex gap-1 px-3 text-xs">
          {user?.role === 'admin' && <Link href="/admin" className="text-primary hover:underline">Admin</Link>}
          {user?.role === 'admin' && <span className="text-muted-foreground">·</span>}
          <Link href="/team" className="text-primary hover:underline">Team</Link>
        </div>
      )}
      <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
        <ExternalLink className="h-4 w-4" /> View website
      </Link>
      <button onClick={() => signOut()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/5">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );

  return (
    <div className="workspace-layout min-h-screen bg-background">
      <a href="#dashboard-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-card focus:p-2">Skip to content</a>
      <aside className="workspace-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col justify-between border-r border-border bg-card p-4 lg:flex">
        <div className="space-y-7 overflow-y-auto">
          <Brand />
          <p className="workspace-nav-caption">Workspace</p>
          <NavLinks />
        </div>
        <Footer />
      </aside>

      <header className="workspace-mobile-header sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          {headerExtra}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col justify-between overflow-y-auto">
              <div className="space-y-6">
                <SheetHeader><SheetTitle className="text-left">{title}</SheetTitle></SheetHeader>
                <NavLinks />
              </div>
              <Footer />
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <div className="lg:pl-64">
        <header className="workspace-topbar sticky top-0 z-30 hidden h-[68px] items-center justify-between border-b border-border bg-background/90 px-8 backdrop-blur lg:flex">
          <div>
            <p className="text-xs font-medium uppercase tracking-[.14em] text-muted-foreground">{title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <span>{title}</span>
              {currentItem && currentItem.label !== title && <><ChevronRight aria-hidden="true" className="h-3.5 w-3.5 text-accent" /><span>{currentItem.label}</span></>}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {headerExtra}
            <div className="hidden items-center gap-2.5 border-l border-border pl-4 xl:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{user?.name?.charAt(0).toUpperCase()}</span>
              <span className="max-w-40 truncate text-sm font-medium">{user?.name}</span>
            </div>
          </div>
        </header>
        <main id="dashboard-main" className="workspace-main mx-auto min-w-0 w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">{children}</main>
      </div>
      <nav className="workspace-mobile-bottom-nav lg:hidden" aria-label="Workspace navigation">
        {mobilePrimary.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isActive(item) ? 'page' : undefined} className={cn('workspace-mobile-nav-item', isActive(item) && 'is-active')}>
            <item.icon aria-hidden="true" />
            <span>{item.label === 'My Listings' ? 'Listings' : item.label === 'Owner Services' ? 'Services' : item.label}</span>
          </Link>
        ))}
        {user?.role !== 'owner' && <button type="button" className="workspace-mobile-nav-item" onClick={() => setOpen(true)} aria-label="Open all workspace sections"><MoreHorizontal aria-hidden="true" /><span>More</span></button>}
      </nav>
    </div>
  );
}
