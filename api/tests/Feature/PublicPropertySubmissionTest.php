<?php

namespace Tests\Feature;

use App\Models\Amenity;
use App\Models\Lead;
use App\Models\Locality;
use App\Models\NotificationLog;
use App\Models\NotificationOutbox;
use App\Models\Property;
use App\Models\Setting;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Services\PropertyNotificationOutbox;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PublicPropertySubmissionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        config(['filesystems.image_processing_wait' => 0.3]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'title' => '3 BHK apartment near Judges Bungalow Road',
            'description' => 'Bright corner flat with two balconies, covered parking and a lift.',
            'listing_purpose' => 'sale',
            'property_type' => 'apartment',
            'locality_id' => Locality::factory()->create()->id,
            'public_address' => 'Near Judges Bungalow Road',
            'private_address' => 'Flat 402, Example Residency',
            'price' => 8500000,
            'area_sqft' => 1450,
            'bedrooms' => 3,
            'amenity_ids' => [Amenity::query()->firstOrCreate(['slug' => 'lift'], ['name' => 'Lift', 'is_active' => true])->id],
            'contact_name' => 'Nisha Patel',
            'contact_phone' => '+91 98250 11122',
            'contact_email' => 'nisha@example.com',
            'consent_contact' => '1',
            'source_page' => '/post-property',
            'images' => [UploadedFile::fake()->image('room.jpg', 800, 600)],
        ], $overrides);
    }

    public function test_visitor_lists_a_property_without_an_account_and_it_waits_for_review(): void
    {
        Setting::create(['key' => 'auto_approve_listings', 'value' => 'all']);

        $response = $this->post('/api/v1/property-submissions', $this->payload(), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('message', 'Thank you. Your listing has been received. Our team will call you to verify the details before it goes live.');

        $property = Property::sole();
        $response->assertJsonPath('data.reference', $property->reference_code);
        $this->assertSame('pending', $property->status);
        $this->assertTrue($property->owner->isGuestListingAccount());
        $this->assertSame('Nisha Patel', $property->owner_contact_name);
        $this->assertSame('+91 98250 11122', $property->owner_contact_phone);
        $this->assertSame('nisha@example.com', $property->owner_contact_email);
        $this->assertSame(1, $property->images()->count());
        $this->assertSame(1, $property->amenities()->count());
        $this->assertStringContainsString('without an owner account', implode(' ', $property->review_flags));
        Storage::disk('public')->assertExists($property->images()->sole()->path);

        $lead = Lead::sole();
        $this->assertSame('sell', $lead->interest);
        $this->assertNull($lead->property_id);
        $this->assertSame('nisha@example.com', $lead->email);
        $this->assertSame($property->locality_id, $lead->preferred_locality_id);
        $this->assertStringContainsString($property->reference_code, $lead->requirements);

        $this->assertDatabaseHas('notification_outbox', ['event_type' => 'property.submitted', 'aggregate_id' => $property->id]);
    }

    public function test_every_submission_uses_the_same_system_account_which_cannot_be_used_to_sign_in(): void
    {
        Notification::fake();
        $this->post('/api/v1/property-submissions', $this->payload(), ['Accept' => 'application/json'])->assertCreated();
        $this->post('/api/v1/property-submissions', $this->payload(['contact_phone' => '9825022233']), ['Accept' => 'application/json'])->assertCreated();

        $account = User::sole();
        $this->assertSame(2, $account->properties()->count());

        $this->postJson('/api/v1/auth/forgot-password', ['email' => User::GUEST_LISTING_EMAIL])->assertOk();
        Notification::assertNotSentTo($account, ResetPasswordNotification::class);
    }

    public function test_visitor_cannot_choose_the_status_owner_or_contact_fields(): void
    {
        $owner = $this->owner();

        $this->post('/api/v1/property-submissions', $this->payload([
            'status' => 'published',
            'owner_id' => $owner->id,
            'is_featured' => '1',
            'owner_contact_phone' => '9000000000',
        ]), ['Accept' => 'application/json'])->assertCreated();

        $property = Property::sole();
        $this->assertSame('pending', $property->status);
        $this->assertNotSame($owner->id, $property->owner_id);
        $this->assertFalse($property->is_featured);
        $this->assertSame('+91 98250 11122', $property->owner_contact_phone);
    }

    public function test_contact_details_description_photos_and_consent_are_required(): void
    {
        $this->post('/api/v1/property-submissions', $this->payload([
            'contact_name' => '',
            'contact_phone' => '12345',
            'contact_email' => '',
            'description' => 'Too short',
            'images' => [],
            'consent_contact' => '0',
        ]), ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['contact_name', 'contact_phone', 'contact_email', 'description', 'images', 'consent_contact']);

        $this->assertSame(0, Property::count());
        $this->assertSame(0, Lead::count());
        $this->assertSame(0, User::count());
    }

    public function test_non_image_uploads_and_filled_honeypot_are_rejected(): void
    {
        $this->post('/api/v1/property-submissions', $this->payload([
            'images' => [UploadedFile::fake()->create('notes.pdf', 10, 'application/pdf')],
            'website' => 'http://spam.example',
        ]), ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['images.0', 'website']);

        $this->assertSame(0, Property::count());
    }

    public function test_team_is_notified_and_the_system_account_is_not(): void
    {
        Mail::fake();
        Setting::create(['key' => 'notification_admin_emails', 'value' => 'team@example.com']);

        $this->post('/api/v1/property-submissions', $this->payload(), ['Accept' => 'application/json'])->assertCreated();
        app(PropertyNotificationOutbox::class)->process(NotificationOutbox::query()->where('event_type', 'property.submitted')->sole());

        $this->assertSame(0, NotificationLog::query()->where('recipient_type', 'owner')->count());
        $this->assertSame(['team@example.com'], NotificationLog::query()->where('recipient_type', 'admin')->pluck('recipient')->all());
    }
}
