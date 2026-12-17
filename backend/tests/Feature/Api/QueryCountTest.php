<?php

use App\Enums\StockMovementType;
use App\Enums\SystemRole;
use App\Models\Customer;
use App\Models\Department;
use App\Models\Employee;
use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Transaction;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Support\Facades\DB;

/*
| N+1 audit. Lazy loading already throws outside production (AppServiceProvider),
| but per-row queries can also come from resources, accessors or counts. For every
| list endpoint: the number of queries must not grow with the number of rows.
*/

function queriesFor(string $uri): int
{
    DB::flushQueryLog();
    DB::enableQueryLog();
    test()->getJson($uri)->assertOk();
    $count = count(DB::getQueryLog());
    DB::disableQueryLog();

    return $count;
}

/** Rows for each list, with the relations the endpoint eager-loads. */
function seedRows(string $kind, int $n): void
{
    $user = auth()->user();

    match ($kind) {
        'employees' => Employee::factory()->count($n)->for(Department::factory())->create(),
        'departments' => Department::factory()->count($n)->has(Employee::factory()->count(2))
            ->create()->each(fn (Department $d) => $d->update(['manager_id' => $d->employees()->first()->id])),
        'customers' => Customer::factory()->count($n)->has(Transaction::factory()->count(2))->create(),
        'transactions' => Transaction::factory()->count($n)->for(Customer::factory())->create(['recorded_by' => $user->id]),
        'financial-categories' => FinancialCategory::factory()->count($n)->has(Transaction::factory()->count(1))->create(),
        'products', 'stock-movements' => Product::factory()->count($n)->create()->each(
            fn (Product $p) => app(StockService::class)->record($p, StockMovementType::Purchase, 5, $user, unitCost: '10.00'),
        ),
        'product-categories' => ProductCategory::factory()->count($n)->has(Product::factory()->count(2))->create(),
        'users' => User::factory()->count($n)->withRole(SystemRole::Viewer)->create(),
        'activity-logs' => Customer::factory()->count($n)->create()->each(fn (Customer $c) => $c->update(['city' => 'Changed'])),
    };
}

it('keeps the query count flat as list endpoints grow', function (string $kind, string $uri) {
    actingAsRole(SystemRole::SuperAdmin);

    seedRows($kind, 2);
    queriesFor($uri); // warm caches (permissions, settings)
    $small = queriesFor($uri);

    seedRows($kind, 8);
    $large = queriesFor($uri);

    expect($large)->toBe($small, "{$uri} ran {$small} queries for a few rows and {$large} for more");
})->with([
    ['employees', '/api/v1/employees'],
    ['departments', '/api/v1/departments'],
    ['customers', '/api/v1/customers'],
    ['transactions', '/api/v1/transactions'],
    ['transactions', '/api/v1/transactions/summary?from=2020-01-01&to=2030-12-31'],
    ['financial-categories', '/api/v1/financial-categories'],
    ['products', '/api/v1/products'],
    ['products', '/api/v1/products/low-stock'],
    ['products', '/api/v1/products/valuation'],
    ['stock-movements', '/api/v1/stock-movements'],
    ['product-categories', '/api/v1/product-categories'],
    ['users', '/api/v1/users'],
    ['users', '/api/v1/roles'],
    ['activity-logs', '/api/v1/activity-logs'],
    ['transactions', '/api/v1/dashboard/summary'],
    ['transactions', '/api/v1/dashboard/charts'],
    ['transactions', '/api/v1/reports/financial'],
    ['customers', '/api/v1/reports/customers'],
    ['employees', '/api/v1/reports/employees'],
    ['products', '/api/v1/reports/inventory'],
]);

it('keeps per-record feeds flat', function () {
    $user = actingAsRole(SystemRole::SuperAdmin);
    $customer = Customer::factory()->create();
    $product = Product::factory()->create();
    $stock = app(StockService::class);

    Transaction::factory()->count(2)->for($customer)->create(['recorded_by' => $user->id]);
    $stock->record($product, StockMovementType::Purchase, 50, $user, unitCost: '10.00');
    queriesFor("/api/v1/customers/{$customer->id}/transactions");
    queriesFor("/api/v1/products/{$product->id}/movements");
    $small = [queriesFor("/api/v1/customers/{$customer->id}/transactions"), queriesFor("/api/v1/products/{$product->id}/movements")];

    Transaction::factory()->count(8)->for($customer)->create(['recorded_by' => $user->id]);
    foreach (range(1, 8) as $_) {
        $stock->record($product->refresh(), StockMovementType::Sale, 1, $user);
    }
    $large = [queriesFor("/api/v1/customers/{$customer->id}/transactions"), queriesFor("/api/v1/products/{$product->id}/movements")];

    expect($large)->toBe($small);
});
