<?php

namespace App\Models\Concerns;

use Illuminate\Support\Facades\DB;

/**
 * Assigns a human-readable, unique reference number on create, e.g. EMP-00042.
 *
 * Numbers come from a PostgreSQL sequence, so concurrent inserts can never
 * receive the same value (unlike "SELECT max(...) + 1"). Gaps are acceptable.
 *
 * The using model must implement:
 *   referenceColumn(): string         column to fill
 *   referenceSequence(): string       PostgreSQL sequence name
 *   formatReference(int $next): string
 */
trait HasReferenceNumber
{
    public static function bootHasReferenceNumber(): void
    {
        static::creating(function (self $model) {
            $column = $model->referenceColumn();

            if (blank($model->getAttribute($column))) {
                $next = (int) DB::scalar('SELECT nextval(?)', [$model->referenceSequence()]);
                $model->setAttribute($column, $model->formatReference($next));
            }
        });
    }

    abstract public function referenceColumn(): string;

    abstract public function referenceSequence(): string;

    abstract public function formatReference(int $next): string;
}
