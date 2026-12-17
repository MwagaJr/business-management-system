<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Employee\EmployeeRequest;
use App\Http\Resources\EmployeeResource;
use App\Models\Employee;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Services\EmployeeService;
use App\Support\Filters;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class EmployeeController extends Controller
{
    private const FIELDS = [
        'department_id' => 'integer', 'user_id' => 'integer', 'first_name' => 'string', 'last_name' => 'string',
        'email' => 'string', 'phone' => 'string', 'date_of_birth' => 'date', 'gender' => 'string', 'address' => 'string',
        'job_title' => 'string', 'employment_type' => 'string', 'status' => 'string', 'hire_date' => 'date',
        'termination_date' => 'date', 'salary' => 'number', 'emergency_contact_name' => 'string',
        'emergency_contact_phone' => 'string', 'notes' => 'string',
    ];

    private const REQUIRED = ['department_id', 'first_name', 'last_name', 'email', 'job_title', 'employment_type', 'status', 'hire_date', 'salary'];

    public function __construct(private readonly EmployeeService $employees) {}

    #[ListOp('/employees', 'Employees', 'Search and filter employees',
        filters: ['department_id', 'status', 'employment_type', 'hired_from', 'hired_to'],
        sorts: ['last_name', 'first_name', 'employee_number', 'hire_date', 'salary', 'created_at'],
        description: 'Comma-separated values are OR-ed, e.g. filter[status]=active,probation')]
    public function index(Request $request): AnonymousResourceCollection
    {
        $employees = QueryBuilder::for(Employee::class)
            ->with('department')
            ->allowedFilters([
                Filters::search(),
                AllowedFilter::exact('department_id'),
                AllowedFilter::exact('status'),
                AllowedFilter::exact('employment_type'),
                Filters::dateFrom('hired_from', 'hire_date'),
                Filters::dateTo('hired_to', 'hire_date'),
            ])
            ->allowedSorts(['last_name', 'first_name', 'employee_number', 'hire_date', 'salary', 'created_at'])
            ->defaultSort('last_name', 'first_name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return EmployeeResource::collection($employees);
    }

    #[ShowOp('/employees/{id}', 'Employees', 'Employee profile')]
    public function show(Employee $employee): EmployeeResource
    {
        return new EmployeeResource($employee->load('department', 'user', 'managedDepartments'));
    }

    #[CreateOp('/employees', 'Employees', 'Create an employee', fields: self::FIELDS, required: self::REQUIRED,
        description: 'employee_number is generated (EMP-00001).')]
    public function store(EmployeeRequest $request): EmployeeResource
    {
        $employee = $this->employees->create($request->validated());

        return new EmployeeResource($employee->load('department', 'user', 'managedDepartments'));
    }

    #[UpdateOp('/employees/{id}', 'Employees', 'Update an employee', fields: self::FIELDS)]
    public function update(EmployeeRequest $request, Employee $employee): EmployeeResource
    {
        $employee = $this->employees->update($employee, $request->validated());

        return new EmployeeResource($employee->load('department', 'user', 'managedDepartments'));
    }

    #[DeleteOp('/employees/{id}', 'Employees', 'Archive (soft-delete) an employee')]
    public function destroy(Employee $employee): Response
    {
        $this->employees->delete($employee);

        return response()->noContent();
    }
}
