<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationOutbox extends Model
{
    protected $table = 'notification_outbox';

    protected $fillable = ['event_type', 'aggregate_type', 'aggregate_id', 'event_payload', 'idempotency_key', 'status', 'available_at', 'processed_at', 'error_message'];

    protected $casts = ['event_payload' => 'array', 'available_at' => 'datetime', 'processed_at' => 'datetime'];
}
