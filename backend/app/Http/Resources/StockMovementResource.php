<?php

namespace App\Http\Resources;

use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin StockMovement */
class StockMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'quantity_change' => $this->quantity_change,
            'balance_after' => $this->balance_after,
            'unit_cost' => $this->unit_cost,
            // Value of the movement at its unit cost (always positive).
            'value' => $this->unit_cost === null ? null : bcmul((string) abs($this->quantity_change), (string) $this->unit_cost, 2),
            'reference' => $this->reference,
            'notes' => $this->notes,
            'product_id' => $this->product_id,
            'product' => $this->whenLoaded('product', fn () => [
                'id' => $this->product->id,
                'sku' => $this->product->sku,
                'name' => $this->product->name,
                'unit' => $this->product->unit,
            ]),
            'user' => $this->whenLoaded('user', fn () => ['id' => $this->user->id, 'name' => $this->user->name]),
            'created_at' => $this->created_at,
        ];
    }
}
