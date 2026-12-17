<?php

use App\Enums\SystemRole;
use App\Models\User;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => seedRoles());

it('requires authentication on every protected API route', function () {
    $protected = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RouteDefinition $r) => str_starts_with($r->uri(), 'api/v1/') && in_array('auth:sanctum', $r->gatherMiddleware(), true));

    expect($protected->count())->toBeGreaterThan(50);

    foreach ($protected as $route) {
        $method = collect($route->methods())->first(fn ($m) => $m !== 'HEAD');
        $uri = '/'.preg_replace('/\{[^}]+\}/', '1', $route->uri());
        $uri = str_replace('reports/1', 'reports/financial', $uri);

        $this->json($method, $uri)->assertStatus(401, "{$method} {$uri} should require authentication");
    }
});

/*
 * The permission matrix from docs/02-architecture.md §3.5, exercised over HTTP.
 * [role, method, uri, allowed]
 */
dataset('matrix', [
    [SystemRole::FinanceManager, 'GET', '/api/v1/transactions', true],
    [SystemRole::FinanceManager, 'POST', '/api/v1/transactions', true],
    [SystemRole::FinanceManager, 'GET', '/api/v1/customers', true],
    [SystemRole::FinanceManager, 'POST', '/api/v1/customers', false],
    [SystemRole::FinanceManager, 'GET', '/api/v1/employees', false],
    [SystemRole::FinanceManager, 'GET', '/api/v1/users', false],
    [SystemRole::HrManager, 'GET', '/api/v1/employees', true],
    [SystemRole::HrManager, 'POST', '/api/v1/departments', true],
    [SystemRole::HrManager, 'GET', '/api/v1/transactions', false],
    [SystemRole::HrManager, 'GET', '/api/v1/products', false],
    [SystemRole::SalesManager, 'POST', '/api/v1/customers', true],
    [SystemRole::SalesManager, 'GET', '/api/v1/transactions', true],
    [SystemRole::SalesManager, 'POST', '/api/v1/transactions', false],
    [SystemRole::SalesManager, 'GET', '/api/v1/products', true],
    [SystemRole::SalesManager, 'POST', '/api/v1/products/1/movements', false],
    [SystemRole::InventoryManager, 'POST', '/api/v1/products', true],
    [SystemRole::InventoryManager, 'GET', '/api/v1/stock-movements', true],
    [SystemRole::InventoryManager, 'GET', '/api/v1/customers', false],
    [SystemRole::Viewer, 'GET', '/api/v1/employees', true],
    [SystemRole::Viewer, 'GET', '/api/v1/activity-logs', true],
    [SystemRole::Viewer, 'POST', '/api/v1/employees', false],
    [SystemRole::Viewer, 'DELETE', '/api/v1/transactions/1', false],
    [SystemRole::Viewer, 'GET', '/api/v1/users', false],
    [SystemRole::Viewer, 'GET', '/api/v1/settings', false],
    [SystemRole::Viewer, 'GET', '/api/v1/roles', false],
    [SystemRole::Administrator, 'GET', '/api/v1/users', true],
    [SystemRole::Administrator, 'PUT', '/api/v1/settings', true],
    [SystemRole::Administrator, 'GET', '/api/v1/roles', true],
]);

it('enforces the role permission matrix', function (SystemRole $role, string $method, string $uri, bool $allowed) {
    actingAsRole($role);

    $response = $this->json($method, $uri);

    $allowed
        ? expect($response->status())->not->toBe(403, "{$role->value} should be allowed {$method} {$uri}")
        : expectApiError($response, 403, 'FORBIDDEN');
})->with('matrix');

it('lets a Super Admin through every check even without explicit permissions', function () {
    $user = User::factory()->withRole(SystemRole::SuperAdmin)->create();
    $user->roles->first()->syncPermissions([]); // Gate::before must still allow

    Sanctum::actingAs($user->fresh());

    $this->getJson('/api/v1/users')->assertOk();
    $this->getJson('/api/v1/settings')->assertOk();
});

it('accepts permissions granted to a custom role at runtime', function () {

    actingAsRole(SystemRole::Administrator);
    $this->postJson('/api/v1/roles', ['name' => 'Auditor', 'permissions' => ['transactions.view']])->assertCreated();

    $auditor = User::factory()->create();
    $auditor->assignRole('Auditor');
    Sanctum::actingAs($auditor);

    $this->getJson('/api/v1/transactions')->assertOk();
    expectApiError($this->getJson('/api/v1/customers'), 403, 'FORBIDDEN');
});
