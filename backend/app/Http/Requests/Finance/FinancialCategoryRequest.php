<?php

namespace App\Http\Requests\Finance;

use App\Enums\TransactionType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class FinancialCategoryRequest extends FormRequest
{
    public function rules(): array
    {
        $id = $this->route('financial_category')?->id;

        return [
            'name' => ['required', 'string', 'max:80',
                Rule::unique('financial_categories', 'name')->where('type', $this->input('type'))->ignore($id)],
            'type' => ['required', Rule::enum(TransactionType::class)],
            'description' => ['nullable', 'string', 'max:255'],
            'color' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.unique' => 'A category with this name already exists for this type.',
            'color.regex' => 'The color must be a hex value such as #2563EB.',
        ];
    }
}
