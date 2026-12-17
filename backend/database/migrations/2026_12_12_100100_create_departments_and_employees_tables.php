<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('departments', function (Blueprint $table) {
            $table->id();
            $table->string('code', 10)->unique();
            $table->string('name', 100)->unique();
            $table->text('description')->nullable();
            // manager_id FK is added below, once employees exists (circular reference).
            $table->unsignedBigInteger('manager_id')->nullable()->index();
            $table->timestamps();
        });

        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->string('employee_number', 20)->unique();
            $table->foreignId('user_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->foreignId('department_id')->constrained()->restrictOnDelete();
            $table->string('first_name', 60);
            $table->string('last_name', 60);
            $table->string('email');
            $table->string('phone', 30)->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('gender', 20)->nullable();
            $table->text('address')->nullable();
            $table->string('job_title', 100);
            $table->string('employment_type', 20);
            $table->string('status', 20)->default('active');
            $table->date('hire_date');
            $table->date('termination_date')->nullable();
            $table->decimal('salary', 14, 2)->comment('Annual gross salary in system currency');
            $table->string('emergency_contact_name', 120)->nullable();
            $table->string('emergency_contact_phone', 30)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'department_id']);
            $table->index('hire_date');
            $table->index('employment_type');
        });

        // OWNED BY: the sequence is dropped together with the table (keeps migrate:fresh deterministic).
        DB::statement('CREATE SEQUENCE employee_number_seq OWNED BY employees.employee_number');

        Schema::table('departments', function (Blueprint $table) {
            $table->foreign('manager_id')->references('id')->on('employees')->nullOnDelete();
        });

        DB::statement(<<<'SQL'
            ALTER TABLE employees
                ADD CONSTRAINT employees_status_check
                    CHECK (status IN ('active','probation','on_leave','suspended','terminated')),
                ADD CONSTRAINT employees_employment_type_check
                    CHECK (employment_type IN ('full_time','part_time','contract','intern')),
                ADD CONSTRAINT employees_gender_check
                    CHECK (gender IS NULL OR gender IN ('male','female','other','undisclosed')),
                ADD CONSTRAINT employees_salary_check CHECK (salary >= 0),
                ADD CONSTRAINT employees_email_lowercase CHECK (email = lower(email)),
                ADD CONSTRAINT employees_termination_check
                    CHECK ((status = 'terminated') = (termination_date IS NOT NULL)),
                ADD CONSTRAINT employees_termination_after_hire_check
                    CHECK (termination_date IS NULL OR termination_date >= hire_date),
                ADD CONSTRAINT employees_dob_before_hire_check
                    CHECK (date_of_birth IS NULL OR date_of_birth < hire_date)
        SQL);

        // Email must be unique among current employees; a soft-deleted record releases it.
        DB::statement('CREATE UNIQUE INDEX employees_email_unique_active ON employees (email) WHERE deleted_at IS NULL');

        // Fuzzy search on full name and email (used with ILIKE '%term%').
        DB::statement("CREATE INDEX employees_full_name_trgm ON employees USING gin ((first_name || ' ' || last_name) gin_trgm_ops)");
        DB::statement('CREATE INDEX employees_email_trgm ON employees USING gin (email gin_trgm_ops)');
    }

    public function down(): void
    {
        Schema::table('departments', fn (Blueprint $table) => $table->dropForeign(['manager_id']));
        Schema::dropIfExists('employees');
        Schema::dropIfExists('departments');
    }
};
