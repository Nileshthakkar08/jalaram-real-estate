<?php

namespace App\Jobs;

use App\Models\NotificationOutbox;
use App\Services\PropertyNotificationOutbox as OutboxProcessor;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;

class ProcessPropertyNotificationOutbox implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 5;

    public function __construct(public int $outboxId) {}

    public function handle(OutboxProcessor $processor): void
    {
        DB::transaction(function () use ($processor) {
            $outbox = NotificationOutbox::query()->lockForUpdate()->find($this->outboxId);
            if (! $outbox || $outbox->status !== 'pending') return;
            $processor->process($outbox);
        });
    }
}
