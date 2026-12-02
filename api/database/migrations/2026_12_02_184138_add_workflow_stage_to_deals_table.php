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
        Schema::table('deals', function (Blueprint $table) {
            $table->string('workflow_stage', 40)->nullable()->after('status')->index();
        });

        DB::table('deals')->where('status', 'negotiation')->update(['workflow_stage' => 'negotiation_started']);
        DB::table('deals')->where('status', 'agreement_pending')->update(['workflow_stage' => 'deal_confirmed']);
        DB::table('deals')->where('status', 'closed_won')->update(['workflow_stage' => 'transaction_completed']);

        DB::table('deals')->whereIn('status', ['negotiation', 'agreement_pending'])
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('brokerage_agreements as a')
                ->whereColumn('a.deal_id', 'deals.id')->whereNull('a.deleted_at')->whereNotNull('a.agreed_amount'))
            ->update(['workflow_stage' => 'brokerage_agreed']);

        DB::table('deals')->where('status', 'closed_won')
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('brokerage_agreements as a')
                ->whereColumn('a.deal_id', 'deals.id')->whereNull('a.deleted_at')->whereRaw('(a.amount_received - a.amount_refunded) > 0'))
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('brokerage_agreements as a')
                ->whereColumn('a.deal_id', 'deals.id')->whereNull('a.deleted_at')->where('a.outstanding_amount', '>', 0))
            ->update(['workflow_stage' => 'brokerage_payment_recorded']);

        DB::table('deals')->where('status', 'closed_won')
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('brokerage_agreements as a')
                ->whereColumn('a.deal_id', 'deals.id')->whereNull('a.deleted_at')->whereRaw('(a.amount_received - a.amount_refunded) > 0'))
            ->whereNotExists(fn ($query) => $query->selectRaw('1')->from('brokerage_agreements as a')
                ->whereColumn('a.deal_id', 'deals.id')->whereNull('a.deleted_at')->where('a.outstanding_amount', '>', 0))
            ->update(['workflow_stage' => 'deal_closed']);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('deals', function (Blueprint $table) {
            $table->dropIndex(['workflow_stage']);
            $table->dropColumn('workflow_stage');
        });
    }
};
