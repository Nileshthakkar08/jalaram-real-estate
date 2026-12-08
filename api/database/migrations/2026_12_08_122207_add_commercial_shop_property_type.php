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
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot', 'commercial'])->change();
        });

        Schema::table('brokerage_rules', function (Blueprint $table) {
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot', 'commercial'])->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $hasCommercialProperties = DB::table('properties')->where('property_type', 'commercial')->exists();
        $hasCommercialRules = DB::table('brokerage_rules')->where('property_type', 'commercial')->exists();

        if ($hasCommercialProperties || $hasCommercialRules) {
            throw new RuntimeException('Cannot remove commercial while commercial properties or brokerage rules still exist.');
        }

        Schema::table('properties', function (Blueprint $table) {
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot'])->change();
        });

        Schema::table('brokerage_rules', function (Blueprint $table) {
            $table->enum('property_type', ['apartment', 'independent_house', 'villa', 'plot'])->nullable()->change();
        });
    }
};
