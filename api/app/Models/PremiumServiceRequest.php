<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PremiumServiceRequest extends Model
{
    protected $fillable = [
        'request_number', 'submission_token', 'premium_service_id', 'service_key_snapshot', 'service_type_snapshot',
        'service_name_snapshot', 'service_description_snapshot', 'pricing_unit', 'assigned_to',
        'customer_name', 'customer_phone', 'property_location', 'customer_message', 'quoted_price',
        'final_amount', 'status', 'next_follow_up_at', 'confirmed_at', 'started_at',
        'completed_at', 'cancelled_at', 'admin_notes',
    ];

    protected $casts = [
        'quoted_price' => 'decimal:2',
        'final_amount' => 'decimal:2',
        'next_follow_up_at' => 'datetime',
        'confirmed_at' => 'datetime',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(PremiumService::class, 'premium_service_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(PremiumServiceRequestActivity::class)->latest();
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PremiumServiceRequestPayment::class);
    }
}
