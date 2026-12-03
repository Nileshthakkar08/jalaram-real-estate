<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table) {
            $table->timestamp('changes_requested_at')->nullable();
            $table->text('changes_requested_reason')->nullable();
            $table->text('suspension_reason')->nullable();
        });
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('whatsapp_opt_in')->default(false);
            $table->timestamp('whatsapp_verified_at')->nullable();
        });

        Schema::create('notification_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('event_type', 80);
            $table->boolean('email_enabled')->default(true);
            $table->boolean('whatsapp_enabled')->default(false);
            $table->timestamps();
            $table->unique(['user_id', 'event_type']);
        });

        Schema::create('notification_outbox', function (Blueprint $table) {
            $table->id();
            $table->string('event_type', 80);
            $table->string('aggregate_type', 80);
            $table->unsignedBigInteger('aggregate_id');
            $table->json('event_payload');
            $table->string('idempotency_key', 190)->unique();
            $table->string('status', 20)->default('pending')->index();
            $table->timestamp('available_at')->index();
            $table->timestamp('processed_at')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();
            $table->index(['aggregate_type', 'aggregate_id']);
        });

        Schema::create('notification_logs', function (Blueprint $table) {
            $table->id();
            $table->string('event_key', 190)->unique();
            $table->string('event_type', 80)->index();
            $table->foreignId('property_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('recipient_type', 20);
            $table->string('recipient', 190);
            $table->string('channel', 20);
            $table->string('template_key', 100);
            $table->string('subject')->nullable();
            $table->string('status', 20)->default('pending')->index();
            $table->string('provider', 40)->nullable();
            $table->string('provider_message_id', 190)->nullable();
            $table->string('idempotency_key', 190)->unique();
            $table->unsignedSmallInteger('attempt_count')->default(0);
            $table->text('error_message')->nullable();
            $table->json('payload_snapshot')->nullable();
            $table->timestamp('scheduled_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
            $table->index(['channel', 'status', 'created_at']);
            $table->index(['event_type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_logs');
        Schema::dropIfExists('notification_outbox');
        Schema::dropIfExists('notification_preferences');
        Schema::table('properties', function (Blueprint $table) {
            $table->dropColumn(['changes_requested_at', 'changes_requested_reason', 'suspension_reason']);
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['whatsapp_opt_in', 'whatsapp_verified_at']);
        });
    }
};
