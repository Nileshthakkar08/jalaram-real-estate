<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\SendPropertyNotification;
use App\Models\NotificationLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationManagementController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(['pending', 'processing', 'sent', 'failed'])],
            'channel' => ['nullable', Rule::in(['email', 'whatsapp'])],
            'event' => ['nullable', 'string', 'max:80'],
            'q' => ['nullable', 'string', 'max:120'],
        ]);
        $query = NotificationLog::query()->with(['property:id,reference_code,title', 'owner:id,name'])->latest();
        $query->when($filters['status'] ?? null, fn ($q, $value) => $q->where('status', $value));
        $query->when($filters['channel'] ?? null, fn ($q, $value) => $q->where('channel', $value));
        $query->when($filters['event'] ?? null, fn ($q, $value) => $q->where('event_type', $value));
        $query->when($filters['q'] ?? null, function ($q, $term) {
            $q->where(fn ($search) => $search->where('recipient', 'like', "%{$term}%")
                ->orWhereHas('property', fn ($property) => $property->where('reference_code', 'like', "%{$term}%"))
                ->orWhereHas('owner', fn ($owner) => $owner->where('name', 'like', "%{$term}%")));
        });

        return response()->json([
            'summary' => [
                'total' => NotificationLog::count(),
                'sent' => NotificationLog::where('status', 'sent')->count(),
                'failed' => NotificationLog::where('status', 'failed')->count(),
                'pending' => NotificationLog::whereIn('status', ['pending', 'processing'])->count(),
                'email' => NotificationLog::where('channel', 'email')->count(),
                'whatsapp' => NotificationLog::where('channel', 'whatsapp')->count(),
            ],
            'data' => $query->paginate(30)->withQueryString(),
            'providers' => [
                'email_configured' => config('mail.default') !== 'log' && (bool) config('mail.from.address'),
                'whatsapp_configured' => config('services.whatsapp.enabled') && config('services.whatsapp.phone_number_id') && config('services.whatsapp.access_token'),
            ],
        ]);
    }

    public function retry(NotificationLog $notificationLog): JsonResponse
    {
        abort_unless($notificationLog->status === 'failed', 409, 'Only failed notifications can be retried.');
        abort_if($notificationLog->provider_message_id, 409, 'The provider accepted this message. It cannot be retried safely.');
        $notificationLog->update(['status' => 'pending', 'error_message' => null, 'scheduled_at' => now()]);
        SendPropertyNotification::dispatch($notificationLog->id)->afterCommit();

        return response()->json(['message' => 'Retry queued. Check provider history before retrying if delivery is uncertain.']);
    }
}
