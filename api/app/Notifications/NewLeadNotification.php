<?php

namespace App\Notifications;

use App\Models\Lead;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** In-app alert to the team when a new enquiry or site-visit request arrives. */
class NewLeadNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public Lead $lead, public string $kind = 'enquiry') {}

    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $kind = $this->kind === 'site_visit_request' ? 'site visit request' : 'property enquiry';
        $url = rtrim((string) config('app.frontend_url'), '/').'/team/leads/'.$this->lead->id;

        return (new MailMessage)
            ->subject('New '.$kind.' · '.$this->lead->reference_code)
            ->greeting('A new '.$kind.' has arrived')
            ->line('Customer: '.$this->lead->name)
            ->line('Phone: '.$this->lead->phone)
            ->line('Interest: '.str_replace('_', ' ', $this->lead->interest))
            ->line('Property: '.($this->lead->property?->title ?? 'General requirement'))
            ->action('Open lead', $url);
    }

    public function toArray(object $notifiable): array
    {
        return [
            'kind' => $this->kind,
            'lead_id' => $this->lead->id,
            'reference' => $this->lead->reference_code,
            'name' => $this->lead->name,
            'interest' => $this->lead->interest,
            'property_title' => $this->lead->property?->title,
        ];
    }
}
