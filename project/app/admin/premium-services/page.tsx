'use client';

import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ClipboardList, CreditCard, Plus, Save, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Section } from '@/components/shared/section';
import { DataState, EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, humanize } from '@/lib/format';
import { normalizePaginatedResponse } from '@/lib/pagination';

type Service = { id: number; key: string; name: string; service_type: string; description: string | null; inclusions: string[] | null; price: string | null; pricing_unit: string; duration_days: number | null; is_active: boolean; display_order: number; cta_destination: string };
type Asset = { id: number; asset_type: string; review_status: string; review_note: string | null; url?: string };
type Order = { id: number; reference_code: string; service_type: string; service_name: string; duration_days: number | null; amount: string; payment_status: string; status: string; is_expired: boolean; starts_at: string | null; ends_at: string | null; scheduled_at: string | null; admin_remarks: string | null; owner: { id: number; name: string; email: string }; property: { id: number; title: string; slug: string; public_address: string }; assignee: { id: number; name: string } | null; assets: Asset[]; payments: { id: number; entry_type: string; amount: string; method: string | null; reference: string | null; recorded_at: string }[]; events: { id: number; action: string; from_status: string | null; to_status: string | null; remarks: string | null; created_at: string }[] };
type List<T> = { data: T[] };
type Staff = { id: number; name: string; role: string };

const CTA_DESTINATIONS = [
  ['/dashboard/services?service_type=featured', 'Owner services · Featured promotion'],
  ['/dashboard/services?service_type=media', 'Owner services · Photography & video'],
  ['/dashboard/services?service_type=verification', 'Owner services · Verification'],
  ['/dashboard/services?service_type=priority_marketing', 'Owner services · Priority marketing'],
  ['/contact?service=featured', 'Contact form · Featured promotion'],
  ['/contact?service=media', 'Contact form · Photography & video'],
  ['/contact?service=verification', 'Contact form · Verification'],
  ['/contact?service=priority_marketing', 'Contact form · Priority marketing'],
] as const;

function AdminPremiumServices() {
  const services = useApi<List<Service>>('/admin/premium-services');
  const [ordersPage, setOrdersPage] = useState(1);
  const orders = useApi<unknown>(`/admin/premium-service-orders?page=${ordersPage}`);
  const orderPage = orders.data === null ? null : normalizePaginatedResponse<Order>(orders.data, 30);
  const staff = useApi<List<Staff>>('/team/members');
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveService(form: HTMLFormElement, service?: Service) {
    const fd = new FormData(form);
    const payload = {
      key: String(fd.get('key')), name: String(fd.get('name')), service_type: String(fd.get('service_type')),
      description: String(fd.get('description') || ''), inclusions: String(fd.get('inclusions') || '').split('\n').map((s) => s.trim()).filter(Boolean),
      price: fd.get('price') ? Number(fd.get('price')) : null, pricing_unit: String(fd.get('pricing_unit')), duration_days: fd.get('duration_days') ? Number(fd.get('duration_days')) : null,
      display_order: Number(fd.get('display_order') || 0), cta_destination: String(fd.get('cta_destination')),
      is_active: fd.get('is_active') === 'on',
    };
    setError(null);
    try {
      if (service) await api.put(`/admin/premium-services/${service.id}`, payload);
      else await api.post('/admin/premium-services', payload);
      await services.reload();
    } catch (e) { setError(errorMessage(e)); }
  }

  async function updateOrder(order: Order, patch: Record<string, unknown>) {
    setBusy(order.id); setError(null);
    try { await api.patch(`/admin/premium-service-orders/${order.id}`, patch); await orders.reload(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  async function recordPayment(order: Order, entryType: 'payment' | 'refund') {
    const amount = window.prompt(`${entryType === 'payment' ? 'Payment' : 'Refund'} amount (₹)`);
    if (!amount || Number(amount) <= 0) return;
    const reference = window.prompt('Receipt or transaction reference (optional)') || '';
    setBusy(order.id); setError(null);
    try {
      await api.post(`/admin/premium-service-orders/${order.id}/payments`, { entry_type: entryType, amount: Number(amount), method: 'manual', reference, idempotency_key: crypto.randomUUID() });
      await orders.reload();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  async function reviewAsset(asset: Asset, reviewStatus: string) {
    const reviewNote = reviewStatus === 'approved' ? '' : window.prompt('Add a note for the owner') || '';
    if (reviewStatus !== 'approved' && !reviewNote.trim()) return;
    try { await api.patch(`/admin/premium-service-assets/${asset.id}/review`, { review_status: reviewStatus, review_note: reviewNote }); await orders.reload(); }
    catch (e) { setError(errorMessage(e)); }
  }

  return <>
    <PageHeader title="Premium owner services" description="Configure the owner service catalog, review work, schedule teams and record manual payments. Premium service finances remain separate from brokerage." />
    {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <Section title={<span className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-accent" /> Service catalog</span>}>
      <DataState loading={services.loading} error={services.error} data={services.data} onRetry={services.reload}>
        {(result) => <>
          <div className="grid gap-4 lg:grid-cols-2">{result.data.map((service) => <form key={service.id} className="space-y-3 rounded-lg border border-border p-4" onSubmit={(e) => { e.preventDefault(); void saveService(e.currentTarget, service); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-muted-foreground">Key<Input required name="key" defaultValue={service.key} /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Name<Input required name="name" defaultValue={service.name} /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Service type<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" name="service_type" defaultValue={service.service_type}>{['featured', 'media', 'verification', 'priority_marketing'].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</select></label>
              <label className="space-y-1 text-xs text-muted-foreground">Price (₹, blank means contact for pricing)<Input name="price" type="number" min="0.01" step="0.01" defaultValue={service.price ?? ''} /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Pricing<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" name="pricing_unit" defaultValue={service.pricing_unit}><option value="flat">Flat fee</option><option value="day">Per day</option></select></label>
              <label className="space-y-1 text-xs text-muted-foreground">Default days (optional)<Input name="duration_days" type="number" min="1" max="365" defaultValue={service.duration_days ?? ''} /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Display order<Input required name="display_order" type="number" min="0" max="1000" defaultValue={service.display_order} /></label>
              <label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">CTA destination<select required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" name="cta_destination" defaultValue={service.cta_destination}>{CTA_DESTINATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            </div>
            <label className="block space-y-1 text-xs text-muted-foreground">Description<Textarea name="description" rows={2} defaultValue={service.description ?? ''} /></label>
            <label className="block space-y-1 text-xs text-muted-foreground">Inclusions (one per line)<Textarea name="inclusions" rows={3} defaultValue={service.inclusions?.join('\n') ?? ''} /></label>
            <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={service.is_active} /> Available to owners</label><Button type="submit" size="sm" variant="outline"><Save className="mr-2 h-4 w-4" /> Save</Button></div>
          </form>)}</div>
          <form className="mt-5 rounded-lg border border-dashed border-border p-4" onSubmit={(e) => { e.preventDefault(); void saveService(e.currentTarget); }}>
            <h3 className="mb-3 font-medium">Add service package</h3><div className="grid gap-3 sm:grid-cols-3">
              <Input required name="key" placeholder="Unique key e.g. featured-7-days" /> <Input required name="name" placeholder="Package name" />
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" name="service_type"><option value="featured">Featured promotion</option><option value="media">Photography & video</option><option value="verification">Verification coordination</option><option value="priority_marketing">Priority marketing</option></select>
              <Input name="price" type="number" min="0.01" step="0.01" placeholder="Price in ₹ (optional)" /><select className="h-10 rounded-md border border-input bg-background px-3 text-sm" name="pricing_unit"><option value="flat">Flat fee</option><option value="day">Per day</option></select><Input name="duration_days" type="number" min="1" max="365" placeholder="Default days" /><Input required name="display_order" type="number" min="0" max="1000" defaultValue={Math.max(0, ...result.data.map((service) => service.display_order)) + 1} placeholder="Display order" />
              <select required className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:col-span-2" name="cta_destination" defaultValue="/dashboard/services?service_type=featured">{CTA_DESTINATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </div><Textarea className="mt-3" name="description" placeholder="What this service includes" /><Textarea className="mt-3" name="inclusions" placeholder="Inclusions, one per line" /><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked /> Available to owners</label><Button className="mt-3" size="sm"><Plus className="mr-2 h-4 w-4" /> Add package</Button>
          </form>
        </>}
      </DataState>
    </Section>

    <Section className="mt-8" title={<span className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-accent" /> Requests & work queue</span>}>
      <DataState loading={orders.loading} error={orders.error} data={orderPage} onRetry={orders.reload}>
        {(result) => result.data.length ? <div className="space-y-4">{result.data.map((order) => <article key={order.id} className="rounded-lg border border-border p-4">
          <div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold">{order.service_name} · {order.property.title}</h3><p className="mt-1 text-xs text-muted-foreground">{order.reference_code} · {order.owner.name} · {order.owner.email} · {formatMoney(order.amount)} · Payment {humanize(order.payment_status)}{order.duration_days ? ` · ${order.service_type === 'featured' ? 'Featured Duration' : 'Service Duration'}: ${order.duration_days} days` : ''}</p></div><span className="h-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{order.is_expired ? 'Expired' : humanize(order.status)}</span></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs text-muted-foreground">Assigned team member<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={order.assignee?.id ?? ''} onChange={(e) => void updateOrder(order, { assigned_to: e.target.value ? Number(e.target.value) : null })}><option value="">Unassigned</option>{staff.data?.data.filter((member) => member.role === 'team_member').map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
            <label className="space-y-1 text-xs text-muted-foreground">Status<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue={order.status} onChange={(e) => void updateOrder(order, { status: e.target.value })}>{['under_review', 'approved', 'scheduled', 'in_progress', 'review', 'revision_requested', 'published', 'completed', 'rejected', 'cancelled'].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</select></label>
            <label className="space-y-1 text-xs text-muted-foreground">Schedule<Input type="datetime-local" defaultValue={order.scheduled_at?.slice(0, 16) ?? ''} onBlur={(e) => e.target.value && void updateOrder(order, { scheduled_at: new Date(e.target.value).toISOString() })} /></label>
            {['featured', 'priority_marketing'].includes(order.service_type) && <><label className="space-y-1 text-xs text-muted-foreground">Promotion starts<Input type="datetime-local" defaultValue={order.starts_at?.slice(0, 16) ?? ''} onBlur={(e) => e.target.value && void updateOrder(order, { starts_at: new Date(e.target.value).toISOString() })} /></label><label className="space-y-1 text-xs text-muted-foreground">Promotion ends<Input type="datetime-local" defaultValue={order.ends_at?.slice(0, 16) ?? ''} onBlur={(e) => e.target.value && void updateOrder(order, { ends_at: new Date(e.target.value).toISOString() })} /></label></>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy === order.id || order.payment_status === 'paid'} onClick={() => void recordPayment(order, 'payment')}><CreditCard className="mr-2 h-4 w-4" /> Record payment</Button>{['paid', 'partially_paid'].includes(order.payment_status) && <Button size="sm" variant="outline" disabled={busy === order.id} onClick={() => void recordPayment(order, 'refund')}>Record refund</Button>}<Button size="sm" variant="outline" onClick={() => { const note = window.prompt('Internal or owner-visible service note', order.admin_remarks ?? ''); if (note !== null) void updateOrder(order, { admin_remarks: note }); }}>Update note</Button></div>
          {!!order.admin_remarks && <p className="mt-2 text-sm text-muted-foreground">Team note: {order.admin_remarks}</p>}
          {!!order.payments.length && <details className="mt-3 text-xs"><summary className="cursor-pointer font-medium text-primary">Payment ledger ({order.payments.length})</summary><ul className="mt-2 space-y-1 text-muted-foreground">{order.payments.map((payment) => <li key={payment.id}>{humanize(payment.entry_type)} · {formatMoney(payment.amount)} · {payment.method ?? 'manual'} · {new Date(payment.recorded_at).toLocaleString()}{payment.reference ? ` · Ref ${payment.reference}` : ''}</li>)}</ul></details>}
          {!!order.events.length && <details className="mt-2 text-xs"><summary className="cursor-pointer font-medium text-primary">Order history ({order.events.length})</summary><ul className="mt-2 space-y-1 text-muted-foreground">{order.events.map((event) => <li key={event.id}>{new Date(event.created_at).toLocaleString()} · {humanize(event.action)}{event.to_status ? ` · ${humanize(event.to_status)}` : ''}{event.remarks ? ` — ${event.remarks}` : ''}</li>)}</ul></details>}
          {order.assets?.length > 0 && <div className="mt-4 space-y-2 border-t border-border pt-3"><p className="text-sm font-medium">Uploaded files</p>{order.assets.map((asset) => <div key={asset.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{humanize(asset.asset_type)} · {humanize(asset.review_status)}{asset.review_note ? ` — ${asset.review_note}` : ''}</span><div className="flex gap-2"><a className="text-primary underline" href={`/api/v1/admin/premium-service-assets/${asset.id}/download`} target="_blank" rel="noreferrer">Download</a>{asset.url && <a className="text-primary underline" href={asset.url} target="_blank" rel="noreferrer">Preview</a>}<Button size="sm" variant="outline" onClick={() => void reviewAsset(asset, 'approved')}><Check className="mr-1 h-3.5 w-3.5" /> Approve</Button><Button size="sm" variant="outline" onClick={() => void reviewAsset(asset, 'revision_requested')}>Request revision</Button><Button size="sm" variant="destructive" onClick={() => void reviewAsset(asset, 'rejected')}>Reject</Button></div></div>)}</div>}
          {order.service_type === 'verification' && <p className="mt-3 text-xs text-muted-foreground">Coordination workflow only; this does not certify legal ownership or government records.</p>}
        </article>)}{result.meta.total > result.meta.per_page && result.meta.last_page > 1 && <div className="flex flex-wrap items-center justify-between gap-3 pt-2"><Button size="sm" variant="outline" disabled={result.meta.current_page <= 1} onClick={() => setOrdersPage((page) => Math.max(1, page - 1))}><ChevronLeft className="mr-1 h-4 w-4" /> Previous</Button><span className="text-xs text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span><Button size="sm" variant="outline" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => setOrdersPage((page) => Math.min(result.meta.last_page, page + 1))}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button></div>}</div> : <EmptyState title="No service requests" description="Owner requests will appear here." />}
      </DataState>
    </Section>
  </>;
}

export default function PremiumServicesAdminPage() { return <AdminPremiumServices />; }
