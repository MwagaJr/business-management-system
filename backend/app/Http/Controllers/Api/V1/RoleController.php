<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Permission;
use App\Enums\SystemRole;
use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\RoleRequest;
use App\Http\Resources\RoleResource;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use OpenApi\Attributes as OA;
use Spatie\Permission\Models\Role;

class RoleController extends Controller
{
    private const FIELDS = ['name' => 'string', 'permissions' => 'array'];

    #[OA\Get(path: '/roles', summary: 'All roles with their permissions and user counts', tags: ['Administration'],
        responses: [new OA\Response(response: 200, description: 'Roles')])]
    public function index(): JsonResponse
    {
        // Wrapped in "data" like every other list endpoint (roles are few, so not paginated).
        return response()->json(['data' => RoleResource::collection($this->query()->orderBy('id')->get())]);
    }

    #[OA\Get(path: '/permissions', summary: 'Permission catalog grouped by module (for the role matrix)', tags: ['Administration'],
        responses: [new OA\Response(response: 200, description: 'Permissions by module')])]
    public function permissions(): JsonResponse
    {
        $grouped = collect(Permission::cases())
            ->groupBy(fn (Permission $p) => $p->module())
            ->map(fn ($permissions, $module) => [
                'module' => $module,
                'permissions' => $permissions->map(fn (Permission $p) => [
                    'name' => $p->value,
                    'label' => str($p->value)->afterLast('.')->replace('-', ' ')->ucfirst()->toString(),
                ])->values(),
            ])->values();

        return response()->json(['data' => $grouped]);
    }

    #[ShowOp('/roles/{id}', 'Administration', 'Show a role')]
    public function show(Role $role): RoleResource
    {
        return new RoleResource($this->query()->findOrFail($role->id));
    }

    #[CreateOp('/roles', 'Administration', 'Create a custom role', fields: self::FIELDS, required: ['name', 'permissions'])]
    public function store(RoleRequest $request): JsonResponse
    {
        $role = DB::transaction(function () use ($request) {
            $role = Role::create(['name' => $request->validated('name'), 'guard_name' => 'web']);
            $role->syncPermissions($request->validated('permissions'));

            return $role;
        });

        $this->log($role, 'created', [], $request->validated('permissions'));

        return (new RoleResource($this->query()->findOrFail($role->id)))->response()->setStatusCode(201);
    }

    #[UpdateOp('/roles/{id}', 'Administration', 'Rename a role or change its permissions', fields: self::FIELDS,
        description: 'System roles cannot be renamed. Super Admin permissions cannot be changed.')]
    public function update(RoleRequest $request, Role $role): RoleResource
    {
        $data = $request->validated();
        $isSystem = SystemRole::tryFrom($role->name) !== null;

        if ($isSystem && $data['name'] !== $role->name) {
            throw new BusinessRuleException('Built-in roles cannot be renamed.', 'SYSTEM_ROLE');
        }
        if ($role->name === SystemRole::SuperAdmin->value) {
            throw new BusinessRuleException('The Super Admin role always has every permission and cannot be edited.', 'SYSTEM_ROLE');
        }

        $old = $role->permissions->pluck('name')->sort()->values()->all();

        DB::transaction(function () use ($role, $data) {
            $role->update(['name' => $data['name']]);
            $role->syncPermissions($data['permissions']);
        });

        $this->log($role, 'updated', $old, $data['permissions']);

        return new RoleResource($this->query()->findOrFail($role->id));
    }

    #[DeleteOp('/roles/{id}', 'Administration', 'Delete a custom role', description: 'Built-in roles and roles still assigned to users return 409.')]
    public function destroy(Role $role): Response
    {
        if (SystemRole::tryFrom($role->name) !== null) {
            throw new BusinessRuleException('Built-in roles cannot be deleted.', 'SYSTEM_ROLE');
        }

        if (($count = DB::table('model_has_roles')->where('role_id', $role->id)->count()) > 0) {
            throw new BusinessRuleException("This role is assigned to {$count} user(s). Reassign them first.", 'ROLE_IN_USE');
        }

        $this->log($role, 'deleted', $role->permissions->pluck('name')->all(), []);
        $role->delete();

        return response()->noContent();
    }

    /**
     * Roles with permissions and a users_count. (Role::users() needs a guard_name on the
     * instance, so withCount('users') cannot be used; count the pivot rows directly.)
     */
    private function query(): Builder
    {
        return Role::query()->with('permissions')->select('roles.*')->addSelect([
            'users_count' => DB::table('model_has_roles')->selectRaw('COUNT(*)')->whereColumn('model_has_roles.role_id', 'roles.id'),
        ]);
    }

    private function log(Role $role, string $event, array $old, array $new): void
    {
        activity('role')->performedOn($role)->event($event)
            ->withProperties(['old' => ['permissions' => $old], 'attributes' => ['name' => $role->name, 'permissions' => array_values($new)]])
            ->log(ucfirst($event)." role {$role->name}");
    }
}
