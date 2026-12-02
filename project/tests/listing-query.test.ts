import { describe, expect, it } from 'vitest';
import { listingApiQuery, searchParamsSource } from '@/lib/listing-query';

describe('listingApiQuery', () => {
  it('requests all supported listings without adding a purpose filter', () => {
    const query = new URLSearchParams(listingApiQuery('all', new URLSearchParams('purpose=sale')));
    expect(query.get('purpose')).toBeNull();
    expect(query.get('sort')).toBe('newest');
    expect(query.get('page')).toBe('1');
    expect(query.get('per_page')).toBe('12');
  });

  it('limits buy results to sale listings', () => {
    const query = new URLSearchParams(listingApiQuery('sale', new URLSearchParams()));
    expect(query.get('purpose')).toBe('sale');
  });

  it('limits rent results to rental listings', () => {
    const query = new URLSearchParams(listingApiQuery('rent', new URLSearchParams()));
    expect(query.get('purpose')).toBe('rent');
  });

  it('preserves the server and browser search parameters in the same normalized query', () => {
    const server = listingApiQuery('rent', searchParamsSource({
      bhk: '3', locality: 'shilaj', page: '2', sort: 'price_asc', q: 'river view', utm_source: 'campaign',
    }));
    const browser = listingApiQuery('rent', new URLSearchParams('utm_source=campaign&page=2&locality=shilaj&bhk=3&sort=price_asc&q=river+view'));
    expect(server).toBe(browser);
    expect(new URLSearchParams(server).get('q')).toBe('river view');
    expect(new URLSearchParams(server).get('utm_source')).toBeNull();
  });

  it('supports BHK, locality and property type filters', () => {
    const query = new URLSearchParams(listingApiQuery('sale', new URLSearchParams('bhk=3&locality=shilaj&type=villa')));
    expect(query.get('bhk')).toBe('3');
    expect(query.get('locality')).toBe('shilaj');
    expect(query.get('type')).toBe('villa');
  });

  it('supports minimum and maximum budget filters', () => {
    const query = new URLSearchParams(listingApiQuery('rent', new URLSearchParams('min_price=10000&max_price=35000')));
    expect(query.get('min_price')).toBe('10000');
    expect(query.get('max_price')).toBe('35000');
  });

  it('preserves supported sort, pagination and furnishing filters', () => {
    const query = new URLSearchParams(listingApiQuery('rent', new URLSearchParams('sort=area_desc&page=4&furnishing=fully_furnished')));
    expect(query.get('sort')).toBe('area_desc');
    expect(query.get('page')).toBe('4');
    expect(query.get('furnishing')).toBe('fully_furnished');
  });

  it('lets fixed SEO-path filters override conflicting query filters', () => {
    const query = new URLSearchParams(listingApiQuery(
      'sale',
      new URLSearchParams('locality=gota&bhk=2&type=villa'),
      { locality: 'shilaj', bhk: '3', type: 'apartment' },
    ));
    expect(query.getAll('locality')).toEqual(['shilaj']);
    expect(query.get('bhk')).toBe('3');
    expect(query.get('type')).toBe('apartment');
  });

  it('ignores conflicting purpose query parameters for a fixed sale or rent scope', () => {
    expect(new URLSearchParams(listingApiQuery('sale', new URLSearchParams('purpose=rent'))).get('purpose')).toBe('sale');
    expect(new URLSearchParams(listingApiQuery('rent', new URLSearchParams('purpose=sale'))).get('purpose')).toBe('rent');
  });

  it('ignores purpose on all-properties requests so it cannot narrow results', () => {
    const query = new URLSearchParams(listingApiQuery('all', new URLSearchParams('purpose=rent&locality=shilaj')));
    expect(query.has('purpose')).toBe(false);
    expect(query.get('locality')).toBe('shilaj');
  });

  it('omits empty filters, defaults invalid sort and normalizes invalid pages', () => {
    const query = new URLSearchParams(listingApiQuery('all', new URLSearchParams('q=&type=%20&sort=invalid&page=0')));
    expect(query.get('q')).toBeNull();
    expect(query.get('type')).toBeNull();
    expect(query.get('sort')).toBe('newest');
    expect(query.get('page')).toBe('1');
  });

  it('uses fixed filters and ignores invalid page numbers on area pages', () => {
    const query = new URLSearchParams(listingApiQuery('sale', new URLSearchParams('locality=gota&page=abc'), { locality: 'shilaj' }));
    expect(query.get('locality')).toBe('shilaj');
    expect(query.get('page')).toBe('1');
  });

  it('takes the first repeated URL parameter and returns null for absent values', () => {
    expect(searchParamsSource({ type: ['villa', 'plot'] }).get('type')).toBe('villa');
    expect(searchParamsSource({}).get('type')).toBeNull();
  });
});
