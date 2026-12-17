<?php

namespace Database\Factories;

use App\Enums\StockMovementType;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StockMovement>
 *
 * Writes a raw ledger row WITHOUT updating the product balance.
 * Only for relationship/constraint tests; real movements go through StockService.
 */
class StockMovementFactory extends Factory
{
    public function definition(): array
    {
        $qty = fake()->numberBetween(1, 50);

        return [
            'product_id' => Product::factory(),
            'user_id' => User::factory(),
            'type' => StockMovementType::Purchase,
            'quantity_change' => $qty,
            'balance_after' => $qty,
            'unit_cost' => fake()->randomFloat(2, 1, 100),
            'reference' => fake()->bothify('PO-#####'),
        ];
    }
}
