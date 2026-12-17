<?php

namespace Database\Seeders\Demo;

use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\ProductCategory;
use Illuminate\Database\Seeder;

/**
 * Financial categories, product categories and the product catalog.
 * Products are created with zero stock: opening balances are recorded as
 * stock movements by DemoTradingHistorySeeder.
 */
class DemoProductsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (DemoCatalog::financialCategories() as [$name, $type, $color, $description]) {
            FinancialCategory::create(compact('name', 'type', 'color', 'description'));
        }

        foreach (DemoCatalog::products() as $categoryName => $definition) {
            $category = ProductCategory::create([
                'name' => $categoryName,
                'description' => "Supplied by {$definition['supplier']}.",
            ]);

            foreach ($definition['products'] as $index => [$name, $cost, $price, $unit, $reorderLevel]) {
                $product = new Product([
                    'sku' => sprintf('%s-%d', $definition['prefix'], 1001 + $index),
                    'name' => $name,
                    'description' => "{$name} — {$categoryName}.",
                    'category_id' => $category->id,
                    'unit' => $unit,
                    'selling_price' => $price,
                    'reorder_level' => $reorderLevel,
                    'is_active' => true,
                ]);
                // Base supplier cost; becomes the weighted average once purchases are recorded.
                $product->cost_price = $cost;
                $product->save();
            }
        }

        // One discontinued product, to demonstrate the inactive state.
        Product::query()->where('sku', 'CMP-1007')->update(['is_active' => false]);
    }
}
