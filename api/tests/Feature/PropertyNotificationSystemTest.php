<?php

namespace Tests\Feature;

use App\Models\NotificationOutbox;
use App\Models\Property;
use App\Models\Setting;
use App\Models\User;
use App\Services\PropertyNotificationOutbox;
use Tests\TestCase;

class PropertyNotificationSystemTest extends TestCase
{
    private function draftWithMedia(User $owner): Property
    {
        $property = Property::factory()->create(['owner_id' => $owner->id, 'status' => 'draft']);
        $property->images()->create(['disk' => 'public', 'path' => 'test/home.jpg', 'mime_type' => 'image/jpeg', 'size_bytes' => 20]);
        return $property;
    }

    public function test_submit_and_approval_write_distinct_idempotent_outbox_events(): void
    {
        $owner = $this->owner();
        $property = $this->draftWithMedia($owner);
        Setting::create(['key' => 'auto_approve_listings', 'value' => 'off']);

        $this->as($owner)->postJson("/api/v1/owner/properties/{$property->id}/submit")
            ->assertOk()->assertJsonPath('data.status', 'pending');
        $this->assertDatabaseHas('notification_outbox', ['event_type' => 'property.submitted', 'aggregate_id' => $property->id]);
        app(PropertyNotificationOutbox::class)->record($property->fresh(), 'property.submitted');
        $this->assertSame(1, NotificationOutbox::query()->where('aggregate_id', $property->id)->where('event_type', 'property.submitted')->count());

        $admin = $this->admin();
        $this->as($admin)->postJson("/api/v1/admin/properties/{$property->id}/approve")
            ->assertOk()->assertJsonPath('data.status', 'published');
        $this->assertDatabaseHas('notification_outbox', ['event_type' => 'property.approved', 'aggregate_id' => $property->id]);
        $this->assertDatabaseMissing('notification_outbox', ['event_type' => 'property.published', 'aggregate_id' => $property->id]);

        $this->assertSame(2, NotificationOutbox::query()->where('aggregate_id', $property->id)->count());
    }

    public function test_request_changes_keeps_pending_status_and_records_reason(): void
    {
        $owner = $this->owner();
        $property = $this->draftWithMedia($owner);
        $this->as($owner)->postJson("/api/v1/owner/properties/{$property->id}/submit")->assertOk();

        $this->as($this->admin())->postJson("/api/v1/admin/properties/{$property->id}/request-changes", ['reason' => 'Please add a clearer front elevation photo.'])
            ->assertOk()->assertJsonPath('data.status', 'pending');

        $this->assertDatabaseHas('notification_outbox', ['event_type' => 'property.changes_requested', 'aggregate_id' => $property->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'property.changes_requested', 'reason' => 'Please add a clearer front elevation photo.']);
    }

    public function test_only_administrators_can_view_notification_delivery_history(): void
    {
        $this->as($this->owner())->getJson('/api/v1/admin/notification-management')->assertForbidden();
        $this->as($this->admin())->getJson('/api/v1/admin/notification-management')->assertOk()
            ->assertJsonStructure(['summary' => ['total', 'sent', 'failed', 'pending', 'email', 'whatsapp'], 'data' => ['data']]);
    }
}
