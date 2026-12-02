<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('premium_services', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('name');
            $table->string('service_type', 32)->index();
            $table->text('description')->nullable();
            $table->json('inclusions')->nullable();
            $table->decimal('price', 12, 2)->default(0);
            $table->string('pricing_unit', 20)->default('flat');
            $table->unsignedSmallInteger('duration_days')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('premium_service_orders', function (Blueprint $table) {
            $table->id();
            $table->string('reference_code', 32)->unique();
            $table->foreignId('premium_service_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('property_id')->constrained()->cascadeOnDelete();
            $table->string('service_type', 32)->index();
            $table->string('service_name');
            $table->json('package_snapshot');
            $table->unsignedSmallInteger('duration_days')->nullable();
            $table->decimal('amount', 12, 2);
            $table->string('payment_status', 24)->default('unpaid')->index();
            $table->string('status', 32)->default('requested')->index();
            $table->timestamp('starts_at')->nullable()->index();
            $table->timestamp('ends_at')->nullable()->index();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('scheduled_at')->nullable();
            $table->text('admin_remarks')->nullable();
            $table->unsignedSmallInteger('revision_count')->default(0);
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->index(['property_id', 'service_type', 'payment_status', 'status', 'starts_at', 'ends_at'], 'premium_active_featured_idx');
        });

        Schema::create('premium_service_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('premium_service_orders')->cascadeOnDelete();
            $table->string('entry_type', 16)->default('payment');
            $table->decimal('amount', 12, 2);
            $table->string('method', 40)->nullable();
            $table->string('reference', 120)->nullable();
            $table->uuid('idempotency_key')->unique();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('recorded_at');
            $table->timestamps();
        });

        Schema::create('premium_service_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('premium_service_orders')->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 48);
            $table->string('from_status', 32)->nullable();
            $table->string('to_status', 32)->nullable();
            $table->text('remarks')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
        });

        Schema::create('premium_service_assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('premium_service_orders')->cascadeOnDelete();
            $table->foreignId('uploaded_by')->constrained('users')->cascadeOnDelete();
            $table->string('asset_type', 24);
            $table->string('disk', 64);
            $table->string('path', 512);
            $table->string('mime_type', 120);
            $table->unsignedBigInteger('size_bytes');
            $table->string('review_status', 24)->default('pending');
            $table->text('review_note')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('premium_service_assets');
        Schema::dropIfExists('premium_service_events');
        Schema::dropIfExists('premium_service_payments');
        Schema::dropIfExists('premium_service_orders');
        Schema::dropIfExists('premium_services');
    }
};
