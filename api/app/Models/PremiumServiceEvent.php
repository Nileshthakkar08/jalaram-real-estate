<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PremiumServiceEvent extends Model
{
    protected $fillable = ['order_id', 'actor_id', 'action', 'from_status', 'to_status', 'remarks', 'metadata'];

    protected $casts = ['metadata' => 'array'];

    public function order(): BelongsTo
    {
        return $this->belongsTo(PremiumServiceOrder::class, 'order_id');
    }
}
