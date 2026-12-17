<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('type', 10);
            $table->string('description', 255)->nullable();
            $table->char('color', 7)->default('#64748B');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['name', 'type']);
            // Target of the composite FK from transactions: guarantees category type = transaction type.
            $table->unique(['id', 'type']);
        });

        DB::statement(<<<'SQL'
            ALTER TABLE financial_categories
                ADD CONSTRAINT financial_categories_type_check CHECK (type IN ('income','expense')),
                ADD CONSTRAINT financial_categories_color_check CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
        SQL);

        Schema::create('transactions', function (Blueprint $table) {
            $table->id();
            $table->string('reference', 30)->unique();
            $table->string('type', 10);
            $table->unsignedBigInteger('category_id');
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->decimal('amount', 14, 2);
            $table->date('transaction_date');
            $table->string('payment_method', 20);
            $table->string('payee', 150)->nullable()->comment('Vendor / recipient for expenses');
            $table->string('description', 500);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign(['category_id', 'type'])
                ->references(['id', 'type'])->on('financial_categories')
                ->restrictOnDelete(); // ON UPDATE NO ACTION: a used category cannot change type

            $table->index('category_id');
            $table->index('transaction_date');
            $table->index('payment_method');
        });

        // OWNED BY: the sequence is dropped together with the table (keeps migrate:fresh deterministic).
        DB::statement('CREATE SEQUENCE transaction_reference_seq OWNED BY transactions.reference');

        DB::statement(<<<'SQL'
            ALTER TABLE transactions
                ADD CONSTRAINT transactions_type_check CHECK (type IN ('income','expense')),
                ADD CONSTRAINT transactions_amount_check CHECK (amount > 0),
                ADD CONSTRAINT transactions_payment_method_check
                    CHECK (payment_method IN ('cash','bank_transfer','card','mobile_money','cheque','other'))
        SQL);

        // Summaries/charts always filter live rows by type and date range.
        DB::statement('CREATE INDEX transactions_live_type_date_idx ON transactions (type, transaction_date) WHERE deleted_at IS NULL');
        DB::statement('CREATE INDEX transactions_customer_date_idx ON transactions (customer_id, transaction_date) WHERE customer_id IS NOT NULL');
        DB::statement('CREATE INDEX transactions_recorded_by_idx ON transactions (recorded_by)');
        DB::statement('CREATE INDEX transactions_description_trgm ON transactions USING gin (description gin_trgm_ops)');
    }

    public function down(): void
    {
        Schema::dropIfExists('transactions');
        Schema::dropIfExists('financial_categories');
    }
};
