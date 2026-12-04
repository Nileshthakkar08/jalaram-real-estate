'use client';

import Link from 'next/link';
import { Heart, LogIn, UserRound } from 'lucide-react';
import { useAuth, homeFor } from '@/lib/auth-context';

export function AccountHub() {
  const { user, loading } = useAuth();
  const profileHref = user?.role === 'owner' ? '/dashboard/profile' : user?.role === 'team_member' || user?.role === 'admin' ? '/team/profile' : '/login';

  return <section className="account-hub">
    <p className="home-kicker">AAPNU HOMES · ACCOUNT</p>
    <h1>Your account</h1>
    <p className="account-hub-intro">Manage your saved homes and account details.</p>
    <div className="account-hub-links">
      <Link href="/saved"><Heart aria-hidden="true" /><span><strong>Saved homes</strong><small>View properties you’ve shortlisted.</small></span></Link>
      {!loading && user ? <Link href={profileHref}><UserRound aria-hidden="true" /><span><strong>Your profile</strong><small>{user.name} · {homeFor(user)}</small></span></Link> : <Link href="/login"><LogIn aria-hidden="true" /><span><strong>Sign in</strong><small>Access your AAPNU HOMES account.</small></span></Link>}
    </div>
  </section>;
}
