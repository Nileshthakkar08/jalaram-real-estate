<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PremiumServicePayment extends Model
{
    protected $fillable = ['order_id', 'entry_type', 'amount', 'method', 'reference', 'idempotency_key', 'recorded_by', 'recorded_at'];

    protected $hidden = ['idempotency_key'];

    protected $casts = ['amount' => 'decimal:2', 'recorded_at' => 'datetime'];

    public function order(): BelongsTo
    {
        return $this->belongsTo(PremiumServiceOrder::class, 'order_id');
    }
}
