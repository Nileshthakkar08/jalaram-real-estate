'use client';

import { useState, type FormEvent } from 'react';
import { SlidersHorizontal, Search, MapPin } from 'lucide-react';
import type { Locality } from '@/lib/types';
import { PROPERTY_TYPES } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

export type HomeSearchFilters = {
  purpose: 'all' | 'sale' | 'rent';
  locality: string;
  type: string;
  bhk: string;
  minimum: string;
  maximum: string;
  keyword: string;
};

export function MobileHomeSearch({
  localities,
  purpose,
  onSearch,
}: {
  localities: Locality[];
  purpose: HomeSearchFilters['purpose'];
  onSearch: (filters: HomeSearchFilters) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [locality, setLocality] = useState('all');
  const [type, setType] = useState('all');
  const [bhk, setBhk] = useState('all');
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const [keyword, setKeyword] = useState('');

  function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setOpen(false);
    void onSearch({
      purpose,
      locality: locality === 'all' ? '' : locality,
      type: type === 'all' ? '' : type,
      bhk: bhk === 'all' ? '' : bhk,
      minimum,
      maximum,
      keyword,
    });
  }

  function clear() {
    setLocality('all');
    setType('all');
    setBhk('all');
    setMinimum('');
    setMaximum('');
    setKeyword('');
    setOpen(false);
    void onSearch({ purpose: 'all', locality: '', type: '', bhk: '', minimum: '', maximum: '', keyword: '' });
  }

  return (
    <div className="mobile-home-search">
      <form className="mobile-explore-search" role="search" onSubmit={submit}>
        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
        <input value={keyword} onChange={(event) => setKeyword(event.target.value)} type="search" placeholder="Neighborhood, address, or building" aria-label="Search neighborhoods, addresses, or buildings" />
        <Button type="submit" variant="ghost" size="icon" className="mobile-home-search-submit" aria-label="Search homes"><Search className="h-5 w-5" /></Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="mobile-explore-filter" aria-label="Open property filters"><SlidersHorizontal className="h-5 w-5" /></Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="mobile-home-filter-sheet flex max-h-[90dvh] flex-col overflow-hidden">
            <SheetHeader className="pr-8"><SheetTitle>Find your home</SheetTitle></SheetHeader>
            <SheetBody>
            <div className="mobile-purpose-switch" role="group" aria-label="Listing purpose">
              {([['all', 'All'], ['sale', 'Buy'], ['rent', 'Rent']] as const).map(([value, label]) => (
                <button key={value} type="button" className={purpose === value ? 'is-selected' : ''} onClick={() => onSearch({ purpose: value, locality: locality === 'all' ? '' : locality, type: type === 'all' ? '' : type, bhk: bhk === 'all' ? '' : bhk, minimum, maximum, keyword })}>{label}</button>
              ))}
            </div>
            <div className="mobile-home-filter-fields">
              <div><Label htmlFor="home-filter-locality">Locality</Label><SearchableSelect id="home-filter-locality" value={locality} onValueChange={setLocality} options={localities.map((item) => ({ value: item.slug, label: item.name }))} placeholder="Any locality" searchPlaceholder="Search Ahmedabad localities…" /></div>
              <div><Label htmlFor="home-filter-type">Property type</Label><Select value={type} onValueChange={setType}><SelectTrigger id="home-filter-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All property types</SelectItem>{PROPERTY_TYPES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
              <div><Label htmlFor="home-filter-bhk">Bedrooms</Label><Select value={bhk} onValueChange={setBhk}><SelectTrigger id="home-filter-bhk"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Any BHK</SelectItem>{[1, 2, 3, 4].map((n) => <SelectItem key={n} value={String(n)}>{n} BHK</SelectItem>)}<SelectItem value="5">5+ BHK</SelectItem></SelectContent></Select></div>
              <div className="mobile-budget-fields"><div><Label htmlFor="home-filter-min">Min budget (₹)</Label><Input id="home-filter-min" type="number" min="0" inputMode="numeric" placeholder="No minimum" value={minimum} onChange={(event) => setMinimum(event.target.value)} /></div><div><Label htmlFor="home-filter-max">Max budget (₹)</Label><Input id="home-filter-max" type="number" min="0" inputMode="numeric" placeholder="No maximum" value={maximum} onChange={(event) => setMaximum(event.target.value)} /></div></div>
            </div>
            </SheetBody>
            <SheetFooter className="mobile-home-filter-actions"><Button type="button" variant="outline" onClick={clear}>Clear all</Button><Button type="button" onClick={() => submit()}>Show homes</Button></SheetFooter>
          </SheetContent>
        </Sheet>
      </form>
    </div>
  );
}
