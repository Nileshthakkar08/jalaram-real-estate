<?php

namespace Tests\Feature;

use App\Models\Lead;
use App\Models\Locality;
use App\Models\Property;
use App\Models\User;
use Tests\TestCase;

class PublicSellerLeadTest extends TestCase
{
    private ?int $locality = null;

    /**
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Nisha Patel',
            'phone' => '+91 98250 11122',
            'email' => 'nisha@example.com',
            'preferred_locality_id' => $this->locality ??= Locality::factory()->create()->id,
            'listing_purpose' => 'sale',
            'property_type' => 'apartment',
            'preferred_bhk' => 3,
            'area_sqft' => 1450,
            'expected_price' => 8500000,
            'details' => 'Corner flat, <b>east facing</b>.',
            'consent_contact' => true,
            'source_page' => '/',
        ], $overrides);
    }

    public function test_guest_can_submit_a_property_and_it_becomes_a_sell_lead_without_an_account(): void
    {
        $payload = $this->payload(['interest' => 'buy', 'property_id' => $this->publishedProperty()->id, 'status' => 'won']);
        $users = User::count();
        $properties = Property::count();

        $this->postJson('/api/v1/seller-leads', $payload)
            ->assertCreated()
            ->assertJsonPath('data.duplicate', false)
            ->assertJsonPath('message', 'Thank you. Our team will call you to verify the details and list your property.');

        $lead = Lead::sole();
        $this->assertSame('sell', $lead->interest);
        $this->assertNull($lead->property_id);
        $this->assertSame('new', $lead->status);
        $this->assertSame('nisha@example.com', $lead->email);
        $this->assertSame($payload['preferred_locality_id'], $lead->preferred_locality_id);
        $this->assertSame(3, $lead->preferred_bhk);
        $this->assertNull($lead->budget_max);
        $this->assertSame("Sell · Apartment · 3 BHK · 1450 sq ft · Expected ₹8,500,000\n\nCorner flat, east facing.", $lead->requirements);
        $this->assertSame(User::count(), $users);
        $this->assertSame(Property::count(), $properties);
    }

    public function test_rent_out_is_recorded_in_the_summary(): void
    {
        $this->postJson('/api/v1/seller-leads', $this->payload([
            'listing_purpose' => 'rent', 'property_type' => 'commercial', 'preferred_bhk' => null,
            'area_sqft' => null, 'expected_price' => null, 'details' => null,
        ]))->assertCreated();

        $this->assertSame('Rent out · Commercial', Lead::sole()->requirements);
    }

    public function test_contact_details_locality_and_property_type_are_required(): void
    {
        $this->postJson('/api/v1/seller-leads', ['website' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'name', 'phone', 'consent_contact', 'listing_purpose', 'property_type',
                'email' => 'Enter your email address.',
                'preferred_locality_id' => 'Choose the area your property is in.',
            ]);

        $this->assertSame(0, Lead::count());
    }

    public function test_invalid_values_and_the_honeypot_are_rejected(): void
    {
        $this->postJson('/api/v1/seller-leads', $this->payload([
            'email' => 'not-an-email', 'phone' => '12345', 'preferred_locality_id' => 999999,
            'property_type' => 'castle', 'listing_purpose' => 'lease', 'website' => 'http://spam',
        ]))->assertUnprocessable()->assertJsonValidationErrors([
            'email', 'phone', 'preferred_locality_id', 'property_type', 'listing_purpose', 'website',
        ]);

        $this->assertSame(0, Lead::count());
    }

    public function test_a_second_property_from_the_same_phone_is_added_to_the_open_lead(): void
    {
        $this->postJson('/api/v1/seller-leads', $this->payload())->assertCreated();
        $this->postJson('/api/v1/seller-leads', $this->payload(['property_type' => 'plot', 'preferred_bhk' => null, 'details' => null]))
            ->assertOk()
            ->assertJsonPath('data.duplicate', true);

        $lead = Lead::sole();
        $this->assertStringContainsString('Sell · Plot · 1450 sq ft', $lead->activities()->where('type', 'note')->sole()->body);
    }
}
