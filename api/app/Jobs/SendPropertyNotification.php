<?php

namespace App\Jobs;

use App\Models\NotificationLog;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class SendPropertyNotification implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 4;

    public array $backoff = [30, 120, 600];

    public int $timeout = 30;

    public function __construct(public int $notificationLogId) {}

    public function handle(): void
    {
        $claimed = DB::transaction(function () {
            $log = NotificationLog::query()->lockForUpdate()->find($this->notificationLogId);
            if (! $log || $log->status !== 'pending') {
                return false;
            }
            $log->increment('attempt_count');
            $log->update(['status' => 'processing', 'error_message' => null]);

            return true;
        });
        if (! $claimed) {
            return;
        }
        $log = NotificationLog::query()->findOrFail($this->notificationLogId);

        try {
            $success = $log->channel === 'email' ? $this->sendEmail($log) : $this->sendWhatsApp($log);
            if (! $success) {
                return;
            }
            $log->update(['status' => 'sent', 'sent_at' => now(), 'error_message' => null]);
        } catch (\Throwable $error) {
            $log->update(['status' => $this->attempts() >= $this->tries ? 'failed' : 'pending', 'error_message' => Str::limit($error->getMessage(), 1500)]);
            throw $error;
        }
    }

    private function sendEmail(NotificationLog $log): bool
    {
        $payload = $log->payload_snapshot ?? [];
        $url = $this->propertyUrl($payload, $log->recipient_type);
        $owner = $log->recipient_type === 'admin' ? $log->property?->owner : null;
        $details = $log->recipient_type === 'admin'
            ? '<p><b>Owner:</b> '.e($payload['owner_name'] ?? 'Owner').'<br><b>Owner phone:</b> '.e($owner?->phone ?? $log->property?->owner_contact_phone ?? 'Not provided').'<br><b>Owner email:</b> '.e($owner?->isGuestListingAccount() ? ($log->property?->owner_contact_email ?? 'Not provided') : ($owner?->email ?? 'Not provided')).'</p>'
            : '';
        $reason = filled($payload['reason'] ?? null) ? '<p><b>Details:</b> '.nl2br(e($payload['reason'])).'</p>' : '';
        $price = number_format((float) ($payload['price'] ?? 0), 0, '.', ',');
        $occurredAt = Carbon::parse($payload['occurred_at'] ?? now())->format('F j, Y g:i A');
        $listingDetails = '<p><b>Purpose / type:</b> '.e(ucfirst((string) ($payload['purpose'] ?? '—'))).' · '.e(str_replace('_', ' ', (string) ($payload['property_type'] ?? '—'))).'<br><b>Asking price:</b> ₹'.e($price).'<br><b>Notification date:</b> '.e($occurredAt).'</p>';
        $button = $log->recipient_type === 'admin' ? 'Review Property in Admin Dashboard' : 'View Property Details';
        $html = '<!doctype html><html><body style="margin:0;background:#f7f6f1;font-family:Arial,sans-serif;color:#17372b"><div style="max-width:620px;margin:32px auto;background:#fff;border-top:5px solid #07563b;padding:28px"><p style="color:#07563b;font-weight:bold">AAPNU HOMES</p><h1 style="font-size:22px">'.e($log->subject).'</h1><p>Hello '.e($log->recipient_type === 'owner' ? ($payload['owner_name'] ?? 'there') : 'AAPNU HOMES team').',</p><p>'.e($this->messageFor($log->event_type, $payload)).'</p><div style="background:#f7f6f1;padding:16px"><b>'.e($payload['property_title'] ?? 'Property').'</b><br>Reference: '.e($payload['reference'] ?? 'Pending').'<br>Locality: '.e($payload['locality'] ?? 'Ahmedabad').'<br>Status: '.e(str_replace('_', ' ', $payload['status'] ?? 'pending')).'</div>'.$listingDetails.$reason.$details.'<p><a href="'.e($url).'" style="display:inline-block;background:#07563b;color:#fff;text-decoration:none;padding:12px 16px">'.e($button).'</a></p><p style="color:#758078;font-size:12px">Your Property. Your Place.</p></div></body></html>';

        Mail::html($html, function ($message) use ($log) {
            $message->to($log->recipient)->subject($log->subject ?? 'Property Update – AAPNU HOMES');
        });

        return true;
    }

    private function sendWhatsApp(NotificationLog $log): bool
    {
        $config = config('services.whatsapp');
        if (! $config['enabled'] || ! $config['phone_number_id'] || ! $config['access_token'] || ! $config['api_version']) {
            throw new \RuntimeException('Meta WhatsApp Cloud API is not configured.');
        }

        $payload = $log->payload_snapshot ?? [];
        $template = $log->recipient_type === 'admin' ? 'admin_new_property_submission' : $this->whatsAppTemplate($log->event_type);
        $params = $this->templateParameters($log, $payload);
        $response = Http::withToken($config['access_token'])->acceptJson()->timeout(20)->post(
            "https://graph.facebook.com/{$config['api_version']}/{$config['phone_number_id']}/messages",
            [
                'messaging_product' => 'whatsapp',
                'to' => $log->recipient,
                'type' => 'template',
                'template' => [
                    'name' => $template,
                    'language' => ['code' => $config['template_language']],
                    'components' => [['type' => 'body', 'parameters' => array_map(fn ($value) => ['type' => 'text', 'text' => Str::limit((string) $value, 500)], $params)]],
                ],
            ]
        );

        if ($response->clientError()) {
            $log->update(['status' => 'failed', 'error_message' => Str::limit((string) data_get($response->json(), 'error.message', 'Meta WhatsApp rejected this template or recipient.'), 1500)]);

            return false;
        }
        $response->throw();
        $log->update(['provider_message_id' => data_get($response->json(), 'messages.0.id')]);

        return true;
    }

    private function templateParameters(NotificationLog $log, array $payload): array
    {
        $base = [
            $payload['owner_name'] ?? 'AAPNU HOMES owner',
            $payload['property_title'] ?? 'Property',
            $payload['reference'] ?? 'Pending',
            $payload['locality'] ?? 'Ahmedabad',
            $payload['status'] ?? 'pending',
        ];
        if ($log->recipient_type === 'admin') {
            return [$base[1], $base[2], $payload['owner_name'] ?? 'Owner', $base[3], $payload['purpose'] ?? 'sale', $payload['price'] ?? 'Contact owner'];
        }
        if (in_array($log->event_type, ['property.rejected', 'property.changes_requested', 'property.suspended'], true)) {
            $base[] = $payload['reason'] ?? 'Please contact our team for details.';
        }
        if ($log->event_type === 'property.published') {
            $base[] = $this->propertyUrl($payload, 'owner');
        }

        return $base;
    }

    private function whatsAppTemplate(string $event): string
    {
        return match ($event) {
            'property.submitted' => 'owner_property_submission_received',
            'property.approved' => 'owner_property_approved',
            'property.published' => 'owner_property_published',
            'property.changes_requested' => 'owner_property_changes_requested',
            'property.rejected' => 'owner_property_rejected',
            'property.suspended' => 'owner_property_suspended',
            default => throw new \RuntimeException('No approved WhatsApp template is mapped to this event.'),
        };
    }

    private function propertyUrl(array $payload, string $recipientType): string
    {
        $base = rtrim((string) config('app.frontend_url'), '/');
        if ($recipientType === 'admin') {
            return $base.'/admin/properties/'.($payload['property_id'] ?? '');
        }

        return $base.(($payload['status'] ?? null) === 'published' ? '/property/'.($payload['slug'] ?? '') : '/dashboard/properties');
    }

    private function messageFor(string $event, array $payload): string
    {
        return match ($event) {
            'property.submitted' => 'Thank you for submitting your property. Our team has received it and it is awaiting review.',
            'property.approved' => 'Your property has passed the approval stage and is publicly listed.',
            'property.published' => 'Your property is now live on the AAPNU HOMES website.',
            'property.changes_requested' => 'Our team needs a few updates before continuing the review.',
            'property.rejected' => 'Our team cannot proceed with this submission at this time.',
            'property.suspended' => 'Your property listing has been suspended. Please contact our team for assistance.',
            default => 'There is an update about your property.',
        };
    }
}
