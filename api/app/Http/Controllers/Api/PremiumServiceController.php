<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PremiumService;
use App\Models\PremiumServiceAsset;
use App\Models\PremiumServiceOrder;
use App\Models\Property;
use App\Services\PropertyImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PremiumServiceController extends Controller
{
    public function __construct(private PropertyImageService $images) {}

    public function catalog(): JsonResponse
    {
        return response()->json(['data' => PremiumService::query()->where('is_active', true)->orderBy('display_order')->orderBy('id')->get()]);
    }

    public function publicCatalog(): JsonResponse
    {
        return response()->json([
            'data' => PremiumService::query()->where('is_active', true)->orderBy('display_order')->orderBy('id')->get(),
            'configured_types' => PremiumService::query()->distinct()->pluck('service_type'),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $orders = PremiumServiceOrder::query()->where('owner_id', $request->user()->id)
            ->with([
                'property:id,title,slug,public_address',
                'assets:id,order_id,asset_type,review_status,review_note,created_at',
                'events:id,order_id,action,from_status,to_status,remarks,created_at',
                'payments:id,order_id,entry_type,amount,method,reference,recorded_at',
            ])
            ->latest()->paginate(20);

        return response()->json($orders);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'premium_service_id' => ['required', 'integer', 'exists:premium_services,id'],
            'property_id' => ['required', 'integer', Rule::exists('properties', 'id')->where('owner_id', $request->user()->id)],
            'duration_days' => ['nullable', 'integer', 'between:1,365'],
        ]);
        $service = PremiumService::query()->whereKey($data['premium_service_id'])->where('is_active', true)->firstOrFail();
        abort_if($service->price === null || (float) $service->price <= 0, 409, 'Contact the team for pricing before requesting this service.');
        $duration = $service->pricing_unit === 'day' ? ($data['duration_days'] ?? $service->duration_days ?? 1) : null;
        $amountCents = (int) round((float) $service->price * 100) * ($duration ?? 1);
        abort_if($amountCents > 999999999999, 422, 'This package total exceeds the supported order amount.');
        $amount = number_format($amountCents / 100, 2, '.', '');
        $property = Property::query()->where('owner_id', $request->user()->id)->findOrFail($data['property_id']);

        $order = PremiumServiceOrder::create([
            'reference_code' => 'APS-'.Str::upper(Str::random(10)),
            'premium_service_id' => $service->id,
            'owner_id' => $request->user()->id,
            'property_id' => $property->id,
            'service_type' => $service->service_type,
            'service_name' => $service->name,
            'package_snapshot' => [
                'key' => $service->key,
                'name' => $service->name,
                'type' => $service->service_type,
                'description' => $service->description,
                'price' => $service->price,
                'pricing_unit' => $service->pricing_unit,
                'duration_days' => $duration,
                'inclusions' => $service->inclusions,
            ],
            'duration_days' => $duration,
            'amount' => $amount,
            'status' => 'requested',
        ]);
        $order->events()->create(['actor_id' => $request->user()->id, 'action' => 'requested', 'to_status' => 'requested']);

        return response()->json(['data' => $order->load('property:id,title,slug')], 201);
    }

    public function upload(Request $request, PremiumServiceOrder $order): JsonResponse
    {
        $user = $request->user();
        $isOwner = $user->isOwner() && $order->owner_id === $user->id;
        $isAssignedTeamMember = $user->role === 'team_member' && $order->assigned_to === $user->id;
        abort_unless($isOwner || $isAssignedTeamMember, 404);
        abort_unless(in_array($order->service_type, ['media', 'verification'], true), 409, 'This service does not accept documents or media files.');
        if ($order->service_type === 'media') {
            abort_unless($order->payment_status === 'paid' && in_array($order->status, ['in_progress', 'review', 'revision_requested'], true), 409, 'The media team must approve and schedule this order before uploads are accepted.');
        }

        $fileLimit = $request->input('asset_type') === 'photo' ? 5120 : ($order->service_type === 'media' ? 102400 : 20480);
        $data = $request->validate([
            'file' => ['required', 'file', 'max:'.$fileLimit],
            'asset_type' => ['required', Rule::in($order->service_type === 'media' ? ['photo', 'video'] : ['verification_document'])],
        ]);
        $file = $request->file('file');
        $mime = (string) $file->getMimeType();
        $privateDisk = config('filesystems.deal_document_disk', 'local');
        abort_if($privateDisk === config('filesystems.property_image_disk', 'public'), 500, 'Private service uploads require a storage disk separate from public property media.');
        if ($order->service_type === 'media') {
            abort_unless(in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'], true), 422, 'Upload a JPEG, PNG, WebP, MP4, MOV, or WebM file.');
            abort_unless(($data['asset_type'] === 'video') === str_starts_with($mime, 'video/'), 422, 'Choose the matching photo or video file type.');
            $disk = $privateDisk;
        } else {
            abort_unless(in_array($mime, ['application/pdf', 'image/jpeg', 'image/png'], true), 422, 'Upload a PDF, JPEG, or PNG document.');
            $disk = $privateDisk;
        }

        if ($data['asset_type'] === 'photo') {
            [$contents, $mime, $extension] = $this->images->sanitizeUpload($file, 'file');
            $path = "premium-services/{$order->id}/photo/".Str::uuid().".{$extension}";
            $stored = Storage::disk($disk)->put($path, $contents);
        } else {
            $path = $file->store("premium-services/{$order->id}/{$data['asset_type']}", $disk);
            $stored = $path !== false;
        }
        abort_if(! $stored || $path === false, 500, 'The file could not be saved.');
        $asset = $order->assets()->create([
            'uploaded_by' => $request->user()->id,
            'asset_type' => $data['asset_type'],
            'disk' => $disk,
            'path' => $path,
            'mime_type' => $mime,
            'size_bytes' => $file->getSize(),
        ]);

        $order->events()->create(['actor_id' => $user->id, 'action' => 'asset_uploaded', 'metadata' => ['asset_id' => $asset->id, 'asset_type' => $asset->asset_type]]);
        if ($order->service_type === 'media' && $order->status === 'in_progress') {
            $order->update(['status' => 'review']);
        }

        return response()->json(['data' => ['id' => $asset->id, 'asset_type' => $asset->asset_type, 'review_status' => $asset->review_status]], 201);
    }

    public function downloadAsset(Request $request, PremiumServiceAsset $asset): mixed
    {
        abort_unless($asset->order()->where('owner_id', $request->user()->id)->exists(), 404);

        return Storage::disk($asset->disk)->download($asset->path);
    }
}
