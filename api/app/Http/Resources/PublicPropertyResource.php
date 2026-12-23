<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The ONLY representation of a property served to the public. It deliberately omits the owner,
 * private address, pincode, owner contact fields, moderation notes and all internal data.
 */
class PublicPropertyResource extends JsonResource
{
    public bool $detailed = false;

    public function detailed(): static
    {
        $this->detailed = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $images = $this->whenLoaded('images');
        $premiumAssets = $this->relationLoaded('premiumServiceOrders')
            ? $this->premiumServiceOrders->flatMap(fn ($order) => $order->assets)->where('review_status', 'approved')
            : collect();
        $premiumPhotos = $premiumAssets->where('asset_type', 'photo')->map(fn ($asset) => [
            'id' => -$asset->id,
            'url' => $asset->url,
            'width' => null,
            'height' => null,
            'sort_order' => 1000 + $asset->id,
            'alt' => $this->title.' professional photography',
        ])->values();
        $coverImage = $premiumPhotos->first() ?? ($this->relationLoaded('images') && $this->images->isNotEmpty()
            ? (new PropertyImageResource($this->images->first()))->toArray($request)
            : null);
        $premiumVideo = $premiumAssets->firstWhere('asset_type', 'video');

        $base = [
            'id' => $this->id,
            'reference_code' => $this->reference_code,
            'slug' => $this->slug,
            'title' => $this->title,
            'listing_purpose' => $this->listing_purpose,
            'property_type' => $this->property_type,
            'land_type' => $this->land_type,
            'price' => $this->price,
            'price_negotiable' => $this->price_negotiable,
            'area_sqft' => $this->area_sqft,
            'area_unit' => $this->area_unit,
            'bedrooms' => $this->bedrooms,
            'bathrooms' => $this->bathrooms,
            'furnishing' => $this->furnishing,
            'public_address' => $this->public_address,
            'is_featured' => (bool) ($this->is_featured || $this->has_active_premium_feature),
            'locality' => $this->whenLoaded('locality', fn () => [
                'name' => $this->locality->name,
                'slug' => $this->locality->slug,
                // Typed-in localities stay inactive (no area page) until an admin activates them.
                'has_page' => $this->locality->is_active,
            ]),
            'approx_location' => $this->approxLocation(),
            'cover_image' => $coverImage,
            'has_video' => (bool) ($this->video_path || $premiumVideo),
            'published_at' => $this->published_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];

        if (! $this->detailed) {
            return $base;
        }

        return $base + [
            'description' => $this->description,
            'security_deposit' => $this->security_deposit,
            'maintenance_charges' => $this->maintenance_charges,
            'balconies' => $this->balconies,
            'floor_number' => $this->floor_number,
            'total_floors' => $this->total_floors,
            'facing' => $this->facing,
            'property_age_years' => $this->property_age_years,
            'available_from' => $this->available_from?->toDateString(),
            'images' => array_merge(PropertyImageResource::collection($images)->resolve($request), $premiumPhotos->all()),
            'video' => $this->resource->videoData() ?? ($premiumVideo ? [
                'url' => $premiumVideo->url,
                'mime' => $premiumVideo->mime_type,
                'size_bytes' => (int) $premiumVideo->size_bytes,
            ] : null),
            'amenities' => $this->whenLoaded('amenities', fn () => $this->amenities->map->only(['name', 'slug'])),
        ];
    }

    /** Degrees of the public grid: about 330 m, so the served point is never the exact one. */
    private const PUBLIC_GRID = 0.003;

    /**
     * The team-verified position snapped to the public grid, or null when none is set.
     *
     * @return array{lat: float, lng: float}|null
     */
    private function approxLocation(): ?array
    {
        if ($this->approx_lat === null || $this->approx_lng === null) {
            return null;
        }

        $snap = fn (float $value): float => round(round($value / self::PUBLIC_GRID) * self::PUBLIC_GRID, 3);

        return ['lat' => $snap((float) $this->approx_lat), 'lng' => $snap((float) $this->approx_lng)];
    }
}
