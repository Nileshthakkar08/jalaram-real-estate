<?php

namespace App\Http\Controllers\Api\Team;

use App\Http\Controllers\Controller;
use App\Models\PremiumServiceAsset;
use App\Models\PremiumServiceOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PremiumServiceWorkController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $orders = PremiumServiceOrder::query()->where('assigned_to', $request->user()->id)
            ->with([
                'owner:id,name', 'property:id,title,slug,public_address', 'assets',
                'events:id,order_id,action,remarks,created_at',
            ])->latest()->paginate(30);

        return response()->json($orders);
    }

    public function update(Request $request, PremiumServiceOrder $order): JsonResponse
    {
        abort_unless($order->assigned_to === $request->user()->id, 404);
        $data = $request->validate([
            'status' => ['required', Rule::in(['in_progress', 'review', 'completed'])],
            'remarks' => ['nullable', 'string', 'max:3000'],
        ]);
        $transitions = [
            'scheduled' => ['in_progress'],
            'in_progress' => ['review'],
            'revision_requested' => ['in_progress'],
            'review' => ['completed'],
            'published' => ['completed'],
        ];
        abort_if($data['status'] !== $order->status && ! in_array($data['status'], $transitions[$order->status] ?? [], true), 409, 'This assigned service cannot move to that status.');
        abort_if(in_array($data['status'], ['in_progress', 'review', 'completed'], true) && $order->payment_status !== 'paid', 409, 'The order must be fully paid before work can continue.');
        abort_if($data['status'] === 'completed' && $order->service_type === 'media' && $order->status !== 'published', 409, 'An administrator must publish approved media before the work can be completed.');

        $previous = $order->status;
        $order->update(['status' => $data['status'], 'completed_at' => $data['status'] === 'completed' ? now() : null]);
        $order->events()->create([
            'actor_id' => $request->user()->id, 'action' => 'team_status_changed',
            'from_status' => $previous, 'to_status' => $data['status'], 'remarks' => $data['remarks'] ?? null,
        ]);

        return response()->json(['data' => $order->refresh()]);
    }

    public function downloadAsset(Request $request, PremiumServiceAsset $asset): mixed
    {
        abort_unless($asset->order()->where('assigned_to', $request->user()->id)->exists(), 404);

        return Storage::disk($asset->disk)->download($asset->path);
    }
}
