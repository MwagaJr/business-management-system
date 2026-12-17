<?php

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Create (POST) and full update (PUT) of a product.
 *
 * Stock and cost are owned by the stock ledger: on create an initial cost_price and an
 * optional opening_quantity may be given (recorded as an 'opening' movement);
 * on update both are prohibited — use stock movements instead (INV-02).
 */
class ProductRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->has('sku')) {
            $this->merge(['sku' => mb_strtoupper(trim((string) $this->input('sku')))]);
        }
    }

    public function rules(): array
    {
        $product = $this->route('product');
        $creating = $product === null;

        return [
            'sku' => ['required', 'string', 'max:40', 'regex:/^[A-Z0-9][A-Z0-9-]*$/',
                Rule::unique('products', 'sku')->whereNull('deleted_at')->ignore($product?->id)],
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category_id' => ['required', 'integer', 'exists:product_categories,id'],
            'unit' => ['required', 'string', 'max:20'],
            'selling_price' => ['required', 'numeric', 'min:0', 'max:999999999999.99', 'decimal:0,2'],
            'reorder_level' => ['required', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['sometimes', 'boolean'],

            'cost_price' => $creating
                ? ['required', 'numeric', 'min:0', 'max:9999999999.9999', 'decimal:0,4']
                : ['prohibited'],
            'opening_quantity' => $creating
                ? ['sometimes', 'integer', 'min:0', 'max:1000000']
                : ['prohibited'],
            'quantity_on_hand' => ['prohibited'],
        ];
    }

    public function messages(): array
    {
        return [
            'sku.regex' => 'The SKU may contain only letters, digits and hyphens, and must start with a letter or digit.',
            'cost_price.prohibited' => 'Cost is maintained automatically from purchases (weighted average) and cannot be edited.',
            'opening_quantity.prohibited' => 'Stock levels change through stock movements only.',
            'quantity_on_hand.prohibited' => 'Stock levels change through stock movements only.',
        ];
    }

    public function attributes(): array
    {
        return ['sku' => 'SKU'];
    }
}
