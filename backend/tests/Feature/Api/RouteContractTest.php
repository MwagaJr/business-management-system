<?php

use App\Enums\SystemRole;
use App\Models\User;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

/*
| Contract checks over the live route table, so a route added later is covered
| automatically:
|   - every non-public route answers 401 to a guest,
|   - every permission-guarded route answers 403 to a user without permissions,
|     before route-model binding (no 404 leak for ids the user may not see),
|   - every route with a model parameter answers 404 for an unknown id.
| All with the standard {message, code} envelope.
*/

const PUBLIC_ROUTES = [
    'api.auth.login', 'api.auth.register', 'api.auth.forgot-password', 'api.auth.reset-password',
    'api.settings.public',
];

/** @return list<array{method: string, uri: string, route: RoutingRoute}> */
function apiRoutes(string $missingId = '999999'): array
{
    $routes = [];

    foreach (Route::getRoutes() as $route) {
        if (! str_starts_with($route->uri(), 'api/v1/') || in_array($route->getName(), PUBLIC_ROUTES, true)) {
            continue;
        }

        $uri = preg_replace_callback('/\{(\w+)\}/', fn ($m) => $m[1] === 'type' ? 'financial' : $missingId, $route->uri());

        foreach (array_diff($route->methods(), ['HEAD']) as $method) {
            $routes[] = ['method' => $method, 'uri' => '/'.$uri, 'route' => $route];
        }
    }

    return $routes;
}

function permissionGuarded(RoutingRoute $route): bool
{
    return collect($route->gatherMiddleware())->contains(fn ($m) => is_string($m) && str_starts_with($m, 'permission:'));
}

it('covers a meaningful number of routes', function () {
    expect(count(apiRoutes()))->toBeGreaterThan(60);
});

it('answers 401 with the error envelope to guests on every protected route', function () {
    $failures = [];

    foreach (apiRoutes() as ['method' => $method, 'uri' => $uri]) {
        $response = $this->json($method, $uri);

        if ($response->status() !== 401 || $response->json('code') !== 'UNAUTHENTICATED') {
            $failures[] = "{$method} {$uri} → {$response->status()} {$response->json('code')}";
        }
    }

    expect($failures)->toBeEmpty();
});

it('answers 403 before model binding to a user without permissions', function () {
    seedRoles();
    Sanctum::actingAs(User::factory()->create());

    $failures = [];
    $guarded = 0;

    foreach (apiRoutes() as ['method' => $method, 'uri' => $uri, 'route' => $route]) {
        if (! permissionGuarded($route)) {
            continue;
        }
        $guarded++;

        $response = $this->json($method, $uri);

        if ($response->status() !== 403 || $response->json('code') !== 'FORBIDDEN') {
            $failures[] = "{$method} {$uri} → {$response->status()} {$response->json('code')}";
        }
    }

    expect($failures)->toBeEmpty()
        ->and($guarded)->toBeGreaterThan(55);
});

it('answers 404 with the error envelope for unknown ids', function () {
    actingAsRole(SystemRole::SuperAdmin);

    $failures = [];
    $checked = 0;

    foreach (apiRoutes() as ['method' => $method, 'uri' => $uri, 'route' => $route]) {
        $models = array_diff($route->parameterNames(), ['type']);
        if ($models === []) {
            continue;
        }
        $checked++;

        $response = $this->json($method, $uri, []);

        if ($response->status() !== 404 || $response->json('code') !== 'NOT_FOUND' || ! $response->json('message')) {
            $failures[] = "{$method} {$uri} → {$response->status()} {$response->json('code')}";
        }
    }

    expect($failures)->toBeEmpty()
        ->and($checked)->toBeGreaterThan(20);
});

it('answers 404 for unknown report types instead of a server error', function () {
    actingAsRole(SystemRole::SuperAdmin);

    expectApiError($this->getJson('/api/v1/reports/payroll'), 404, 'NOT_FOUND');
});
