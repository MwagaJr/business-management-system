<?php

namespace App\Http\Requests\Inventory;

use App\Enums\StockMovementType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StockMovementRequest extends FormRequest
{
    /** 'opening' is only recorded when a product is created. */
    public const MANUAL_TYPES = [
        StockMovementType::Purchase,
        StockMovementType::Sale,
        StockMovementType::Return,
        StockMovementType::Adjustment,
        StockMovementType::Damage,
    ];

    public function rules(): array
    {
        $isAdjustment = $this->input('type') === StockMovementType::Adjustment->value;

        return [
            'type' => ['required', Rule::enum(StockMovementType::class)->only(self::MANUAL_TYPES)],
            // Adjustments are a signed delta; every other type is a positive quantity.
            'quantity' => ['required', 'integer', 'between:-1000000,1000000', $isAdjustment ? 'not_in:0' : 'min:1'],
            'unit_cost' => ['nullable', 'required_if:type,purchase', 'numeric', 'min:0', 'max:9999999999.9999', 'decimal:0,4'],
            'reference' => ['nullable', 'string', 'max:50'],
            'notes' => [$isAdjustment ? 'required' : 'nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'quantity.not_in' => 'An adjustment must change the quantity.',
            'quantity.min' => 'Quantity must be at least 1.',
            'unit_cost.required_if' => 'A unit cost is required for purchases.',
            'notes.required' => 'Explain the reason for a stock adjustment.',
        ];
    }
}
