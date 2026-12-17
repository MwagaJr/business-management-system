<?php

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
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
