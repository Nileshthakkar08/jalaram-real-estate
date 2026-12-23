<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Optional approximate position of a listing, set and verified by the team (never by owners).
 * The public API only ever serves it snapped to a coarse grid, so no exact location is exposed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            $table->decimal('approx_lat', 9, 6)->nullable();
            $table->decimal('approx_lng', 9, 6)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            $table->dropColumn(['approx_lat', 'approx_lng']);
        });
    }
};
