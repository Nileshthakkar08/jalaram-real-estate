'use client';

import { useState } from 'react';
import { Bell, CheckCircle2, Clock3, Mail, MessageCircle, RefreshCw, Search, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { DataState, EmptyState } from '@/components/shared/states';
import { Section } from '@/components/shared/section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';

type Delivery = { id: number; event_type: string; recipient: string; recipient_type: string; channel: string; provider: string | null; status: string; attempt_count: number; error_message: string | null; provider_message_id: string | null; created_at: string; sent_at: string | null; property: { reference_code: string | null; title: string } | null; owner: { name: string } | null };
type Result = { summary: { total: number; sent: number; failed: number; pending: number; email: number; whatsapp: number }; data: { data: Delivery[]; current_page: number; last_page: number }; providers: { email_configured: boolean; whatsapp_configured: boolean } };

const humanize = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function NotificationManagementPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [searchPath, setSearchPath] = useState('/admin/notification-management');
  const { data, loading, error, reload } = useApi<Result>(searchPath);

  async function filter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (status) params.set('status', status);
    if (channel) params.set('channel', channel);
    setSearchPath(`/admin/notification-management${params.size ? `?${params.toString()}` : ''}`);
  }

  async function retry(item: Delivery) {
    try {
      await api.post(`/admin/notification-management/${item.id}/retry`);
      toast({ title: 'Retry queued', description: 'The delivery will be handled by the queue worker.' });
      reload();
    } catch (cause) {
      toast({ title: 'Retry unavailable', description: cause instanceof Error ? cause.message : 'Try again later.', variant: 'destructive' });
    }
  }

  return <>
    <PageHeader title="Notification Management" description="Property lifecycle email and WhatsApp delivery attempts, including provider errors. Counts show delivery attempts, not message opens." />
    <DataState loading={loading} error={error} data={data} onRetry={reload}>
      {(result) => <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Sent" value={result.summary.sent} icon={CheckCircle2} tone="success" />
          <StatCard label="Failed" value={result.summary.failed} icon={XCircle} tone={result.summary.failed ? 'warning' : 'default'} />
          <StatCard label="Pending" value={result.summary.pending} icon={Clock3} />
          <StatCard label="Total attempts" value={result.summary.total} icon={Bell} hint={`Email ${result.summary.email} · WhatsApp ${result.summary.whatsapp}`} />
        </div>
        <Section title="Provider readiness">
          <p className="text-sm text-muted-foreground">Email: {result.providers.email_configured ? 'Laravel mail configured' : 'Not configured'} · WhatsApp: {result.providers.whatsapp_configured ? 'Meta credentials configured' : 'Credentials or enable flag missing'}. WhatsApp business-initiated messages also require approved templates.</p>
        </Section>
        <Section title="Delivery history">
          <form onSubmit={filter} className="mb-4 grid gap-3 sm:grid-cols-[1fr_170px_170px_auto]">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Recipient, owner or property reference" aria-label="Search notifications" />
            <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by delivery status"><option value="">All statuses</option>{['pending', 'processing', 'sent', 'failed'].map((item) => <option key={item} value={item}>{humanize(item)}</option>)}</select>
            <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Filter by channel"><option value="">All channels</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select>
            <Button type="submit"><Search className="mr-2 h-4 w-4" /> Filter</Button>
          </form>
          {result.data.data.length === 0 ? <EmptyState title="No notification attempts" description="Property lifecycle notifications will appear here after the queue processes them." /> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="p-3">Date / event</th><th className="p-3">Property</th><th className="p-3">Recipient</th><th className="p-3">Channel</th><th className="p-3">Status</th><th className="p-3">Attempts</th><th className="p-3">Action</th></tr></thead><tbody>{result.data.data.map((item) => <tr key={item.id} className="border-b align-top"><td className="p-3"><div>{new Date(item.created_at).toLocaleString()}</div><div className="mt-1 text-xs text-muted-foreground">{humanize(item.event_type)}</div></td><td className="p-3">{item.property?.reference_code ?? '—'}<div className="text-xs text-muted-foreground">{item.property?.title ?? 'Property removed'}</div></td><td className="p-3">{item.recipient}<div className="text-xs text-muted-foreground">{item.owner?.name ?? humanize(item.recipient_type)}</div></td><td className="p-3"><span className="inline-flex items-center gap-1">{item.channel === 'email' ? <Mail className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}{humanize(item.channel)}</span></td><td className="p-3"><span className="rounded-full bg-muted px-2 py-1 text-xs">{humanize(item.status)}</span>{item.error_message && <p className="mt-2 max-w-xs text-xs text-destructive">{item.error_message}</p>}</td><td className="p-3">{item.attempt_count}</td><td className="p-3">{item.status === 'failed' && !item.provider_message_id && <Button size="sm" variant="outline" onClick={() => void retry(item)}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Retry</Button>}</td></tr>)}</tbody></table></div>}
        </Section>
      </div>}
    </DataState>
  </>;
}
