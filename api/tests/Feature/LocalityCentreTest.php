<?php

namespace Tests\Feature;

use App\Models\Locality;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LocalityCentreTest extends TestCase
{
    use RefreshDatabase;

    private function signInAdmin(): User
    {
        $admin = User::factory()->admin()->create();
        $this->as($admin);

        return $admin;
    }

    public function test_admin_sets_a_centre_and_the_public_api_shows_it_rounded(): void
    {
        $this->signInAdmin();
        $created = $this->postJson('/api/v1/admin/localities', [
            'name' => 'Vastral', 'is_active' => true, 'centre_lat' => 23.004567, 'centre_lng' => 72.661234,
        ])->assertCreated();
        // The admin sees the exact values they entered.
        $this->assertEqualsWithDelta(23.004567, $created->json('data.centre_lat'), 0.0000001);

        $this->signOut();
        $public = collect($this->getJson('/api/v1/localities')->assertOk()->json('data'))->firstWhere('slug', 'vastral');
        $this->assertSame(['lat' => 23.005, 'lng' => 72.661], $public['centre']);
        $this->assertArrayNotHasKey('centre_lat', $public);
        $this->assertArrayNotHasKey('centre_lng', $public);
    }

    private function signOut(): void
    {
        $this->app['auth']->guard('web')->logout();
        $this->app['auth']->forgetGuards();
    }

    public function test_centre_is_null_until_set(): void
    {
        Locality::create(['name' => 'Bopal', 'slug' => 'bopal', 'is_active' => true]);
        $public = collect($this->getJson('/api/v1/localities')->json('data'))->firstWhere('slug', 'bopal');
        $this->assertNull($public['centre']);
    }

    public function test_centre_must_be_complete_and_inside_the_region(): void
    {
        $this->signInAdmin();
        $this->postJson('/api/v1/admin/localities', ['name' => 'Half', 'centre_lat' => 23.0])
            ->assertUnprocessable()->assertJsonValidationErrors('centre_lng');
        $this->postJson('/api/v1/admin/localities', ['name' => 'Far', 'centre_lat' => 19.07, 'centre_lng' => 72.87])
            ->assertUnprocessable()->assertJsonValidationErrors('centre_lat');
        $locality = Locality::create(['name' => 'Gota', 'slug' => 'gota', 'is_active' => true, 'centre_lat' => 23.1, 'centre_lng' => 72.54]);
        $this->putJson("/api/v1/admin/localities/{$locality->id}", ['name' => 'Gota', 'centre_lat' => null, 'centre_lng' => null])->assertOk();
        $this->assertNull($locality->fresh()->centre_lat);
    }
}
