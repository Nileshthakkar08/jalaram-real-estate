'use client';

import { useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Download, Upload } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Section } from '@/components/shared/section';
import { DataState, EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { humanize } from '@/lib/format';
import { normalizePaginatedResponse } from '@/lib/pagination';

type Asset = { id: number; asset_type: string; review_status: string; review_note: string | null };
type Order = { id: number; reference_code: string; service_type: string; service_name: string; duration_days: number | null; payment_status: string; status: string; owner: { id: number; name: string }; property: { id: number; title: string; public_address: string }; assets: Asset[]; events: { id: number; action: string; remarks: string | null; created_at: string }[] };

export default function TeamPremiumServicesPage() {
  const [page, setPage] = useState(1);
  const assigned = useApi<unknown>(`/team/premium-service-orders?page=${page}`);
  const assignedPage = assigned.data === null ? null : normalizePaginatedResponse<Order>(assigned.data, 30);
  const [status, setStatus] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function update(order: Order) {
    setBusy(order.id); setActionError(null);
    try { await api.patch(`/team/premium-service-orders/${order.id}`, { status: status[order.id] ?? order.status }); await assigned.reload(); }
    catch (e) { setActionError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  async function upload(order: Order, file: File) {
    const form = new FormData(); form.append('file', file);
    form.append('asset_type', order.service_type === 'verification' ? 'verification_document' : file.type.startsWith('video/') ? 'video' : 'photo');
    setBusy(order.id); setActionError(null);
    try { await api.post(`/team/premium-service-orders/${order.id}/assets`, form); await assigned.reload(); }
    catch (e) { setActionError(errorMessage(e)); }
    finally { setBusy(null); }
  }

  return <>
    <PageHeader title="Assigned owner services" description="Work assigned to you by an administrator. Private verification documents stay in authenticated storage." />
    {actionError && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{actionError}</p>}
    <DataState loading={assigned.loading} error={assigned.error} data={assignedPage} onRetry={assigned.reload}>
      {(result) => result.data.length ? <div className="space-y-4">{result.data.map((order) => <Section key={order.id} title={order.service_name}>
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span>{order.property.title} · Owner {order.owner.name}</span><span className="font-medium text-primary">{humanize(order.status)} · {humanize(order.payment_status)}</span></div>
        <p className="mt-1 text-xs text-muted-foreground">{order.reference_code} · {order.property.public_address}{order.duration_days ? ` · ${order.service_type === 'featured' ? 'Featured Duration' : 'Service Duration'}: ${order.duration_days} days` : ''}</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-xs text-muted-foreground">Work status<select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status[order.id] ?? order.status} onChange={(e) => setStatus((old) => ({ ...old, [order.id]: e.target.value }))}>{['in_progress', 'review', 'completed'].map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</select></label>
          <Button size="sm" variant="outline" disabled={busy === order.id} onClick={() => void update(order)}>Save status</Button>
          {order.payment_status === 'paid' && ['in_progress', 'review'].includes(order.status) && order.service_type === 'media' && <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-primary"><Camera className="h-4 w-4" /><Upload className="h-4 w-4" /> Upload deliverable<input className="sr-only" type="file" accept="image/*,video/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(order, file); e.currentTarget.value = ''; }} /></label>}
          {order.service_type === 'verification' && <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-primary"><Upload className="h-4 w-4" /> Upload coordination note/document<input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(order, file); e.currentTarget.value = ''; }} /></label>}
        </div>
        {!!order.assets.length && <ul className="mt-4 space-y-2 border-t border-border pt-3">{order.assets.map((asset) => <li key={asset.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{humanize(asset.asset_type)} · {humanize(asset.review_status)}{asset.review_note ? ` — ${asset.review_note}` : ''}</span>{asset.asset_type === 'verification_document' && <a className="flex items-center gap-1 text-primary underline" href={`/api/v1/team/premium-service-assets/${asset.id}/download`} target="_blank" rel="noreferrer"><Download className="h-4 w-4" /> Download</a>}</li>)}</ul>}
        {order.service_type === 'verification' && <p className="mt-3 text-xs text-muted-foreground">Coordinate records only; do not represent this service as legal or government certification.</p>}
      </Section>)}{result.meta.total > result.meta.per_page && result.meta.last_page > 1 && <div className="flex items-center justify-between"><Button size="sm" variant="outline" disabled={result.meta.current_page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft className="mr-1 h-4 w-4" /> Previous</Button><span className="text-xs text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span><Button size="sm" variant="outline" disabled={result.meta.current_page >= result.meta.last_page} onClick={() => setPage((current) => Math.min(result.meta.last_page, current + 1))}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button></div>}</div> : <EmptyState title="No services assigned" description="An administrator will assign owner-service requests here." />}
    </DataState>
  </>;
}
