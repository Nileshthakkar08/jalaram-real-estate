'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Send } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { DataState, LoadingState } from '@/components/shared/states';
import { Section } from '@/components/shared/section';
import { PropertyForm } from '@/components/property/property-form';
import { ImageManager } from '@/components/property/image-manager';
import { VideoManager } from '@/components/property/video-manager';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { api, errorMessage } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import type { ManagedProperty } from '@/lib/types';
import { BUSINESS } from '@/lib/business';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const LIVE = ['published', 'unavailable', 'expired'];

function EditProperty() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { data, loading, error, reload, setData } = useApi<{ data: ManagedProperty }>(`/owner/properties/${id}`);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedStatus, setSubmittedStatus] = useState<'published' | 'pending' | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);

  const submit = async () => {
    if (submitting || submittedStatus) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.post<{ data: ManagedProperty }>(`/owner/properties/${id}/submit`);
      setData({ data: res.data });
      setSubmittedStatus(res.data.status === 'published' ? 'published' : 'pending');
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DataState loading={loading} error={error} data={data} onRetry={reload}>
      {({ data: property }) => {
        const locked = ['closed', 'suspended'].includes(property.status);
        const canSubmit = ['draft', 'rejected'].includes(property.status);
        return (
          <>
            <PageHeader
              title={`Edit ${property.reference_code}`}
              description={property.title}
              actions={
                <>
                  <Button asChild variant="outline" className="gap-2"><Link href={`/dashboard/properties/${id}`}><ArrowLeft className="h-4 w-4" /> Back</Link></Button>
                </>
              }
            />
            {locked && (
              <p className="mb-4 rounded-lg bg-muted p-3 text-sm">This listing is {property.status} and can no longer be edited. Contact {BUSINESS.name} if you need changes.</p>
            )}
            {LIVE.includes(property.status) && (
              <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                This listing is live. Saving changes or changing photos sends it back to {BUSINESS.name} for review, and it will be hidden from the website until approved.
              </p>
            )}
            {property.status === 'rejected' && property.rejection_reason && (
              <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <strong>Changes requested:</strong> {property.rejection_reason}
              </p>
            )}
            {!locked && (
              <Tabs defaultValue={params.get('step') === 'photos' ? 'photos' : 'details'}>
                <TabsList>
                  <TabsTrigger value="details">Details</TabsTrigger>
                  <TabsTrigger value="photos">Photos &amp; video ({property.images?.length ?? 0})</TabsTrigger>
                </TabsList>
                <TabsContent value="details" className="mt-6">
                  <PropertyForm
                    initial={property}
                    submitLabel="Save changes"
                    onSubmit={async (payload) => {
                      const res = await api.put<{ data: ManagedProperty; meta?: { resubmitted_for_review?: boolean } }>(`/owner/properties/${id}`, payload);
                      setData({ data: res.data });
                      toast({
                        title: 'Changes saved',
                        description: res.meta?.resubmitted_for_review ? `Your listing has been sent back to ${BUSINESS.name} for review.` : undefined,
                      });
                    }}
                  />
                </TabsContent>
                <TabsContent value="photos" className="mt-6">
                  <Section title="Photos">
                    <ImageManager
                      basePath={`/owner/properties/${id}`}
                      images={property.images ?? []}
                      onBusyChange={setImageBusy}
                      onChange={(images, meta) => {
                        setData({ data: { ...property, images, status: meta?.resubmitted_for_review ? 'pending' : property.status } });
                        if (meta?.resubmitted_for_review) toast({ title: 'Sent back for review', description: 'Photo changes on a live listing are reviewed before going live.' });
                      }}
                    />
                  </Section>
                  <Section title="Video" className="mt-6">
                    <VideoManager
                      basePath={`/owner/properties/${id}`}
                      video={property.video}
                      onBusyChange={setVideoBusy}
                      onChange={(video, meta) => {
                        setData({ data: { ...property, video, status: meta?.resubmitted_for_review ? 'pending' : property.status } });
                        if (meta?.resubmitted_for_review) toast({ title: 'Sent back for review', description: 'Video changes on a live listing are reviewed before going live.' });
                        else if (video) toast({ title: 'Video uploaded' });
                      }}
                    />
                  </Section>
                  {canSubmit && (
                    <div className="mt-6 flex justify-end">
                      <Button onClick={() => { setSubmitError(null); setConfirmOpen(true); }} disabled={imageBusy || videoBusy || !(property.images?.length || property.video)} className="gap-2"><Send className="h-4 w-4" /> Finish uploads &amp; continue</Button>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}
            <AlertDialog open={confirmOpen} onOpenChange={(open) => { if (!submitting) setConfirmOpen(open); }}>
              <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
                <AlertDialogHeader>
                  <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 sm:mx-0"><CheckCircle2 className="h-7 w-7" /></div>
                  <AlertDialogTitle>{submittedStatus ? 'Property submitted successfully' : 'Your Property Is Ready!'}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {submittedStatus === 'pending'
                      ? 'Your property has been submitted successfully and is awaiting admin approval.'
                      : submittedStatus === 'published'
                        ? 'Your property passed the existing automatic checks and is now live on AAPNU HOMES.'
                        : 'Your property details and media have been added successfully. Would you like to submit your property for publishing?'}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {submitError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{submitError}</p>}
                <AlertDialogFooter>
                  {submittedStatus ? (
                    <Button onClick={() => router.push(`/dashboard/properties/${id}`)}>View property</Button>
                  ) : (
                    <>
                      <AlertDialogCancel disabled={submitting} onClick={() => { toast({ title: 'Saved for later', description: 'Your property and uploaded media remain in drafts.' }); }}>Save for Later</AlertDialogCancel>
                      <Button onClick={() => void submit()} disabled={submitting || imageBusy || videoBusy} className="gap-2">
                        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}{submitting ? 'Submitting…' : 'Publish Property'}
                      </Button>
                    </>
                  )}
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        );
      }}
    </DataState>
  );
}

export default function EditPropertyPage() {
  return <Suspense fallback={<LoadingState />}><EditProperty /></Suspense>;
}
