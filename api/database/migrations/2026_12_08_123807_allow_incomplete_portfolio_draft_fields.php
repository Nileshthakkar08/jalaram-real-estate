<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            $table->enum('listing_purpose', ['sale', 'rent'])->nullable()->change();
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot', 'commercial'])->nullable()->change();
            $table->foreignId('locality_id')->nullable()->change();
            $table->string('public_address', 200)->nullable()->change();
            $table->decimal('price', 14, 2)->nullable()->change();
            $table->unsignedInteger('area_sqft')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $hasIncompleteProperties = DB::table('properties')
            ->where(fn ($query) => $query
                ->whereNull('listing_purpose')
                ->orWhereNull('property_type')
                ->orWhereNull('locality_id')
                ->orWhereNull('public_address')
                ->orWhereNull('price')
                ->orWhereNull('area_sqft'))
            ->exists();

        if ($hasIncompleteProperties) {
            throw new RuntimeException('Cannot require portfolio draft fields while incomplete property records still exist.');
        }

        Schema::table('properties', function (Blueprint $table) {
            $table->enum('listing_purpose', ['sale', 'rent'])->change();
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot', 'commercial'])->change();
            $table->foreignId('locality_id')->nullable(false)->change();
            $table->string('public_address', 200)->change();
            $table->decimal('price', 14, 2)->change();
            $table->unsignedInteger('area_sqft')->change();
        });
    }
};
