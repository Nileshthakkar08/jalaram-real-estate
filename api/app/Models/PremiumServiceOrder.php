<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PremiumServiceOrder extends Model
{
    use HasFactory;

    protected $appends = ['is_expired'];

    protected $fillable = [
        'reference_code', 'premium_service_id', 'owner_id', 'property_id', 'service_type', 'service_name',
        'package_snapshot', 'duration_days', 'amount', 'payment_status', 'status', 'starts_at', 'ends_at',
        'assigned_to', 'scheduled_at', 'admin_remarks', 'revision_count', 'completed_at',
    ];

    protected $casts = [
        'package_snapshot' => 'array', 'amount' => 'decimal:2', 'starts_at' => 'datetime', 'ends_at' => 'datetime',
        'scheduled_at' => 'datetime', 'completed_at' => 'datetime',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(PremiumService::class, 'premium_service_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PremiumServicePayment::class, 'order_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(PremiumServiceEvent::class, 'order_id')->latest();
    }

    public function assets(): HasMany
    {
        return $this->hasMany(PremiumServiceAsset::class, 'order_id');
    }

    public function getIsExpiredAttribute(): bool
    {
        return in_array($this->service_type, ['featured', 'priority_marketing'], true)
            && $this->ends_at !== null
            && $this->ends_at->isPast()
            && ! in_array($this->status, ['cancelled', 'rejected'], true);
    }
}
