'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Camera, ChevronLeft, ChevronRight, FileCheck2, Megaphone, Sparkles, Upload } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Section } from '@/components/shared/section';
import { DataState, EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, humanize } from '@/lib/format';
import type { ManagedProperty, Paginated } from '@/lib/types';
import { normalizePaginatedResponse } from '@/lib/pagination';

type Service = { id: number; key: string; name: string; service_type: string; description: string | null; inclusions: string[] | null; price: string | null; pricing_unit: string; duration_days: number | null; cta_destination: string };
type Asset = { id: number; asset_type: string; review_status: string; review_note: string | null; created_at: string; url?: string };
type OwnerOrder = { id: number; reference_code: string; service_type: string; service_name: string; amount: string; payment_status: string; status: string; is_expired: boolean; duration_days: number | null; starts_at: string | null; ends_at: string | null; property: { id: number; title: string; slug: string; public_address: string }; assets: Asset[]; events: { id: number; action: string; from_status: string | null; to_status: string | null; remarks: string | null; created_at: string }[]; payments: { id: number; entry_type: string; amount: string; method: string | null; reference: string | null; recorded_at: string }[] };
type Rows<T> = { data: T[] };

const icons: Record<string, typeof Sparkles> = { featured: BadgeCheck, media: Camera, verification: FileCheck2, priority_marketing: Megaphone };

function OwnerServices() {
  const catalog = useApi<Rows<Service>>('/owner/premium-services');
  const [ordersPage, setOrdersPage] = useState(1);
  const orders = useApi<unknown>(`/owner/premium-service-orders?page=${ordersPage}`);
  const orderResult = orders.data === null ? null : normalizePaginatedResponse<OwnerOrder>(orders.data, 20);
  const properties = useApi<Paginated<ManagedProperty>>('/owner/properties?per_page=50');
  const [selectedServiceType, setSelectedServiceType] = useState('');
  const [propertyByService, setPropertyByService] = useState<Record<number, string>>({});
  const [daysByService, setDaysByService] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const requestedType = new URLSearchParams(window.location.search).get('service_type') ?? '';
    if (['featured', 'media', 'verification', 'priority_marketing'].includes(requestedType)) setSelectedServiceType(requestedType);
  }, []);

  async function requestService(service: Service) {
    const propertyId = propertyByService[service.id];
    if (!propertyId) { setError('Choose one of your listings first.'); return; }
    setBusy(service.id); setError(null);
    try {
      await api.post('/owner/premium-service-orders', { premium_service_id: service.id, property_id: Number(propertyId), duration_days: service.pricing_unit === 'day' ? (daysByService[service.id] || service.duration_days || 1) : undefined });
      await orders.reload();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  async function uploadAsset(order: OwnerOrder, file: File, assetType: string) {
    const form = new FormData(); form.append('file', file); form.append('asset_type', assetType);
    setBusy(order.id); setError(null);
    try { await api.post(`/owner/premium-service-orders/${order.id}/assets`, form); await orders.reload(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  return <>
    <PageHeader title="Owner Services" description="Optional promotion and coordination services for your listings. Requests are reviewed by our team; a request does not mean payment has been received or the service is active." />
    {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <DataState loading={catalog.loading || properties.loading} error={catalog.error || properties.error} data={catalog.data && properties.data} onRetry={() => { catalog.reload(); properties.reload(); }}>
      {() => catalog.data?.data.length ? <>
        {selectedServiceType && <div className="mb-4 flex items-center justify-between rounded-lg bg-primary/5 px-4 py-3 text-sm"><span>Showing {humanize(selectedServiceType)} services</span><button type="button" onClick={() => setSelectedServiceType('')} className="font-semibold text-primary underline">Show all services</button></div>}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{catalog.data.data.filter((service) => !selectedServiceType || service.service_type === selectedServiceType).map((service) => {
        const Icon = icons[service.service_type] ?? Sparkles;
        return <Section key={service.id} className="flex flex-col" title={<span className="flex items-center gap-2"><Icon className="h-5 w-5 text-accent" />{service.name}</span>}>
          <p className="min-h-12 text-sm leading-relaxed text-muted-foreground">{service.description}</p>
          <p className="mt-3 font-serif text-2xl font-semibold text-primary">{service.price ? <>{formatMoney(service.price)}<span className="font-sans text-sm font-normal text-muted-foreground">{service.pricing_unit === 'day' ? ' / day' : ' / service'}</span></> : <span className="text-lg">Contact us for pricing</span>}</p>
          {!!service.inclusions?.length && <ul className="mt-4 space-y-2 text-sm">{service.inclusions.map((item) => <li key={item} className="flex gap-2"><span className="text-accent">✓</span>{item}</li>)}</ul>}
          <div className="mt-auto space-y-3 pt-5">
            {service.price ? <>
              <select aria-label={`Choose listing for ${service.name}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={propertyByService[service.id] ?? ''} onChange={(e) => setPropertyByService((old) => ({ ...old, [service.id]: e.target.value }))}>
                <option value="">Choose your listing</option>{properties.data?.data.map((property) => <option key={property.id} value={property.id}>{property.title} · {property.locality?.name ?? property.public_address}</option>)}
              </select>
              {service.pricing_unit === 'day' && <div className="space-y-1.5">
                <label htmlFor={`service-days-${service.id}`} className="text-xs font-semibold text-foreground">{service.service_type === 'featured' ? 'Featured Duration (Days)' : 'Service Duration (Days)'}</label>
                <Input id={`service-days-${service.id}`} type="number" min={1} max={365} inputMode="numeric" value={daysByService[service.id] ?? service.duration_days ?? 7} onChange={(e) => setDaysByService((old) => ({ ...old, [service.id]: Math.max(1, Math.min(365, Number(e.target.value) || 1)) }))} />
                <p className="text-xs leading-relaxed text-muted-foreground">{service.service_type === 'featured' ? 'Choose how many days you want your property to be featured on AAPNU HOMES.' : 'Choose the number of service days requested.'}</p>
                {service.price && <p className="rounded-md bg-accent/10 px-3 py-2 text-xs font-semibold text-primary">Estimated total: {formatMoney(Number(service.price) * (daysByService[service.id] ?? service.duration_days ?? 7))}<span className="ml-1 font-normal text-muted-foreground">Final pricing and availability confirmed by our team.</span></p>}
              </div>}
              <Button className="w-full" disabled={busy === service.id || !properties.data?.data.length} onClick={() => requestService(service)}>{busy === service.id ? 'Submitting…' : 'Request service'}</Button>
            </> : <Button asChild variant="outline" className="w-full"><Link href={service.cta_destination || '/contact'}>Contact for pricing</Link></Button>}
          </div>
        </Section>;
      })}</div></> : <EmptyState title="No services are available yet" description="Our team is preparing the owner service catalog. Please check again later." />}
    </DataState>

    <Section className="mt-8" title="Your service requests">
      <DataState loading={orders.loading} error={orders.error} data={orderResult} onRetry={orders.reload}>
        {(result) => result.data.length ? <div className="space-y-4">{result.data.map((order) => <div key={order.id} className="rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{order.service_name} <span className="font-normal text-muted-foreground">· {order.property.title}</span></p><p className="mt-1 text-xs text-muted-foreground">{order.reference_code} · {formatMoney(order.amount)}{order.duration_days ? ` · ${order.service_type === 'featured' ? 'Featured Duration' : 'Service Duration'}: ${order.duration_days} days` : ''}</p></div><div className="text-right text-sm"><p className="font-medium">{order.is_expired ? 'Expired' : humanize(order.status)}</p><p className="text-xs text-muted-foreground">Payment: {humanize(order.payment_status)}</p></div></div>
          {['featured', 'priority_marketing'].includes(order.service_type) && order.starts_at && order.ends_at && <p className="mt-2 text-xs text-muted-foreground">Promotion period: {new Date(order.starts_at).toLocaleDateString()} – {new Date(order.ends_at).toLocaleDateString()}</p>}
          {order.service_type === 'media' && order.payment_status === 'paid' && ['in_progress', 'review', 'revision_requested'].includes(order.status) && <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium text-primary"><Upload className="h-4 w-4" /> Add photo/video<input className="sr-only" type="file" accept="image/*,video/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadAsset(order, file, file.type.startsWith('video/') ? 'video' : 'photo'); e.currentTarget.value = ''; }} /></label>}
          {order.service_type === 'verification' && <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-medium text-primary"><Upload className="h-4 w-4" /> Upload coordination documents<input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadAsset(order, file, 'verification_document'); e.currentTarget.value = ''; }} /></label>}
          {order.assets?.length > 0 && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{order.assets.map((asset) => <li key={asset.id}>{humanize(asset.asset_type)} · {humanize(asset.review_status)}{asset.review_note ? ` — ${asset.review_note}` : ''} · <a className="text-primary underline" href={`/api/v1/owner/premium-service-assets/${asset.id}/download`}>Download</a>{asset.url && <> · <a className="text-primary underline" href={asset.url} target="_blank" rel="noreferrer">View</a></>}</li>)}</ul>}
          {!!order.payments?.length && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{order.payments.map((payment) => <li key={payment.id}>{humanize(payment.entry_type)} · {formatMoney(payment.amount)} · {new Date(payment.recorded_at).toLocaleDateString()}{payment.reference ? ` · Ref ${payment.reference}` : ''}</li>)}</ul>}
          {!!order.events?.length && <details className="mt-3 text-xs"><summary className="cursor-pointer font-medium text-primary">Request history ({order.events.length})</summary><ul className="mt-2 space-y-1 text-muted-foreground">{order.events.map((event) => <li key={event.id}>{new Date(event.created_at).toLocaleString()} · {humanize(event.action)}{event.to_status ? ` · ${humanize(event.to_status)}` : ''}{event.remarks ? ` — ${event.remarks}` : ''}</li>)}</ul></details>}
          {order.service_type === 'verification' && <p className="mt-3 text-xs text-muted-foreground">This service coordinates document review only; it is not legal certification or a government verification.</p>}
        </div>)}{result.meta.total > result.meta.per_page && result.meta.last_page > 1 && <div className="flex flex-wrap items-center justify-between gap-3 pt-2"><Button size="sm" variant="outline" disabled={result.meta.current_page <= 1} onClick={() => setOrdersPage((page) => Math.max(1, page - 1))}><ChevronLeft className="mr-1 h-4 w-4" /> Previous</Button><span className="text-xs text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span><Button size="sm" variant="outline" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => setOrdersPage((page) => Math.min(result.meta.last_page, page + 1))}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button></div>}</div> : <EmptyState title="No requests yet" description="Choose a service above to get started." />}
      </DataState>
    </Section>
  </>;
}

export default function OwnerServicesPage() { return <OwnerServices />; }
