<?php

namespace App\Notifications;

use App\Models\PremiumServiceRequest;
use Illuminate\Notifications\Notification;

class PremiumServiceRequestReceived extends Notification
{
    public function __construct(public PremiumServiceRequest $serviceRequest) {}

    public function via(object $notifiable): array
    {
        return ['database'];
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
