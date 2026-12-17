<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UserRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Services\UserService;
use App\Support\Filters;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class UserController extends Controller
{
    private const FIELDS = [
        'name' => 'string', 'email' => 'string', 'phone' => 'string', 'password' => 'string',
        'password_confirmation' => 'string', 'roles' => 'array', 'is_active' => 'boolean',
    ];

    public function __construct(private readonly UserService $users) {}

    #[ListOp('/users', 'Administration', 'List user accounts', filters: ['role', 'is_active'], sorts: ['name', 'email', 'last_login_at', 'created_at'])]
    public function index(Request $request): AnonymousResourceCollection
    {
        $users = QueryBuilder::for(User::class)
            ->with('roles', 'employee')
            ->allowedFilters([
                AllowedFilter::callback('search', function (Builder $q, $v) {
                    $like = '%'.addcslashes((string) $v, '%_\\').'%';
                    $q->where(fn (Builder $w) => $w->where('name', 'ILIKE', $like)->orWhere('email', 'ILIKE', $like));
                }),
                AllowedFilter::callback('role', fn (Builder $q, $v) => $q->role($v)),
                Filters::boolean('is_active'),
            ])
            ->allowedSorts(['name', 'email', 'last_login_at', 'created_at'])
            ->defaultSort('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return UserResource::collection($users);
    }

    #[ShowOp('/users/{id}', 'Administration', 'Show a user')]
    public function show(User $user): UserResource
    {
        return new UserResource($user->load('roles', 'employee'));
    }

    #[CreateOp('/users', 'Administration', 'Create a user', fields: self::FIELDS, required: ['name', 'email', 'password', 'password_confirmation', 'roles'],
        description: 'Only a Super Admin can grant the Super Admin role.')]
    public function store(UserRequest $request): UserResource
    {
        $user = $this->users->create($request->validated(), $request->user());

        return new UserResource($user->load('roles', 'employee'));
    }

    #[UpdateOp('/users/{id}', 'Administration', 'Update a user (password optional)', fields: self::FIELDS,
        description: 'You cannot change your own roles; only a Super Admin can modify a Super Admin.')]
    public function update(UserRequest $request, User $user): UserResource
    {
        $user = $this->users->update($user, $request->validated(), $request->user());

        return new UserResource($user->load('roles', 'employee'));
    }

    #[OA\Patch(path: '/users/{id}/status', summary: 'Activate or deactivate a user', tags: ['Administration'],
        description: 'Deactivation revokes all API tokens and sessions immediately.',
        parameters: [new OA\Parameter(ref: '#/components/parameters/id')],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(required: ['is_active'], properties: [new OA\Property(property: 'is_active', type: 'boolean')])),
        responses: [new OA\Response(response: 200, description: 'Updated user'), new OA\Response(response: 409, ref: '#/components/responses/Conflict')])]
    public function status(Request $request, User $user): UserResource
    {
        $request->validate(['is_active' => ['required', 'boolean']]);

        $user = $this->users->setActive($user, $request->boolean('is_active'), $request->user());

        return new UserResource($user->load('roles', 'employee'));
    }

    #[DeleteOp('/users/{id}', 'Administration', 'Delete a user', description: 'Users who recorded transactions or stock movements return 409: deactivate them instead.')]
    public function destroy(Request $request, User $user): Response
    {
        $this->users->delete($user, $request->user());

        return response()->noContent();
    }
}
