'use client';

import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Send, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { PROPERTY_TYPES } from '@/lib/format';
import { SearchableSelect } from '@/components/shared/searchable-select';
import type { LocalityLike } from '@/lib/home-quest/zones';

type Purpose = 'sale' | 'rent';
type Errors = Partial<Record<string, string>>;

const NO_BHK = new Set(['plot', 'commercial']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Sell my property" from the welcome card: a short form, no account needed. It sends the
 * details to the team as a seller lead (POST /seller-leads); the team calls back, verifies the
 * property and lists it. Nothing is published from this form.
 */
export function SellQuickForm({ localities, onClose }: { localities: readonly LocalityLike[]; onClose: () => void }) {
  const uid = useId();
  const id = (field: string) => `${uid}-${field}`;
  const options = localities
    .filter((l): l is LocalityLike & { id: number } => typeof l.id === 'number')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((l) => ({ value: String(l.id), label: l.name }));

  const [purpose, setPurpose] = useState<Purpose>('sale');
  const [locality, setLocality] = useState('');
  const [type, setType] = useState('');
  const [bhk, setBhk] = useState('');
  const [area, setArea] = useState('');
  const [price, setPrice] = useState('');
  const [details, setDetails] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string; message: string } | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found: Errors = {};
    if (!locality) found.preferred_locality_id = 'Choose the area your property is in.';
    if (!type) found.property_type = 'Choose the property type.';
    if (name.trim().length < 2) found.name = 'Enter your name.';
    if (phone.replace(/\D/g, '').length < 10) found.phone = 'Enter a valid phone number with at least 10 digits.';
    if (!EMAIL.test(email.trim())) found.email = email.trim() ? 'Enter a valid email address.' : 'Enter your email address.';
    if (!consent) found.consent_contact = 'Please agree to be contacted about your property.';
    setErrors(found);
    setFailure('');
    if (Object.keys(found).length) return;

    const website = new FormData(event.currentTarget).get('website') || '';
    setBusy(true);
    try {
      const res = await api.post<{ data: { reference: string }; message: string }>('/seller-leads', {
        listing_purpose: purpose,
        preferred_locality_id: Number(locality),
        property_type: type,
        preferred_bhk: bhk && !NO_BHK.has(type) ? Number(bhk) : null,
        area_sqft: area ? Number(area) : null,
        expected_price: price ? Number(price) : null,
        details: details.trim() || null,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        consent_contact: true,
        source_page: typeof window !== 'undefined' ? window.location.pathname : '/',
        website,
      });
      setDone({ reference: res.data.reference, message: res.message });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v[0]])));
      } else {
        setFailure(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  /** Clear a field's error as soon as the visitor changes it. */
  const fix = <T,>(key: string, set: (value: T) => void) => (value: T) => {
    set(value);
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const fieldError = (key: string) =>
    errors[key] ? <span className="hq-sell-error" id={id(`${key}-error`)}>{errors[key]}</span> : null;
  const describedBy = (key: string) => (errors[key] ? id(`${key}-error`) : undefined);

  if (done) {
    return (
      <aside className="hq-zone-card hq-sell-card" aria-labelledby={id('title')} aria-live="polite">
        <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close">
          <X aria-hidden="true" />
        </button>
        <CheckCircle2 className="hq-sell-done-icon" aria-hidden="true" />
        <h3 id={id('title')}>Details received</h3>
        <p className="hq-sell-lead">{done.message}</p>
        <p className="hq-sell-ref">Reference: <strong>{done.reference}</strong></p>
        <div className="hq-zone-actions">
          <button type="button" className="hq-btn hq-btn-primary" onClick={onClose}>Back to the city</button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="hq-zone-card hq-sell-card" aria-labelledby={id('title')}>
      <button type="button" className="hq-zone-close" onClick={onClose} aria-label="Close">
        <X aria-hidden="true" />
      </button>
      <p className="hq-eyebrow">No account needed</p>
      <h3 id={id('title')}>Tell us about your property</h3>
      <p className="hq-sell-lead">Our team will call you, verify the details and list it for you.</p>

      <form className="hq-sell-form" onSubmit={submit} noValidate>
        {/* Honeypot: hidden from people, filled in by bots. */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor={id('website')}>Website</label>
          <input id={id('website')} name="website" tabIndex={-1} autoComplete="off" />
        </div>

        <div className="hq-sell-purpose" role="radiogroup" aria-label="I want to">
          {(['sale', 'rent'] as Purpose[]).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={purpose === p} onClick={() => setPurpose(p)}>
              {p === 'sale' ? 'Sell' : 'Rent out'}
            </button>
          ))}
        </div>

        <div className="hq-sell-field">
          <label htmlFor={id('locality')}>Area / locality *</label>
          <SearchableSelect
            id={id('locality')}
            value={locality}
            onValueChange={fix('preferred_locality_id', setLocality)}
            options={options}
            placeholder="Select your area"
            clearLabel="No area selected"
            searchPlaceholder="Search Ahmedabad localities…"
            emptyMessage="No locality matches that search."
            ariaLabel="Area / locality"
            className="hq-locality-select"
          />
          {fieldError('preferred_locality_id')}
        </div>

        <div className="hq-sell-row">
          <div className="hq-sell-field">
            <label htmlFor={id('type')}>Property type *</label>
            <select id={id('type')} value={type} onChange={(e) => fix('property_type', setType)(e.target.value)} aria-invalid={Boolean(errors.property_type)} aria-describedby={describedBy('property_type')}>
              <option value="">Select type</option>
              {PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            {fieldError('property_type')}
          </div>
          {!NO_BHK.has(type) && (
            <div className="hq-sell-field">
              <label htmlFor={id('bhk')}>Bedrooms</label>
              <select id={id('bhk')} value={bhk} onChange={(e) => setBhk(e.target.value)}>
                <option value="">Select</option>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} BHK</option>)}
                <option value="5">5+ BHK</option>
              </select>
            </div>
          )}
        </div>

        <div className="hq-sell-row">
          <div className="hq-sell-field">
            <label htmlFor={id('area')}>Area (sq ft)</label>
            <input id={id('area')} type="number" inputMode="numeric" min={50} value={area} onChange={(e) => fix('area_sqft', setArea)(e.target.value)} placeholder="e.g. 1200" aria-describedby={describedBy('area_sqft')} />
            {fieldError('area_sqft')}
          </div>
          <div className="hq-sell-field">
            <label htmlFor={id('price')}>{purpose === 'rent' ? 'Expected rent (₹/month)' : 'Expected price (₹)'}</label>
            <input id={id('price')} type="number" inputMode="numeric" min={1000} value={price} onChange={(e) => fix('expected_price', setPrice)(e.target.value)} placeholder={purpose === 'rent' ? 'e.g. 25000' : 'e.g. 7500000'} aria-describedby={describedBy('expected_price')} />
            {fieldError('expected_price')}
          </div>
        </div>

        <div className="hq-sell-field">
          <label htmlFor={id('details')}>Anything else? (optional)</label>
          <textarea id={id('details')} rows={2} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Floor, furnishing, parking, when it is available…" />
          {fieldError('details')}
        </div>

        <p className="hq-sell-section">Your contact details</p>
        <div className="hq-sell-field">
          <label htmlFor={id('name')}>Contact name *</label>
          <input id={id('name')} autoComplete="name" value={name} onChange={(e) => fix('name', setName)(e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy('name')} />
          {fieldError('name')}
        </div>
        <div className="hq-sell-row">
          <div className="hq-sell-field">
            <label htmlFor={id('phone')}>Phone number *</label>
            <input id={id('phone')} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => fix('phone', setPhone)(e.target.value)} placeholder="98XXXXXXXX" aria-invalid={Boolean(errors.phone)} aria-describedby={describedBy('phone')} />
            {fieldError('phone')}
          </div>
          <div className="hq-sell-field">
            <label htmlFor={id('email')}>Email *</label>
            <input id={id('email')} type="email" autoComplete="email" value={email} onChange={(e) => fix('email', setEmail)(e.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={describedBy('email')} />
            {fieldError('email')}
          </div>
        </div>

        <label className="hq-sell-consent" htmlFor={id('consent')}>
          <input id={id('consent')} type="checkbox" checked={consent} onChange={(e) => fix('consent_contact', setConsent)(e.target.checked)} aria-describedby={describedBy('consent_contact')} />
          <span>AAPNU HOMES may call, WhatsApp or email me about listing this property.</span>
        </label>
        {fieldError('consent_contact')}

        {failure && <p className="hq-sell-error" role="alert">{failure}</p>}

        <button type="submit" className="hq-btn hq-btn-primary hq-sell-submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
          {busy ? 'Sending…' : 'Send property details'}
        </button>
        <p className="hq-sell-alt">
          Prefer to manage the listing yourself? <Link href="/sell-property" onClick={onClose}>Create an owner account</Link>
        </p>
      </form>
    </aside>
  );
}
