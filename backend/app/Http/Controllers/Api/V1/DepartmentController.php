<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Department\DepartmentRequest;
use App\Http\Resources\DepartmentResource;
use App\Models\Department;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Support\Filters;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Spatie\QueryBuilder\QueryBuilder;

class DepartmentController extends Controller
{
    private const FIELDS = ['code' => 'string', 'name' => 'string', 'description' => 'string', 'manager_id' => 'integer'];

    #[ListOp('/departments', 'Departments', 'List departments with headcount', sorts: ['name', 'code', 'employees_count'])]
    public function index(Request $request): AnonymousResourceCollection
    {
        $departments = QueryBuilder::for(Department::class)
            ->with('manager')
            ->withCount(['employees' => fn ($q) => $q->employed()])
            ->allowedFilters([Filters::search()])
            ->allowedSorts(['name', 'code', 'employees_count'])
            ->defaultSort('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return DepartmentResource::collection($departments);
    }

    #[ShowOp('/departments/{id}', 'Departments', 'Show a department')]
    public function show(Department $department): DepartmentResource
    {
        return new DepartmentResource($department->load('manager')->loadCount(['employees' => fn ($q) => $q->employed()]));
    }

    #[CreateOp('/departments', 'Departments', 'Create a department', fields: self::FIELDS, required: ['code', 'name'])]
    public function store(DepartmentRequest $request): DepartmentResource
    {
        $department = Department::create($request->validated());

        return new DepartmentResource($department->load('manager')->loadCount('employees'));
    }

    #[UpdateOp('/departments/{id}', 'Departments', 'Update a department', fields: self::FIELDS)]
    public function update(DepartmentRequest $request, Department $department): DepartmentResource
    {
        $department->update($request->validated());

        return new DepartmentResource($department->load('manager')->loadCount(['employees' => fn ($q) => $q->employed()]));
    }

    #[DeleteOp('/departments/{id}', 'Departments', 'Delete a department', description: 'Returns 409 while any employee record (including archived ones) belongs to it.')]
    public function destroy(Department $department): Response
    {
        $current = $department->employees()->count();
        $archived = $department->employees()->onlyTrashed()->count();

        if ($current > 0) {
            throw new BusinessRuleException(
                "{$department->name} still has {$current} employee record(s). Reassign them to another department first.",
                'DEPARTMENT_HAS_EMPLOYEES',
            );
        }

        if ($archived > 0) {
            throw new BusinessRuleException(
                "{$department->name} is kept because {$archived} archived employee record(s) reference it. Rename it or leave it unused instead.",
                'DEPARTMENT_HAS_EMPLOYEES',
            );
        }

        $department->delete();

        return response()->noContent();
    }
}
