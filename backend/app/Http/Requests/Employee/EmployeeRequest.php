<?php

namespace App\Http\Requests\Employee;

use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create (POST) and full update (PUT) of an employee. */
class EmployeeRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->has('email')) {
            $this->merge(['email' => mb_strtolower(trim((string) $this->input('email')))]);
        }
    }

    public function rules(): array
    {
        $id = $this->route('employee')?->id;

        return [
            'department_id' => ['required', 'integer', 'exists:departments,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id', Rule::unique('employees', 'user_id')->ignore($id)],
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'email' => ['required', 'email', 'max:255', Rule::unique('employees', 'email')->whereNull('deleted_at')->ignore($id)],
            'phone' => ['nullable', 'string', 'max:30'],
            'date_of_birth' => ['nullable', 'date', 'before:hire_date', 'before:-16 years'],
            'gender' => ['nullable', Rule::enum(Gender::class)],
            'address' => ['nullable', 'string', 'max:500'],
            'job_title' => ['required', 'string', 'max:100'],
            'employment_type' => ['required', Rule::enum(EmploymentType::class)],
            'status' => ['required', Rule::enum(EmploymentStatus::class)],
            'hire_date' => ['required', 'date'],
            'termination_date' => [
                'nullable', 'date', 'after_or_equal:hire_date',
                Rule::requiredIf(fn () => $this->input('status') === EmploymentStatus::Terminated->value),
            ],
            'salary' => ['required', 'numeric', 'min:0', 'max:999999999.99', 'decimal:0,2'],
            'emergency_contact_name' => ['nullable', 'string', 'max:120'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:30'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ];
    }

    public function messages(): array
    {
        return [
            'termination_date.required' => 'A termination date is required when the status is terminated.',
            'date_of_birth.before' => 'The date of birth must be before the hire date and at least 16 years ago.',
            'user_id.unique' => 'This user account is already linked to another employee.',
        ];
    }
}
