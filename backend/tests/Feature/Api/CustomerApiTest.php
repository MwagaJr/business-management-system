<?php

use App\Models\Customer;
use App\Models\FinancialCategory;
use App\Models\Transaction;

beforeEach(fn () => actingAsRole());

it('creates a company customer and requires a company name', function () {
    $this->postJson('/api/v1/customers', ['type' => 'company', 'name' => 'Ada Byron', 'status' => 'active'])
        ->assertJsonValidationErrors('company_name');

    $this->postJson('/api/v1/customers', [
        'type' => 'company', 'name' => 'Ada Byron', 'company_name' => 'Analytical Engines Ltd',
        'status' => 'active', 'country' => 'GB',
    ])->assertCreated()
        ->assertJsonPath('display_name', 'Analytical Engines Ltd')
        ->assertJsonPath('customer_number', fn ($n) => str_starts_with($n, 'CUS-'))
        ->assertJsonPath('stats.lifetime_revenue', '0.00');
});

it('reports lifetime revenue from income only', function () {
    $customer = Customer::factory()->create();
    $income = FinancialCategory::factory()->income()->create();
    $expense = FinancialCategory::factory()->expense()->create();

    Transaction::factory()->for($customer)->create(['category_id' => $income->id, 'amount' => '1200.50']);
    Transaction::factory()->for($customer)->create(['category_id' => $income->id, 'amount' => '799.50']);
    Transaction::factory()->for($customer)->create(['type' => 'expense', 'category_id' => $expense->id, 'amount' => '300.00']);

    $this->getJson("/api/v1/customers/{$customer->id}")
        ->assertOk()
        ->assertJsonPath('stats.lifetime_revenue', '2000.00')
        ->assertJsonPath('stats.transactions_count', 3);

    $this->getJson("/api/v1/customers/{$customer->id}/transactions?filter[type]=income")
        ->assertOk()->assertJsonCount(2, 'data');
});

it('filters and searches customers', function () {
    Customer::factory()->create(['name' => 'Linus Pauling', 'status' => 'inactive']);
    Customer::factory()->count(2)->create();

    $this->getJson('/api/v1/customers?filter[search]=pauling')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/customers?filter[status]=inactive')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/customers?sort=-lifetime_revenue')->assertOk()->assertJsonCount(3, 'data');
});

it('updates and soft deletes a customer', function () {
    $customer = Customer::factory()->create();

    $this->putJson("/api/v1/customers/{$customer->id}", [
        'type' => 'individual', 'name' => 'Renamed Person', 'status' => 'lead',
    ])->assertOk()->assertJsonPath('name', 'Renamed Person')->assertJsonPath('status', 'lead');

    $this->deleteJson("/api/v1/customers/{$customer->id}")->assertNoContent();
    $this->assertSoftDeleted($customer);
});
