import { PublicLayout } from '@/components/site/public-layout';
import { SavedProperties } from '@/components/site/saved-properties';

export const metadata = { title: 'Saved Properties', description: 'Your saved AAPNU HOMES property shortlist.' };

export default function SavedPage() {
  return <PublicLayout><section className="container-mw container-px min-h-[60vh] py-8 sm:py-12"><p className="home-kicker">YOUR SHORTLIST</p><h1 className="mt-2 font-serif text-3xl">Saved homes</h1><p className="mt-2 mb-7 text-sm text-muted-foreground">Keep the homes you want to revisit in one place.</p><SavedProperties /></section></PublicLayout>;
}
