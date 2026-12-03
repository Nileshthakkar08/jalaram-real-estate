<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationPreference extends Model
{
    protected $fillable = ['user_id', 'event_type', 'email_enabled', 'whatsapp_enabled'];

    protected $casts = ['email_enabled' => 'boolean', 'whatsapp_enabled' => 'boolean'];
}
