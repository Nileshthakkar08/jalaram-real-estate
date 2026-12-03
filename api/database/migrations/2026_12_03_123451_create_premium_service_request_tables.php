<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('premium_service_requests', function (Blueprint $table) {
            $table->id();
            $table->string('request_number', 32)->unique();
            $table->uuid('submission_token')->unique();
            $table->foreignId('premium_service_id')->nullable()->constrained()->nullOnDelete();
            $table->string('service_key_snapshot', 80);
            $table->string('service_type_snapshot', 32)->index();
            $table->string('service_name_snapshot', 120);
            $table->text('service_description_snapshot')->nullable();
            $table->string('pricing_unit', 20)->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->string('customer_name', 120);
            $table->string('customer_phone', 24)->index();
            $table->string('property_location', 180);
            $table->text('customer_message');
            $table->decimal('quoted_price', 12, 2)->nullable();
            $table->decimal('final_amount', 12, 2)->nullable();
            $table->string('status', 32)->default('new_enquiry')->index();
            $table->timestamp('next_follow_up_at')->nullable()->index();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->text('admin_notes')->nullable();
            $table->timestamps();
            $table->index(['service_key_snapshot', 'status', 'created_at'], 'premium_request_filter_idx');
        });

        Schema::create('premium_service_request_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('premium_service_request_id')->constrained('premium_service_requests', indexName: 'psr_activity_fk')->cascadeOnDelete();
            $table->string('activity_type', 48);
            $table->text('description');
            $table->string('old_status', 32)->nullable();
            $table->string('new_status', 32)->nullable();
            $table->foreignId('performed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['premium_service_request_id', 'created_at'], 'premium_request_activity_idx');
        });

        Schema::create('premium_service_request_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('premium_service_request_id')->constrained('premium_service_requests', indexName: 'psr_payment_fk')->restrictOnDelete();
            $table->decimal('amount', 12, 2);
            $table->string('payment_method', 24);
            $table->string('transaction_reference', 120)->nullable();
            $table->string('receipt_number', 80)->nullable();
            $table->date('payment_date');
            $table->string('receipt_file_path', 500)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->index(['premium_service_request_id', 'payment_date'], 'premium_request_payment_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('premium_service_request_payments');
        Schema::dropIfExists('premium_service_request_activities');
        Schema::dropIfExists('premium_service_requests');
    }
};
