<?php

namespace App\Notifications;

use App\Models\PremiumServiceRequest;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PremiumServiceRequestReceived extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public PremiumServiceRequest $serviceRequest) {}

    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.frontend_url'), '/').'/admin/premium-service-requests';

        return (new MailMessage)
            ->subject('New service request · '.$this->serviceRequest->request_number)
            ->greeting('A new premium service request has arrived')
            ->line('Customer: '.$this->serviceRequest->customer_name)
            ->line('Phone: '.$this->serviceRequest->customer_phone)
            ->line('Service: '.$this->serviceRequest->service_name_snapshot)
            ->line('Property / locality: '.$this->serviceRequest->property_location)
            ->action('Review service requests', $url);
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'kind' => 'premium_service_request',
            'request_id' => $this->serviceRequest->id,
            'request_number' => $this->serviceRequest->request_number,
            'customer_name' => $this->serviceRequest->customer_name,
            'customer_phone' => $this->serviceRequest->customer_phone,
            'service_name' => $this->serviceRequest->service_name_snapshot,
            'property_location' => $this->serviceRequest->property_location,
        ];
    }
}
