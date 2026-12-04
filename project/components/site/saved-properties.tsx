'use client';

import { useEffect, useState } from 'react';
import { Heart, LoaderCircle } from 'lucide-react';
import { PropertyCard } from '@/components/site/property-card';
import { api } from '@/lib/api';
import type { PublicProperty } from '@/lib/types';
import { readSavedPropertySlugs, writeSavedPropertySlugs } from '@/lib/saved-properties';

export function SavedProperties() {
  const [items, setItems] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const slugs = readSavedPropertySlugs();
      const properties = await Promise.all(slugs.map(async (slug) => {
        try { return (await api.get<{ data: PublicProperty }>(`/properties/${encodeURIComponent(slug)}`)).data; }
        catch { return null; }
      }));
      if (active) {
        const valid = properties.filter((property): property is PublicProperty => property !== null);
        setItems(valid);
        writeSavedPropertySlugs(valid.map((property) => property.slug));
        setLoading(false);
      }
    };
    void load();
    const refresh = () => void load();
    window.addEventListener('aapnu-saved-changed', refresh);
    window.addEventListener('storage', refresh);
    return () => { active = false; window.removeEventListener('aapnu-saved-changed', refresh); window.removeEventListener('storage', refresh); };
  }, []);

  if (loading) return <div className="flex min-h-64 items-center justify-center text-primary" role="status"><LoaderCircle className="mr-2 h-5 w-5 animate-spin" />Loading saved homes…</div>;
  if (!items.length) return <div className="mx-auto flex min-h-64 max-w-lg flex-col items-center justify-center px-6 text-center"><Heart className="h-10 w-10 text-accent" /><h2 className="mt-4 font-serif text-2xl">No saved homes yet</h2><p className="mt-2 text-sm text-muted-foreground">Tap the heart on a property to keep it here for later.</p></div>;
  return <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{items.map((property) => <PropertyCard key={property.slug} property={property} />)}</div>;
}
