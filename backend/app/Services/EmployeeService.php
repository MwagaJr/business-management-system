<?php

namespace App\Services;

use App\Enums\EmploymentStatus;
use App\Models\Department;
use App\Models\Employee;
use Illuminate\Support\Facades\DB;

class EmployeeService
{
    public function create(array $data): Employee
    {
        return DB::transaction(fn () => Employee::create($this->normalise($data)));
    }

    /**
     * Terminating an employee who manages a department removes them as its manager,
     * so a department never points at someone who has left.
     */
    public function update(Employee $employee, array $data): Employee
    {
        return DB::transaction(function () use ($employee, $data) {
            $employee->update($this->normalise($data));

            if ($employee->status === EmploymentStatus::Terminated) {
                $this->releaseManagedDepartments($employee);
            }

            return $employee;
        });
    }

    /** Soft delete: payroll history and reports keep the record. */
    public function delete(Employee $employee): void
    {
        DB::transaction(function () use ($employee) {
            $this->releaseManagedDepartments($employee);
            $employee->delete();
        });
    }

    /** A termination date only makes sense for terminated employees (also a DB CHECK). */
    private function normalise(array $data): array
    {
        if (($data['status'] ?? null) !== EmploymentStatus::Terminated->value) {
            $data['termination_date'] = null;
        }

        return $data;
    }

    private function releaseManagedDepartments(Employee $employee): void
    {
        Department::query()->where('manager_id', $employee->id)->update(['manager_id' => null]);
    }
}
