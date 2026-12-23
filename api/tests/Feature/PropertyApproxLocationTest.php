<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Locality;
use App\Models\Property;
use Tests\TestCase;

class PropertyApproxLocationTest extends TestCase
{
    /** A published listing in a locality whose centre is set (test values, not real data). */
    private function listingInCentredLocality(): Property
    {
        $locality = Locality::factory()->create(['centre_lat' => 23.04, 'centre_lng' => 72.51]);

        return $this->publishedProperty(['locality_id' => $locality->id]);
    }

    private function url(Property $property): string
    {
        return "/api/v1/admin/properties/{$property->id}/approx-location";
    }

    public function test_moderator_sets_position_and_public_api_serves_it_snapped_to_the_grid(): void
    {
        $property = $this->listingInCentredLocality();

        $this->as($this->admin())->postJson($this->url($property), ['approx_lat' => 23.041234, 'approx_lng' => 72.512345])
            ->assertOk()
            ->assertJsonPath('data.approx_lat', 23.041234)
            ->assertJsonPath('data.approx_lng', 72.512345);

        $this->assertSame(23.041234, $property->fresh()->approx_lat);
        $this->assertTrue(AuditLog::where('action', 'property.approx_location_changed')->exists());

        $public = $this->getJson("/api/v1/properties/{$property->slug}")->assertOk()->json('data');
        $this->assertSame(['lat' => 23.04, 'lng' => 72.513], $public['approx_location']);
        $this->assertArrayNotHasKey('approx_lat', $public);
        $this->assertArrayNotHasKey('approx_lng', $public);

        $listed = collect($this->getJson('/api/v1/properties')->json('data'))->firstWhere('id', $property->id);
        $this->assertSame(['lat' => 23.04, 'lng' => 72.513], $listed['approx_location']);
    }

    public function test_moderator_clears_the_position(): void
    {
        $property = $this->listingInCentredLocality();
        $property->forceFill(['approx_lat' => 23.041, 'approx_lng' => 72.512])->save();

        $this->as($this->admin())->postJson($this->url($property), ['approx_lat' => null, 'approx_lng' => null])->assertOk();

        $this->assertNull($property->fresh()->approx_lat);
        $this->assertNull($this->getJson("/api/v1/properties/{$property->slug}")->json('data.approx_location'));
    }

    public function test_position_far_from_the_locality_centre_is_rejected_with_422(): void
    {
        $property = $this->listingInCentredLocality();

        $this->as($this->admin())->postJson($this->url($property), ['approx_lat' => 23.12, 'approx_lng' => 72.51])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['approx_lat' => "This position is 8.9 km from the centre of {$property->locality->name}. Check the locality or the position."]);
        $this->assertNull($property->fresh()->approx_lat);
    }

    public function test_incomplete_or_out_of_region_position_is_rejected_with_422(): void
    {
        $property = $this->listingInCentredLocality();
        $admin = $this->admin();

        $this->as($admin)->postJson($this->url($property), ['approx_lat' => 23.04])
            ->assertUnprocessable()->assertJsonValidationErrors(['approx_lng']);
        $this->as($admin)->postJson($this->url($property), ['approx_lat' => 19.07, 'approx_lng' => 72.87])
            ->assertUnprocessable()->assertJsonValidationErrors(['approx_lat']);
    }

    public function test_guest_gets_401_and_team_member_without_moderation_gets_403(): void
    {
        $property = $this->listingInCentredLocality();
        $position = ['approx_lat' => 23.041, 'approx_lng' => 72.512];

        $this->postJson($this->url($property), $position)->assertUnauthorized();
        $this->as($this->teamMember())->postJson($this->url($property), $position)->assertForbidden();
        $this->assertNull($property->fresh()->approx_lat);
    }

    public function test_owner_cannot_set_a_position_when_creating_a_listing(): void
    {
        $owner = $this->owner();

        $id = $this->as($owner)->postJson('/api/v1/owner/properties', [
            'title' => 'Sunny 2 BHK near Vastrapur Lake',
            'description' => 'A bright, well-ventilated home close to schools and the lake, with covered parking.',
            'listing_purpose' => 'rent',
            'property_type' => 'apartment',
            'locality_id' => Locality::factory()->create()->id,
            'public_address' => 'Near Vastrapur Lake',
            'private_address' => 'B-402, Example Residency',
            'price' => 18000,
            'area_sqft' => 1100,
            'bedrooms' => 2,
            'bathrooms' => 2,
            'furnishing' => 'semi_furnished',
            'approx_lat' => 23.041,
            'approx_lng' => 72.512,
        ])->assertCreated()->assertJsonMissingPath('data.approx_lat')->json('data.id');

        $this->assertNull(Property::find($id)->approx_lat);
    }
}
