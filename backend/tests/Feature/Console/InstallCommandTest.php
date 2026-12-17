<?php

use App\Enums\SystemRole;
use App\Models\User;
use Spatie\Permission\Models\Role;

/** Sets an environment variable the way the container does, for the duration of a test. */
function withEnv(array $values, Closure $callback): void
{
    foreach ($values as $key => $value) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $_SERVER[$key] = $value;
    }

    try {
        $callback();
    } finally {
        foreach (array_keys($values) as $key) {
            putenv($key);
            unset($_ENV[$key], $_SERVER[$key]);
        }
    }
}

it('seeds roles and a first Super Admin into an empty database', function () {
    withEnv(['ADMIN_EMAIL' => 'Owner@Example.com', 'ADMIN_PASSWORD' => 'Initial-Pass-2026'], function () {
        $this->artisan('meridian:install')->assertSuccessful();
    });

    expect(Role::pluck('name')->sort()->values()->all())->toBe(collect(SystemRole::values())->sort()->values()->all());

    $owner = User::sole();
    expect($owner->email)->toBe('owner@example.com')
        ->and($owner->hasRole(SystemRole::SuperAdmin->value))->toBeTrue()
        ->and($owner->is_active)->toBeTrue();
});

it('creates no account when no administrator credentials are given', function () {
    $this->artisan('meridian:install')->assertSuccessful();

    expect(Role::count())->toBe(count(SystemRole::values()))
        ->and(User::count())->toBe(0);
});

it('leaves a database that already has users alone', function () {
    User::factory()->create();

    $this->artisan('meridian:install', ['--demo' => true])
        ->expectsOutputToContain('nothing to seed')
        ->assertSuccessful();

    expect(User::count())->toBe(1)
        ->and(Role::count())->toBe(0);
});
