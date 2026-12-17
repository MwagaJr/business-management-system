<?php

use App\Enums\TransactionType;
use App\Models\Customer;
use App\Models\Department;
use App\Models\Employee;
use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;

it('links departments, employees and managers', function () {
    $department = Department::factory()->create();
    $employees = Employee::factory()->count(3)->for($department)->create();
    $department->update(['manager_id' => $employees->first()->id]);

    $department->refresh()->load('employees', 'manager');

    expect($department->employees)->toHaveCount(3)
        ->and($department->manager->is($employees->first()))->toBeTrue()
        ->and($employees->first()->managedDepartments->first()->is($department))->toBeTrue()
        ->and($employees->last()->department->is($department))->toBeTrue();
});

it('optionally links an employee to a user account', function () {
    $user = User::factory()->create();
    $employee = Employee::factory()->create(['user_id' => $user->id]);

    expect($user->employee->is($employee))->toBeTrue()
        ->and($employee->user->is($user))->toBeTrue();

    // Deleting the login account keeps the HR record.
    $user->delete();
    expect($employee->fresh()->user_id)->toBeNull();
});

it('gives a customer a transaction history and separates payments', function () {
    $customer = Customer::factory()->company()->create();
    Transaction::factory()->count(3)->income()->create(['customer_id' => $customer->id]);
    Transaction::factory()->expense()->create(['customer_id' => $customer->id]); // e.g. refund
    Transaction::factory()->income()->create(); // someone else's

    expect($customer->transactions)->toHaveCount(4)
        ->and($customer->payments)->toHaveCount(3)
        ->and($customer->payments->every(fn ($t) => $t->type === TransactionType::Income))->toBeTrue();
});

it('detaches transactions when a customer is permanently deleted', function () {
    $customer = Customer::factory()->create();
    $transaction = Transaction::factory()->create(['customer_id' => $customer->id]);

    $customer->forceDelete();

    expect($transaction->fresh()->customer_id)->toBeNull();
});

it('connects transactions to category and recording user', function () {
    $category = FinancialCategory::factory()->expense()->create();
    $user = User::factory()->create();
    $transaction = Transaction::factory()->inCategory($category)->create(['recorded_by' => $user->id]);

    expect($transaction->category->is($category))->toBeTrue()
        ->and($transaction->recorder->is($user))->toBeTrue()
        ->and($category->transactions)->toHaveCount(1)
        ->and($user->recordedTransactions)->toHaveCount(1);
});

it('connects products, categories and stock movements', function () {
    $category = ProductCategory::factory()->create();
    $product = Product::factory()->for($category, 'category')->create();
    StockMovement::factory()->count(2)->create(['product_id' => $product->id]);

    expect($category->products)->toHaveCount(1)
        ->and($product->category->is($category))->toBeTrue()
        ->and($product->movements)->toHaveCount(2)
        ->and(StockMovement::with('product')->first()->product->is($product))->toBeTrue();
});

it('still resolves the product of a movement after the product is soft-deleted', function () {
    $movement = StockMovement::factory()->create();
    $movement->product->delete();

    expect($movement->fresh()->product)->not->toBeNull();
});

it('excludes soft-deleted records from default queries', function () {
    Transaction::factory()->count(2)->create();
    Transaction::factory()->create()->delete();

    expect(Transaction::count())->toBe(2)
        ->and(Transaction::withTrashed()->count())->toBe(3);
});

it('filters with model scopes', function () {
    Product::factory()->create(['reorder_level' => 10]); // 0 on hand → low
    $healthy = Product::factory()->create(['reorder_level' => 0]);
    $healthy->forceFill(['quantity_on_hand' => 50])->save();

    Employee::factory()->create(['first_name' => 'Zelda', 'last_name' => 'Quartermaine']);
    Employee::factory()->terminated()->create();

    expect(Product::lowStock()->count())->toBe(1)
        ->and(Employee::search('zelda quarter')->count())->toBe(1)
        ->and(Employee::employed()->count())->toBe(1);
});
