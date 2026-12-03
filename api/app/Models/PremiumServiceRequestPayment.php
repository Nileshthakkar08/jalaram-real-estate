<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PremiumServiceRequestPayment extends Model
{
    protected $fillable = [
        'premium_service_request_id', 'amount', 'payment_method', 'transaction_reference',
        'receipt_number', 'payment_date', 'receipt_file_path', 'notes', 'recorded_by',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'payment_date' => 'date',
    ];

    public function serviceRequest(): BelongsTo
    {
        return $this->belongsTo(PremiumServiceRequest::class, 'premium_service_request_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
