<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Optional, team-verified centre point of each locality. Used only to suggest the nearest
 * locality to a visitor (compared in their browser) and never for individual properties.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('localities', function (Blueprint $table) {
            $table->decimal('centre_lat', 9, 6)->nullable()->after('image_url');
            $table->decimal('centre_lng', 9, 6)->nullable()->after('centre_lat');
        });
    }

    public function down(): void
    {
        Schema::table('localities', function (Blueprint $table) {
            $table->dropColumn(['centre_lat', 'centre_lng']);
        });
    }
};
