<?php

use App\Models\Department;
use App\Models\Employee;

function employeePayload(Department $department, array $overrides = []): array
{
    return array_merge([
        'department_id' => $department->id,
        'first_name' => 'Grace',
        'last_name' => 'Hopper',
        'email' => 'grace.hopper@example.test',
        'job_title' => 'Systems Analyst',
        'employment_type' => 'full_time',
        'status' => 'active',
        'hire_date' => '2024-03-01',
        'salary' => '72000.00',
    ], $overrides);
}

beforeEach(fn () => actingAsRole());

it('creates an employee with a generated number', function () {
    $department = Department::factory()->create();

    $this->postJson('/api/v1/employees', employeePayload($department))
        ->assertCreated()
        ->assertJsonPath('full_name', 'Grace Hopper')
        ->assertJsonPath('department.id', $department->id)
        ->assertJsonPath('monthly_salary', '6000.00')
        ->assertJsonPath('employee_number', fn ($n) => str_starts_with($n, 'EMP-'));
});

it('validates employee input', function () {
    $department = Department::factory()->create();
    Employee::factory()->for($department)->create(['email' => 'taken@example.test']);

    $this->postJson('/api/v1/employees', employeePayload($department, [
        'email' => 'taken@example.test',
        'salary' => '-5',
        'status' => 'terminated',
        'employment_type' => 'freelance',
    ]))->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_FAILED')
        ->assertJsonValidationErrors(['email', 'salary', 'termination_date', 'employment_type']);
});

it('lists employees with search, filters, sorting and pagination', function () {
    $sales = Department::factory()->create();
    $ops = Department::factory()->create();
    Employee::factory()->for($sales)->create(['first_name' => 'Zelda', 'last_name' => 'Quist']);
    Employee::factory()->for($ops)->count(3)->create();

    $this->getJson('/api/v1/employees?filter[search]=quist')
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.last_name', 'Quist');

    $this->getJson("/api/v1/employees?filter[department_id]={$ops->id}&per_page=2&sort=-hire_date")
        ->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 3)->assertJsonPath('meta.per_page', 2);
});

it('rejects unknown filters and sorts with a 400', function () {
    expectApiError($this->getJson('/api/v1/employees?filter[salary_gt]=1'), 400, 'INVALID_QUERY');
    expectApiError($this->getJson('/api/v1/employees?sort=password'), 400, 'INVALID_QUERY');
});

it('releases a department manager when the employee is terminated', function () {
    $department = Department::factory()->create();
    $manager = Employee::factory()->for($department)->create();
    $department->update(['manager_id' => $manager->id]);

    $this->putJson("/api/v1/employees/{$manager->id}", employeePayload($department, [
        'email' => $manager->email,
        'status' => 'terminated',
        'termination_date' => now()->toDateString(),
    ]))->assertOk()->assertJsonPath('status', 'terminated');

    expect($department->fresh()->manager_id)->toBeNull();
});

it('clears the termination date when an employee is reinstated', function () {
    $employee = Employee::factory()->create(['status' => 'terminated', 'termination_date' => now()->subDay()->toDateString()]);

    $this->putJson("/api/v1/employees/{$employee->id}", employeePayload($employee->department, [
        'email' => $employee->email,
        'hire_date' => $employee->hire_date->toDateString(),
        'status' => 'active',
        'termination_date' => now()->toDateString(),
    ]))->assertOk()->assertJsonPath('termination_date', null);
});

it('soft deletes an employee', function () {
    $employee = Employee::factory()->create();

    $this->deleteJson("/api/v1/employees/{$employee->id}")->assertNoContent();

    $this->assertSoftDeleted($employee);
    expectApiError($this->getJson("/api/v1/employees/{$employee->id}"), 404, 'NOT_FOUND')
        ->assertJsonPath('message', 'Employee not found.');
});

it('manages departments and refuses to delete one that has employees', function () {
    $response = $this->postJson('/api/v1/departments', ['code' => 'RND', 'name' => 'Research'])->assertCreated();
    $id = $response->json('id');

    $this->postJson('/api/v1/departments', ['code' => 'RND', 'name' => 'Research'])
        ->assertJsonValidationErrors(['code', 'name']);

    $employee = Employee::factory()->create(['department_id' => $id]);
    expectApiError($this->deleteJson("/api/v1/departments/{$id}"), 409, 'DEPARTMENT_HAS_EMPLOYEES');

    // Archived employees still reference the department, with a message that says so.
    $employee->delete();
    expectApiError($this->deleteJson("/api/v1/departments/{$id}"), 409, 'DEPARTMENT_HAS_EMPLOYEES')
        ->assertJsonPath('message', fn (string $m) => str_contains($m, 'archived'));

    $empty = Department::factory()->create();
    $this->deleteJson("/api/v1/departments/{$empty->id}")->assertNoContent();
});

it('does not accept a terminated employee as department manager', function () {
    $department = Department::factory()->create();
    $leaver = Employee::factory()->for($department)->create(['status' => 'terminated', 'termination_date' => now()->toDateString()]);

    $this->putJson("/api/v1/departments/{$department->id}", [
        'code' => $department->code, 'name' => $department->name, 'manager_id' => $leaver->id,
    ])->assertJsonValidationErrors('manager_id');
});

it('lists departments with current headcount and shows one', function () {
    $ops = Department::factory()->create(['name' => 'Operations', 'code' => 'OPS']);
    Department::factory()->create(['name' => 'Legal', 'code' => 'LEG']);
    Employee::factory()->count(2)->create(['department_id' => $ops->id, 'status' => 'active']);
    Employee::factory()->create(['department_id' => $ops->id, 'status' => 'terminated', 'termination_date' => now()->subDay()]);

    $this->getJson('/api/v1/departments')
        ->assertOk()
        ->assertJsonPath('data.0.name', 'Legal')
        ->assertJsonFragment(['code' => 'OPS', 'employees_count' => 2]); // terminated staff are not headcount

    $this->getJson('/api/v1/departments?filter[search]=oper')->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/departments?sort=-employees_count')->assertJsonPath('data.0.code', 'OPS');
    $this->getJson("/api/v1/departments/{$ops->id}")->assertOk()->assertJsonPath('employees_count', 2);
});
