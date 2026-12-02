<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('premium_services', function (Blueprint $table) {
            $table->decimal('price', 12, 2)->nullable()->default(null)->change();
            $table->unsignedSmallInteger('display_order')->default(0)->index();
            $table->string('cta_destination', 255)->nullable();
        });

        $now = now();
        $services = [
            [
                'key' => 'featured-promotion',
                'name' => 'Featured Property Promotion',
                'service_type' => 'featured',
                'description' => 'Get enhanced visibility for your property and attract more potential buyers and tenants.',
                'inclusions' => ['Featured placement in property discovery', 'Promotion duration selected per property'],
                'price' => 2000,
                'pricing_unit' => 'day',
                'duration_days' => 1,
                'display_order' => 1,
                'cta_destination' => '/dashboard/services?service_type=featured',
            ],
            [
                'key' => 'professional-photography-video',
                'name' => 'Professional Photography & Video',
                'service_type' => 'media',
                'description' => 'Professional property photography and video presentation, including Instagram Reels, Facebook Reels and YouTube Shorts.',
                'inclusions' => ['Professional property photography', 'Short-form video presentation for social channels'],
                'price' => 3000,
                'pricing_unit' => 'flat',
                'duration_days' => null,
                'display_order' => 2,
                'cta_destination' => '/dashboard/services?service_type=media',
            ],
            [
                'key' => 'verification-coordination',
                'name' => 'Property Verification Coordination',
                'service_type' => 'verification',
                'description' => 'Get assistance coordinating property-document verification and related checks.',
                'inclusions' => ['Coordination support for property-document checks'],
                'price' => null,
                'pricing_unit' => 'flat',
                'duration_days' => null,
                'display_order' => 3,
                'cta_destination' => '/contact?service=verification',
            ],
            [
                'key' => 'priority-marketing',
                'name' => 'Priority Marketing',
                'service_type' => 'priority_marketing',
                'description' => 'Give your property additional promotional attention through AAPNU HOMES marketing services.',
                'inclusions' => ['Additional promotional attention through AAPNU HOMES'],
                'price' => null,
                'pricing_unit' => 'flat',
                'duration_days' => null,
                'display_order' => 4,
                'cta_destination' => '/contact?service=priority_marketing',
            ],
        ];

        foreach ($services as $service) {
            DB::table('premium_services')->updateOrInsert(
                ['key' => $service['key']],
                [
                    ...$service,
                    'inclusions' => json_encode($service['inclusions']),
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            );
        }
    }

    public function down(): void
    {
        DB::table('premium_services')->whereNull('price')->update(['price' => 0]);
        Schema::table('premium_services', function (Blueprint $table) {
            $table->dropColumn(['display_order', 'cta_destination']);
            $table->decimal('price', 12, 2)->default(0)->change();
        });
    }
};
