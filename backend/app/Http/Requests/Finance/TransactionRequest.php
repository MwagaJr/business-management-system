<?php

namespace App\Http\Requests\Finance;

use App\Enums\PaymentMethod;
use App\Enums\TransactionType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/** Create (POST) and full update (PUT) of an income/expense transaction. */
class TransactionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type' => ['required', Rule::enum(TransactionType::class)],
            'category_id' => ['required', 'integer', $this->categoryRule()],
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->whereNull('deleted_at')],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999999.99', 'decimal:0,2'],
            'transaction_date' => ['required', 'date', 'before_or_equal:today'],
            'payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'payee' => ['nullable', 'string', 'max:150'],
            'description' => ['required', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ];
    }

    public function messages(): array
    {
        return [
            'category_id.exists' => 'Choose an active category of the same type as the transaction.',
            'transaction_date.before_or_equal' => 'Transactions cannot be dated in the future.',
        ];
    }

    /**
     * FIN-03: the category must match the transaction type and be active.
     * When editing, the transaction's existing category stays valid even if it was deactivated since.
     */
    private function categoryRule(): Exists
    {
        $currentCategoryId = $this->route('transaction')?->category_id;

        return Rule::exists('financial_categories', 'id')
            ->where('type', (string) $this->input('type'))
            ->where(fn ($q) => $q->where('is_active', true)
                ->when($currentCategoryId, fn ($q) => $q->orWhere('id', $currentCategoryId)));
    }
}
