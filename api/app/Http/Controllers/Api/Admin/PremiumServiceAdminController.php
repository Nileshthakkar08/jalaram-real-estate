<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\PremiumService;
use App\Models\PremiumServiceAsset;
use App\Models\PremiumServiceOrder;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PremiumServiceAdminController extends Controller
{
    public function __construct(private AuditLogger $audit) {}

    public function catalog(): JsonResponse
    {
        return response()->json(['data' => PremiumService::query()->orderBy('display_order')->orderBy('name')->get()]);
    }

    public function storeService(Request $request): JsonResponse
    {
        $service = PremiumService::create($this->validatedService($request));
        $this->audit->log('premium_service.created', $service, [], $service->getAttributes());

        return response()->json(['data' => $service], 201);
    }

    public function updateService(Request $request, PremiumService $premiumService): JsonResponse
    {
        $original = $premiumService->getAttributes();
        $premiumService->update($this->validatedService($request, $premiumService));
        $this->audit->logChanges('premium_service.updated', $premiumService, $original);

        return response()->json(['data' => $premiumService->refresh()]);
    }

    public function orders(Request $request): JsonResponse
    {
        $query = PremiumServiceOrder::query()->with([
            'owner:id,name,email', 'property:id,title,slug,public_address', 'assignee:id,name',
            'assets', 'payments', 'events.actor:id,name',
        ])->latest();
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('service_type')) {
            $query->where('service_type', $request->string('service_type'));
        }

        return response()->json($query->paginate(30));
    }

    public function updateOrder(Request $request, PremiumServiceOrder $order): JsonResponse
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(['under_review', 'approved', 'scheduled', 'in_progress', 'review', 'revision_requested', 'published', 'completed', 'rejected', 'cancelled'])],
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')->where('role', 'team_member')->where('is_active', true)],
            'scheduled_at' => ['nullable', 'date'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
            'admin_remarks' => ['nullable', 'string', 'max:5000'],
        ]);
        if (in_array($order->service_type, ['featured', 'priority_marketing'], true) && isset($data['starts_at']) && ! isset($data['ends_at']) && $order->duration_days) {
            $data['ends_at'] = Carbon::parse($data['starts_at'])->addDays($order->duration_days);
        }
        $effectiveStart = $data['starts_at'] ?? $order->starts_at;
        $effectiveEnd = $data['ends_at'] ?? $order->ends_at;
        if ($effectiveStart && $effectiveEnd) {
            abort_if(Carbon::parse($effectiveEnd)->lessThanOrEqualTo(Carbon::parse($effectiveStart)), 422, 'The promotion end must be after its start.');
        }
        abort_if(isset($data['status']) && $data['status'] === 'published' && $order->service_type !== 'media', 422, 'Only approved media work can be published.');
        if (($data['status'] ?? null) === 'published') {
            abort_if($order->assets()->whereIn('asset_type', ['photo', 'video'])->whereIn('review_status', ['pending', 'revision_requested'])->exists(), 422, 'Review all pending photos and videos before publishing.');
            abort_unless($order->assets()->whereIn('asset_type', ['photo', 'video'])->where('review_status', 'approved')->exists(), 422, 'Approve at least one photo or video before publishing.');
        }
        abort_if(isset($data['status']) && in_array($data['status'], ['scheduled', 'in_progress', 'review', 'published', 'completed'], true) && $order->payment_status !== 'paid', 422, 'Record full payment before activating or completing this service.');
        abort_if(isset($data['status']) && in_array($data['status'], ['scheduled', 'in_progress'], true) && ! ($data['assigned_to'] ?? $order->assigned_to), 422, 'Assign a team member before scheduling or starting this service.');
        abort_if(isset($data['status']) && in_array($data['status'], ['scheduled', 'published'], true) && in_array($order->service_type, ['featured', 'priority_marketing'], true) && (! ($data['starts_at'] ?? $order->starts_at) || ! ($data['ends_at'] ?? $order->ends_at)), 422, 'Set both promotion dates before scheduling it.');

        $previous = $order->status;
        $nextStatus = $data['status'] ?? $previous;
        $transitions = [
            'requested' => ['under_review', 'rejected', 'cancelled'],
            'under_review' => ['approved', 'rejected', 'cancelled'],
            'approved' => ['scheduled', 'under_review', 'cancelled'],
            'scheduled' => ['in_progress', 'completed', 'approved', 'cancelled'],
            'in_progress' => ['review', 'completed', 'cancelled'],
            'review' => ['revision_requested', 'published', 'completed', 'in_progress'],
            'revision_requested' => ['in_progress', 'review', 'rejected'],
            'published' => ['completed'],
            'rejected' => ['under_review'],
            'cancelled' => [],
            'completed' => [],
        ];
        abort_if($nextStatus !== $previous && ! in_array($nextStatus, $transitions[$previous] ?? [], true), 409, 'This service order cannot move from '.str_replace('_', ' ', $previous).' to '.str_replace('_', ' ', $nextStatus).'.');
        abort_if($nextStatus === 'completed' && $order->service_type === 'media' && $previous !== 'published', 409, 'Media work must be published before it can be completed.');
        abort_if($nextStatus === 'published' && $order->service_type !== 'media', 422, 'Only media work can be published.');
        if ($nextStatus === 'published' && $previous !== 'published') {
            $this->publishMediaAssets($order);
        }
        if (isset($data['status'])) {
            $data['completed_at'] = $nextStatus === 'completed' ? now() : null;
        }
        $order->update($data);
        $order->events()->create([
            'actor_id' => $request->user()->id,
            'action' => isset($data['status']) ? 'status_changed' : 'order_updated',
            'from_status' => $previous,
            'to_status' => $order->status,
            'remarks' => $data['admin_remarks'] ?? null,
            'metadata' => array_intersect_key($data, array_flip(['assigned_to', 'scheduled_at', 'starts_at', 'ends_at'])),
        ]);
        $this->audit->log('premium_service_order.updated', $order, ['status' => $previous], $data);

        return response()->json(['data' => $order->refresh()->load(['owner:id,name', 'property:id,title', 'assignee:id,name', 'assets', 'events'])]);
    }

    public function recordPayment(Request $request, PremiumServiceOrder $order): JsonResponse
    {
        $data = $request->validate([
            'entry_type' => ['required', Rule::in(['payment', 'refund'])],
            'amount' => ['required', 'numeric', 'gt:0', 'max:9999999999'],
            'method' => ['nullable', 'string', 'max:40'],
            'reference' => ['nullable', 'string', 'max:120'],
            'idempotency_key' => ['required', 'uuid', 'unique:premium_service_payments,idempotency_key'],
        ]);
        $signedAmount = (float) $data['amount'];
        $signedAmountCents = (int) round($signedAmount * 100);
        $payment = DB::transaction(function () use ($request, $order, $data, $signedAmount, $signedAmountCents) {
            $lockedOrder = PremiumServiceOrder::query()->lockForUpdate()->findOrFail($order->id);
            abort_if($data['entry_type'] === 'payment' && in_array($lockedOrder->status, ['rejected', 'cancelled'], true), 409, 'Payment cannot be recorded for a rejected or cancelled service.');
            $paidSoFarCents = (int) round((float) $lockedOrder->payments()->sum(DB::raw("CASE WHEN entry_type = 'refund' THEN -amount ELSE amount END")) * 100);
            $orderAmountCents = (int) round((float) $lockedOrder->amount * 100);
            abort_if($data['entry_type'] === 'payment' && $paidSoFarCents + $signedAmountCents > $orderAmountCents, 422, 'The payment exceeds the remaining balance.');
            abort_if($data['entry_type'] === 'refund' && $signedAmountCents > $paidSoFarCents, 422, 'The refund exceeds the amount already recorded as paid.');
            $entry = $order->payments()->create([
                'entry_type' => $data['entry_type'], 'amount' => $signedAmount,
                'method' => $data['method'] ?? null, 'reference' => $data['reference'] ?? null,
                'idempotency_key' => $data['idempotency_key'], 'recorded_by' => $request->user()->id, 'recorded_at' => now(),
            ]);
            $newBalanceCents = $paidSoFarCents + ($data['entry_type'] === 'refund' ? -$signedAmountCents : $signedAmountCents);
            $newBalance = number_format($newBalanceCents / 100, 2, '.', '');
            $paymentStatus = $newBalanceCents <= 0 ? ($data['entry_type'] === 'refund' ? 'refunded' : 'unpaid') : ($newBalanceCents >= $orderAmountCents ? 'paid' : 'partially_paid');
            $lockedOrder->update(['payment_status' => $paymentStatus]);
            $lockedOrder->events()->create([
                'actor_id' => $request->user()->id, 'action' => 'payment_'.$data['entry_type'],
                'metadata' => ['payment_id' => $entry->id, 'amount' => $signedAmount, 'balance' => $newBalance, 'payment_status' => $paymentStatus],
            ]);
            $this->audit->log('premium_service.payment_'.$data['entry_type'], $lockedOrder, [], ['payment_id' => $entry->id, 'amount' => $signedAmount]);

            return $entry;
        });

        return response()->json(['data' => $payment->makeHidden(['idempotency_key'])]);
    }

    public function reviewAsset(Request $request, PremiumServiceAsset $asset): JsonResponse
    {
        $data = $request->validate([
            'review_status' => ['required', Rule::in(['approved', 'revision_requested', 'rejected'])],
            'review_note' => ['nullable', 'string', 'max:3000'],
        ]);
        $asset->update([...$data, 'reviewed_at' => now()]);
        $order = $asset->order;
        if ($data['review_status'] === 'revision_requested') {
            $order->increment('revision_count');
            $order->update(['status' => 'revision_requested']);
        }
        $order->events()->create([
            'actor_id' => $request->user()->id, 'action' => 'asset_reviewed',
            'from_status' => $order->status, 'to_status' => $order->status,
            'remarks' => $data['review_note'] ?? null,
            'metadata' => ['asset_id' => $asset->id, 'review_status' => $data['review_status']],
        ]);
        $this->audit->log('premium_service.asset_reviewed', $asset, [], $data);

        return response()->json(['data' => $asset->refresh()]);
    }

    public function downloadAsset(Request $request, PremiumServiceAsset $asset): mixed
    {
        return Storage::disk($asset->disk)->download($asset->path);
    }

    private function publishMediaAssets(PremiumServiceOrder $order): void
    {
        $targetDisk = config('filesystems.property_image_disk', 'public');
        foreach ($order->assets()->whereIn('asset_type', ['photo', 'video'])->where('review_status', 'approved')->get() as $asset) {
            if ($asset->disk === $targetDisk) {
                continue;
            }
            $extension = pathinfo($asset->path, PATHINFO_EXTENSION);
            $targetPath = "properties/{$order->property_id}/premium/{$order->id}/{$asset->id}".($extension ? ".{$extension}" : '');
            $stream = Storage::disk($asset->disk)->readStream($asset->path);
            abort_if($stream === false, 500, 'An approved media file could not be read for publication.');
            try {
                $stored = Storage::disk($targetDisk)->put($targetPath, $stream, ['visibility' => 'public']);
            } finally {
                if (is_resource($stream)) {
                    fclose($stream);
                }
            }
            abort_if(! $stored, 500, 'An approved media file could not be published.');
            $asset->update(['disk' => $targetDisk, 'path' => $targetPath]);
        }
    }

    private function validatedService(Request $request, ?PremiumService $service = null): array
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:80', 'alpha_dash', Rule::unique('premium_services', 'key')->ignore($service?->id)],
            'name' => ['required', 'string', 'max:120'],
            'service_type' => ['required', Rule::in(['featured', 'media', 'verification', 'priority_marketing'])],
            'description' => ['nullable', 'string', 'max:2000'],
            'inclusions' => ['nullable', 'array', 'max:20'],
            'inclusions.*' => ['string', 'max:200'],
            'price' => ['nullable', 'numeric', 'min:0.01', 'max:9999999999'],
            'pricing_unit' => ['required', Rule::in(['flat', 'day'])],
            'duration_days' => ['nullable', 'integer', 'between:1,365'],
            'display_order' => ['required', 'integer', 'between:0,1000'],
            'cta_destination' => ['required', Rule::in([
                '/dashboard/services?service_type=featured',
                '/dashboard/services?service_type=media',
                '/dashboard/services?service_type=verification',
                '/dashboard/services?service_type=priority_marketing',
                '/contact?service=featured',
                '/contact?service=media',
                '/contact?service=verification',
                '/contact?service=priority_marketing',
            ])],
            'is_active' => ['required', 'boolean'],
        ]);

        return $data;
    }
}
