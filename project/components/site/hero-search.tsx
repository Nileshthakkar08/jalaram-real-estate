
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  MapPin,
  Building2,
  Wallet,
  BedDouble,
} from 'lucide-react';
import type { Locality } from '@/lib/types';
import {
  PROPERTY_TYPES,
  RENT_BUDGETS,
  SALE_BUDGETS,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { listingPath } from '@/lib/listing-path';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

type SearchPurpose = 'sale' | 'rent';

export function HeroSearch({
  localities,
}: {
  localities: Locality[];
}) {
  const router = useRouter();
  const [purpose, setPurpose] = useState<SearchPurpose>('sale');
  const [locality, setLocality] = useState('');
  const [localitySearch, setLocalitySearch] = useState('');
  const [localityDialogOpen, setLocalityDialogOpen] = useState(false);
  const selectedLocality = localities.find((item) => item.slug === locality)?.name;
  const matchingLocalities = useMemo(() => localities.filter((item) => item.name.toLowerCase().includes(localitySearch.trim().toLowerCase())), [localities, localitySearch]);

  const budgets =
    purpose === 'rent' ? RENT_BUDGETS : SALE_BUDGETS;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const fd = new FormData(e.currentTarget);

    const value = (key: string) =>
      String(fd.get(key) ?? '') || undefined;

    const path = listingPath(purpose, {
      locality: value('locality'),
      bhk: value('bhk'),
      type: value('type'),
    });

    const params = new URLSearchParams();
    const [min, max] = String(fd.get('budget') ?? '').split('-');

    if (min && min !== '0') {
      params.set('min_price', min);
    }

    if (max) {
      params.set('max_price', max);
    }

    const query = params.toString();

    router.push(query ? `${path}?${query}` : path);
  };

  return (
    <form
      onSubmit={submit}
      className="home-search home-search-premium"
      role="search"
      aria-label="Find properties"
    >
      <div className="home-search-top">
        <div className="home-search-intro">
          <span className="home-search-eyebrow">
            PROPERTY SEARCH
          </span>

          <h2>Find a home that feels right.</h2>

          <p>
            Explore properties across Ahmedabad with AAPNU HOMES.
          </p>
        </div>

        <div
          className="home-search-purpose"
          role="radiogroup"
          aria-label="Choose property purpose"
        >
          <button
            type="button"
            role="radio"
            aria-checked={purpose === 'sale'}
            onClick={() => setPurpose('sale')}
            className={cn(
              'home-search-purpose-button',
              purpose === 'sale' && 'is-active'
            )}
          >
            Buy a Property
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={purpose === 'rent'}
            onClick={() => setPurpose('rent')}
            className={cn(
              'home-search-purpose-button',
              purpose === 'rent' && 'is-active'
            )}
          >
            Rent a Property
          </button>
        </div>
      </div>

      <div className="home-search-fields">
        <div className="home-search-field">
          <label htmlFor="hero-locality">
            <MapPin aria-hidden="true" />
            LOCATION
          </label>

          <input type="hidden" name="locality" value={locality} />
          <div className="hidden sm:block">
          <Select value={locality} onValueChange={setLocality}>
            <SelectTrigger id="hero-locality" className="home-search-select-trigger" aria-label="Choose locality">
              <SelectValue placeholder="Any locality" />
            </SelectTrigger>
            <SelectContent className="home-search-select-content">
              {localities.map((locality) => <SelectItem key={locality.id} value={locality.slug} className="home-search-select-item">{locality.name}</SelectItem>)}
            </SelectContent>
          </Select>
          </div>
          <button type="button" className="home-search-mobile-locality sm:hidden" aria-label="Search localities" onClick={() => setLocalityDialogOpen(true)}>
            <span>{selectedLocality || 'Any locality'}</span><MapPin aria-hidden="true" />
          </button>
          <Dialog open={localityDialogOpen} onOpenChange={setLocalityDialogOpen}>
            <DialogContent className="locality-search-dialog">
              <DialogHeader><DialogTitle>Choose your area</DialogTitle></DialogHeader>
              <Input autoFocus value={localitySearch} onChange={(event) => setLocalitySearch(event.target.value)} placeholder="Search Ahmedabad localities" aria-label="Search localities" />
              <div className="locality-search-options" role="listbox" aria-label="Available localities">
                <button type="button" role="option" aria-selected={!locality} onClick={() => { setLocality(''); setLocalityDialogOpen(false); }}>Any locality</button>
                {matchingLocalities.map((item) => <button type="button" role="option" aria-selected={locality === item.slug} key={item.id} onClick={() => { setLocality(item.slug); setLocalitySearch(''); setLocalityDialogOpen(false); }}>{item.name}</button>)}
                {matchingLocalities.length === 0 && <p>No available localities match that search.</p>}
              </div>
            </DialogContent>
          </Dialog>

          <span className="home-search-field-hint">
            Choose your preferred area
          </span>
        </div>

        <div className="home-search-field">
          <label htmlFor="hero-type">
            <Building2 aria-hidden="true" />
            PROPERTY TYPE
          </label>

          <Select name="type" defaultValue="">
            <SelectTrigger id="hero-type" className="home-search-select-trigger" aria-label="Choose property type">
              <SelectValue placeholder="All property types" />
            </SelectTrigger>
            <SelectContent className="home-search-select-content">
              {PROPERTY_TYPES.map((type) => <SelectItem key={type.value} value={type.value} className="home-search-select-item">{type.label}</SelectItem>)}
            </SelectContent>
          </Select>

          <span className="home-search-field-hint">
            Select the kind of property
          </span>
        </div>

        <div className="home-search-field">
          <label htmlFor="hero-budget">
            <Wallet aria-hidden="true" />
            {purpose === 'rent' ? 'MONTHLY RENT' : 'YOUR BUDGET'}
          </label>

          <Select name="budget" defaultValue="" key={purpose}>
            <SelectTrigger id="hero-budget" className="home-search-select-trigger" aria-label={purpose === 'rent' ? 'Choose monthly rent range' : 'Choose your budget'}>
              <SelectValue placeholder="Any budget" />
            </SelectTrigger>
            <SelectContent className="home-search-select-content">
              {budgets.map((budget) => <SelectItem key={budget.value} value={budget.value} className="home-search-select-item">{budget.label}</SelectItem>)}
            </SelectContent>
          </Select>

          <span className="home-search-field-hint">
            {purpose === 'rent'
              ? 'Choose monthly rent range'
              : 'Choose your price range'}
          </span>
        </div>

        <div className="home-search-field">
          <label htmlFor="hero-bhk">
            <BedDouble aria-hidden="true" />
            BEDROOMS
          </label>

          <Select name="bhk" defaultValue="">
            <SelectTrigger id="hero-bhk" className="home-search-select-trigger" aria-label="Choose bedrooms">
              <SelectValue placeholder="Any BHK" />
            </SelectTrigger>
            <SelectContent className="home-search-select-content">
              <SelectItem value="1" className="home-search-select-item">1 BHK</SelectItem>
              <SelectItem value="2" className="home-search-select-item">2 BHK</SelectItem>
              <SelectItem value="3" className="home-search-select-item">3 BHK</SelectItem>
              <SelectItem value="4" className="home-search-select-item">4 BHK</SelectItem>
              <SelectItem value="5" className="home-search-select-item">5+ BHK</SelectItem>
            </SelectContent>
          </Select>

          <span className="home-search-field-hint">
            Select bedroom preference
          </span>
        </div>
      </div>

      <div className="home-search-bottom">
        <p>
          <span className="home-search-live-dot" />
          Your next home could be just one search away.
        </p>

        <button
          type="submit"
          className="home-search-submit"
        >
          <Search aria-hidden="true" />
          <span>Explore Properties</span>
        </button>
      </div>
    </form>
  );
}
