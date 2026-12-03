<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use App\Jobs\ProcessPropertyNotificationOutbox;
use App\Jobs\SendPropertyNotification;
use App\Models\NotificationOutbox;
use App\Models\NotificationLog;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('notifications:dispatch-outbox', function () {
    NotificationOutbox::query()->where('status', 'pending')->where('available_at', '<=', now())
        ->orderBy('id')->limit(200)->pluck('id')->each(fn ($id) => ProcessPropertyNotificationOutbox::dispatch((int) $id));
})->purpose('Queue pending property notification outbox events');

Artisan::command('notifications:recover-deliveries', function () {
    NotificationLog::query()->where('status', 'processing')->where('updated_at', '<', now()->subMinutes(5))
        ->update(['status' => 'pending']);
    NotificationLog::query()->where('status', 'pending')->where('updated_at', '<', now()->subMinutes(2))
        ->orderBy('id')->limit(200)->pluck('id')->each(fn ($id) => SendPropertyNotification::dispatch((int) $id));
})->purpose('Recover stale pending property notification deliveries');
