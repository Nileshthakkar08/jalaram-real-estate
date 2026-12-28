<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\PublicPropertySubmissionRequest;
use App\Models\Property;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\LeadService;
use App\Services\PropertyImageService;
use App\Services\PropertyWorkflow;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * A visitor lists a property without creating an owner account. The listing is held under the
 * website-submissions system account and waits in the review queue; it is never published
 * automatically. A seller lead asks the team to call the visitor and verify it.
 */
class PropertySubmissionController extends Controller
{
    public function __construct(
        private PropertyWorkflow $workflow,
        private PropertyImageService $images,
        private LeadService $leads,
        private AuditLogger $audit,
    ) {}

    public function store(PublicPropertySubmissionRequest $request): JsonResponse
    {
        $propertyId = null;

        try {
            $property = DB::transaction(function () use ($request, &$propertyId) {
                $property = Property::create($request->propertyData() + [
                    'owner_id' => User::guestListingAccount()->id,
                    'status' => 'draft',
                ]);
                $propertyId = $property->id;
                $property->amenities()->sync($request->input('amenity_ids', []));
                $this->audit->log('property.submitted_without_account', $property, [], ['title' => $property->title]);

                $this->images->store($property, $request->file('images'));
                $property = $this->workflow->submit($property);
                $this->leads->intake($request->leadData($property));

                return $property;
            });
        } catch (Throwable $e) {
            // The database rolled back; remove photos already written for the listing.
            if ($propertyId) {
                Storage::disk(PropertyImageService::disk())->deleteDirectory("properties/{$propertyId}");
            }
            throw $e;
        }

        return response()->json([
            'data' => ['reference' => $property->reference_code],
            'message' => 'Thank you. Your listing has been received. Our team will call you to verify the details before it goes live.',
        ], 201);
    }
}
