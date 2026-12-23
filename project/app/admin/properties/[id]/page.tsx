'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ExternalLink, MapPin, Star, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { DataState } from '@/components/shared/states';
import { Section, DetailRow } from '@/components/shared/section';
import { StatusBadge } from '@/components/shared/status-badge';
import { ActionDialog } from '@/components/shared/action-dialog';
import { selectClass } from '@/components/shared/form-field';
import { PropertyForm } from '@/components/property/property-form';
import { ImageManager } from '@/components/property/image-manager';
import { VideoManager } from '@/components/property/video-manager';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { formatArea, formatDate, formatDateTime, formatPrice, listingStatusLabels, propertyTypeLabel } from '@/lib/format';
import type { AuditLog, ManagedProperty } from '@/lib/types';

const MODERATOR_TRANSITIONS: Record<string, string[]> = {
  published: ['suspended', 'unavailable', 'closed', 'expired'],
  suspended: ['published', 'closed'],
  unavailable: ['published', 'closed'],
  expired: ['published', 'closed'],
  closed: ['published'],
};

export default function AdminPropertyPage() {
  const { id } = useParams<{ id: string }>();
  const tab = useSearchParams().get('tab');
  const { data, loading, error, reload, setData } = useApi<{ data: ManagedProperty; history: AuditLog[] }>(`/admin/properties/${id}`);

  const run = async (fn: () => Promise<unknown>, message: string) => {
    await fn();
    toast({ title: message });
    reload();
  };

  return (
    <DataState loading={loading} error={error} data={data} onRetry={reload}>
      {(d) => {
        const p = d.data;
        const transitions = MODERATOR_TRANSITIONS[p.status] ?? [];
        return (
          <>
            <Link href="/admin/properties" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> All listings</Link>
            <PageHeader
              title={p.title}
              description={<span className="flex flex-wrap items-center gap-2">{p.reference_code} <StatusBadge {...listingStatusLabels(p.status)} /> · Owner {p.owner?.name} ({p.owner?.email})</span>}
              actions={
                <>
                  {['pending', 'draft', 'rejected'].includes(p.status) && (
                    <ActionDialog trigger={<Button className="gap-2"><CheckCircle2 className="h-4 w-4" /> {p.status === 'pending' ? 'Approve & publish' : 'Publish'}</Button>}
                      title={p.status === 'pending' ? 'Approve listing' : 'Publish listing'}
                      description={p.status === 'pending' ? 'The listing will appear on the website immediately.' : `This ${p.status} listing will appear on the website immediately, without the owner submitting it. It needs at least one photo or a video.`}
                      confirmLabel={p.status === 'pending' ? 'Approve' : 'Publish'}
                      onConfirm={async (fd) => run(() => api.post(`/admin/properties/${id}/approve`, { note: fd.get('note') || null }), 'Listing published')}>
                      <Textarea name="note" placeholder="Internal note (optional)" />
                    </ActionDialog>
                  )}
                  {p.status === 'pending' && (
                    <>
                      <ActionDialog trigger={<Button variant="outline">Request changes</Button>} title="Request changes from owner"
                        description="Send the owner the exact corrections needed. The listing remains pending review." confirmLabel="Send request"
                        onConfirm={async (fd) => run(() => api.post(`/admin/properties/${id}/request-changes`, { reason: fd.get('reason') }), 'Changes requested from owner')}>
                        <Textarea name="reason" required minLength={5} placeholder="List the specific corrections needed" />
                      </ActionDialog>
                      <ActionDialog trigger={<Button variant="outline" className="gap-2 text-destructive"><XCircle className="h-4 w-4" /> Reject</Button>} title="Reject listing"
                        description="The owner will see this reason and can fix the listing and resubmit." confirmLabel="Reject" destructive
                        onConfirm={async (fd) => run(() => api.post(`/admin/properties/${id}/reject`, { reason: fd.get('reason') }), 'Listing rejected')}>
                        <Textarea name="reason" required minLength={5} placeholder="What needs to change?" />
                      </ActionDialog>
                    </>
                  )}
                  {transitions.length > 0 && (
                    <ActionDialog trigger={<Button variant="outline">Change status</Button>} title="Change listing status"
                      description="Suspending requires a reason. Publishing again resets the expiry period." confirmLabel="Update"
                      onConfirm={async (fd) => run(() => api.post(`/admin/properties/${id}/status`, { status: fd.get('status'), reason: fd.get('reason') || null }), 'Status updated')}>
                      <select name="status" className={selectClass} aria-label="New status">
                        {transitions.map((s) => <option key={s} value={s}>{listingStatusLabels(s).label}</option>)}
                      </select>
                      <Textarea name="reason" placeholder="Reason" />
                    </ActionDialog>
                  )}
                  <Button variant="outline" className="gap-2" onClick={() => run(() => api.post(`/admin/properties/${id}/feature`, { featured: !p.is_featured }), p.is_featured ? 'Removed from featured' : 'Marked as featured')}>
                    <Star className={`h-4 w-4 ${p.is_featured ? 'fill-accent text-accent' : ''}`} /> {p.is_featured ? 'Unfeature' : 'Feature'}
                  </Button>
                  <ActionDialog
                    trigger={<Button variant="outline" className="gap-2"><MapPin className="h-4 w-4" /> {p.approx_lat != null ? 'Map position' : 'Set map position'}</Button>}
                    title="Approximate map position"
                    description="Verify the position yourself before saving. Visitors only ever see it rounded to about 300 m, never the exact point. Leave both empty to remove it."
                    confirmLabel="Save position"
                    onConfirm={async (fd) => {
                      const lat = String(fd.get('approx_lat') ?? '').trim();
                      const lng = String(fd.get('approx_lng') ?? '').trim();
                      await run(
                        () => api.post(`/admin/properties/${id}/approx-location`, { approx_lat: lat ? Number(lat) : null, approx_lng: lng ? Number(lng) : null }),
                        lat && lng ? 'Map position saved' : 'Map position removed'
                      );
                    }}
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <label className="grid gap-1 text-sm font-medium">Latitude<Input name="approx_lat" type="number" step="0.000001" min={22.7} max={23.4} placeholder="23.0225" defaultValue={p.approx_lat ?? ''} /></label>
                      <label className="grid gap-1 text-sm font-medium">Longitude<Input name="approx_lng" type="number" step="0.000001" min={72.2} max={72.9} placeholder="72.5714" defaultValue={p.approx_lng ?? ''} /></label>
                    </div>
                  </ActionDialog>
                  {p.is_public && <Button asChild variant="ghost" className="gap-2"><Link href={`/property/${p.slug}`} target="_blank"><ExternalLink className="h-4 w-4" /> View</Link></Button>}
                </>
              }
            />
            {p.rejection_reason && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-900"><strong>Rejection reason:</strong> {p.rejection_reason}</p>}

            {p.status === 'pending' && (p.review_flags?.length ?? 0) > 0 && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                <p className="font-semibold">Why this listing needs a person to review it</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {p.review_flags!.map((flag) => <li key={flag}>{flag}</li>)}
                </ul>
              </div>
            )}
            <Tabs defaultValue={tab === 'photos' || tab === 'edit' ? tab : 'review'}>
              <TabsList>
                <TabsTrigger value="review">Review</TabsTrigger>
                <TabsTrigger value="edit">Edit details</TabsTrigger>
                <TabsTrigger value="photos">Photos &amp; video ({p.images?.length ?? 0})</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
              </TabsList>
              <TabsContent value="review" className="mt-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  <Section title="Listing">
                    <p className="whitespace-pre-line text-sm text-muted-foreground">{p.description}</p>
                    <dl className="mt-4">
                      <DetailRow label="Purpose / type">{p.listing_purpose ?? 'Not confirmed'} · {propertyTypeLabel(p.property_type, p.land_type)}</DetailRow>
                      <DetailRow label="Price">{formatPrice(p.price, p.listing_purpose)}</DetailRow>
                      <DetailRow label="Locality">{p.locality?.name}</DetailRow>
                      <DetailRow label="Public location">{p.public_address}</DetailRow>
                      <DetailRow label="Area / BHK">{formatArea(p.area_sqft, p.area_unit)}{p.property_type && p.property_type !== 'plot' && p.property_type !== 'commercial' && ` · ${p.bedrooms ?? '—'} BHK`}</DetailRow>
                      <DetailRow label="Amenities">{p.amenities?.map((a) => a.name).join(', ') || '—'}</DetailRow>
                    </dl>
                  </Section>
                  <Section title="Private & moderation">
                    <dl>
                      <DetailRow label="Private address">{p.private_address ?? '—'}</DetailRow>
                      <DetailRow label="Owner contact">{p.coordination_contact?.name} · {p.coordination_contact?.phone}</DetailRow>
                      <DetailRow label="Submitted">{formatDateTime(p.submitted_at)}</DetailRow>
                      <DetailRow label="Reviewed">{formatDateTime(p.reviewed_at)} {p.reviewer && `by ${p.reviewer.name}`}</DetailRow>
                      <DetailRow label="Published">{formatDate(p.published_at)}</DetailRow>
                      <DetailRow label="Expires">{formatDate(p.expires_at)}</DetailRow>
                      <DetailRow label="Leads / deals">{p.leads_count ?? 0} / {p.deals_count ?? 0}</DetailRow>
                    </dl>
                    {p.moderation_note && <p className="mt-3 rounded-lg bg-muted p-3 text-sm">{p.moderation_note}</p>}
                  </Section>
                </div>
              </TabsContent>
              <TabsContent value="edit" className="mt-6">
                <PropertyForm initial={p} staff submitLabel="Save changes" onSubmit={async (payload) => {
                  const res = await api.put<{ data: ManagedProperty }>(`/admin/properties/${id}`, payload);
                  setData({ ...d, data: res.data });
                  toast({ title: 'Listing updated' });
                }} />
              </TabsContent>
              <TabsContent value="photos" className="mt-6">
                <Section title="Photos">
                  <ImageManager basePath={`/admin/properties/${id}`} images={p.images ?? []} onChange={(images) => setData({ ...d, data: { ...p, images } })} />
                </Section>
                <Section title="Video" className="mt-6">
                  <VideoManager basePath={`/admin/properties/${id}`} video={p.video} onChange={(video) => setData({ ...d, data: { ...p, video } })} />
                </Section>
              </TabsContent>
              <TabsContent value="history" className="mt-6">
                <Section title="History">
                  <ul className="space-y-2 text-sm">
                    {d.history.map((h) => (
                      <li key={h.id} className="border-b border-border pb-2 last:border-0">
                        <p className="text-xs text-muted-foreground">{formatDateTime(h.created_at)} · {h.user?.name ?? 'System'}</p>
                        <p><span className="font-medium">{h.action}</span>{h.reason && ` — ${h.reason}`}</p>
                      </li>
                    ))}
                  </ul>
                </Section>
              </TabsContent>
            </Tabs>
          </>
        );
      }}
    </DataState>
  );
}
