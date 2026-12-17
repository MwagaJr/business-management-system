<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\ProductCategory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 *
 * Products start with zero stock. To give a product stock in tests, record
 * movements through StockService so the ledger stays consistent.
 */
class ProductFactory extends Factory
{
    public function definition(): array
    {
        $cost = fake()->randomFloat(2, 2, 400);

        return [
            'sku' => strtoupper(fake()->unique()->bothify('??-####')),
            'name' => ucwords(fake()->words(3, true)),
            'description' => fake()->sentence(),
            'category_id' => ProductCategory::factory(),
            'unit' => 'pcs',
            'cost_price' => $cost,
            'selling_price' => round($cost * fake()->randomFloat(2, 1.2, 1.8), 2),
            'quantity_on_hand' => 0,
            'reorder_level' => fake()->numberBetween(5, 25),
            'is_active' => true,
        ];
    }
}
