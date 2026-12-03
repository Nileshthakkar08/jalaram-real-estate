<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationLog extends Model
{
    protected $fillable = ['event_key', 'event_type', 'property_id', 'owner_id', 'recipient_type', 'recipient', 'channel', 'template_key', 'subject', 'status', 'provider', 'provider_message_id', 'idempotency_key', 'attempt_count', 'error_message', 'payload_snapshot', 'scheduled_at', 'sent_at'];

    protected $casts = ['payload_snapshot' => 'array', 'scheduled_at' => 'datetime', 'sent_at' => 'datetime'];

    public function property(): BelongsTo { return $this->belongsTo(Property::class); }
    public function owner(): BelongsTo { return $this->belongsTo(User::class, 'owner_id'); }
}
