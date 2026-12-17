<?php

use App\Enums\SystemRole;
use App\Models\Customer;
use App\Models\FinancialCategory;
use App\Models\Transaction;

beforeEach(function () {
    $this->user = actingAsRole(SystemRole::FinanceManager);
    $this->sales = FinancialCategory::factory()->income()->create(['name' => 'Sales']);
    $this->rent = FinancialCategory::factory()->expense()->create(['name' => 'Rent']);
});

function transactionPayload(FinancialCategory $category, array $overrides = []): array
{
    return array_merge([
        'type' => $category->type->value,
        'category_id' => $category->id,
        'amount' => '1250.40',
        'transaction_date' => now()->toDateString(),
        'payment_method' => 'bank_transfer',
        'description' => 'Invoice 1042',
    ], $overrides);
}

it('records a transaction with a reference and the current user as recorder', function () {
    $customer = Customer::factory()->create();

    $this->postJson('/api/v1/transactions', transactionPayload($this->sales, ['customer_id' => $customer->id]))
        ->assertCreated()
        ->assertJsonPath('amount', '1250.40')
        ->assertJsonPath('recorded_by.id', $this->user->id)
        ->assertJsonPath('customer.id', $customer->id)
        ->assertJsonPath('reference', fn ($ref) => (bool) preg_match('/^TRX-\d{4}-\d{6}$/', $ref));
});

it('rejects a category of the other type, an inactive category, a future date and bad amounts', function () {
    $this->postJson('/api/v1/transactions', transactionPayload($this->rent, ['type' => 'income']))
        ->assertJsonValidationErrors('category_id');

    $this->sales->update(['is_active' => false]);
    $this->postJson('/api/v1/transactions', transactionPayload($this->sales))
        ->assertJsonValidationErrors('category_id');

    $this->postJson('/api/v1/transactions', transactionPayload($this->rent, [
        'transaction_date' => now()->addDay()->toDateString(),
        'amount' => '12.345',
    ]))->assertJsonValidationErrors(['transaction_date', 'amount']);

    $this->postJson('/api/v1/transactions', transactionPayload($this->rent, ['amount' => 0]))
        ->assertJsonValidationErrors('amount');
});

it('keeps an existing transaction valid after its category is deactivated', function () {
    $transaction = Transaction::factory()->create(['category_id' => $this->sales->id]);
    $this->sales->update(['is_active' => false]);

    $this->putJson("/api/v1/transactions/{$transaction->id}", transactionPayload($this->sales, ['amount' => '99.99']))
        ->assertOk()->assertJsonPath('amount', '99.99');
});

it('filters transactions by type, category, amount and date', function () {
    Transaction::factory()->create(['category_id' => $this->sales->id, 'amount' => '100.00', 'transaction_date' => '2026-11-03']);
    Transaction::factory()->create(['category_id' => $this->sales->id, 'amount' => '900.00', 'transaction_date' => '2026-11-20']);
    Transaction::factory()->create(['type' => 'expense', 'category_id' => $this->rent->id, 'amount' => '500.00', 'transaction_date' => '2026-11-10']);

    $this->getJson('/api/v1/transactions?filter[type]=expense')->assertJsonCount(1, 'data');
    $this->getJson("/api/v1/transactions?filter[category_id]={$this->sales->id}&filter[amount_min]=500")->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/transactions?filter[date_from]=2026-11-05&filter[date_to]=2026-11-15')
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.amount', '500.00');
});

it('summarises a period with exact totals, shares, comparison and a zero-filled series', function () {
    $make = fn ($category, $amount, $date) => Transaction::factory()->create([
        'type' => $category->type, 'category_id' => $category->id, 'amount' => $amount, 'transaction_date' => $date,
    ]);

    // October (previous period for November): income 800.
    $make($this->sales, '800.00', '2026-10-15');
    // November: income 1000.10 + 999.90, expense 500.00. Nothing in the second week.
    $make($this->sales, '1000.10', '2026-11-02');
    $make($this->sales, '999.90', '2026-11-28');
    $make($this->rent, '500.00', '2026-11-03');
    // Deleted transactions are excluded everywhere.
    $make($this->sales, '5000.00', '2026-11-05')->delete();

    $response = $this->getJson('/api/v1/transactions/summary?from=2026-11-01&to=2026-11-30&group_by=week')->assertOk();

    $response->assertJsonPath('totals.income', '2000.00')
        ->assertJsonPath('totals.expense', '500.00')
        ->assertJsonPath('totals.net', '1500.00')
        ->assertJsonPath('totals.margin', '75.0')
        ->assertJsonPath('totals.transactions', 3)
        ->assertJsonPath('previous.income', '800.00')
        ->assertJsonPath('change.income', '150.0');

    $byName = collect($response->json('by_category'))->keyBy('name');
    expect($byName['Sales']['total'])->toBe('2000.00')
        ->and($byName['Sales']['share'])->toBe('100.0')
        ->and($byName['Rent']['total'])->toBe('500.00');

    $series = collect($response->json('series'));
    expect($series->count())->toBeGreaterThanOrEqual(5)
        ->and($series->pluck('income')->contains('0.00'))->toBeTrue()
        ->and(array_reduce($series->pluck('income')->all(), fn ($c, $v) => bcadd($c, $v, 2), '0'))->toBe('2000.00');
});

it('protects categories that are in use', function () {
    Transaction::factory()->create(['category_id' => $this->sales->id]);

    expectApiError($this->deleteJson("/api/v1/financial-categories/{$this->sales->id}"), 409, 'CATEGORY_IN_USE');
    expectApiError($this->putJson("/api/v1/financial-categories/{$this->sales->id}", [
        'name' => 'Sales', 'type' => 'expense', 'color' => '#22C55E',
    ]), 409, 'CATEGORY_IN_USE');

    $this->deleteJson("/api/v1/financial-categories/{$this->rent->id}")->assertNoContent();
});

it('soft deletes a transaction', function () {
    $transaction = Transaction::factory()->create(['category_id' => $this->sales->id]);

    $this->deleteJson("/api/v1/transactions/{$transaction->id}")->assertNoContent();
    $this->assertSoftDeleted($transaction);
});

it('lists categories by type with usage counts and manages them', function () {
    Transaction::factory()->for($this->sales, 'category')->count(2)->create(['type' => 'income']);

    $this->getJson('/api/v1/financial-categories')
        ->assertOk()
        ->assertJsonPath('data.0.type', 'expense') // sorted by type, then name
        ->assertJsonFragment(['name' => 'Sales', 'transactions_count' => 2]);
    $this->getJson('/api/v1/financial-categories?filter[type]=income')->assertJsonCount(1, 'data');

    $id = $this->postJson('/api/v1/financial-categories', ['name' => 'Grants', 'type' => 'income', 'color' => '#2448c8'])
        ->assertCreated()
        ->assertJsonPath('is_active', true)
        ->json('id');
    $this->getJson("/api/v1/financial-categories/{$id}")->assertOk()->assertJsonPath('name', 'Grants');

    $this->postJson('/api/v1/financial-categories', ['name' => 'Grants', 'type' => 'income'])->assertJsonValidationErrors(['name']);
    $this->postJson('/api/v1/financial-categories', ['name' => 'Odd', 'type' => 'refund', 'color' => 'blue'])
        ->assertJsonValidationErrors(['type', 'color']);

    $this->putJson("/api/v1/financial-categories/{$id}", ['name' => 'Grants', 'type' => 'income', 'is_active' => false])
        ->assertOk()->assertJsonPath('is_active', false);
    $this->getJson('/api/v1/financial-categories?filter[is_active]=false')->assertJsonCount(1, 'data');
});
