<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\NotificationLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class WhatsAppWebhookController extends Controller
{
    public function verify(Request $request): Response
    {
        $mode = $request->query('hub.mode');
        $token = (string) config('services.whatsapp.webhook_verify_token');
        $provided = (string) $request->query('hub.verify_token');
        abort_unless($mode === 'subscribe' && $token !== '' && hash_equals($token, $provided), 403);

        return response((string) $request->query('hub.challenge'), 200)->header('Content-Type', 'text/plain');
    }

    public function receive(Request $request): JsonResponse
    {
        $secret = (string) config('services.whatsapp.app_secret');
        $signature = (string) $request->header('X-Hub-Signature-256', '');
        abort_unless($secret !== '' && preg_match('/^sha256=[a-f0-9]{64}$/', $signature) === 1, 401);
        $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), $secret);
        abort_unless(hash_equals($expected, $signature), 401);

        foreach ($request->input('entry', []) as $entry) {
            foreach ($entry['changes'] ?? [] as $change) {
                foreach ($change['value']['statuses'] ?? [] as $status) {
                    if (($status['status'] ?? null) !== 'failed' || empty($status['id'])) continue;
                    $error = $status['errors'][0] ?? [];
                    NotificationLog::query()->where('channel', 'whatsapp')->where('provider_message_id', $status['id'])
                        ->where('status', 'sent')->update([
                            'status' => 'failed',
                            'error_message' => Str::limit((string) ($error['title'] ?? $error['message'] ?? 'Meta reported a failed WhatsApp delivery.'), 1500),
                            'updated_at' => now(),
                        ]);
                }
            }
        }

        return response()->json(['received' => true]);
    }
}
