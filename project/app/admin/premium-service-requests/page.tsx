'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Phone, Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Section } from '@/components/shared/section';
import { DataState, EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, humanize } from '@/lib/format';

type Activity = { id: number; activity_type: string; description: string; old_status: string | null; new_status: string | null; created_at: string; performed_by: { id: number; name: string } | null };
type Payment = { id: number; amount: string; payment_method: string; transaction_reference: string | null; receipt_number: string | null; payment_date: string; receipt_file_path: string | null; notes: string | null; recorded_by: { id: number; name: string } | null };
type ServiceRequest = { id: number; request_number: string; service_type_snapshot: string; service_name_snapshot: string; service_description_snapshot: string | null; pricing_unit: string | null; customer_name: string; customer_phone: string; property_location: string; customer_message: string; quoted_price: string | null; final_amount: string | null; status: string; assigned_to: number | null; assignee: { id: number; name: string } | null; next_follow_up_at: string | null; admin_notes: string | null; created_at: string; activities?: Activity[]; payments?: Payment[] };
type Page<T> = { data: T[]; current_page: number; last_page: number; total: number };
type Staff = { id: number; name: string; role: string };

const statuses = ['new_enquiry', 'contacted', 'follow_up_required', 'quotation_sent', 'confirmed', 'in_progress', 'completed', 'cancelled'];

function PremiumServiceRequestsPage() {
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [status, setStatus] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ServiceRequest | null>(null);
  const query = new URLSearchParams({ page: String(page) });
  if (search) query.set('search', search);
  if (serviceType) query.set('service_type', serviceType);
  if (status) query.set('status', status);
  if (assignedTo) query.set('assigned_to', assignedTo === 'unassigned' ? '' : assignedTo);
  if (dateFrom) query.set('date_from', dateFrom);
  if (dateTo) query.set('date_to', dateTo);

  const requests = useApi<Page<ServiceRequest>>(`/admin/premium-service-requests?${query.toString()}`);
  const staff = useApi<{ data: Staff[] }>('/team/members');
  const detail = useApi<{ data: ServiceRequest }>(selected ? `/admin/premium-service-requests/${selected.id}` : null);
  const serviceRequest = detail.data?.data;

  async function refresh(): Promise<void> {
    await Promise.all([requests.reload(), detail.reload()]);
  }

  async function updateStatus(request: ServiceRequest, nextStatus: string): Promise<void> {
    setError(null);
    try {
      await api.patch(`/admin/premium-service-requests/${request.id}/status`, { status: nextStatus });
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function assign(request: ServiceRequest, assignedTo: string): Promise<void> {
    setError(null);
    try {
      await api.patch(`/admin/premium-service-requests/${request.id}/assign`, { assigned_to: assignedTo ? Number(assignedTo) : null });
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!serviceRequest) return;
    const data = new FormData(event.currentTarget);
    setError(null);
    try {
      await api.patch(`/admin/premium-service-requests/${serviceRequest.id}/details`, {
        quoted_price: data.get('quoted_price') ? Number(data.get('quoted_price')) : null,
        final_amount: data.get('final_amount') ? Number(data.get('final_amount')) : null,
        next_follow_up_at: data.get('next_follow_up_at') ? new Date(String(data.get('next_follow_up_at'))).toISOString() : null,
        admin_notes: String(data.get('admin_notes') ?? ''),
      });
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function addActivity(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!serviceRequest) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(null);
    try {
      await api.post(`/admin/premium-service-requests/${serviceRequest.id}/activities`, {
        activity_type: data.get('activity_type'),
        description: data.get('description'),
      });
      form.reset();
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!serviceRequest) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set('notes', String(data.get('payment_notes') ?? ''));
    data.delete('payment_notes');
    setError(null);
    try {
      await api.post(`/admin/premium-service-requests/${serviceRequest.id}/payments`, data);
      form.reset();
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  const received = serviceRequest?.payments?.reduce((sum, payment) => sum + Number(payment.amount), 0) ?? 0;
  const agreedAmount = Number(serviceRequest?.final_amount ?? serviceRequest?.quoted_price ?? 0);

  return <>
    <PageHeader title="Service Enquiries" description="Review owner-service requests, contact customers, track follow-ups, send quotations and record offline payments." actions={<a href="/admin/premium-services" className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Service catalogue <ArrowRight className="h-4 w-4" /></a>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <Section title="Enquiry inbox">
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(draftSearch.trim()); }}>
          <Input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} placeholder="Search reference, name or phone" aria-label="Search service enquiries" />
          <Button type="submit" variant="outline" aria-label="Search"><Search className="h-4 w-4" /></Button>
        </form>
        <select aria-label="Filter by service" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={serviceType} onChange={(event) => { setPage(1); setServiceType(event.target.value); }}>
          <option value="">All services</option>
          {['featured', 'media', 'verification', 'priority_marketing'].map((type) => <option key={type} value={type}>{humanize(type)}</option>)}
        </select>
        <select aria-label="Filter by status" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{humanize(value)}</option>)}
        </select>
        <select aria-label="Filter by team member" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={assignedTo} onChange={(event) => { setPage(1); setAssignedTo(event.target.value); }}>
          <option value="">All assignments</option><option value="unassigned">Unassigned</option>
          {staff.data?.data.filter((member) => member.role === 'team_member').map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
        </select>
        <Input aria-label="From date" type="date" value={dateFrom} onChange={(event) => { setPage(1); setDateFrom(event.target.value); }} />
        <Input aria-label="To date" type="date" min={dateFrom || undefined} value={dateTo} onChange={(event) => { setPage(1); setDateTo(event.target.value); }} />
      </div>
      <DataState loading={requests.loading} error={requests.error} data={requests.data} onRetry={requests.reload}>
        {(result) => result.data.length ? <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead><tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-3">Request</th><th className="px-3 py-3">Customer</th><th className="px-3 py-3">Service</th><th className="px-3 py-3">Property / locality</th><th className="px-3 py-3">Assigned to</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Action</th></tr></thead>
              <tbody>{result.data.map((item) => <tr key={item.id} className="border-b border-border/70 align-top last:border-0">
                <td className="px-3 py-4"><span className="font-semibold">{item.request_number}</span><span className="mt-1 block text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</span></td>
                <td className="px-3 py-4"><span className="font-medium">{item.customer_name}</span><a className="mt-1 flex items-center gap-1 text-xs text-primary hover:underline" href={`tel:${item.customer_phone}`}><Phone className="h-3 w-3" />{item.customer_phone}</a></td>
                <td className="px-3 py-4">{item.service_name_snapshot}</td><td className="px-3 py-4">{item.property_location}</td>
                <td className="px-3 py-4">{item.assignee?.name ?? <span className="text-muted-foreground">Unassigned</span>}</td>
                <td className="px-3 py-4"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{humanize(item.status)}</span></td>
                <td className="px-3 py-4"><Button size="sm" variant="outline" onClick={() => setSelected(item)}>Open request</Button></td>
              </tr>)}</tbody>
            </table>
          </div>
          {result.last_page > 1 && <div className="mt-4 flex items-center justify-between"><Button size="sm" variant="outline" disabled={result.current_page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft className="mr-1 h-4 w-4" /> Previous</Button><span className="text-xs text-muted-foreground">Page {result.current_page} of {result.last_page} · {result.total} requests</span><Button size="sm" variant="outline" disabled={result.current_page >= result.last_page} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button></div>}
        </> : <EmptyState title="No service enquiries" description="New owner-service enquiries will appear here." />}
      </DataState>
    </Section>

    <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) { setSelected(null); setError(null); } }}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto">
        {serviceRequest && <>
          <DialogHeader><DialogTitle>{serviceRequest.request_number}</DialogTitle><DialogDescription>{serviceRequest.service_name_snapshot} · received {new Date(serviceRequest.created_at).toLocaleString()}</DialogDescription></DialogHeader>
          {error && <p role="alert" className="rounded border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <section className="rounded-lg border border-border p-4"><h3 className="font-semibold">Customer & service</h3><dl className="mt-3 space-y-2 text-sm"><div><dt className="text-xs text-muted-foreground">Customer</dt><dd>{serviceRequest.customer_name} · <a className="text-primary underline" href={`tel:${serviceRequest.customer_phone}`}>{serviceRequest.customer_phone}</a></dd></div><div><dt className="text-xs text-muted-foreground">Property / locality</dt><dd>{serviceRequest.property_location}</dd></div><div><dt className="text-xs text-muted-foreground">Original service description</dt><dd>{serviceRequest.service_description_snapshot || 'No description supplied.'}</dd></div><div><dt className="text-xs text-muted-foreground">Customer message</dt><dd className="whitespace-pre-wrap">{serviceRequest.customer_message}</dd></div></dl></section>
              <section className="rounded-lg border border-border p-4"><h3 className="font-semibold">Workflow</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-muted-foreground">Status<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" value={serviceRequest.status} onChange={(event) => void updateStatus(serviceRequest, event.target.value)}>{statuses.map((value) => <option key={value} value={value}>{humanize(value)}</option>)}</select></label><label className="space-y-1 text-xs text-muted-foreground">Assigned team member<select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" value={serviceRequest.assigned_to ?? ''} onChange={(event) => void assign(serviceRequest, event.target.value)}><option value="">Unassigned</option>{staff.data?.data.filter((member) => member.role === 'team_member').map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label></div></section>
              <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={(event) => void saveDetails(event)}><h3 className="font-semibold">Quotation & follow-up</h3><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-muted-foreground">Quoted amount (₹)<Input name="quoted_price" type="number" min="0" step="0.01" defaultValue={serviceRequest.quoted_price ?? ''} /></label><label className="space-y-1 text-xs text-muted-foreground">Final agreed amount (₹)<Input name="final_amount" type="number" min="0" step="0.01" defaultValue={serviceRequest.final_amount ?? ''} /></label><label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">Next follow-up<Input name="next_follow_up_at" type="datetime-local" defaultValue={serviceRequest.next_follow_up_at?.slice(0, 16) ?? ''} /></label></div><label className="block space-y-1 text-xs text-muted-foreground">Internal admin notes<Textarea name="admin_notes" rows={2} defaultValue={serviceRequest.admin_notes ?? ''} /></label><Button type="submit" size="sm" variant="outline">Save request details</Button></form>
            </div>
            <div className="space-y-4">
              <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={(event) => void addActivity(event)}><h3 className="font-semibold">Record customer contact</h3><label className="block space-y-1 text-xs text-muted-foreground">Activity type<select name="activity_type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"><option value="customer_contacted">Customer contacted</option><option value="follow_up_scheduled">Follow-up scheduled</option><option value="customer_note">Customer note</option></select></label><Textarea name="description" rows={2} required minLength={2} maxLength={3000} placeholder="Call summary or follow-up details" /><Button size="sm" variant="outline">Add to timeline</Button></form>
              <section className="rounded-lg border border-border p-4"><h3 className="font-semibold">Payment overview</h3><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Quoted amount</dt><dd>{serviceRequest.quoted_price ? formatMoney(serviceRequest.quoted_price) : 'Not quoted'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Final agreed</dt><dd>{serviceRequest.final_amount ? formatMoney(serviceRequest.final_amount) : 'Not set'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Received</dt><dd>{formatMoney(received)}</dd></div><div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold"><dt>Remaining balance</dt><dd>{agreedAmount ? formatMoney(Math.max(0, agreedAmount - received)) : 'Set agreed amount first'}</dd></div></dl></section>
              <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={(event) => void recordPayment(event)}><h3 className="font-semibold">Record offline payment</h3><p className="text-xs text-muted-foreground">Available after confirmation. Payment history is retained for audit.</p><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-muted-foreground">Amount (₹)<Input name="amount" required type="number" min="0.01" max={Math.max(0, agreedAmount - received).toFixed(2)} step="0.01" /></label><label className="space-y-1 text-xs text-muted-foreground">Method<select name="payment_method" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option></select></label><label className="space-y-1 text-xs text-muted-foreground">Payment date<Input name="payment_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label><label className="space-y-1 text-xs text-muted-foreground">Transaction reference<Input name="transaction_reference" maxLength={120} /></label><label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">Receipt number<Input name="receipt_number" maxLength={80} /></label><label className="space-y-1 text-xs text-muted-foreground sm:col-span-2">Receipt file (PDF or image, max 10 MB)<Input name="receipt" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" /></label></div><Textarea name="payment_notes" rows={2} maxLength={3000} placeholder="Internal payment note (optional)" /><Button size="sm" disabled={!['confirmed', 'in_progress', 'completed'].includes(serviceRequest.status) || !agreedAmount || received >= agreedAmount}>Record payment</Button></form>
              <section className="rounded-lg border border-border p-4"><h3 className="font-semibold">Payment history</h3>{serviceRequest.payments?.length ? <ul className="mt-3 space-y-2 text-xs">{serviceRequest.payments.map((payment) => <li key={payment.id} className="border-b border-border pb-2 last:border-0"><strong>{formatMoney(payment.amount)}</strong> · {humanize(payment.payment_method)} · {payment.payment_date}<span className="block text-muted-foreground">{payment.recorded_by?.name ?? 'Staff'}{payment.transaction_reference ? ` · Ref ${payment.transaction_reference}` : ''}{payment.receipt_number ? ` · Receipt ${payment.receipt_number}` : ''}{payment.receipt_file_path ? <> · <a className="text-primary underline" href={`/api/v1/admin/premium-service-requests/${serviceRequest.id}/payments/${payment.id}/receipt`}>View receipt</a></> : ''}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No payments recorded.</p>}</section>
              <section className="rounded-lg border border-border p-4"><h3 className="font-semibold">Activity timeline</h3>{serviceRequest.activities?.length ? <ol className="mt-3 space-y-3">{serviceRequest.activities.map((activity) => <li key={activity.id} className="border-l-2 border-accent pl-3"><p className="text-xs font-semibold">{humanize(activity.activity_type)}</p><p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{activity.description}</p><p className="mt-1 text-[10px] text-muted-foreground">{new Date(activity.created_at).toLocaleString()}{activity.performed_by ? ` · ${activity.performed_by.name}` : ''}</p></li>)}</ol> : <p className="mt-2 text-sm text-muted-foreground">No activity recorded.</p>}</section>
            </div>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

export default PremiumServiceRequestsPage;
