<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('push_subscriptions', function (Blueprint $table) {
            // Existing endpoints remain stored but are not sent notifications until the
            // browser refreshes them from an approved AAPNU HOMES website origin.
            $table->string('site_origin', 255)->nullable()->index()->after('endpoint_hash');
        });
    }

    public function down(): void
    {
        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->dropColumn('site_origin');
        });
    }
};
