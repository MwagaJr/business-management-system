<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Spatie\QueryBuilder\AllowedFilter;

/**
 * Reusable spatie/laravel-query-builder filters, so list endpoints declare
 * their filters in one line each instead of repeating query code.
 */
final class Filters
{
    /**
     * filter[search]=... → the model's search() scope.
     * Commas are kept as part of the search term (query-builder would otherwise split them).
     */
    public static function search(): AllowedFilter
    {
        return AllowedFilter::callback('search', function (Builder $query, mixed $value) {
            $term = is_array($value) ? implode(',', $value) : (string) $value;

            if (trim($term) !== '') {
                $query->search($term);
            }
        });
    }

    /** filter[{name}]=YYYY-MM-DD → column >= date */
    public static function dateFrom(string $name, string $column): AllowedFilter
    {
        return AllowedFilter::callback($name, fn (Builder $q, $value) => $q->whereDate($column, '>=', $value));
    }

    /** filter[{name}]=YYYY-MM-DD → column <= date */
    public static function dateTo(string $name, string $column): AllowedFilter
    {
        return AllowedFilter::callback($name, fn (Builder $q, $value) => $q->whereDate($column, '<=', $value));
    }

    /** filter[{name}]=number → column >= number */
    public static function min(string $name, string $column): AllowedFilter
    {
        return AllowedFilter::callback($name, fn (Builder $q, $value) => $q->where($column, '>=', $value));
    }

    /** filter[{name}]=number → column <= number */
    public static function max(string $name, string $column): AllowedFilter
    {
        return AllowedFilter::callback($name, fn (Builder $q, $value) => $q->where($column, '<=', $value));
    }

    /** filter[{name}]=true|false → boolean column */
    public static function boolean(string $name, ?string $column = null): AllowedFilter
    {
        return AllowedFilter::callback($name, fn (Builder $q, $value) => $q->where($column ?? $name, filter_var($value, FILTER_VALIDATE_BOOL)));
    }
}
