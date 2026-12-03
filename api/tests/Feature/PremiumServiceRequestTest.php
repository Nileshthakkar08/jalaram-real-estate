<?php

namespace Tests\Feature;

use App\Models\PremiumService;
use App\Models\PremiumServiceRequest;
use App\Notifications\PremiumServiceRequestReceived;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class PremiumServiceRequestTest extends TestCase
{
    private function service(array $attributes = []): PremiumService
    {
        return PremiumService::query()->create($attributes + [
            'key' => 'service-'.Str::lower(Str::random(10)),
            'name' => 'Featured Property Promotion',
            'service_type' => 'featured',
            'description' => 'Promote a home to more buyers.',
            'inclusions' => ['Featured placement'],
            'price' => '2000.00',
            'pricing_unit' => 'day',
            'is_active' => true,
            'display_order' => 1,
            'cta_destination' => '/contact?service=featured',
        ]);
    }

    public function test_public_enquiry_uses_the_active_catalogue_and_is_idempotent(): void
    {
        Notification::fake();
        $staff = $this->teamMember();
        $service = $this->service();
        $token = (string) Str::uuid();
        $payload = [
            'service_type' => 'featured',
            'premium_service_id' => $service->id,
            'submission_token' => $token,
            'customer_name' => '<b>Meera Patel</b>',
            'customer_phone' => '+91 98765 43210',
            'property_location' => '<i>Prahlad Nagar</i>',
            'customer_message' => 'Please help promote my apartment.',
            'consent_contact' => true,
            'service_name' => 'FAKE SERVICE NAME',
            'quoted_price' => 1,
            'status' => 'confirmed',
            'admin_notes' => 'untrusted',
        ];

        $response = $this->postJson('/api/v1/premium-service-requests', $payload)
            ->assertCreated()
            ->assertJsonPath('data.duplicate', false)
            ->assertJsonPath('message', 'Thank you for contacting AAPNU HOMES. Our team has received your service request and will contact you shortly.');

        $request = PremiumServiceRequest::query()->firstOrFail();
        $this->assertMatchesRegularExpression('/^AAP-SRV-'.now()->format('Y').'-\d{5}$/', $request->request_number);
        $this->assertSame('Meera Patel', $request->customer_name);
        $this->assertSame('9876543210', $request->customer_phone);
        $this->assertSame($service->name, $request->service_name_snapshot);
        $this->assertSame($service->description, $request->service_description_snapshot);
        $this->assertSame('2000.00', $request->quoted_price);
        $this->assertSame('new_enquiry', $request->status);
        $this->assertNull($request->admin_notes);
        $this->assertSame('request_created', $request->activities()->firstOrFail()->activity_type);
        Notification::assertSentTo($staff, PremiumServiceRequestReceived::class);

        $this->postJson('/api/v1/premium-service-requests', $payload)
            ->assertOk()
            ->assertJsonPath('data.request_number', $response->json('data.request_number'))
            ->assertJsonPath('data.duplicate', true);
        $this->assertSame(1, PremiumServiceRequest::query()->count());
    }

    public function test_public_request_requires_valid_contact_data_and_active_service(): void
    {
        $service = $this->service();
        $base = [
            'service_type' => 'featured', 'premium_service_id' => $service->id,
            'submission_token' => (string) Str::uuid(), 'customer_name' => 'Asha Patel',
            'customer_phone' => '1234567890', 'property_location' => 'Satellite',
            'customer_message' => 'Please call me.', 'consent_contact' => true,
        ];

        $this->postJson('/api/v1/premium-service-requests', $base)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['customer_phone']);
        $this->postJson('/api/v1/premium-service-requests', ['service_type' => 'featured'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['submission_token', 'customer_name', 'customer_phone', 'property_location', 'customer_message', 'consent_contact']);

        $inactive = $this->service(['key' => 'inactive-'.Str::lower(Str::random(8)), 'is_active' => false]);
        $this->postJson('/api/v1/premium-service-requests', [...$base, 'customer_phone' => '9876543210', 'submission_token' => (string) Str::uuid(), 'premium_service_id' => $inactive->id])
            ->assertNotFound();

        $this->assertSame(0, PremiumServiceRequest::query()->count());
    }

    public function test_each_active_service_type_can_receive_a_public_enquiry(): void
    {
        foreach (['featured', 'media', 'verification', 'priority_marketing'] as $index => $serviceType) {
            $service = $this->service([
                'key' => 'service-'.$serviceType,
                'service_type' => $serviceType,
                'name' => 'Service '.$serviceType,
                'price' => $serviceType === 'verification' ? null : '2000.00',
            ]);
            $this->postJson('/api/v1/premium-service-requests', [
                'service_type' => $serviceType,
                'premium_service_id' => $service->id,
                'submission_token' => (string) Str::uuid(),
                'customer_name' => 'Customer '.$index,
                'customer_phone' => '98765432'.str_pad((string) ($index + 10), 2, '0', STR_PAD_LEFT),
                'property_location' => 'Ahmedabad',
                'customer_message' => 'Please contact me about this service.',
                'consent_contact' => true,
            ])->assertCreated();
        }

        $this->assertSame(4, PremiumServiceRequest::query()->count());
        $this->assertSame(['featured', 'media', 'priority_marketing', 'verification'], PremiumServiceRequest::query()->orderBy('service_type_snapshot')->pluck('service_type_snapshot')->all());
    }

    public function test_admin_manages_status_activity_and_partial_offline_payments(): void
    {
        $service = $this->service();
        $this->postJson('/api/v1/premium-service-requests', [
            'service_type' => 'featured', 'premium_service_id' => $service->id,
            'submission_token' => (string) Str::uuid(), 'customer_name' => 'Nisha Shah',
            'customer_phone' => '9876543210', 'property_location' => 'Bodakdev',
            'customer_message' => 'Interested in promotion.', 'consent_contact' => true,
        ])->assertCreated();
        $request = PremiumServiceRequest::query()->firstOrFail();
        $this->as($this->admin());

        $assignedTeamMember = $this->teamMember();
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/assign", ['assigned_to' => $assignedTeamMember->id])
            ->assertOk()
            ->assertJsonPath('data.assigned_to', $assignedTeamMember->id);
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'contacted'])->assertOk();
        $this->postJson("/api/v1/admin/premium-service-requests/{$request->id}/activities", [
            'activity_type' => 'customer_contacted', 'description' => 'Called and discussed timing.',
        ])->assertCreated();
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/details", [
            'quoted_price' => 3000, 'final_amount' => 2500, 'admin_notes' => 'Customer asked for weekday slot.',
        ])->assertOk();
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'quotation_sent'])->assertOk();
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'confirmed'])->assertOk();
        $this->postJson("/api/v1/admin/premium-service-requests/{$request->id}/payments", [
            'amount' => 1000, 'payment_method' => 'upi', 'payment_date' => now()->toDateString(),
            'transaction_reference' => 'UPI-1000',
        ])->assertCreated();
        $this->postJson("/api/v1/admin/premium-service-requests/{$request->id}/payments", [
            'amount' => 1500, 'payment_method' => 'bank_transfer', 'payment_date' => now()->toDateString(),
            'receipt_number' => 'R-1500',
        ])->assertCreated();
        $this->postJson("/api/v1/admin/premium-service-requests/{$request->id}/payments", [
            'amount' => 1, 'payment_method' => 'cash', 'payment_date' => now()->toDateString(),
        ])->assertUnprocessable();

        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'in_progress'])->assertOk();
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'completed'])->assertOk();
        $this->assertSame('completed', $request->fresh()->status);
        $this->assertSame(2, $request->payments()->count());
        $this->assertTrue($request->activities()->where('activity_type', 'payment_recorded')->exists());
    }

    public function test_admin_request_data_is_private_and_status_transitions_are_restricted(): void
    {
        $service = $this->service();
        $this->postJson('/api/v1/premium-service-requests', [
            'service_type' => 'featured', 'premium_service_id' => $service->id,
            'submission_token' => (string) Str::uuid(), 'customer_name' => 'Kiran Shah',
            'customer_phone' => '9876543210', 'property_location' => 'Navrangpura',
            'customer_message' => 'Please contact me.', 'consent_contact' => true,
        ])->assertCreated();
        $request = PremiumServiceRequest::query()->firstOrFail();

        $this->getJson('/api/v1/admin/premium-service-requests')->assertUnauthorized();
        $this->as($this->teamMember());
        $this->getJson('/api/v1/admin/premium-service-requests')->assertForbidden();
        $this->as($this->admin());
        $this->patchJson("/api/v1/admin/premium-service-requests/{$request->id}/status", ['status' => 'completed'])
            ->assertStatus(409);
        $this->assertSame('new_enquiry', $request->fresh()->status);
    }
}
