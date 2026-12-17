<?php

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProductCategoryRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80', Rule::unique('product_categories', 'name')->ignore($this->route('product_category')?->id)],
            'description' => ['nullable', 'string', 'max:255'],
        ];
    }
}
