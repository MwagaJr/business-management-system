<?php

use App\Enums\SystemRole;
use App\Models\Product;
use App\Models\ProductCategory;

beforeEach(function () {
    $this->user = actingAsRole(SystemRole::InventoryManager);
    $this->category = ProductCategory::factory()->create();
});

function productPayload(ProductCategory $category, array $overrides = []): array
{
    return array_merge([
        'sku' => 'NB-1001',
        'name' => 'Ergonomic Chair',
        'category_id' => $category->id,
        'unit' => 'pcs',
        'cost_price' => '10.00',
        'selling_price' => '25.00',
        'reorder_level' => 5,
    ], $overrides);
}

it('creates a product with opening stock recorded in the ledger', function () {
    $response = $this->postJson('/api/v1/products', productPayload($this->category, ['opening_quantity' => 12]))
        ->assertCreated()
        ->assertJsonPath('quantity_on_hand', 12)
        ->assertJsonPath('margin', '60.0')
        ->assertJsonPath('stock_value', '120.00')
        ->assertJsonPath('stock_status', 'in_stock');

    $this->getJson("/api/v1/products/{$response->json('id')}/movements")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.type', 'opening')
        ->assertJsonPath('data.0.balance_after', 12);
});

it('never accepts stock or cost changes through the product form', function () {
    $this->postJson('/api/v1/products', productPayload($this->category, ['quantity_on_hand' => 50, 'sku' => 'bad sku']))
        ->assertJsonValidationErrors(['quantity_on_hand', 'sku']);

    $product = Product::factory()->for($this->category, 'category')->create();
    $this->putJson("/api/v1/products/{$product->id}", productPayload($this->category, [
        'sku' => $product->sku, 'cost_price' => '1.00', 'opening_quantity' => 5,
    ]))->assertJsonValidationErrors(['cost_price', 'opening_quantity']);
});

it('updates the weighted average cost on purchases and reduces stock on sales', function () {
    $product = Product::factory()->for($this->category, 'category')->create(['cost_price' => '10.0000']);
    $url = "/api/v1/products/{$product->id}/movements";

    $this->postJson($url, ['type' => 'purchase', 'quantity' => 10, 'unit_cost' => '10.00'])->assertCreated();
    $this->postJson($url, ['type' => 'purchase', 'quantity' => 30, 'unit_cost' => '20.00'])
        ->assertCreated()
        ->assertJsonPath('product.quantity_on_hand', 40)
        ->assertJsonPath('product.cost_price', '17.5000');

    $this->postJson($url, ['type' => 'sale', 'quantity' => 15, 'reference' => 'SO-1'])
        ->assertCreated()
        ->assertJsonPath('movement.quantity_change', -15)
        ->assertJsonPath('movement.balance_after', 25)
        ->assertJsonPath('product.cost_price', '17.5000');
});

it('refuses to sell more than is on hand', function () {
    $product = Product::factory()->for($this->category, 'category')->create();
    $this->postJson("/api/v1/products/{$product->id}/movements", ['type' => 'purchase', 'quantity' => 3, 'unit_cost' => '4.00']);

    expectApiError(
        $this->postJson("/api/v1/products/{$product->id}/movements", ['type' => 'sale', 'quantity' => 4]),
        422, 'INSUFFICIENT_STOCK',
    );

    expect($product->fresh()->quantity_on_hand)->toBe(3);
});

it('validates manual movements', function () {
    $product = Product::factory()->for($this->category, 'category')->create();
    $url = "/api/v1/products/{$product->id}/movements";

    $this->postJson($url, ['type' => 'opening', 'quantity' => 5])->assertJsonValidationErrors('type');
    $this->postJson($url, ['type' => 'purchase', 'quantity' => 5])->assertJsonValidationErrors('unit_cost');
    $this->postJson($url, ['type' => 'adjustment', 'quantity' => 0])->assertJsonValidationErrors(['quantity', 'notes']);
    $this->postJson($url, ['type' => 'sale', 'quantity' => -2])->assertJsonValidationErrors('quantity');
});

it('accepts signed adjustments with a reason', function () {
    $product = Product::factory()->for($this->category, 'category')->create();
    $url = "/api/v1/products/{$product->id}/movements";
    $this->postJson($url, ['type' => 'purchase', 'quantity' => 10, 'unit_cost' => '4.00']);

    $this->postJson($url, ['type' => 'adjustment', 'quantity' => -2, 'notes' => 'Damaged in storage'])
        ->assertCreated()->assertJsonPath('product.quantity_on_hand', 8);
});

it('lists low-stock products and values the inventory', function () {
    Product::factory()->for($this->category, 'category')->create(['quantity_on_hand' => 2, 'reorder_level' => 10, 'cost_price' => '5.0000']);
    Product::factory()->for($this->category, 'category')->create(['quantity_on_hand' => 100, 'reorder_level' => 10, 'cost_price' => '2.5000']);
    Product::factory()->for($this->category, 'category')->create(['quantity_on_hand' => 0, 'reorder_level' => 0, 'cost_price' => '9.0000']);

    $this->getJson('/api/v1/products/low-stock')->assertOk()->assertJsonCount(2, 'data');

    $this->getJson('/api/v1/products/valuation')
        ->assertOk()
        ->assertJsonPath('totals.products', 3)
        ->assertJsonPath('totals.units', 102)
        ->assertJsonPath('totals.value', '260.00')
        ->assertJsonPath('totals.out_of_stock', 1)
        ->assertJsonPath('by_category.0.value', '260.00');
});

it('refuses to delete a product that still has stock', function () {
    $stocked = Product::factory()->for($this->category, 'category')->create(['quantity_on_hand' => 4]);
    $empty = Product::factory()->for($this->category, 'category')->create();

    expectApiError($this->deleteJson("/api/v1/products/{$stocked->id}"), 409, 'PRODUCT_HAS_STOCK');
    $this->deleteJson("/api/v1/products/{$empty->id}")->assertNoContent();
});

it('refuses to delete a category that still has products', function () {
    Product::factory()->for($this->category, 'category')->create();

    $this->deleteJson("/api/v1/product-categories/{$this->category->id}")->assertStatus(409);
});
