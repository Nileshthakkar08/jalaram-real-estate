<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PremiumServiceRequestActivity extends Model
{
    protected $fillable = [
        'premium_service_request_id', 'activity_type', 'description', 'old_status',
        'new_status', 'performed_by',
    ];

    public function serviceRequest(): BelongsTo
    {
        return $this->belongsTo(PremiumServiceRequest::class, 'premium_service_request_id');
    }

    public function performedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }
}
