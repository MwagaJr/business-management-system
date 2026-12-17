<?php

use App\Enums\SystemRole;
use App\Exceptions\BusinessRuleException;
use App\Models\Transaction;
use App\Models\User;
use App\Services\UserService;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Role;

function userPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Morgan Lee',
        'email' => 'morgan.lee@example.test',
        'password' => 'Secret123',
        'password_confirmation' => 'Secret123',
        'roles' => [SystemRole::Viewer->value],
    ], $overrides);
}

describe('users', function () {
    beforeEach(fn () => $this->admin = actingAsRole(SystemRole::Administrator));

    it('creates a user with roles and lists users with filters', function () {
        $this->postJson('/api/v1/users', userPayload())
            ->assertCreated()
            ->assertJsonPath('roles.0', SystemRole::Viewer->value)
            ->assertJsonMissingPath('password');

        $this->postJson('/api/v1/users', userPayload(['email' => 'MORGAN.LEE@example.test', 'password' => 'short']))
            ->assertJsonValidationErrors(['password']);

        $this->getJson('/api/v1/users?filter[search]=morgan')->assertOk()->assertJsonCount(1, 'data');
    });

    it('only lets a Super Admin grant the Super Admin role', function () {
        expectApiError($this->postJson('/api/v1/users', userPayload(['roles' => [SystemRole::SuperAdmin->value]])), 403, 'FORBIDDEN');
    });

    it('does not let an administrator modify a Super Admin', function () {
        $root = User::factory()->withRole(SystemRole::SuperAdmin)->create();

        expectApiError($this->patchJson("/api/v1/users/{$root->id}/status", ['is_active' => false]), 403, 'FORBIDDEN');
        expectApiError($this->deleteJson("/api/v1/users/{$root->id}"), 403, 'FORBIDDEN');
    });

    it('stops users from changing their own roles, status or account', function () {
        $url = "/api/v1/users/{$this->admin->id}";

        expectApiError($this->putJson($url, userPayload(['email' => $this->admin->email, 'password' => null, 'roles' => [SystemRole::Viewer->value]])), 409, 'SELF_MODIFICATION');
        expectApiError($this->patchJson("{$url}/status", ['is_active' => false]), 409, 'SELF_MODIFICATION');
        expectApiError($this->deleteJson($url), 409, 'SELF_MODIFICATION');
    });

    it('revokes tokens when a user is deactivated, which locks them out', function () {
        $member = User::factory()->withRole(SystemRole::Viewer)->create();
        $token = $member->createToken('test')->plainTextToken;

        $this->patchJson("/api/v1/users/{$member->id}/status", ['is_active' => false])
            ->assertOk()->assertJsonPath('is_active', false);

        expect($member->tokens()->count())->toBe(0);
        expect(Activity::query()->where('event', 'deactivated')->where('subject_id', $member->id)->exists())->toBeTrue();

        app('auth')->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    });

    it('refuses to delete a user who has recorded business data', function () {
        $member = User::factory()->withRole(SystemRole::FinanceManager)->create();
        Transaction::factory()->create(['recorded_by' => $member->id]);

        expectApiError($this->deleteJson("/api/v1/users/{$member->id}"), 409, 'USER_HAS_RECORDS');

        $idle = User::factory()->withRole(SystemRole::Viewer)->create();
        $this->deleteJson("/api/v1/users/{$idle->id}")->assertNoContent();
        $this->assertModelMissing($idle);
    });
});

it('never removes the last active Super Admin', function () {
    seedRoles();
    $only = User::factory()->withRole(SystemRole::SuperAdmin)->create();
    // An actor who holds the role but whose account is no longer active.
    $actor = User::factory()->withRole(SystemRole::SuperAdmin)->inactive()->create();

    expect(fn () => app(UserService::class)->setActive($only, false, $actor))
        ->toThrow(BusinessRuleException::class, 'last active Super Admin');
});

describe('roles', function () {
    beforeEach(fn () => actingAsRole(SystemRole::Administrator));

    it('lists permissions grouped by module and roles with user counts', function () {
        $this->getJson('/api/v1/permissions')->assertOk()->assertJsonStructure(['data' => [['module', 'permissions' => [['name', 'label']]]]]);

        $roles = collect($this->getJson('/api/v1/roles')->assertOk()->json('data'));
        expect($roles->firstWhere('name', SystemRole::Administrator->value)['users_count'])->toBe(1);
    });

    it('creates, updates and deletes a custom role', function () {
        $id = $this->postJson('/api/v1/roles', ['name' => 'Auditor', 'permissions' => ['transactions.view']])
            ->assertCreated()->json('id');

        $this->putJson("/api/v1/roles/{$id}", ['name' => 'Senior Auditor', 'permissions' => ['transactions.view', 'reports.export']])
            ->assertOk()->assertJsonPath('name', 'Senior Auditor')->assertJsonCount(2, 'permissions');

        $this->postJson('/api/v1/roles', ['name' => 'Broken', 'permissions' => ['does.not.exist']])
            ->assertJsonValidationErrors('permissions.0');

        $this->deleteJson("/api/v1/roles/{$id}")->assertNoContent();
    });

    it('protects system roles and roles in use', function () {
        $viewer = Role::findByName(SystemRole::Viewer->value, 'web');
        expectApiError($this->putJson("/api/v1/roles/{$viewer->id}", ['name' => 'Guest', 'permissions' => []]), 409, 'SYSTEM_ROLE');
        expectApiError($this->deleteJson("/api/v1/roles/{$viewer->id}"), 409, 'SYSTEM_ROLE');

        $id = $this->postJson('/api/v1/roles', ['name' => 'Auditor', 'permissions' => ['transactions.view']])->json('id');
        User::factory()->create()->assignRole('Auditor');
        expectApiError($this->deleteJson("/api/v1/roles/{$id}"), 409, 'ROLE_IN_USE');
    });
});

describe('settings and activity log', function () {
    beforeEach(fn () => $this->admin = actingAsRole(SystemRole::Administrator));

    it('updates only the keys sent and logs the change', function () {
        $this->putJson('/api/v1/settings', ['company_name' => 'Acme Holdings', 'low_stock_threshold' => 7])
            ->assertOk()
            ->assertJsonPath('data.company_name', 'Acme Holdings')
            ->assertJsonPath('data.low_stock_threshold', 7);

        $this->getJson('/api/v1/settings/public')->assertOk()->assertJsonPath('data.company_name', 'Acme Holdings')
            ->assertJsonMissingPath('data.low_stock_threshold');

        $this->getJson('/api/v1/activity-logs?filter[module]=settings')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.causer.id', $this->admin->id);
    });

    it('refuses an administrative default role for self-registration', function () {
        $this->putJson('/api/v1/settings', ['default_role' => SystemRole::Administrator->value, 'currency' => 'US'])
            ->assertJsonValidationErrors(['default_role', 'currency']);
    });

    it('records business changes in the activity log', function () {
        $this->postJson('/api/v1/departments', ['code' => 'LEG', 'name' => 'Legal'])->assertCreated();

        $entry = $this->getJson('/api/v1/activity-logs?filter[event]=created')->assertOk()->json('data.0');
        expect($entry['description'])->toBe('Created department Legal')
            ->and($entry['module'])->toBe('department')
            ->and($entry['changes']['new'])->toMatchArray(['code' => 'LEG', 'name' => 'Legal']);

        $this->getJson('/api/v1/activity-logs/modules')->assertOk();
    });
});
