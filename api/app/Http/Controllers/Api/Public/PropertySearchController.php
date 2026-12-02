<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\PublicPropertyResource;
use App\Models\Property;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;

class PropertySearchController extends Controller
{
    /**
     * Search results are shared by everyone running the same search, so they are kept briefly.
     * During a traffic spike (e.g. a reel linking to one search) the database runs each distinct
     * search once per window instead of once per visitor. New listings appear within this time.
     */
    public const CACHE_SECONDS = 60;

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'purpose' => ['nullable', Rule::in(Property::PURPOSES)],
            'locality' => ['nullable', 'string', 'max:140'],
            'type' => ['nullable', Rule::in(Property::TYPES)],
            'bhk' => ['nullable', 'integer', 'between:1,10'],
            'min_price' => ['nullable', 'numeric', 'min:0'],
            'max_price' => ['nullable', 'numeric', 'min:0'],
            'furnishing' => ['nullable', Rule::in(Property::FURNISHING)],
            'q' => ['nullable', 'string', 'max:100'],
            'featured' => ['nullable', 'boolean'],
            'sort' => ['nullable', Rule::in(['newest', 'price_asc', 'price_desc', 'area_desc'])],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        ksort($filters);
        $key = 'property-search:'.sha1($request->url().'|'.json_encode($filters));

        return response()->json(Cache::remember($key, self::CACHE_SECONDS, fn () => $this->search($request, $filters)));
    }

    /** @return array<string, mixed> the paginated JSON body */
    private function search(Request $request, array $filters): array
    {
        $query = Property::query()->publiclyVisible()->withActiveFeaturedPromotion()
            ->with(['locality', 'images' => fn ($q) => $q->limit(1), 'premiumServiceOrders' => fn ($orders) => $orders
                ->where('service_type', 'media')->where('payment_status', 'paid')->whereIn('status', ['published', 'completed'])->with('assets')])
            ->when($filters['purpose'] ?? null, fn ($q, $v) => $q->where('listing_purpose', $v))
            ->when($filters['locality'] ?? null, fn ($q, $v) => $q->whereHas('locality', fn ($l) => $l->where('slug', $v)))
            ->when($filters['type'] ?? null, fn ($q, $v) => $q->where('property_type', $v))
            ->when($filters['bhk'] ?? null, fn ($q, $v) => (int) $v >= 5 ? $q->where('bedrooms', '>=', 5) : $q->where('bedrooms', (int) $v))
            ->when($filters['min_price'] ?? null, fn ($q, $v) => $q->where('price', '>=', $v))
            ->when($filters['max_price'] ?? null, fn ($q, $v) => $q->where('price', '<=', $v))
            ->when($filters['furnishing'] ?? null, fn ($q, $v) => $q->where('furnishing', $v))
            ->when($request->boolean('featured'), fn ($q) => $q->where(fn ($featured) => $featured
                ->where('properties.is_featured', true)
                ->orWhereHas('premiumServiceOrders', fn ($orders) => $orders
                    ->whereIn('service_type', ['featured', 'priority_marketing'])
                    ->where('payment_status', 'paid')
                    ->whereIn('status', ['approved', 'scheduled', 'in_progress', 'published', 'completed'])
                    ->whereNotNull('starts_at')->where('starts_at', '<=', now())
                    ->whereNotNull('ends_at')->where('ends_at', '>', now()))))
            ->when($filters['q'] ?? null, function ($q, $term) {
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';
                $q->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('public_address', 'like', $like)->orWhere('reference_code', 'like', $like));
            });

        if (! array_key_exists('sort', $filters) || $filters['sort'] === 'newest') {
            $query->orderByRaw('CASE WHEN properties.is_featured = 1 OR EXISTS (SELECT 1 FROM premium_service_orders WHERE premium_service_orders.property_id = properties.id AND premium_service_orders.service_type IN (?, ?) AND premium_service_orders.payment_status = ? AND premium_service_orders.status IN (?, ?, ?, ?, ?) AND premium_service_orders.starts_at <= ? AND premium_service_orders.ends_at > ?) THEN 1 ELSE 0 END DESC', ['featured', 'priority_marketing', 'paid', 'approved', 'scheduled', 'in_progress', 'published', 'completed', now(), now()]);
        }

        match ($filters['sort'] ?? 'newest') {
            'price_asc' => $query->orderBy('price')->orderByDesc('id'),
            'price_desc' => $query->orderByDesc('price')->orderByDesc('id'),
            'area_desc' => $query->orderByDesc('area_sqft')->orderByDesc('id'),
            default => $query->orderByDesc('published_at')->orderByDesc('id'),
        };

        return PublicPropertyResource::collection($query->paginate($filters['per_page'] ?? 12)->withQueryString())
            ->response($request)->getData(true);
    }

    public function show(string $slug): JsonResponse
    {
        $property = Property::query()->publiclyVisible()->withActiveFeaturedPromotion()
            ->with(['locality', 'images', 'amenities', 'premiumServiceOrders' => fn ($orders) => $orders
                ->where('service_type', 'media')->where('payment_status', 'paid')->whereIn('status', ['published', 'completed'])->with('assets')])
            ->where('slug', $slug)
            ->firstOrFail();

        $similar = Property::query()->publiclyVisible()->withActiveFeaturedPromotion()
            ->with(['locality', 'images', 'premiumServiceOrders' => fn ($orders) => $orders
                ->where('service_type', 'media')->where('payment_status', 'paid')->whereIn('status', ['published', 'completed'])->with('assets')])
            ->whereKeyNot($property->id)
            ->where('listing_purpose', $property->listing_purpose)
            ->orderByRaw('locality_id = ? DESC', [$property->locality_id])
            ->orderByRaw('property_type = ? DESC', [$property->property_type])
            ->latest('published_at')
            ->limit(3)
            ->get();

        return response()->json([
            'data' => (new PublicPropertyResource($property))->detailed()->resolve(),
            'similar' => PublicPropertyResource::collection($similar)->resolve(),
        ]);
    }
}
