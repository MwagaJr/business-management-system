<?php

use App\Enums\SystemRole;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/*
| Feature tests run against the PostgreSQL test database (meridian_testing),
| so CHECK constraints, partial indexes and SQL behave exactly as in production.
*/
pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/**
 * Assert that a raw SQL write is rejected by a named PostgreSQL constraint.
 * Runs inside a savepoint so the surrounding test transaction stays usable.
 */
function expectConstraintViolation(string $constraint, Closure $write): void
{
    try {
        DB::transaction($write);
    } catch (QueryException $e) {
        expect($e->getMessage())->toContain($constraint);

        return;
    }

    test()->fail("Expected constraint [{$constraint}] to reject the write, but it succeeded.");
}

/** Seed the permission catalog and system roles (once per test). */
function seedRoles(): void
{
    if (Role::query()->doesntExist()) {
        test()->seed(RolesAndPermissionsSeeder::class);
    }
}

/** Create a user with a built-in role and authenticate as them via Sanctum. */
function actingAsRole(SystemRole $role = SystemRole::Administrator, array $attributes = []): User
{
    seedRoles();

    $user = User::factory()->withRole($role)->create($attributes);
    Sanctum::actingAs($user);

    return $user;
}

/** Assert the standard API error envelope. */
function expectApiError(TestResponse $response, int $status, string $code): TestResponse
{
    $response->assertStatus($status)->assertJsonPath('code', $code)->assertJsonStructure(['message', 'code']);

    return $response;
}
