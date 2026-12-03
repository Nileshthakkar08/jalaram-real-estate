<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\PremiumServiceRequest;
use App\Models\PremiumServiceRequestPayment;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PremiumServiceRequestAdminController extends Controller
{
    private const STATUSES = [
        'new_enquiry', 'contacted', 'follow_up_required', 'quotation_sent',
        'confirmed', 'in_progress', 'completed', 'cancelled',
    ];

    private const TRANSITIONS = [
        'new_enquiry' => ['contacted', 'cancelled'],
        'contacted' => ['follow_up_required', 'quotation_sent', 'confirmed', 'cancelled'],
        'follow_up_required' => ['contacted', 'quotation_sent', 'confirmed', 'cancelled'],
        'quotation_sent' => ['follow_up_required', 'confirmed', 'cancelled'],
        'confirmed' => ['in_progress', 'cancelled'],
        'in_progress' => ['completed', 'cancelled'],
        'completed' => [],
        'cancelled' => [],
    ];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'service_type' => ['nullable', Rule::in(['featured', 'media', 'verification', 'priority_marketing'])],
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'search' => ['nullable', 'string', 'max:160'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = PremiumServiceRequest::query()->with(['assignee:id,name'])->latest();
        if (! empty($filters['service_type'])) {
            $query->where('service_type_snapshot', $filters['service_type']);
        }
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        if (array_key_exists('assigned_to', $filters)) {
            $filters['assigned_to'] === null
                ? $query->whereNull('assigned_to')
                : $query->where('assigned_to', $filters['assigned_to']);
        }
        if (! empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', $filters['date_from']);
        }
        if (! empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', $filters['date_to']);
        }
        if (! empty($filters['search'])) {
            $search = $filters['search'];
            $query->where(function ($builder) use ($search): void {
                $builder->where('request_number', 'like', '%'.$search.'%')
                    ->orWhere('customer_name', 'like', '%'.$search.'%')
                    ->orWhere('customer_phone', 'like', '%'.$search.'%');
            });
        }

        return response()->json($query->paginate(30));
    }

    public function show(PremiumServiceRequest $serviceRequest): JsonResponse
    {
        return response()->json(['data' => $this->withManagementData($serviceRequest)]);
    }

    public function updateStatus(Request $request, PremiumServiceRequest $serviceRequest): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(self::STATUSES)],
        ]);

        $updated = DB::transaction(function () use ($request, $serviceRequest, $data): PremiumServiceRequest {
            $locked = PremiumServiceRequest::query()->lockForUpdate()->findOrFail($serviceRequest->id);
            $oldStatus = $locked->status;
            $newStatus = $data['status'];
            abort_if($oldStatus !== $newStatus && ! in_array($newStatus, self::TRANSITIONS[$oldStatus] ?? [], true), 409, 'This request cannot move from '.str_replace('_', ' ', $oldStatus).' to '.str_replace('_', ' ', $newStatus).'.');
            if ($oldStatus === $newStatus) {
                return $locked;
            }

            $timestamps = match ($newStatus) {
                'confirmed' => ['confirmed_at' => now()],
                'in_progress' => ['started_at' => now()],
                'completed' => ['completed_at' => now()],
                'cancelled' => ['cancelled_at' => now()],
                default => [],
            };
            $locked->update(['status' => $newStatus, ...$timestamps]);
            $locked->activities()->create([
                'activity_type' => 'status_changed',
                'description' => 'Request status changed to '.str_replace('_', ' ', $newStatus).'.',
                'old_status' => $oldStatus,
                'new_status' => $newStatus,
                'performed_by' => $request->user()->id,
            ]);

            return $locked->refresh();
        });

        return response()->json(['data' => $this->withManagementData($updated)]);
    }

    public function assign(Request $request, PremiumServiceRequest $serviceRequest): JsonResponse
    {
        $data = $request->validate([
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')->where('role', 'team_member')->where('is_active', true)->whereNull('deleted_at')],
        ]);

        DB::transaction(function () use ($request, $serviceRequest, $data): void {
            $locked = PremiumServiceRequest::query()->lockForUpdate()->findOrFail($serviceRequest->id);
            $oldAssignee = $locked->assigned_to;
            if ($oldAssignee === ($data['assigned_to'] ?? null)) {
                return;
            }
            $oldName = $oldAssignee ? $locked->assignee()->value('name') : null;
            $newName = ! empty($data['assigned_to']) ? User::query()->whereKey($data['assigned_to'])->value('name') : null;
            $locked->update(['assigned_to' => $data['assigned_to'] ?? null]);
            $locked->activities()->create([
                'activity_type' => 'assigned',
                'description' => $newName
                    ? 'Request assigned to '.$newName.($oldName ? ' (previously '.$oldName.').' : '.')
                    : 'Request unassigned'.($oldName ? ' from '.$oldName.'.' : '.'),
                'performed_by' => $request->user()->id,
            ]);
        });

        return response()->json(['data' => $this->withManagementData($serviceRequest->refresh())]);
    }

    public function updateDetails(Request $request, PremiumServiceRequest $serviceRequest): JsonResponse
    {
        $data = $request->validate([
            'quoted_price' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:9999999999'],
            'final_amount' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:9999999999'],
            'next_follow_up_at' => ['sometimes', 'nullable', 'date'],
            'admin_notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        DB::transaction(function () use ($request, $serviceRequest, $data): void {
            $locked = PremiumServiceRequest::query()->lockForUpdate()->findOrFail($serviceRequest->id);
            if (array_key_exists('final_amount', $data) && $data['final_amount'] !== null) {
                $receivedCents = (int) round((float) $locked->payments()->sum('amount') * 100);
                $finalCents = (int) round((float) $data['final_amount'] * 100);
                abort_if($finalCents < $receivedCents, 422, 'The final agreed amount cannot be lower than payments already received.');
            }
            $locked->update($data);
            foreach (['quoted_price' => 'Price quotation updated.', 'final_amount' => 'Final agreed amount updated.', 'next_follow_up_at' => 'Follow-up schedule updated.', 'admin_notes' => 'Internal notes updated.'] as $field => $description) {
                if (array_key_exists($field, $data)) {
                    $locked->activities()->create([
                        'activity_type' => match ($field) {
                            'quoted_price' => 'price_quoted',
                            'final_amount' => 'final_amount_set',
                            'next_follow_up_at' => 'follow_up_scheduled',
                            default => 'admin_note',
                        },
                        'description' => $description,
                        'performed_by' => $request->user()->id,
                    ]);
                }
            }
        });

        return response()->json(['data' => $this->withManagementData($serviceRequest->refresh())]);
    }

    public function addActivity(Request $request, PremiumServiceRequest $serviceRequest): JsonResponse
    {
        $data = $request->validate([
            'activity_type' => ['required', Rule::in(['customer_contacted', 'follow_up_scheduled', 'customer_note'])],
            'description' => ['required', 'string', 'min:2', 'max:3000'],
        ]);
        $activity = $serviceRequest->activities()->create([
            ...$data,
            'performed_by' => $request->user()->id,
        ]);

        return response()->json(['data' => $activity->load('performedBy:id,name')], 201);
    }

    public function payments(PremiumServiceRequest $serviceRequest): JsonResponse
    {
        return response()->json(['data' => $serviceRequest->payments()->with('recordedBy:id,name')->latest('payment_date')->get()]);
    }

    public function downloadReceipt(PremiumServiceRequest $serviceRequest, PremiumServiceRequestPayment $payment): mixed
    {
        abort_unless($payment->serviceRequest()->whereKey($serviceRequest->id)->exists(), 404);
        abort_if(! $payment->receipt_file_path, 404);

        return Storage::disk(config('filesystems.deal_document_disk', 'local'))->download($payment->receipt_file_path);
    }

    public function recordPayment(Request $request, PremiumServiceRequest $serviceRequest): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0', 'max:9999999999'],
            'payment_method' => ['required', Rule::in(['cash', 'upi', 'bank_transfer'])],
            'transaction_reference' => ['nullable', 'string', 'max:120'],
            'receipt_number' => ['nullable', 'string', 'max:80'],
            'payment_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:3000'],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'extensions:pdf,jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $payment = DB::transaction(function () use ($request, $serviceRequest, $data) {
            $locked = PremiumServiceRequest::query()->lockForUpdate()->findOrFail($serviceRequest->id);
            abort_unless(in_array($locked->status, ['confirmed', 'in_progress', 'completed'], true), 409, 'Payments can only be recorded after the service is confirmed.');
            $agreedAmount = $locked->final_amount ?? $locked->quoted_price;
            abort_if($agreedAmount === null, 409, 'Set the final agreed amount before recording a payment.');
            $receivedCents = (int) round((float) $locked->payments()->sum('amount') * 100);
            $paymentCents = (int) round((float) $data['amount'] * 100);
            $agreedCents = (int) round((float) $agreedAmount * 100);
            abort_if($paymentCents + $receivedCents > $agreedCents, 422, 'Payment exceeds the remaining balance.');

            $receiptPath = null;
            if ($request->hasFile('receipt')) {
                $disk = config('filesystems.deal_document_disk', 'local');
                abort_if($disk === config('filesystems.property_image_disk', 'public'), 500, 'Payment receipts require private storage.');
                $receiptPath = $request->file('receipt')->store("premium-service-requests/{$locked->id}/receipts", $disk);
                abort_if($receiptPath === false, 500, 'The receipt could not be saved.');
            }

            $payment = $locked->payments()->create([
                'amount' => $data['amount'],
                'payment_method' => $data['payment_method'],
                'transaction_reference' => $data['transaction_reference'] ?? null,
                'receipt_number' => $data['receipt_number'] ?? null,
                'payment_date' => $data['payment_date'],
                'receipt_file_path' => $receiptPath,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $request->user()->id,
            ]);
            $locked->activities()->create([
                'activity_type' => 'payment_recorded',
                'description' => 'Offline payment of INR '.number_format((float) $payment->amount, 2).' recorded by '.$data['payment_method'].'.',
                'performed_by' => $request->user()->id,
            ]);

            return $payment;
        });

        return response()->json(['data' => $payment->load('recordedBy:id,name')], 201);
    }

    private function withManagementData(PremiumServiceRequest $serviceRequest): PremiumServiceRequest
    {
        return $serviceRequest->load([
            'service:id,key,name,service_type,description,price,pricing_unit',
            'assignee:id,name',
            'activities.performedBy:id,name',
            'payments.recordedBy:id,name',
        ]);
    }
}
