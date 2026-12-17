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

describe('catalogue reads', function () {
    beforeEach(function () {
        $other = ProductCategory::factory()->create(['name' => 'Networking']);
        $this->chair = Product::factory()->for($this->category, 'category')->create(['name' => 'Ergonomic Chair', 'sku' => 'FUR-1', 'reorder_level' => 5]);
        $this->desk = Product::factory()->for($this->category, 'category')->create(['name' => 'Standing Desk', 'sku' => 'FUR-2', 'reorder_level' => 1]);
        $this->router = Product::factory()->for($other, 'category')->create(['name' => 'VPN Router', 'sku' => 'NET-1', 'reorder_level' => 0]);

        // Stock through the API, as the application does it.
        $this->postJson("/api/v1/products/{$this->desk->id}/movements", ['type' => 'purchase', 'quantity' => 10, 'unit_cost' => '100.00'])->assertCreated();
        $this->postJson("/api/v1/products/{$this->router->id}/movements", ['type' => 'purchase', 'quantity' => 3, 'unit_cost' => '40.00'])->assertCreated();
        $this->postJson("/api/v1/products/{$this->router->id}/movements", ['type' => 'sale', 'quantity' => 1])->assertCreated();
    });

    it('lists products with search, category, low-stock filters and sorting', function () {
        $this->getJson('/api/v1/products')
            ->assertOk()
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.name', 'Ergonomic Chair')
            ->assertJsonStructure(['data' => [['id', 'sku', 'name', 'category' => ['id', 'name'], 'quantity_on_hand', 'cost_price', 'selling_price']], 'meta']);

        $this->getJson('/api/v1/products?filter[search]=router')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.sku', 'NET-1');
        $this->getJson("/api/v1/products?filter[category_id]={$this->category->id}")->assertJsonPath('meta.total', 2);
        // Chair: 0 on hand ≤ reorder level 5. Desk 10 > 1, router 2 > 0.
        $this->getJson('/api/v1/products?filter[low_stock]=1')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.sku', 'FUR-1');
        $this->getJson('/api/v1/products?sort=-stock_value')->assertJsonPath('data.0.sku', 'FUR-2');
        $this->getJson('/api/v1/products?sort=-quantity_on_hand')->assertJsonPath('data.0.quantity_on_hand', 10);
    });

    it('rejects unknown filters and sorts with a 400 envelope', function () {
        expectApiError($this->getJson('/api/v1/products?filter[secret]=1'), 400, 'INVALID_QUERY');
        expectApiError($this->getJson('/api/v1/products?sort=password'), 400, 'INVALID_QUERY');
    });

    it('lists the ledger of one product, newest first, with running balances', function () {
        $this->getJson("/api/v1/products/{$this->router->id}/movements")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.type', 'sale')
            ->assertJsonPath('data.0.quantity_change', -1)
            ->assertJsonPath('data.0.balance_after', 2)
            ->assertJsonPath('data.1.balance_after', 3);
    });

    it('lists all stock movements with type and product filters', function () {
        $this->getJson('/api/v1/stock-movements')->assertOk()->assertJsonPath('meta.total', 3);
        $this->getJson('/api/v1/stock-movements?filter[type]=purchase')->assertJsonPath('meta.total', 2);
        $this->getJson("/api/v1/stock-movements?filter[product_id]={$this->desk->id}")
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.product.sku', 'FUR-2');
    });

    it('manages product categories with product counts', function () {
        $this->getJson('/api/v1/product-categories')
            ->assertOk()
            ->assertJsonFragment(['name' => 'Networking', 'products_count' => 1]);

        $id = $this->postJson('/api/v1/product-categories', ['name' => 'Cables', 'description' => 'Patch leads'])
            ->assertCreated()->json('id');
        $this->postJson('/api/v1/product-categories', ['name' => 'Cables'])->assertJsonValidationErrors(['name']);
        $this->postJson('/api/v1/product-categories', [])->assertJsonValidationErrors(['name']);

        $this->putJson("/api/v1/product-categories/{$id}", ['name' => 'Cables & Leads'])->assertOk()->assertJsonPath('name', 'Cables & Leads');
        $this->getJson("/api/v1/product-categories/{$id}")->assertOk()->assertJsonPath('products_count', 0);
        $this->deleteJson("/api/v1/product-categories/{$id}")->assertNoContent();
    });
});
