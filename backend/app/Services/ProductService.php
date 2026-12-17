<?php

namespace App\Services;

use App\Enums\StockMovementType;
use App\Exceptions\BusinessRuleException;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class ProductService
{
    public function __construct(private readonly StockService $stock) {}

    /** Creates the product and, if given, records its opening stock in the same transaction. */
    public function create(array $data, User $user): Product
    {
        return DB::transaction(function () use ($data, $user) {
            $product = new Product(Arr::except($data, ['cost_price', 'opening_quantity']));
            $product->cost_price = $data['cost_price'];
            $product->save();

            $opening = (int) ($data['opening_quantity'] ?? 0);

            if ($opening > 0) {
                $this->stock->record($product, StockMovementType::Opening, $opening, $user,
                    unitCost: (string) $data['cost_price'], reference: 'OPENING-BALANCE', notes: 'Opening stock on product creation');
            }

            return $product;
        });
    }

    public function update(Product $product, array $data): Product
    {
        $product->update($data);

        return $product;
    }

    /**
     * A product with stock on hand cannot be archived: the stock would vanish from
     * the valuation without a movement explaining it.
     */
    public function delete(Product $product): void
    {
        if ($product->quantity_on_hand > 0) {
            throw new BusinessRuleException(
                "{$product->sku} still has {$product->quantity_on_hand} {$product->unit} in stock. Sell, write off or adjust the stock to zero first, or deactivate the product.",
                'PRODUCT_HAS_STOCK',
            );
        }

        $product->delete();
    }
}
