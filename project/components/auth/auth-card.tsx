import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { BUSINESS } from '@/lib/business';

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="auth-page container-mw container-px flex min-h-[70vh] items-center justify-center py-10 sm:py-14">
      <div className="w-full max-w-5xl">
        <div className="auth-card grid overflow-hidden rounded-2xl border border-border bg-card shadow-[0_22px_70px_rgba(23,35,31,.10)] md:grid-cols-[.82fr_1.18fr]">
          <aside className="auth-intro flex flex-col justify-between bg-primary p-7 text-primary-foreground sm:p-10">
            <Link href="/" className="inline-flex rounded-md bg-[#fcf9eb] p-1.5" aria-label="AAPNU HOMES home">
              <Image src="/images/brand/aapnu-homes-logo.webp" alt="AAPNU HOMES — Your Property. Your Place." width={240} height={74} className="h-auto w-[190px]" />
            </Link>
            <div className="py-8 md:py-14">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-accent"><ShieldCheck className="h-4 w-4" /> Secure account access</span>
              <h2 className="mt-5 max-w-sm font-serif text-3xl font-medium leading-tight sm:text-4xl">Property, handled with care.</h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-primary-foreground/75">Manage property details through {BUSINESS.name}. Enquiries and visit coordination stay with our team.</p>
            </div>
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-primary-foreground/80 hover:text-white">Back to website <ArrowRight className="h-4 w-4" /></Link>
          </aside>
          <div className="p-6 sm:p-10 lg:p-12">
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-[30px]">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
        </div>
        {footer && <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </section>
  );
}
