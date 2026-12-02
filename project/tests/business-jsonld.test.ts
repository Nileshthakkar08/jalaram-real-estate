import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUSINESS, businessJsonLd, publicSiteUrl } from '@/lib/business';

afterEach(() => { vi.unstubAllEnvs(); });

describe('businessJsonLd', () => {
  it('names the founder and leaves out contact details that are not set', () => {
    const data = businessJsonLd({}, BUSINESS.websiteUrl);
    expect(data['@type']).toBe('RealEstateAgent');
    expect(data.name).toBe('AAPNU HOMES');
    expect(data.slogan).toBe('Your Property. Your Place.');
    expect(data.url).toBe('https://aapnuhomes.com/');
    expect(data.founder.name).toBe('Nilesh Thakkar');
    expect(data).not.toHaveProperty('telephone');
    expect(data).not.toHaveProperty('address');
  });

  it('includes contact details from admin settings', () => {
    const data = businessJsonLd({ business_phone: '+91 98250 00000', business_address: 'Vastral, Ahmedabad' }, BUSINESS.websiteUrl);
    expect(data).toMatchObject({ telephone: '+91 98250 00000', address: { streetAddress: 'Vastral, Ahmedabad', addressCountry: 'IN' } });
  });
});

describe('publicSiteUrl', () => {
  it('uses the AAPNU HOMES website as the canonical default', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(publicSiteUrl()).toBe('https://aapnuhomes.com');
  });

  it('respects the configured canonical origin and removes trailing slashes', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://preview.example/');
    expect(publicSiteUrl()).toBe('https://preview.example');
  });
});
