<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('customer_number', 20)->unique();
            $table->string('type', 20);
            $table->string('name', 150)->comment('Individual name, or primary contact person for companies');
            $table->string('company_name', 150)->nullable();
            $table->string('tax_number', 50)->nullable();
            $table->string('email')->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('website')->nullable();
            $table->string('address_line1', 150)->nullable();
            $table->string('address_line2', 150)->nullable();
            $table->string('city', 100)->nullable();
            $table->string('region', 100)->nullable();
            $table->string('postal_code', 20)->nullable();
            $table->char('country', 2)->nullable()->comment('ISO 3166-1 alpha-2');
            $table->string('status', 20)->default('active');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index('status');
            $table->index('type');
            $table->index('country');
            $table->index('created_at');
        });

        // OWNED BY: the sequence is dropped together with the table (keeps migrate:fresh deterministic).
        DB::statement('CREATE SEQUENCE customer_number_seq OWNED BY customers.customer_number');

        DB::statement(<<<'SQL'
            ALTER TABLE customers
                ADD CONSTRAINT customers_type_check CHECK (type IN ('individual','company')),
                ADD CONSTRAINT customers_status_check CHECK (status IN ('active','inactive','lead')),
                ADD CONSTRAINT customers_company_name_check
                    CHECK (type <> 'company' OR company_name IS NOT NULL),
                ADD CONSTRAINT customers_email_lowercase CHECK (email IS NULL OR email = lower(email)),
                ADD CONSTRAINT customers_country_check CHECK (country IS NULL OR country ~ '^[A-Z]{2}$')
        SQL);

        DB::statement('CREATE INDEX customers_name_trgm ON customers USING gin (name gin_trgm_ops)');
        DB::statement('CREATE INDEX customers_company_name_trgm ON customers USING gin (company_name gin_trgm_ops)');
        DB::statement('CREATE INDEX customers_email_trgm ON customers USING gin (email gin_trgm_ops)');
    }

    public function down(): void
    {
        Schema::dropIfExists('customers');
    }
};
