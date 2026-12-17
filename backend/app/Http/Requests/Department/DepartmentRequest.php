<?php

namespace App\Http\Requests\Department;

use App\Enums\EmploymentStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create (POST) and full update (PUT) of a department. */
class DepartmentRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->has('code')) {
            $this->merge(['code' => mb_strtoupper(trim((string) $this->input('code')))]);
        }
    }

    public function rules(): array
    {
        $id = $this->route('department')?->id;

        return [
            'code' => ['required', 'string', 'max:10', 'alpha_dash:ascii', Rule::unique('departments', 'code')->ignore($id)],
            'name' => ['required', 'string', 'max:100', Rule::unique('departments', 'name')->ignore($id)],
            'description' => ['nullable', 'string', 'max:2000'],
            'manager_id' => ['nullable', 'integer', Rule::exists('employees', 'id')
                ->whereNull('deleted_at')
                ->whereNot('status', EmploymentStatus::Terminated->value)],
        ];
    }

    public function messages(): array
    {
        return ['manager_id.exists' => 'The manager must be a current (non-terminated) employee.'];
    }
}
