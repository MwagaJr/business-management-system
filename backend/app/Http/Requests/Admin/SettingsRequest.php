<?php

namespace App\Http\Requests\Admin;

use App\Enums\SystemRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Partial update: only the keys sent are changed. */
class SettingsRequest extends FormRequest
{
    public const DATE_FORMATS = ['MMM d, y', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'd MMM y'];

    protected function prepareForValidation(): void
    {
        if ($this->has('currency')) {
            $this->merge(['currency' => mb_strtoupper(trim((string) $this->input('currency')))]);
        }
    }

    public function rules(): array
    {
        return [
            'company_name' => ['sometimes', 'required', 'string', 'max:120'],
            'company_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'company_phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'company_address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'company_logo_url' => ['sometimes', 'nullable', 'url:https,http', 'max:500'],
            'currency' => ['sometimes', 'required', 'string', 'size:3', 'alpha'],
            'date_format' => ['sometimes', 'required', Rule::in(self::DATE_FORMATS)],
            'fiscal_year_start_month' => ['sometimes', 'required', 'integer', 'between:1,12'],
            'low_stock_threshold' => ['sometimes', 'required', 'integer', 'min:0', 'max:100000'],
            'allow_registration' => ['sometimes', 'required', 'boolean'],
            // New self-registered users must not receive an administrative role.
            'default_role' => ['sometimes', 'required', 'string', 'exists:roles,name',
                Rule::notIn([SystemRole::SuperAdmin->value, SystemRole::Administrator->value])],
        ];
    }

    public function messages(): array
    {
        return ['default_role.not_in' => 'Self-registered users cannot receive an administrative role.'];
    }
}
