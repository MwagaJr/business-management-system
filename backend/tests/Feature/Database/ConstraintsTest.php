<?php

/*
 * Business rules guaranteed by PostgreSQL itself, independent of application code.
 * Each test bypasses Eloquent validation with a raw write and expects the
 * database to reject it.
 */

use App\Enums\CustomerStatus;
use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use App\Enums\PaymentMethod;
use App\Enums\StockMovementType;
use App\Models\Customer;
use App\Models\Department;
use App\Models\Employee;
use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;

describe('employees', function () {
    it('requires a termination date exactly when status is terminated', function () {
        $employee = Employee::factory()->create();

        expectConstraintViolation('employees_termination_check',
            fn () => DB::table('employees')->where('id', $employee->id)->update(['status' => 'terminated']));

        expectConstraintViolation('employees_termination_check',
            fn () => DB::table('employees')->where('id', $employee->id)->update(['termination_date' => now()->toDateString()]));
    });

    it('rejects a termination date before the hire date', function () {
        $employee = Employee::factory()->create(['hire_date' => '2024-06-01']);

        expectConstraintViolation('employees_termination_after_hire_check',
            fn () => DB::table('employees')->where('id', $employee->id)
                ->update(['status' => 'terminated', 'termination_date' => '2024-05-31']));
    });

    it('rejects unknown statuses and negative salaries', function () {
        $employee = Employee::factory()->create();

        expectConstraintViolation('employees_status_check',
            fn () => DB::table('employees')->where('id', $employee->id)->update(['status' => 'retired']));

        expectConstraintViolation('employees_salary_check',
            fn () => DB::table('employees')->where('id', $employee->id)->update(['salary' => -1]));
    });

    it('releases an email for reuse once the employee is soft-deleted', function () {
        $first = Employee::factory()->create(['email' => 'jane.doe@example.test']);

        expectConstraintViolation('employees_email_unique_active',
            fn () => Employee::factory()->create(['email' => 'jane.doe@example.test']));

        $first->delete();

        expect(Employee::factory()->create(['email' => 'JANE.DOE@example.test'])->email)
            ->toBe('jane.doe@example.test');
    });

    it('prevents deleting a department that still has employees', function () {
        $employee = Employee::factory()->create();

        expectConstraintViolation('employees_department_id_foreign',
            fn () => DB::table('departments')->where('id', $employee->department_id)->delete());
    });
});

describe('customers', function () {
    it('requires a company name for company customers', function () {
        expectConstraintViolation('customers_company_name_check',
            fn () => Customer::factory()->create(['type' => 'company', 'company_name' => null]));
    });

    it('only accepts ISO alpha-2 country codes', function () {
        $customer = Customer::factory()->create();

        expectConstraintViolation('customers_country_check',
            fn () => DB::table('customers')->where('id', $customer->id)->update(['country' => 'us']));
    });
});

describe('transactions', function () {
    it('rejects zero and negative amounts', function (string $amount) {
        expectConstraintViolation('transactions_amount_check',
            fn () => Transaction::factory()->create(['amount' => $amount]));
    })->with(['0', '-10.00']);

    it('rejects a category whose type differs from the transaction type', function () {
        $expenseCategory = FinancialCategory::factory()->expense()->create();

        expectConstraintViolation('transactions_category_id_type_foreign',
            fn () => Transaction::factory()->create(['type' => 'income', 'category_id' => $expenseCategory->id]));
    });

    it('prevents changing the type of a category that is in use', function () {
        $transaction = Transaction::factory()->income()->create();

        expectConstraintViolation('transactions_category_id_type_foreign',
            fn () => DB::table('financial_categories')->where('id', $transaction->category_id)->update(['type' => 'expense']));
    });

    it('prevents deleting a category that is in use', function () {
        $transaction = Transaction::factory()->create();

        expectConstraintViolation('transactions_category_id_type_foreign',
            fn () => DB::table('financial_categories')->where('id', $transaction->category_id)->delete());
    });

    it('prevents deleting a user who recorded transactions', function () {
        $transaction = Transaction::factory()->create();

        expectConstraintViolation('transactions_recorded_by_foreign',
            fn () => DB::table('users')->where('id', $transaction->recorded_by)->delete());
    });
});

describe('inventory', function () {
    it('never allows negative stock on hand', function () {
        $product = Product::factory()->create();

        expectConstraintViolation('products_quantity_on_hand_check',
            fn () => DB::table('products')->where('id', $product->id)->update(['quantity_on_hand' => -1]));
    });

    it('requires upper-case SKUs', function () {
        $product = Product::factory()->create();

        expectConstraintViolation('products_sku_format_check',
            fn () => DB::table('products')->where('id', $product->id)->update(['sku' => 'abc-1']));
    });

    it('enforces the direction of each movement type', function (string $type, int $change) {
        expectConstraintViolation('stock_movements_direction_check',
            fn () => StockMovement::factory()->create(['type' => $type, 'quantity_change' => $change]));
    })->with([
        'purchase must add' => ['purchase', -5],
        'opening must add' => ['opening', -1],
        'return must add' => ['return', -2],
        'sale must remove' => ['sale', 3],
        'damage must remove' => ['damage', 1],
    ]);

    it('rejects zero-quantity movements and purchases without a unit cost', function () {
        expectConstraintViolation('stock_movements_quantity_nonzero',
            fn () => StockMovement::factory()->create(['type' => 'adjustment', 'quantity_change' => 0]));

        expectConstraintViolation('stock_movements_purchase_cost_check',
            fn () => StockMovement::factory()->create(['type' => 'purchase', 'unit_cost' => null]));
    });

    it('prevents deleting a product that has stock history', function () {
        $movement = StockMovement::factory()->create();

        expectConstraintViolation('stock_movements_product_id_foreign',
            fn () => DB::table('products')->where('id', $movement->product_id)->delete());
    });
});

it('stores emails lower-case for users', function () {
    expect(User::factory()->create(['email' => '  Mixed.Case@Example.TEST '])->email)
        ->toBe('mixed.case@example.test');

    expectConstraintViolation('users_email_lowercase',
        fn () => DB::table('users')->insert(['name' => 'X', 'email' => 'Upper@Example.test', 'password' => 'x']));
});

it('assigns sequential, formatted reference numbers', function () {
    $a = Employee::factory()->create();
    $b = Employee::factory()->create();
    $customer = Customer::factory()->create();
    $transaction = Transaction::factory()->on('2025-03-14')->create();

    expect($a->employee_number)->toMatch('/^EMP-\d{5}$/')
        ->and((int) substr($b->employee_number, 4))->toBe((int) substr($a->employee_number, 4) + 1)
        ->and($customer->customer_number)->toMatch('/^CUS-\d{5}$/')
        ->and($transaction->reference)->toMatch('/^TRX-2025-\d{6}$/');
});

it('keeps department manager links consistent when the manager is removed', function () {
    $department = Department::factory()->create();
    $manager = Employee::factory()->for($department)->create();
    $department->update(['manager_id' => $manager->id]);

    $manager->forceDelete();

    expect($department->fresh()->manager_id)->toBeNull();
});

it('accepts every enum value the application defines', function () {
    // Guards against the PHP enums and the CHECK constraints drifting apart.
    foreach (EmploymentStatus::cases() as $status) {
        Employee::factory()->status($status)->create();
    }
    foreach (EmploymentType::cases() as $type) {
        Employee::factory()->create(['employment_type' => $type]);
    }
    foreach (Gender::cases() as $gender) {
        Employee::factory()->create(['gender' => $gender]);
    }
    foreach (CustomerStatus::cases() as $status) {
        Customer::factory()->company()->status($status)->create();
    }
    foreach (PaymentMethod::cases() as $method) {
        Transaction::factory()->create(['payment_method' => $method]);
        Transaction::factory()->expense()->create(['payment_method' => $method]);
    }
    foreach (StockMovementType::cases() as $type) {
        StockMovement::factory()->create([
            'type' => $type,
            'quantity_change' => $type->direction() === -1 ? -1 : 1,
        ]);
    }

    expect(Employee::count())->toBe(count(EmploymentStatus::cases()) + 4 + 4)
        ->and(StockMovement::count())->toBe(6);
});
