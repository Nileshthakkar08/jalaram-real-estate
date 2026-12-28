<?php

namespace App\Services;

use App\Jobs\ProcessPropertyNotificationOutbox;
use App\Jobs\SendPropertyNotification;
use App\Models\NotificationLog;
use App\Models\NotificationOutbox;
use App\Models\Property;
use App\Models\Setting;
use Illuminate\Support\Facades\DB;

class PropertyNotificationOutbox
{
    public function record(Property $property, string $eventType, ?string $reason = null): void
    {
        $owner = $property->owner;
        $payload = [
            'property_id' => $property->id,
            'property_title' => $property->title,
            'reference' => $property->reference_code,
            'locality' => $property->locality?->name,
            'purpose' => $property->listing_purpose,
            'property_type' => $property->property_type,
            'price' => (string) $property->price,
            'status' => $property->status,
            'slug' => $property->slug,
            'owner_name' => $owner?->isGuestListingAccount() ? $property->owner_contact_name : $owner?->name,
            'owner_id' => $owner?->id,
            'reason' => $reason,
            'occurred_at' => now()->toIso8601String(),
        ];
        $key = implode(':', ['property', $property->id, $eventType, (string) $property->updated_at?->timestamp]);

        $inserted = DB::table('notification_outbox')->insertOrIgnore([
            'event_type' => $eventType,
            'aggregate_type' => 'property',
            'aggregate_id' => $property->id,
            'event_payload' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'idempotency_key' => $key,
            'status' => 'pending',
            'available_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        if ($inserted) {
            $id = (int) DB::getPdo()->lastInsertId();
            DB::afterCommit(fn () => ProcessPropertyNotificationOutbox::dispatch($id));
        }
    }

    public function process(NotificationOutbox $outbox): void
    {
        $payload = $outbox->event_payload ?? [];
        $property = Property::query()->with(['owner', 'locality'])->find($outbox->aggregate_id);
        if (! $property || ! $property->owner) {
            $outbox->update(['status' => 'skipped', 'processed_at' => now()]);

            return;
        }

        $event = $outbox->event_type;
        $isSubmission = $event === 'property.submitted';
        $isAdminEvent = $isSubmission;
        // Website submissions have no account to notify; the team follows up through the lead.
        if (! $property->owner->isGuestListingAccount()) {
            $this->createOwnerDelivery($outbox, $property, $payload);
        }
        if ($isAdminEvent) {
            $this->createAdminDeliveries($outbox, $property, $payload);
        }

        $outbox->update(['status' => 'processed', 'processed_at' => now(), 'error_message' => null]);
    }

    private function createOwnerDelivery(NotificationOutbox $outbox, Property $property, array $payload): void
    {
        $owner = $property->owner;
        $event = $outbox->event_type === 'property.auto_approved' ? 'property.approved' : $outbox->event_type;
        $preference = $owner->notificationPreferences()->where('event_type', $event)->first();
        $channels = [];
        if ($owner->email && ($preference?->email_enabled ?? true)) {
            $channels[] = ['email', $owner->email];
        }
        $whatsappEnabled = filter_var(Setting::get('notification_whatsapp_enabled', '0'), FILTER_VALIDATE_BOOLEAN);
        if ($whatsappEnabled && $owner->whatsapp_opt_in && $owner->whatsapp_verified_at && $owner->phone && ($preference?->whatsapp_enabled ?? true)) {
            $channels[] = ['whatsapp', $this->normalisePhone($owner->phone)];
        }

        foreach ($channels as [$channel, $recipient]) {
            $this->queueDelivery($outbox, $property, 'owner', $recipient, $channel, $event, $payload);
        }
    }

    private function createAdminDeliveries(NotificationOutbox $outbox, Property $property, array $payload): void
    {
        $emailEnabled = filter_var(Setting::get('notification_email_enabled', '1'), FILTER_VALIDATE_BOOLEAN);
        $whatsappEnabled = filter_var(Setting::get('notification_whatsapp_enabled', '0'), FILTER_VALIDATE_BOOLEAN);
        $emails = array_filter(array_map('trim', explode(',', (string) Setting::get('notification_admin_emails', Setting::get('lead_notification_email', '')))));
        $phones = array_filter(array_map(fn ($phone) => $this->normalisePhone($phone), explode(',', (string) Setting::get('notification_admin_whatsapp_recipients', ''))));

        foreach ($emails as $recipient) {
            if (filter_var($recipient, FILTER_VALIDATE_EMAIL) && $emailEnabled) {
                $this->queueDelivery($outbox, $property, 'admin', $recipient, 'email', $outbox->event_type, $payload);
            }
        }
        foreach ($phones as $recipient) {
            if ($recipient !== '' && $whatsappEnabled) {
                $this->queueDelivery($outbox, $property, 'admin', $recipient, 'whatsapp', $outbox->event_type, $payload);
            }
        }
    }

    private function queueDelivery(NotificationOutbox $outbox, Property $property, string $recipientType, string $recipient, string $channel, string $event, array $payload): void
    {
        $template = str_replace(['property.', '.'], ['', '_'], $event);
        $key = implode(':', [$outbox->idempotency_key, $recipientType, $channel, hash('sha256', $recipient)]);
        $log = NotificationLog::firstOrCreate(['idempotency_key' => $key], [
            'event_key' => $key,
            'event_type' => $event,
            'property_id' => $property->id,
            'owner_id' => $property->owner_id,
            'recipient_type' => $recipientType,
            'recipient' => $recipient,
            'channel' => $channel,
            'template_key' => $template,
            'subject' => $channel === 'email' ? $this->subject($event) : null,
            'status' => 'pending',
            'provider' => $channel === 'whatsapp' ? 'meta' : config('mail.default'),
            'payload_snapshot' => collect($payload)->except(['owner_phone', 'owner_email'])->all(),
            'scheduled_at' => now(),
        ]);

        if ($log->wasRecentlyCreated) {
            SendPropertyNotification::dispatch($log->id)->afterCommit();
        }
    }

    private function subject(string $event): string
    {
        return match ($event) {
            'property.submitted' => 'We Have Received Your Property – AAPNU HOMES',
            'property.approved' => 'Your Property Has Been Approved – AAPNU HOMES',
            'property.published' => 'Your Property Is Now Live – AAPNU HOMES',
            'property.changes_requested' => 'Action Required – Update Your Property Details',
            'property.rejected' => 'Update Regarding Your Property Submission',
            'property.suspended' => 'Your Property Listing Has Been Suspended – AAPNU HOMES',
            default => 'Property Update – AAPNU HOMES',
        };
    }

    private function normalisePhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?: '';
        if (strlen($digits) === 10) {
            $digits = '91'.$digits;
        }

        return strlen($digits) >= 11 && strlen($digits) <= 15 ? $digits : '';
    }
}
