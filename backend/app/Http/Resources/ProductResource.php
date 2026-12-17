<?php

namespace App\Http\Resources;

use App\Models\Product;
use App\Support\Decimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Product */
class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $price = (string) $this->selling_price;
        $cost = (string) $this->cost_price;

        return [
            'id' => $this->id,
            'sku' => $this->sku,
            'name' => $this->name,
            'description' => $this->description,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => ['id' => $this->category->id, 'name' => $this->category->name]),
            'unit' => $this->unit,
            'cost_price' => $cost,
            'selling_price' => $price,
            // Gross margin on the selling price, in percent.
            'margin' => bccomp($price, '0', 2) === 1
                ? Decimal::round(bcdiv(bcmul(bcsub($price, $cost, 4), '100', 4), $price, 4), 1)
                : null,
            'quantity_on_hand' => $this->quantity_on_hand,
            'reorder_level' => $this->reorder_level,
            'stock_value' => $this->stock_value,
            'stock_status' => match (true) {
                $this->quantity_on_hand === 0 => 'out_of_stock',
                $this->is_low_stock => 'low_stock',
                default => 'in_stock',
            },
            'is_active' => $this->is_active,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
